import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/ErrorState";
import { LoadingState } from "@/components/ui/LoadingState";
import { PageHeader } from "@/components/layout/PageHeader";
import { getBackupSettings, saveBackupSettings, type BackupSettings } from "@/api/backupApi";

export function BackupSettingsPage() {
  const client=useQueryClient();
  const query=useQuery({queryKey:["backup-settings"],queryFn:getBackupSettings});
  const [draft,setDraft]=useState<BackupSettings>({time:"16:00",signOutBackup:true});
  useEffect(()=>{if(query.data)setDraft(query.data);},[query.data]);
  const save=useMutation({mutationFn:()=>saveBackupSettings(draft),onSuccess:(data)=>{setDraft(data);void client.invalidateQueries({queryKey:["backup-settings"]});void client.invalidateQueries({queryKey:["backups"]});void client.invalidateQueries({queryKey:["dashboard"]});}});
  return <>
    <div className="mx-auto w-full max-w-3xl">
    <PageHeader title="Backup settings" description="Configure the daily local backup schedule and sign-out behavior." backTo="/admin/backup" backLabel="Back to backups" />
    {query.isPending&&<LoadingState message="Loading backup settings…" layout="form"/>}
    {query.isError&&<ErrorState message={query.error.message} onRetry={()=>void query.refetch()}/>}
    {query.data&&<Card className="p-0">
      <CardHeader title="Automatic backup" description="Changes are saved to EducatraK and applied by the next scheduler check."/>
      <form className="space-y-5 px-5 pb-5" onSubmit={(event)=>{event.preventDefault();save.mutate();}}>
        <div>
          <label htmlFor="backup-time" className="block text-sm font-medium text-text-primary">Daily backup time</label>
          <input id="backup-time" type="time" required value={draft.time} onChange={(event)=>setDraft((v)=>({...v,time:event.target.value}))} className="mt-1 h-11 w-full max-w-xs rounded-md border border-border bg-white px-3 text-sm text-text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-green-dark" aria-describedby="backup-time-help" />
          <p id="backup-time-help" className="mt-1 text-sm text-text-secondary">Asia/Manila. The scheduler checks every minute and catches up after downtime.</p>
        </div>
        <label className="flex cursor-pointer items-start gap-3 text-sm text-text-primary">
          <input type="checkbox" checked={draft.signOutBackup} onChange={(event)=>setDraft((v)=>({...v,signOutBackup:event.target.checked}))} className="mt-0.5 h-4 w-4 accent-brand-green-dark focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-green-dark" />
          <span><span className="font-medium">Back up automatically when a user signs out</span><span className="mt-0.5 block text-text-secondary">This is a system action for all six roles. It does not grant backup management access and should not keep the user waiting.</span></span>
        </label>
        {save.isError&&<p role="alert" className="rounded-md border border-status-error/40 bg-status-error/5 p-3 text-sm text-status-error">{save.error.message}</p>}
        {save.isSuccess&&<p role="status" className="text-sm text-text-primary">Backup settings saved.</p>}
        <div className="flex justify-end"><Button type="submit" disabled={save.isPending||!query.data||(draft.time===query.data.time&&draft.signOutBackup===query.data.signOutBackup)}>{save.isPending?"Saving…":"Save settings"}</Button></div>
      </form>
    </Card>}
    </div>
  </>;
}
