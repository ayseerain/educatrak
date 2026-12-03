import { getFollowUpItems, sendReminders, type FollowUpFilters } from "@/api/followUpApi";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { DropdownSelect } from "@/components/ui/DropdownSelect";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { LoadingState } from "@/components/ui/LoadingState";
import { PaginationControls } from "@/components/ui/PaginationControls";
import { SelectAllCheckbox } from "@/components/ui/SelectAllCheckbox";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { TableFilters, useTableFilters } from "@/components/ui/TableFilters";
import { centavos, format } from "@/lib/money";
import { cn } from "@/lib/cn";
import { formatDate, formatDateTime } from "@/lib/dates";
import type { AuthenticatedUser } from "@/lib/types";
import { en } from "@/i18n/en";
import { can } from "@/lib/permissions";
import * as Dialog from "@radix-ui/react-dialog";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  channelsFromValue,
  channelsValue,
  hasSelectedReminderContact,
  isRowControlClick,
  REMINDER_CHANNEL_OPTIONS,
  selectedReminderContacts,
} from "./reminderChannels";

const followUpFilterDefaults = { search: "", grade: "", section: "", status: "", sort: "days_overdue", direction: "asc" };

export function LiveFollowupPage({ user, workspaceSwitch }: { user: AuthenticatedUser; workspaceSwitch?: ReactNode }) {
  const canManageReminders = can(user, "followup.send");
  const queryClient = useQueryClient();
  const tableFilters = useTableFilters(followUpFilterDefaults);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [channels, setChannels] = useState<Array<"email" | "sms">>(["email", "sms"]);
  const [selectionNotice, setSelectionNotice] = useState("");
  const [deliveryNotice, setDeliveryNotice] = useState("");
  const [reviewOpen, setReviewOpen] = useState(false);
  const batchKey = useRef<string | null>(null);
  const applied = tableFilters.applied;
  const filters: FollowUpFilters = {
    search: applied.search.trim() || undefined,
    grade: applied.grade.trim() || undefined,
    section: applied.section.trim() || undefined,
    status: (applied.status || undefined) as FollowUpFilters["status"],
    sort: applied.sort as FollowUpFilters["sort"],
    direction: applied.direction as FollowUpFilters["direction"],
  };
  const followUp = useQuery({
    queryKey: ["follow-up", filters, tableFilters.page, tableFilters.perPage],
    queryFn: () => getFollowUpItems({ ...filters, page: tableFilters.page, perPage: tableFilters.perPage }),
  });
  const sendMutation = useMutation({
    mutationFn: sendReminders,
    onSuccess: async (result) => {
      setDeliveryNotice(`${result.summary.queued} queued, ${result.summary.failed} failed, ${result.summary.notSent} not sent. Queued messages are awaiting provider delivery confirmation.`);
      setSelectedIds([]);
      batchKey.current = null;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["notification-log"] }),
        queryClient.invalidateQueries({ queryKey: ["follow-up"] }),
      ]);
    },
    onError: (error: Error) => setDeliveryNotice(error.message),
  });

  const pageItems = followUp.data?.data ?? [];
  const availableChannels = followUp.data?.availableReminderChannels ?? [];
  const availableChannelsKey = availableChannels.join(",");
  const canSendReminders = canManageReminders && availableChannels.length > 0;
  useEffect(() => {
    if (!availableChannels.length) return;
    setChannels((current) => {
      const selected = current.filter((channel) => availableChannels.includes(channel));
      return selected.length ? selected : availableChannels.includes("email") ? ["email"] : availableChannels;
    });
  }, [availableChannelsKey]);

  const visibleItems = canSendReminders
    ? pageItems.filter((item) => item.guardians.some((guardian) => hasSelectedReminderContact(channels, guardian)))
    : pageItems;
  const eligibleIds = visibleItems.map((item) => item.id);
  const selectedEligibleIds = selectedIds.filter((id) => eligibleIds.includes(id));
  const selectedItems = visibleItems.filter((item) => selectedEligibleIds.includes(item.id));
  const selectedRecipients = selectedItems.flatMap((item) => item.guardians.flatMap((guardian) =>
    selectedReminderContacts(channels, guardian).map((recipient) => ({
      key: `${item.id}:${guardian.name}:${recipient}`,
      studentName: item.studentName,
      installment: item.installment,
      recipient,
      dueDate: item.dueDate,
    })),
  ));
  const excludedRecipients: { key: string; studentName: string; guardianName?: string; reason: string }[] = selectedItems.flatMap((item) => {
    if (!item.guardians.length) return [{ key: item.id, studentName: item.studentName, reason: "No guardian contact is recorded." }];
    return item.guardians.flatMap((guardian, index) => {
      const reasons = channels.flatMap((channel) => {
        if (channel === "email" && !guardian.email) return ["No email recorded"];
        if (channel === "email" && guardian.email && guardian.emailStatus && !["verified", "ok"].includes(guardian.emailStatus)) return ["Email is not verified"];
        if (channel === "sms" && !guardian.mobile) return ["No mobile recorded"];
        if (channel === "sms" && guardian.mobile && !guardian.smsReminderOptedIn) return ["SMS opt-in not recorded"];
        return [];
      });
      return reasons.length ? [{ key: `${item.id}:${index}`, studentName: item.studentName, guardianName: guardian.name, reason: [...new Set(reasons)].join(" · ") }] : [];
    });
  });
  const remainingToday = followUp.data?.recipientsRemainingToday ?? 0;
  const dailyLimit = followUp.data?.dailyRecipientLimit ?? 50;
  const exceedsDailyLimit = selectedRecipients.length > remainingToday;

  function clearSelection(reason: string) {
    if (selectedIds.length) setSelectionNotice(`Selection cleared because ${reason} changed.`);
    setSelectedIds([]);
  }

  function applyFilters() {
    clearSelection("filters");
    tableFilters.apply();
  }

  function reminderMessage(dueDate: string): string {
    const date = new Date(`${dueDate}T00:00:00Z`).toLocaleDateString("en-US", {
      month: "long", day: "numeric", year: "numeric", timeZone: "UTC",
    });
    return `Mendez Christian Academy: A school billing installment is due on ${date}. Please contact the school office for details.`;
  }

  const selectionAndDeliveryControls = canSendReminders ? (
    <div className="border-b border-border bg-surface/40 p-3">
      <div className="flex flex-wrap items-center gap-3">
        {followUp.data && <SelectAllCheckbox
          label="Select all eligible"
          ariaLabel="Select all eligible on current page"
          checked={eligibleIds.length > 0 && eligibleIds.every((id) => selectedIds.includes(id))}
          indeterminate={selectedEligibleIds.length > 0 && !eligibleIds.every((id) => selectedIds.includes(id))}
          disabled={!eligibleIds.length || sendMutation.isPending}
          onChange={(checked) => { setSelectionNotice(""); setSelectedIds(checked ? [...eligibleIds] : []); }}
        />}
        <span className="ml-auto flex items-center gap-2 text-sm font-medium text-text-secondary">Send by
          <DropdownSelect
            aria-label="Send reminders by"
            value={channelsValue(channels)}
            options={REMINDER_CHANNEL_OPTIONS.filter((option) => option.value.split(",").every((channel) => availableChannels.includes(channel as "email" | "sms")))}
            onChange={(value) => { clearSelection("delivery method"); setChannels(channelsFromValue(value)); }}
            className="min-w-40"
          />
        </span>
        <Button type="button" disabled={!selectedEligibleIds.length || !channels.length || exceedsDailyLimit || sendMutation.isPending} onClick={() => { setDeliveryNotice(""); setReviewOpen(true); }}>
          Review reminders ({selectedRecipients.length})
        </Button>
      </div>
      {followUp.data && <p aria-live="polite" className="mt-2 text-sm text-text-secondary">{selectedEligibleIds.length} installments selected · {selectedRecipients.length} recipient messages · {remainingToday} of {dailyLimit} remaining today.</p>}
      {selectionNotice && <p role="status" className="mt-2 text-sm text-text-secondary">{selectionNotice}</p>}
      {deliveryNotice && <p role={sendMutation.isError ? "alert" : "status"} className="mt-2 text-sm text-text-secondary">{deliveryNotice}</p>}
    </div>
  ) : null;

  return <>
    <div className="page-header-card mb-5 flex flex-wrap items-start justify-between gap-3">
      <div><h1 className="text-2xl font-bold tracking-tight text-text-primary">{en.followup.title}</h1><p className="mt-1 text-sm text-text-secondary">{en.followup.description}</p></div>
    </div>
    {workspaceSwitch}
    {canManageReminders && followUp.data && !canSendReminders && <p role="status" className="mb-3 text-sm text-text-secondary">{followUp.data.reminderUnavailableReason ?? "Reminder delivery is unavailable."}</p>}
    <Card className="p-0">
      <div className="border-b border-border px-5 py-3">
        <TableFilters embedded scope="Follow-up" defaults={followUpFilterDefaults} draft={tableFilters.draft} applied={tableFilters.applied}
          search={{ key: "search", label: en.followup.searchLabel, placeholder: en.followup.searchPlaceholder }}
          fields={[
            { key: "grade", label: en.followup.grade },
            { key: "section", label: en.followup.section },
            { key: "status", label: en.followup.status, type: "select", options: [{ value: "", label: en.followup.dueSoonAndOverdue }, { value: "due_soon", label: en.followup.dueSoon }, { value: "overdue", label: en.followup.overdue }] },
            { key: "sort", label: en.followup.sortBy, type: "select", options: [{ value: "days_overdue", label: en.followup.overdueSort }, { value: "amount_due", label: en.followup.amountSort }, { value: "due_date", label: en.followup.dueDateSort }] },
            { key: "direction", label: en.followup.direction, type: "select", options: [{ value: "asc", label: en.followup.ascending }, { value: "desc", label: en.followup.descending }] },
          ]}
          onChange={tableFilters.update}
          onSearch={(key, value) => { clearSelection("filters"); tableFilters.search(key, value); }}
          onApply={applyFilters}
          onClear={() => { clearSelection("filters"); tableFilters.clear(); }}
          onRemove={(key) => { clearSelection("filters"); tableFilters.remove(key); }}
        />
      </div>
      {followUp.isPending && <LoadingState message={en.followup.loading} layout="table" bare columns={7} />}
      {followUp.isError && <ErrorState message={followUp.error.message} onRetry={() => void followUp.refetch()} />}
      {followUp.data && (visibleItems.length === 0
        ? <div className="overflow-x-auto">{selectionAndDeliveryControls}<div className="p-4"><EmptyState message={pageItems.length ? "No students have the selected contact method." : en.followup.noMatches} /></div></div>
        : <div>
          {selectionAndDeliveryControls}
          <div className="overflow-x-auto"><table className="w-full min-w-[1150px] table-fixed border-collapse text-left text-sm">
            <caption className="sr-only">Installment follow-up and guardian contact list</caption>
            <colgroup>{canSendReminders && <col className="w-[4%]" />}<col className="w-[14%]" /><col className="w-[8%]" /><col className="w-[12%]" /><col className="w-[9%]" /><col className="w-[7%]" /><col className="w-[10%]" /><col className="w-[17%]" /><col className="w-[11%]" /><col className="w-[8%]" /></colgroup>
            <thead><tr className="border-b border-border text-xs font-semibold text-text-secondary">
              {canSendReminders && <th scope="col" className="px-3 py-2 text-center">Select</th>}
              {[en.followup.student, en.followup.gradeAndSection, en.followup.installment, en.followup.dueDate, en.followup.daysOverdue, en.followup.amountDue, en.followup.guardianContact, en.followup.lastReminder, en.table.status].map((heading) => <th key={heading} scope="col" className={`px-3 py-3 ${heading === en.followup.daysOverdue || heading === en.followup.amountDue ? "text-right" : heading === en.table.status ? "text-center" : "text-left"}`}>{heading}</th>)}
            </tr></thead>
            <tbody>{visibleItems.map((item) => <tr key={item.id} className={cn("border-b align-top last:border-0", canSendReminders && "cursor-pointer hover:bg-surface/70", selectedIds.includes(item.id) && "bg-brand-green-light/15")} onClick={canSendReminders && !sendMutation.isPending ? (event) => { if (isRowControlClick(event.target)) return; setSelectionNotice(""); setSelectedIds((current) => current.includes(item.id) ? current.filter((id) => id !== item.id) : [...current, item.id]); } : undefined}>
              {canSendReminders && <td className="px-3 py-2 text-center"><input type="checkbox" aria-label={`Select ${item.studentName} ${item.installment}`} checked={selectedIds.includes(item.id)} disabled={sendMutation.isPending} onChange={(event) => { setSelectionNotice(""); setSelectedIds((current) => event.target.checked ? [...current, item.id] : current.filter((id) => id !== item.id)); }} /></td>}
              <td className="break-words px-3 py-2"><span className="block font-medium">{item.studentName}</span><span className="break-all tabular-nums text-xs text-text-secondary">{item.lrn ?? "—"}</span></td>
              <td className="break-words px-3 py-2">{[item.grade, item.section].filter(Boolean).join(" / ") || en.followup.unassigned}</td>
              <td className="break-words px-3 py-2">{item.installment}<span className="mt-1 block text-xs text-text-secondary">{item.schoolYear ?? en.followup.schoolYearUnavailable}</span></td>
              <td className="whitespace-nowrap px-3 py-2">{formatDate(item.dueDate)}</td>
              <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{item.daysOverdue}</td>
              <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{format(centavos(item.amountDueCents))}</td>
              <td className="break-words px-3 py-2">{item.guardians.length ? item.guardians.map((guardian, index) => { const contacts = selectedReminderContacts(channels, guardian); return contacts.length ? <div key={`${guardian.name}-${index}`} className="mb-1 last:mb-0">{guardian.name}<span className="block break-all text-xs text-text-secondary">{contacts.join(" · ")}</span></div> : null; }) : en.followup.noGuardian}</td>
              <td className="whitespace-nowrap px-3 py-2">{item.lastReminderAt ? formatDateTime(item.lastReminderAt) : en.followup.notRecorded}</td>
              <td className="px-3 py-2 text-center"><StatusBadge status={item.status.replace(/_/g, " ")} /></td>
            </tr>)}</tbody>
          </table></div>
          <PaginationControls currentPage={followUp.data.currentPage} lastPage={followUp.data.lastPage} perPage={followUp.data.perPage} total={followUp.data.total} label="installments" busy={followUp.isFetching} onPageChange={(next) => { clearSelection("page"); tableFilters.setPage(next); }} onPerPageChange={(size) => { clearSelection("page size"); tableFilters.changePerPage(size); }} />
        </div>)}
    </Card>
    {canManageReminders && <p className="mt-3 text-xs text-text-secondary">A staff member reviews and confirms each batch. SMS is sent only when the guardian has opted in. The daily limit is {dailyLimit} recipient messages.</p>}
    <Dialog.Root open={reviewOpen} onOpenChange={(open) => { if (!sendMutation.isPending) setReviewOpen(open); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-text-primary/40" />
        <Dialog.Content aria-describedby="reminder-review-description" className="fixed left-1/2 top-1/2 z-50 max-h-[90vh] w-[min(42rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-md bg-white p-6 shadow-raised">
          <Dialog.Title className="text-lg font-semibold text-text-primary">Review reminder batch</Dialog.Title>
          <Dialog.Description id="reminder-review-description" className="mt-2 text-sm text-text-secondary">Confirm {selectedRecipients.length} recipient messages for {selectedEligibleIds.length} installments. Queued delivery is recorded separately from confirmed delivery.</Dialog.Description>
          <p className="mt-3 text-sm font-medium text-text-primary">Daily limit: {remainingToday} recipient messages remain today ({dailyLimit} maximum).</p>
          {exceedsDailyLimit && <p role="alert" className="mt-2 text-sm text-status-error">This batch exceeds the remaining daily limit. Reduce the selection before sending.</p>}
          <ul className="mt-4 max-h-48 divide-y divide-border overflow-y-auto border-y border-border">
            {selectedRecipients.map((recipient) => <li key={recipient.key} className="py-2 text-sm"><span className="font-medium text-text-primary">{recipient.studentName}</span><span className="text-text-secondary"> · {recipient.installment} · due {formatDate(recipient.dueDate)}</span><span className="block break-all text-text-secondary">{recipient.recipient}</span></li>)}
          </ul>
          {excludedRecipients.length > 0 && <section className="mt-4" aria-labelledby="reminder-exclusions-title"><h2 id="reminder-exclusions-title" className="text-sm font-semibold text-text-primary">Not sent</h2><ul className="mt-2 max-h-28 space-y-1 overflow-y-auto text-sm text-text-secondary">{excludedRecipients.map((excluded) => <li key={excluded.key}>{excluded.studentName}{excluded.guardianName ? ` · ${excluded.guardianName}` : ""}: {excluded.reason}</li>)}</ul></section>}
          <div className="mt-4 space-y-3">{Array.from(new Set(selectedRecipients.map((recipient) => recipient.dueDate))).map((dueDate) => <div key={dueDate}><p className="text-sm font-medium text-text-primary">Message preview · due {formatDate(dueDate)}</p><p className="mt-1 rounded-md bg-surface p-3 text-sm leading-5 text-text-secondary">{reminderMessage(dueDate)}</p></div>)}</div>
          <div className="mt-5 flex justify-end gap-2"><Button type="button" variant="secondary" disabled={sendMutation.isPending} onClick={() => setReviewOpen(false)}>Cancel</Button><Button type="button" disabled={sendMutation.isPending || exceedsDailyLimit || !selectedRecipients.length} onClick={() => { batchKey.current ??= crypto.randomUUID(); sendMutation.mutate({ idempotencyKey: batchKey.current, installmentIds: selectedEligibleIds, channels }); setReviewOpen(false); }}>{sendMutation.isPending ? "Sending…" : `Confirm and queue ${selectedRecipients.length} reminders`}</Button></div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  </>;
}
