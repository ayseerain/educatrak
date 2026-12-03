<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Jobs\DeliverNotification;
use App\Models\Installment;
use App\Models\NotificationLog;
use App\Services\AuditLogger;
use App\Support\ReminderDeliveryPolicy;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class ReminderDeliveryController extends Controller
{
    public function send(Request $request, AuditLogger $auditLogger): JsonResponse
    {
        $availableChannels = ReminderDeliveryPolicy::availableChannels();
        abort_if($availableChannels === [], 503, 'Reminder delivery is disabled or no outbound provider is configured.');

        $data = $request->validate([
            'idempotency_key' => ['required', 'uuid'],
            'installment_ids' => ['required', 'array', 'min:1', 'max:50'],
            'installment_ids.*' => ['required', 'integer', 'distinct', 'exists:installments,id'],
            'channels' => ['required', 'array', 'min:1'],
            'channels.*' => ['required', 'string', 'in:email,sms'],
        ]);
        $channels = array_values(array_unique($data['channels']));
        abort_if(array_diff($channels, $availableChannels) !== [], 503, 'One or more selected reminder channels are not configured on this server.');

        $businessDate = CarbonImmutable::now('Asia/Manila')->startOfDay();

        return DB::transaction(function () use ($request, $auditLogger, $data, $channels, $businessDate): JsonResponse {
            $usage = $this->lockDailyUsage($businessDate);
            $installments = Installment::query()
                ->with(['billingAccount.student:id,lrn,full_name', 'billingAccount.student.guardians'])
                ->whereIn('id', $data['installment_ids'])
                ->whereColumn('paid_cents', '<', 'amount_cents')
                ->where(function ($query) use ($businessDate): void {
                    $query->where('status', 'due_soon')->orWhereDate('due_date', '<', $businessDate->toDateString());
                })
                ->lockForUpdate()
                ->get()->keyBy('id');
            if ($installments->count() !== count($data['installment_ids'])) {
                throw ValidationException::withMessages(['installment_ids' => 'One or more selected installments are no longer eligible for reminders. Refresh the list and try again.']);
            }

            $rows = [];
            $createdLogs = [];
            $newRecipientCount = 0;
            foreach ($installments as $installment) {
                $student = $installment->billingAccount?->student;
                if ($student === null) {
                    continue;
                }
                $guardians = $student->guardians;
                foreach ($channels as $channel) {
                    if ($guardians->isEmpty()) {
                        $log = $this->createLog($installment, null, null, $channel, $data['idempotency_key'], 'not_sent', 'No guardian contact is on file.');
                        if ($log->wasRecentlyCreated) {
                            $createdLogs[] = $log;
                        }
                        $rows[] = $log->fresh();

                        continue;
                    }
                    foreach ($guardians as $guardian) {
                        $recipient = $channel === 'email' ? $guardian->email : $guardian->mobile;
                        $hasRecipient = is_string($recipient) && trim($recipient) !== '';
                        $isEligible = $hasRecipient
                            && ($channel !== 'email' || in_array($guardian->email_status, ['verified', 'ok'], true))
                            && ($channel !== 'sms' || (bool) $guardian->sms_reminder_opted_in);
                        $reason = $isEligible
                            ? null
                            : ($channel === 'sms' && $hasRecipient && ! $guardian->sms_reminder_opted_in
                                ? 'Guardian has not opted in to SMS billing reminders.'
                                : 'No eligible '.strtoupper($channel).' contact is on file.');
                        $log = $this->createLog(
                            $installment,
                            (int) $guardian->id,
                            $isEligible ? trim((string) $recipient) : null,
                            $channel,
                            $data['idempotency_key'].':'.$guardian->id,
                            $isEligible ? 'queued' : 'not_sent',
                            $reason,
                        );
                        if ($log->wasRecentlyCreated) {
                            $createdLogs[] = $log;
                            if ($isEligible) {
                                $newRecipientCount++;
                            }
                        }
                        $rows[] = $log->fresh();
                    }
                }
            }

            $limit = ReminderDeliveryPolicy::dailyRecipientLimit();
            if ((int) $usage->recipient_count + $newRecipientCount > $limit) {
                abort(429, 'This batch exceeds the remaining daily reminder limit. Review the updated limit and try again tomorrow.');
            }
            if ($newRecipientCount > 0) {
                DB::table('reminder_daily_usage')->where('id', $usage->id)->update([
                    'recipient_count' => (int) $usage->recipient_count + $newRecipientCount,
                    'updated_at' => now(),
                ]);
            }

            foreach ($createdLogs as $log) {
                if ($log->status === 'queued' && ($log->guardian_email !== null || $log->guardian_mobile !== null)) {
                    DeliverNotification::dispatch($log->id)->afterCommit();
                }
            }

            foreach ($createdLogs as $log) {
                $fresh = $log->fresh();
                $auditLogger->record($request, 'reminder.'.$fresh->status, $fresh, null, [
                    'installment_id' => $fresh->installment_id === null ? null : (string) $fresh->installment_id,
                    'channel' => $fresh->channel,
                    'status' => $fresh->status,
                ]);
            }

            return response()->json([
                'data' => array_map(fn (NotificationLog $log): array => $this->result($log), $rows),
                'summary' => [
                    'queued' => collect($rows)->where('status', 'queued')->count(),
                    'failed' => collect($rows)->where('status', 'failed')->count(),
                    'notSent' => collect($rows)->where('status', 'not_sent')->count(),
                ],
                'recipientsRemainingToday' => max(0, $limit - (int) $usage->recipient_count - $newRecipientCount),
            ], 202);
        });
    }

    public function retry(Request $request, NotificationLog $notificationLog, AuditLogger $auditLogger): JsonResponse
    {
        return DB::transaction(function () use ($request, $notificationLog, $auditLogger): JsonResponse {
            $notificationLog = NotificationLog::query()->lockForUpdate()->findOrFail($notificationLog->id);

            if ($notificationLog->kind === 'reminder') {
                abort_unless(in_array($notificationLog->channel, ReminderDeliveryPolicy::availableChannels(), true), 503, 'This reminder channel is disabled or no outbound provider is configured.');

                if ($notificationLog->status !== 'failed' || $notificationLog->installment_id === null) {
                    throw ValidationException::withMessages(['notification' => 'Only failed reminder attempts can be retried.']);
                }
                $notificationLog->load('installment.billingAccount.student', 'guardian');
                $installment = $notificationLog->installment;
                $student = $installment?->billingAccount?->student;
                $today = CarbonImmutable::now('Asia/Manila')->toDateString();
                if ($installment === null || $student === null || (int) $installment->amount_cents <= (int) $installment->paid_cents
                    || ($installment->status !== 'due_soon' && $installment->due_date->toDateString() >= $today)) {
                    throw ValidationException::withMessages(['notification' => 'This installment is no longer eligible for a reminder.']);
                }
                if ($notificationLog->channel === 'sms' && ($notificationLog->guardian === null
                    || ! $notificationLog->guardian->sms_reminder_opted_in
                    || $notificationLog->guardian->mobile !== $notificationLog->guardian_mobile)) {
                    throw ValidationException::withMessages(['notification' => 'SMS cannot be retried because the guardian has not opted in for this mobile number.']);
                }

                $businessDate = CarbonImmutable::now('Asia/Manila')->startOfDay();
                $usage = $this->lockDailyUsage($businessDate);
                $limit = ReminderDeliveryPolicy::dailyRecipientLimit();
                if ((int) $usage->recipient_count >= $limit) {
                    abort(429, 'The daily reminder limit has been reached. Try again tomorrow.');
                }
                DB::table('reminder_daily_usage')->where('id', $usage->id)->update([
                    'recipient_count' => (int) $usage->recipient_count + 1,
                    'updated_at' => now(),
                ]);

                $action = 'reminder.retried';
            } elseif ($notificationLog->kind === 'payment_confirmation' && $notificationLog->channel === 'email'
                && $notificationLog->status === 'failed' && $notificationLog->payment_id !== null) {
                $action = 'notification.retried';
            } else {
                throw ValidationException::withMessages(['notification' => 'Only failed email confirmation or reminder attempts can be retried.']);
            }

            $notificationLog->forceFill(['status' => 'queued', 'failure_reason' => null])->save();
            DeliverNotification::dispatch($notificationLog->id)->afterCommit();
            $auditLogger->record($request, $action, $notificationLog, null, [
                'channel' => $notificationLog->channel,
                'status' => $notificationLog->fresh()->status,
            ]);

            return response()->json(['data' => $this->result($notificationLog->fresh())], 202);
        });
    }

    public function twilioStatus(Request $request, NotificationLog $notificationLog): JsonResponse
    {
        $token = (string) config('services.twilio.auth_token');
        $provided = (string) $request->header('X-Twilio-Signature', '');
        $signed = $request->fullUrl();
        $parameters = $request->all();
        ksort($parameters);
        foreach ($parameters as $key => $value) {
            $signed .= $key.(is_array($value) ? implode('', $value) : (string) $value);
        }
        $expected = base64_encode(hash_hmac('sha1', $signed, $token, true));
        if ($token === '' || $provided === '' || ! hash_equals($expected, $provided)) {
            abort(403);
        }
        if ($notificationLog->channel !== 'sms' || $notificationLog->kind !== 'reminder') {
            abort(404);
        }

        $status = (string) $request->input('MessageStatus', '');
        $sid = (string) $request->input('MessageSid', '');
        if ((string) $request->input('AccountSid', '') !== (string) config('services.twilio.account_sid')) {
            abort(403);
        }
        if ($notificationLog->provider_message_sid !== null && ! hash_equals($notificationLog->provider_message_sid, $sid)) {
            abort(403);
        }
        $notificationLog->forceFill([
            'provider_message_sid' => $sid !== '' ? $sid : $notificationLog->provider_message_sid,
            'status' => $status === 'delivered' ? 'sent' : (in_array($status, ['failed', 'undelivered'], true) ? 'failed' : 'queued'),
            'failure_reason' => in_array($status, ['failed', 'undelivered'], true) ? 'Twilio reported message delivery failure.' : null,
            'sent_at' => $status === 'delivered' ? now() : $notificationLog->sent_at,
        ])->save();

        return response()->json(['ok' => true]);
    }

    private function createLog(Installment $installment, ?int $guardianId, ?string $recipient, string $channel, string $key, string $status, ?string $reason): NotificationLog
    {
        $deliveryKey = hash('sha256', $key.':'.$installment->id.':'.$channel);
        $log = NotificationLog::query()->firstOrCreate(['delivery_key' => $deliveryKey], [
            'student_id' => $installment->billingAccount?->student_id,
            'guardian_id' => $guardianId,
            'installment_id' => $installment->id,
            'guardian_email' => $channel === 'email' ? $recipient : null,
            'guardian_mobile' => $channel === 'sms' ? $recipient : null,
            'channel' => $channel,
            'load_fee_cents' => $channel === 'sms' && config('services.sms.load_fee_cents') !== null && config('services.sms.load_fee_cents') !== '' ? (int) config('services.sms.load_fee_cents') : null,
            'kind' => 'reminder',
            'status' => $status,
            'failure_reason' => $reason,
        ]);

        return $log;
    }

    private function lockDailyUsage(CarbonImmutable $businessDate): object
    {
        $date = $businessDate->toDateString();
        $inserted = DB::table('reminder_daily_usage')->insertOrIgnore([
            'business_date' => $date,
            'recipient_count' => 0,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        if ($inserted > 0) {
            $existingCount = NotificationLog::query()
                ->where('kind', 'reminder')
                ->where(function ($query): void {
                    $query->whereNotNull('guardian_email')->orWhereNotNull('guardian_mobile');
                })
                ->where('created_at', '>=', $businessDate->utc())
                ->where('created_at', '<', $businessDate->addDay()->utc())
                ->count();
            DB::table('reminder_daily_usage')->where('business_date', $date)->update([
                'recipient_count' => $existingCount,
                'updated_at' => now(),
            ]);
        }

        return DB::table('reminder_daily_usage')->where('business_date', $date)->lockForUpdate()->first();
    }

    /** @return array<string, mixed> */
    private function result(NotificationLog $log): array
    {
        return [
            'id' => (string) $log->id,
            'installmentId' => (string) $log->installment_id,
            'channel' => $log->channel,
            'recipient' => $log->guardian_email ?? $log->guardian_mobile,
            'status' => $log->status,
            'failureReason' => $log->failure_reason,
        ];
    }
}
