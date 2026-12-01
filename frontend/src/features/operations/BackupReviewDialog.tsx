import * as Dialog from "@radix-ui/react-dialog";
import type { BackupStatus } from "@/api/backupApi";
import { Button } from "@/components/ui/Button";

interface BackupReviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  status: BackupStatus;
  freeSpaceLabel: string;
  isRunning: boolean;
  errorMessage: string | null;
  onCloseAutoFocus: () => void;
  onConfirm: () => void;
}

export function BackupReviewDialog({ open, onOpenChange, status, freeSpaceLabel, isRunning, errorMessage, onCloseAutoFocus, onConfirm }: BackupReviewDialogProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-text-primary/40" />
        <Dialog.Content onCloseAutoFocus={(event) => { event.preventDefault(); onCloseAutoFocus(); }} className="fixed left-1/2 top-1/2 z-50 max-h-[90vh] w-[min(32rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-md bg-white p-6 shadow-raised">
          <Dialog.Title className="text-lg font-semibold text-text-primary">Review manual backup</Dialog.Title>
          <Dialog.Description className="mt-2 text-sm text-text-secondary">
            Check the server settings before requesting a database backup. The result will appear in Recent backups.
          </Dialog.Description>
          <dl className="mt-5 divide-y divide-border text-sm">
            <div className="grid gap-1 py-2 sm:grid-cols-[10rem_1fr]"><dt className="font-medium text-text-secondary">Destination</dt><dd className="break-all text-text-primary">{status.destinationPath ?? (status.manualBackupAvailable ? "Configured on server" : "Not configured")}</dd></div>
            <div className="grid gap-1 py-2 sm:grid-cols-[10rem_1fr]"><dt className="font-medium text-text-secondary">Manual backup</dt><dd className="text-text-primary">{status.manualBackupAvailable ? "Ready to request" : "Unavailable"}</dd></div>
            <div className="grid gap-1 py-2 sm:grid-cols-[10rem_1fr]"><dt className="font-medium text-text-secondary">Free space</dt><dd className="text-text-primary">{freeSpaceLabel}</dd></div>
            <div className="grid gap-1 py-2 sm:grid-cols-[10rem_1fr]"><dt className="font-medium text-text-secondary">Daily schedule</dt><dd className="text-text-primary">{status.dailyAt} ({status.timezone})</dd></div>
            <div className="grid gap-1 py-2 sm:grid-cols-[10rem_1fr]"><dt className="font-medium text-text-secondary">Automatic deletion</dt><dd className="text-text-primary">{status.rotationEnabled ? "On" : "Off; older backups are kept"}</dd></div>
          </dl>
          {!status.manualBackupAvailable && <p role="status" className="mt-4 text-sm text-text-secondary">{status.unavailableReason ?? "The backup executor is not configured."} Ask the system operator to resolve this before running a backup.</p>}
          {status.manualBackupAvailable && <p className="mt-4 text-sm text-text-secondary">These settings allow a request; check the result and checksum in Recent backups afterward.</p>}
          {errorMessage && <p role="alert" className="mt-4 text-sm text-status-error">{errorMessage}</p>}
          <div className="mt-5 flex justify-end gap-2">
            <Dialog.Close asChild><Button type="button" variant="neutral">{isRunning || !status.manualBackupAvailable ? "Close" : "Cancel"}</Button></Dialog.Close>
            {status.manualBackupAvailable && <Button type="button" disabled={isRunning} onClick={onConfirm}>{isRunning ? "Running backup…" : "Start manual backup"}</Button>}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
