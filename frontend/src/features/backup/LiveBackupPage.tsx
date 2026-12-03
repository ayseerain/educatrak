import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as Dialog from "@radix-ui/react-dialog";
import { ArrowUp, Check, ChevronRight, Folder, HardDrive, RefreshCw } from "lucide-react";
import { addBackupLocation, browseBackupFolders, getLiveBackupOverview, runManualBackup, setBackupLocationEnabled, verifyBackup, type FolderListing } from "@/api/backupApi";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { LoadingState } from "@/components/ui/LoadingState";
import { PageHeader } from "@/components/layout/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { DataTable, TABLE_BODY_CELL_CLASS, TABLE_HEADER_CELL_CLASS } from "@/components/ui/Table";
import { formatDateTime } from "@/lib/dates";

const keys = { overview: ["backups"] as const };

export function LiveBackupPage({ canManage }: { canManage: boolean }) {
  const client = useQueryClient();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [confirmRun, setConfirmRun] = useState(false);
  const [confirmVerify, setConfirmVerify] = useState(false);
  const [label, setLabel] = useState("");
  const [selectedPath, setSelectedPath] = useState("");
  const overview = useQuery({ queryKey: keys.overview, queryFn: () => getLiveBackupOverview(), refetchInterval: 60_000 });
  const refresh = () => client.invalidateQueries({ queryKey: keys.overview });
  const run = useMutation({ mutationFn: runManualBackup, onSuccess: () => setConfirmRun(false), onSettled: refresh });
  const verify = useMutation({ mutationFn: () => verifyBackup(overview.data!.latest!.id), onSuccess: () => setConfirmVerify(false), onSettled: refresh });
  const toggle = useMutation({ mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) => setBackupLocationEnabled(id, enabled), onSettled: refresh });
  const add = useMutation({ mutationFn: () => addBackupLocation({ label: label.trim(), path: selectedPath }), onSuccess: () => { setPickerOpen(false); setLabel(""); setSelectedPath(""); }, onSettled: refresh });
  const busy = run.isPending || verify.isPending || toggle.isPending || add.isPending;

  if (overview.isPending) return <><PageHeader title="Backups" description="Review backup status, destinations, and recovery checks." /><LoadingState message="Loading backup status…" layout="dashboard" /></>;
  if (overview.isError || !overview.data) return <><PageHeader title="Backups" description="Review backup status, destinations, and recovery checks." /><ErrorState message={overview.error instanceof Error ? overview.error.message : "Backup information is unavailable."} onRetry={() => void overview.refetch()} /></>;

  const data = overview.data;
  const history = data.records.map((record) => ({
    id: record.id,
    when: record.completedAt ? formatDateTime(record.completedAt) : "In progress",
    trigger: record.trigger === "manual" ? "Manual" : record.trigger === "signout" ? "Sign-out" : record.trigger === "scheduled" ? "Automatic" : "Not recorded",
    result: record.result,
    size: record.sizeBytes === null ? "—" : sizeLabel(record.sizeBytes),
    verified: record.verifiedAt ? `${formatDateTime(record.verifiedAt)}${record.verifiedBy ? ` · ${record.verifiedBy}` : ""}` : record.result === "succeeded" ? "Not verified" : "—",
    destinations: record.destinations?.map((d) => `${d.label}: ${d.result}${d.error ? ` (${d.error})` : ""}`).join("; ") || record.error || "—",
  }));

  return <>
    <PageHeader title="Backups" description="Review recent database backups, local destinations, and recovery checks."
      action={<>{canManage && data.needsVerification && data.latest?.result === "succeeded" && <Button variant="secondary" disabled={busy} onClick={()=>{verify.reset();setConfirmVerify(true);}}>Verify latest backup</Button>}<Button variant="secondary" disabled={busy} onClick={() => void overview.refetch()}><RefreshCw aria-hidden="true" className="h-4 w-4" />Refresh</Button>{canManage && <Button disabled={busy || !data.manualBackupAvailable} onClick={() => { run.reset(); setConfirmRun(true); }}>Back up now</Button>}</>} />
    {run.isError && <p role="alert" className="mb-4 rounded-md border border-status-error/40 bg-status-error/5 p-3 text-sm text-status-error">{run.error.message}</p>}
    {run.isSuccess && <p role="status" className="mb-4 rounded-md border border-brand-green-light bg-status-success/5 p-3 text-sm text-text-primary">Backup run finished. Review its result and each destination below.</p>}
    {(data.stale || !data.schedule.schedulerRunning || data.schedule.missed || data.locations.some((l) => l.lagging)) && <Card className="mb-5" aria-live="polite">
      <h2 className="text-base font-semibold text-text-primary">Backup attention</h2>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-text-primary">
        {data.stale && <li>No successful backup was completed in the last 48 hours.</li>}
        {!data.schedule.schedulerRunning && <li>The scheduler heartbeat is missing or outdated. Automatic backups may not be running.</li>}
        {data.schedule.missed && <li>A scheduled backup is overdue and awaiting a scheduler check.</li>}
        {data.locations.filter((l) => l.lagging).map((location) => <li key={location.id}>{location.label} has no successful backup within 48 hours. Check that its drive is connected.</li>)}
      </ul>
    </Card>}
    <div className="mb-5 grid gap-4 md:grid-cols-2">
      <Card className="p-0">
        <CardHeader title="Latest backup" description="Status is based on the most recent recorded run." />
        {data.latest ? <dl className="grid gap-3 px-5 pb-5 text-sm sm:grid-cols-2">
          <Info label="Result"><StatusBadge status={data.latest.result} /></Info>
          <Info label="Completed">{data.latest.completedAt ? formatDateTime(data.latest.completedAt) : "In progress"}</Info>
          <Info label="Archive size">{data.latest.sizeBytes === null ? "—" : sizeLabel(data.latest.sizeBytes)}</Info>
          <Info label="Verification">{data.latest.verifiedAt ? `${formatDateTime(data.latest.verifiedAt)}${data.latest.verifiedBy ? ` · ${data.latest.verifiedBy}` : ""}` : data.latest.result === "succeeded" ? "Not verified" : "Unavailable"}</Info>
          {data.latest.error && <Info label="Failure details">{data.latest.error}</Info>}
        </dl> : <div className="px-5 pb-5"><EmptyState message="No backup has been recorded yet." /></div>}
      </Card>
      <Card className="p-0">
        <CardHeader title="Automatic schedule" description="Daily schedule in Asia/Manila." />
        <dl className="space-y-3 px-5 pb-5 text-sm">
          <Info label="Next automatic backup">{data.schedule.missed ? "Overdue; will run when the scheduler resumes" : formatDateTime(data.schedule.nextAt)}</Info>
          <Info label="Scheduler">{data.schedule.schedulerRunning ? "Heartbeat received" : "Not running or heartbeat is outdated"}</Info>
          <Info label="Last scheduler check">{data.schedule.schedulerLastSeenAt ? formatDateTime(data.schedule.schedulerLastSeenAt) : "No heartbeat recorded"}</Info>
          <Info label="Retention">Every backup for 2 days; daily for 30 days; weekly for 12 weeks; monthly for 12 months.</Info>
          {canManage && <Info label="Configuration"><Link className="inline-flex min-h-11 items-center font-semibold text-brand-green-dark hover:text-brand-green" to="/settings/backup">Backup settings</Link></Info>}
        </dl>
      </Card>
    </div>
    <section className="mb-5" aria-labelledby="backup-locations-heading">
      <Card className="p-0">
        <CardHeader title="Backup locations" titleId="backup-locations-heading" description="Backups are stored on the EducatraK host computer." actions={canManage ? <Button variant="secondary" disabled={busy} onClick={() => setPickerOpen(true)}>Add location</Button> : undefined} />
        {data.locations.length === 0 ? <div className="px-5 pb-5"><EmptyState message="No backup locations configured. An Administrator can add a local folder." /></div> : <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left text-sm"><caption className="sr-only">Configured backup locations</caption><thead><tr className="border-b border-border">{["Location","Availability","Last successful backup","Status",...(canManage?["Action"]:[])].map((h)=><th key={h} scope="col" className={TABLE_HEADER_CELL_CLASS}>{h}</th>)}</tr></thead><tbody>
            {data.locations.map((location) => <tr key={location.id} className="border-b border-border last:border-0 hover:bg-surface"><td className={TABLE_BODY_CELL_CLASS}><span className="font-semibold">{location.label}</span>{canManage && location.path && <span className="block break-all text-xs text-text-secondary">{location.path}</span>}</td><td className={TABLE_BODY_CELL_CLASS}><StatusBadge status={location.availability} /></td><td className={TABLE_BODY_CELL_CLASS}>{location.lastSuccessAt ? formatDateTime(location.lastSuccessAt) : "No successful backup"}</td><td className={TABLE_BODY_CELL_CLASS}>{location.enabled ? location.lagging ? <StatusBadge status="stale" /> : <StatusBadge status="enabled" /> : <StatusBadge status="disabled" />}</td>{canManage && <td className={TABLE_BODY_CELL_CLASS}><Button size="sm" variant="secondary" disabled={busy || (location.enabled && data.locations.filter((l) => l.enabled).length <= 1)} onClick={() => toggle.mutate({ id: location.id, enabled: !location.enabled })}>{location.enabled ? "Disable" : "Enable"}</Button></td>}</tr>)}
          </tbody></table>
        </div>}
        {toggle.isError && <p role="alert" className="px-5 pb-4 text-sm text-status-error">{toggle.error.message}</p>}
      </Card>
    </section>
    <section aria-labelledby="backup-history-heading">
      <Card className="p-0">
        <CardHeader title="Backup history" titleId="backup-history-heading" description="Each run includes its result at every enabled destination." />
        {history.length === 0 ? <div className="px-5 pb-5"><EmptyState message="Backup history will appear here after the first run." /></div> : <DataTable caption="Backup run history" data={history} columns={[
          {accessorKey:"when",header:"Completed",cell:(ctx)=><span className="whitespace-nowrap">{ctx.getValue()}</span>},
          {accessorKey:"trigger",header:"Trigger"},
          {accessorKey:"result",header:"Result",cell:(ctx)=><StatusBadge status={ctx.getValue() as string}/>},
          {accessorKey:"size",header:"Size"},
          {accessorKey:"verified",header:"Verification"},
          {accessorKey:"destinations",header:"Destination results",cell:(ctx)=><span className="whitespace-normal">{ctx.getValue()}</span>},
        ]} />}
      </Card>
    </section>
    {canManage && <>
      <Dialog.Root open={confirmRun} onOpenChange={setConfirmRun}><Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-40 bg-text-primary/40"/><Dialog.Content className="fixed left-1/2 top-1/2 z-50 max-h-[90vh] w-[min(32rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-md bg-white p-6 shadow-raised"><Dialog.Title className="text-lg font-semibold text-text-primary">Run a database backup?</Dialog.Title><Dialog.Description className="mt-2 text-sm text-text-secondary">EducatraK will create a database archive and write it to each enabled location. The run may be marked successful when at least one location succeeds; each destination result will be listed in history.</Dialog.Description>{run.isError&&<p role="alert" className="mt-3 text-sm text-status-error">{run.error.message}</p>}<div className="mt-5 flex justify-end gap-2"><Button variant="secondary" disabled={run.isPending} onClick={()=>setConfirmRun(false)}>Cancel</Button><Button disabled={run.isPending} onClick={()=>run.mutate()}>{run.isPending?"Creating backup…":"Run backup"}</Button></div></Dialog.Content></Dialog.Portal></Dialog.Root>
      <Dialog.Root open={confirmVerify} onOpenChange={setConfirmVerify}><Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-40 bg-text-primary/40"/><Dialog.Content className="fixed left-1/2 top-1/2 z-50 max-h-[90vh] w-[min(32rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-md bg-white p-6 shadow-raised"><Dialog.Title className="text-lg font-semibold text-text-primary">Record manual verification</Dialog.Title><Dialog.Description className="mt-2 text-sm text-text-secondary">Confirm that you checked the backup files at the configured locations using the recovery checklist. This records your check; it does not prove a full database restore succeeded.</Dialog.Description><ol className="mt-4 list-decimal space-y-1 pl-5 text-sm text-text-primary"><li>Confirm the archive exists at each destination.</li><li>Check that its file size is nonzero and the manifest is present.</li><li>Compare the recorded checksum where your local procedure allows.</li></ol>{verify.isError&&<p role="alert" className="mt-3 text-sm text-status-error">{verify.error.message}</p>}<div className="mt-5 flex justify-end gap-2"><Button variant="secondary" disabled={verify.isPending} onClick={()=>setConfirmVerify(false)}>Cancel</Button><Button disabled={verify.isPending} onClick={()=>verify.mutate()}>Record verification</Button></div></Dialog.Content></Dialog.Portal></Dialog.Root>
      <LocationPicker open={pickerOpen} onOpenChange={setPickerOpen} label={label} setLabel={setLabel} selectedPath={selectedPath} setSelectedPath={setSelectedPath} onAdd={()=>add.mutate()} isAdding={add.isPending} error={add.error instanceof Error?add.error.message:null}/>
    </>}
    {add.isError && !pickerOpen && <p role="alert" className="mt-3 text-sm text-status-error">{add.error.message}</p>}
  </>;
}

function Info({label,children}:{label:string;children:ReactNode}){return <div><dt className="font-medium text-text-secondary">{label}</dt><dd className="mt-1 break-words text-text-primary">{children}</dd></div>}
function sizeLabel(bytes:number){if(bytes<1024)return `${bytes} B`;if(bytes<1024**2)return `${(bytes/1024).toFixed(1)} KB`;if(bytes<1024**3)return `${(bytes/1024**2).toFixed(1)} MB`;return `${(bytes/1024**3).toFixed(1)} GB`;}

function LocationPicker({open,onOpenChange,label,setLabel,selectedPath,setSelectedPath,onAdd,isAdding,error}:{open:boolean;onOpenChange:(open:boolean)=>void;label:string;setLabel:(v:string)=>void;selectedPath:string;setSelectedPath:(v:string)=>void;onAdd:()=>void;isAdding:boolean;error:string|null}){
  const [path,setPath]=useState<string|undefined>();
  const client = useQueryClient();
  const listing=useQuery({queryKey:["backup-folders",path??"drives"],queryFn:()=>browseBackupFolders(path),enabled:open,staleTime:0});
  const data=listing.data as FolderListing|undefined;
  const parent=path?parentPath(path):undefined;
  return <Dialog.Root open={open} onOpenChange={(v)=>{if(!v){setPath(undefined);client.removeQueries({queryKey:["backup-folders"]});}onOpenChange(v);}}><Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-40 bg-text-primary/40"/><Dialog.Content className="fixed left-1/2 top-1/2 z-50 flex max-h-[90vh] w-[min(40rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-md bg-white p-5 shadow-raised"><Dialog.Title className="text-lg font-semibold text-text-primary">Add a backup location</Dialog.Title><Dialog.Description className="mt-1 text-sm text-text-secondary">Choose a local folder on the computer running EducatraK.</Dialog.Description>
    <label className="mt-4 block text-sm font-medium text-text-primary">Location label<input className="mt-1 h-11 w-full rounded-md border border-border px-3 text-sm text-text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-green-dark" maxLength={80} value={label} onChange={(e)=>setLabel(e.target.value)} /></label>
    <div className="mt-4 flex min-h-10 items-center gap-2"><Folder aria-hidden="true" className="h-4 w-4 shrink-0 text-brand-green-dark"/><p className="min-w-0 break-all text-sm text-text-primary">{data?.current??"Select a drive"}</p>{parent&&<Button size="sm" variant="secondary" className="ml-auto shrink-0" onClick={()=>setPath(parent)}><ArrowUp aria-hidden="true" className="h-4 w-4"/>Up</Button>}</div>
    <div className="mt-2 min-h-32 flex-1 overflow-y-auto rounded-md border border-border" aria-label="Available folders">
      {listing.isPending&&<LoadingState message="Reading host folders…" layout="list" rows={3}/>}{listing.isError&&<ErrorState message={listing.error.message} onRetry={()=>void listing.refetch()}/>}
      {data&&!path&&<ul>{data.drives.map((drive)=><li key={drive.root}><button type="button" className="flex min-h-11 w-full cursor-pointer items-center gap-2 px-3 text-left text-sm text-text-primary hover:bg-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-green-dark" onClick={()=>setPath(drive.root)}><HardDrive aria-hidden="true" className="h-4 w-4 text-brand-green-dark"/>{drive.root}<span className="ml-auto text-xs text-text-secondary">{drive.freeBytes===null?"":`${sizeLabel(drive.freeBytes)} free`}</span><ChevronRight aria-hidden="true" className="h-4 w-4"/></button></li>)}</ul>}
      {data&&path&&<><button type="button" onClick={()=>setSelectedPath(path)} className="flex min-h-11 w-full cursor-pointer items-center gap-2 border-b border-border px-3 text-left text-sm font-semibold text-brand-green-dark hover:bg-surface"><Check aria-hidden="true" className="h-4 w-4"/>Select this folder</button>{data.folders.length? <ul>{data.folders.map((folder)=><li key={folder}><button type="button" className="flex min-h-11 w-full cursor-pointer items-center gap-2 px-3 text-left text-sm text-text-primary hover:bg-surface" onClick={()=>setPath(joinPath(path,folder))}><Folder aria-hidden="true" className="h-4 w-4 text-text-secondary"/>{folder}<ChevronRight aria-hidden="true" className="ml-auto h-4 w-4"/></button></li>)}</ul>:<p className="px-3 py-4 text-sm text-text-secondary">No folders in this location.</p>}</>}
    </div>
    <label className="mt-3 block text-sm font-medium text-text-primary">Selected folder<input readOnly className="mt-1 h-11 w-full rounded-md border border-border bg-surface px-3 text-sm text-text-primary" value={selectedPath}/></label>
    {error&&<p role="alert" className="mt-2 text-sm text-status-error">{error}</p>}
    <div className="mt-4 flex justify-end gap-2"><Button variant="secondary" disabled={isAdding} onClick={()=>onOpenChange(false)}>Cancel</Button><Button disabled={isAdding||!label.trim()||!selectedPath} onClick={onAdd}>{isAdding?"Adding…":"Add location"}</Button></div>
  </Dialog.Content></Dialog.Portal></Dialog.Root>;
}

function joinPath(base:string,child:string){return `${base.replace(/[\\/]+$/,'')}\\${child}`;}
function parentPath(path:string){const normalized=path.replace(/[\\/]+$/,'');if(/^[A-Za-z]:$/.test(normalized))return undefined;const index=Math.max(normalized.lastIndexOf("\\"),normalized.lastIndexOf("/"));if(index===2&&/^[A-Za-z]:/.test(normalized))return `${normalized.slice(0,2)}\\`;if(index<=1)return undefined;return normalized.slice(0,index)||undefined;}
