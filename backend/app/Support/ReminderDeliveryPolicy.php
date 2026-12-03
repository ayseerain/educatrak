<?php

namespace App\Support;

class ReminderDeliveryPolicy
{
    public static function unavailableReason(): ?string
    {
        if (! self::emailProviderConfigured() && ! self::smsProviderConfigured()) {
            return 'Configure an outbound email provider or Twilio on the server to send reminders.';
        }

        return null;
    }

    /** @return list<string> */
    public static function availableChannels(): array
    {
        $channels = [];
        if (self::emailProviderConfigured()) {
            $channels[] = 'email';
        }
        if (self::smsProviderConfigured()) {
            $channels[] = 'sms';
        }

        return $channels;
    }

    public static function emailProviderConfigured(): bool
    {
        $mailer = (string) config('mail.default');
        if ($mailer === 'failover') {
            return collect(config('mail.mailers.failover.mailers', []))
                ->contains(fn (string $fallback): bool => self::mailerConfigured($fallback));
        }

        return self::mailerConfigured($mailer);
    }

    private static function mailerConfigured(string $mailer): bool
    {
        if (in_array($mailer, ['log', 'array'], true)) {
            return false;
        }

        $transport = (string) config("mail.mailers.{$mailer}.transport", $mailer);
        $from = (string) config('mail.from.address', '');
        if ($from === '' || $from === 'hello@example.com') {
            return false;
        }

        return match ($transport) {
            'smtp' => trim((string) config("mail.mailers.{$mailer}.host", '')) !== '',
            'sendmail' => trim((string) config("mail.mailers.{$mailer}.path", '')) !== '',
            'ses', 'ses-v2' => trim((string) config('services.ses.key', '')) !== '' && trim((string) config('services.ses.secret', '')) !== '',
            'postmark' => trim((string) config('services.postmark.key', '')) !== '',
            'resend' => trim((string) config('services.resend.key', '')) !== '',
            default => false,
        };
    }

    public static function smsProviderConfigured(): bool
    {
        $accountSid = trim((string) config('services.twilio.account_sid', ''));
        $authToken = trim((string) config('services.twilio.auth_token', ''));
        $serviceSid = trim((string) config('services.twilio.messaging_service_sid', ''));
        $from = trim((string) config('services.twilio.from', ''));

        return $accountSid !== '' && $authToken !== '' && ($serviceSid !== '' || $from !== '');
    }

    public static function dailyRecipientLimit(): int
    {
        return max(1, (int) config('services.reminders.daily_recipient_limit', 50));
    }
}
