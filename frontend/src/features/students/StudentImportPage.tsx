import * as Dialog from "@radix-ui/react-dialog";
import { useQueryClient } from "@tanstack/react-query";
import { Check, FileSpreadsheet, LockKeyhole, Upload, X } from "lucide-react";
import { useMemo, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { isLiveCashierApiEnabled } from "@/api/cashierApi";
import { applyStudentImport, previewStudentImport, type StudentImportPreview, type StudentImportResult } from "@/api/studentImportApi";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { DropdownSelect } from "@/components/ui/DropdownSelect";
import { EmptyState } from "@/components/ui/EmptyState";
import { PaginationControls } from "@/components/ui/PaginationControls";
import { SelectAllCheckbox } from "@/components/ui/SelectAllCheckbox";
import { cn } from "@/lib/cn";
import {
  mapStudentImportRows,
  readStudentImportFile,
  STUDENT_IMPORT_FIELDS,
  studentImportMappingErrors,
  suggestStudentImportMapping,
  type StudentImportField,
  type StudentImportMapping,
  type StudentImportSheet,
} from "@/features/students/studentImport";
import { CashierApiError } from "@/api/cashierApi";

const PAGE_SIZE_OPTIONS = [10, 25, 50] as const;

const acceptedExtensions = /\.(csv|xlsx)$/i;

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function StepHeading({ number, title, state, id }: { number: number; title: string; state?: string; id: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-green-light/30 text-sm font-semibold text-brand-green-dark">
        {number}
      </span>
      <h2 id={id} className="text-base font-semibold text-text-primary">{title}</h2>
      {state && <span aria-current={state === "Current step" ? "step" : undefined} className="ml-auto text-xs font-medium text-text-secondary">{state}</span>}
    </div>
  );
}

function MockStudentImportPrototype() {
  const fileInput = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);

  function selectFile(candidate?: File) {
    setError("");
    if (!candidate) return;
    if (!acceptedExtensions.test(candidate.name)) {
      setError("Choose a CSV or XLSX file.");
      return;
    }
    if (candidate.size === 0) {
      setError("This file is empty. Choose another file.");
      return;
    }
    setFile(candidate);
  }

  function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    selectFile(event.currentTarget.files?.[0]);
    event.currentTarget.value = "";
  }

  function onDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDragging(false);
    selectFile(event.dataTransfer.files[0]);
  }

  function removeFile() {
    setFile(null);
    setError("");
    if (fileInput.current) fileInput.current.value = "";
  }



  return (
    <div className="mx-auto w-full max-w-5xl">
      <PageHeader
        title="Import Student List"
        description="Upload the complete current-enrollment masterlist. No student records change during file selection."
      />

      <div className="space-y-4">
        <Card role="region" aria-labelledby="import-file-title" className="space-y-5 p-5">
          <StepHeading id="import-file-title" number={1} title="Choose the file" state="Current step" />
          <label
            onDragEnter={(event) => { event.preventDefault(); setDragging(true); }}
            onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
            onDragLeave={(event) => { if (event.currentTarget === event.target) setDragging(false); }}
            onDrop={onDrop}
            className={cn(
              "flex cursor-pointer flex-col items-center rounded-md border-2 border-dashed px-5 py-8 text-center transition-colors duration-150 focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand-green motion-reduce:transition-none",
              dragging ? "border-brand-green bg-brand-green/5" : "border-border hover:border-brand-green hover:bg-surface",
            )}
          >
            <input ref={fileInput} type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={onFileChange} className="sr-only" aria-label="Choose CSV or XLSX file" />
            <Upload aria-hidden="true" className="size-7 text-brand-green-dark" />
            <span className="mt-3 text-sm font-semibold text-text-primary">Drag and drop your masterlist here</span>
            <span className="mt-1 text-xs text-text-secondary">or</span>
            <span className="mt-1 text-sm font-semibold text-brand-green-dark">Browse files</span>
            <span className="mt-4 text-xs text-text-secondary">Supported formats: CSV and XLSX</span>
          </label>

          {error && <p role="alert" className="text-sm text-status-error">{error}</p>}

          {file && (
            <div className="flex flex-wrap items-center gap-3 rounded-md border border-border bg-surface px-4 py-3" role="status">
              <FileSpreadsheet aria-hidden="true" className="size-5 shrink-0 text-brand-green-dark" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-text-primary">{file.name}</p>
                <p className="mt-0.5 text-xs text-text-secondary">{formatFileSize(file.size)} · Selected</p>
              </div>
              <Button type="button" variant="ghost" size="sm" onClick={removeFile} aria-label="Remove selected file">
                <X aria-hidden="true" className="size-4" />
                Remove
              </Button>
            </div>
          )}
        </Card>

        <Card role="region" aria-labelledby="import-columns-title" className="space-y-5 p-5">
          <StepHeading id="import-columns-title" number={2} title="Match the columns" state="Waiting" />
          <div className="flex items-start gap-3 rounded-md bg-surface px-4 py-3">
            <LockKeyhole aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-text-secondary" />
            <p className="text-sm text-text-secondary">
              {file ? "Column matching will appear after the file headers are checked." : "Choose a file to continue to column matching."}
            </p>
          </div>
        </Card>

        <Card role="region" aria-labelledby="import-review-title" className="space-y-5 p-5">
          <StepHeading id="import-review-title" number={3} title="Review before applying" state="Waiting" />
          <div className="flex items-start gap-3 rounded-md bg-surface px-4 py-3">
            <LockKeyhole aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-text-secondary" />
            <p className="text-sm text-text-secondary">Review opens after columns are matched and the roster is compared.</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="Import summary preview">
            {["New students", "Existing students", "Missing students", "Rows with warnings"].map((label) => (
              <div key={label} className="rounded-md border border-border px-4 py-3">
                <p className="text-xs font-medium text-text-secondary">{label}</p>
                <p className="mt-1 text-lg font-semibold text-text-secondary">—</p>
              </div>
            ))}
          </div>
          <div className="space-y-3 border-t border-border pt-4">
            <div>
              <h3 className="text-sm font-semibold text-text-primary">Existing student changes</h3>
              <p className="mt-1 text-sm text-text-secondary">Field comparisons will appear after the roster is matched.</p>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-text-primary">Rows with warnings</h3>
              <p className="mt-1 text-sm text-text-secondary">Invalid rows will be blocked with a warning; valid rows may proceed.</p>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-text-primary">Students not found in the imported list</h3>
              <p className="mt-1 text-sm text-text-secondary">Missing students will remain unchanged unless you select them for an approved status change.</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            <p className="max-w-xl text-xs text-text-secondary">No student records change during upload or review. Import requires final confirmation.</p>
            <Button type="button" disabled>
              <Check aria-hidden="true" className="size-4" />
              Confirm and apply import
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
}

function statusLabel(status: string): string {
  return ({ new: "New", update: "Will update grade/section", reactivate: "Will reactivate", unchanged: "No change", blocked: "Blocked" } as Record<string, string>)[status] ?? status;
}

export function StudentImportPage() {
  if (!isLiveCashierApiEnabled()) return <MockStudentImportPrototype />;
  return <LiveStudentImportPage />;
}

function LiveStudentImportPage() {
  const fileInput = useRef<HTMLInputElement>(null);
  const confirmButtonRef = useRef<HTMLButtonElement>(null);
  const queryClient = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [sheets, setSheets] = useState<StudentImportSheet[]>([]);
  const [activeSheetName, setActiveSheetName] = useState("");
  const [mapping, setMapping] = useState<StudentImportMapping | null>(null);
  const [preview, setPreview] = useState<StudentImportPreview | null>(null);
  const [result, setResult] = useState<StudentImportResult | null>(null);
  const [selectedMissing, setSelectedMissing] = useState<Set<string>>(() => new Set());
  const [missingSearch, setMissingSearch] = useState("");
  const [rowSearch, setRowSearch] = useState("");
  const [missingPage, setMissingPage] = useState(1);
  const [rowPage, setRowPage] = useState(1);
  const [pageSize, setPageSize] = useState<(typeof PAGE_SIZE_OPTIONS)[number]>(10);
  const [dragging, setDragging] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [applying, setApplying] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState("");
  const [submissionKey, setSubmissionKey] = useState("");

  const activeSheet = sheets.find((sheet) => sheet.name === activeSheetName) ?? null;
  const headers = activeSheet?.rows[0]?.cells ?? [];
  const mappingErrors = mapping ? studentImportMappingErrors(mapping) : [];
  const mappedRows = useMemo(() => activeSheet && mapping && mappingErrors.length === 0 ? mapStudentImportRows(activeSheet, mapping) : [], [activeSheet, mapping, mappingErrors.length]);
  const missingTerm = missingSearch.trim().toLocaleLowerCase();
  const filteredMissing = useMemo(() => (preview?.missingStudents ?? []).filter((student) =>
    !missingTerm || student.fullName.toLocaleLowerCase().includes(missingTerm) || student.lrn.includes(missingTerm) || (student.gradeLevel ?? "").toLocaleLowerCase().includes(missingTerm) || (student.section ?? "").toLocaleLowerCase().includes(missingTerm),
  ), [preview?.missingStudents, missingTerm]);
  const visibleMissing = filteredMissing.slice((missingPage - 1) * pageSize, missingPage * pageSize);
  const rowTerm = rowSearch.trim().toLocaleLowerCase();
  const filteredRows = useMemo(() => (preview?.rowResults ?? []).filter((row) =>
    !rowTerm || row.fullName.toLocaleLowerCase().includes(rowTerm) || row.lrn.includes(rowTerm) || row.errors.some((item) => item.message.toLocaleLowerCase().includes(rowTerm)),
  ), [preview?.rowResults, rowTerm]);
  const visibleRows = filteredRows.slice((rowPage - 1) * pageSize, rowPage * pageSize);
  const allVisibleMissingSelected = visibleMissing.length > 0 && visibleMissing.every(({ id }) => selectedMissing.has(id));
  const someVisibleMissingSelected = visibleMissing.some(({ id }) => selectedMissing.has(id));

  function clearPreview() {
    setPreview(null);
    setSelectedMissing(new Set());
    setSubmissionKey("");
    setConfirmOpen(false);
  }

  async function chooseFile(candidate?: File) {
    if (!candidate) return;
    setError("");
    setFile(candidate);
    setSheets([]);
    setActiveSheetName("");
    setMapping(null);
    setResult(null);
    setMissingSearch("");
    setRowSearch("");
    setMissingPage(1);
    setRowPage(1);
    clearPreview();
    setParsing(true);
    try {
      const parsedSheets = await readStudentImportFile(candidate);
      setSheets(parsedSheets);
      const firstSheet = parsedSheets.length === 1 ? parsedSheets[0] : undefined;
      if (parsedSheets.length === 1 && firstSheet) {
        setActiveSheetName(firstSheet.name);
        setMapping(suggestStudentImportMapping(firstSheet.rows[0]?.cells ?? []));
      }
    } catch (cause) {
      setFile(null);
      setError(cause instanceof Error ? cause.message : "The selected file could not be read.");
    } finally {
      setParsing(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  function changeSheet(name: string) {
    const next = sheets.find((sheet) => sheet.name === name);
    setActiveSheetName(name);
    setMapping(suggestStudentImportMapping(next?.rows[0]?.cells ?? []));
    setMissingPage(1);
    setRowPage(1);
    clearPreview();
  }

  function changeMapping(field: StudentImportField, value: string) {
    if (!mapping) return;
    setMapping({ ...mapping, [field]: Number(value) });
    setMissingPage(1);
    setRowPage(1);
    clearPreview();
  }

  async function createPreview() {
    if (!activeSheet || mappedRows.length === 0 || mappingErrors.length > 0) return;
    setError("");
    clearPreview();
    setPreviewing(true);
    try {
      setPreview(await previewStudentImport(mappedRows));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The list could not be checked against current student records.");
    } finally {
      setPreviewing(false);
    }
  }

  async function applyImport() {
    if (!preview || !file || mappedRows.length === 0) return;
    const key = submissionKey || crypto.randomUUID();
    setSubmissionKey(key);
    setApplying(true);
    setError("");
    try {
      const applied = await applyStudentImport({
        rows: mappedRows,
        inactiveStudentIds: [...selectedMissing],
        previewToken: preview.previewToken,
        idempotencyKey: key,
        sourceFileName: file.name,
      });
      setResult(applied);
      setConfirmOpen(false);
      setPreview(null);
      setSubmissionKey("");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["students"] }),
        queryClient.invalidateQueries({ queryKey: ["student"] }),
        queryClient.invalidateQueries({ queryKey: ["registrar-student-search"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
      ]);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "The import could not be applied.";
      setError(message);
      if (cause instanceof CashierApiError && cause.status === 409) {
        setPreview(null);
        setSelectedMissing(new Set());
        setSubmissionKey("");
        setConfirmOpen(false);
      }
    } finally {
      setApplying(false);
    }
  }

  function toggleMissing(id: string) {
    setSelectedMissing((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const columns = [{ value: "-1", label: "Not in this file" }, ...headers.map((header, index) => ({ value: String(index), label: `${header.trim() || "Blank column"} to Column ${index + 1}` }))];

  return (
    <div className="mx-auto w-full max-w-6xl">
      <PageHeader title="Import Student List" description="Preview a complete current-enrollment masterlist, then confirm the changes to apply." />
      {error && <p className="mb-4 rounded-md bg-status-error/10 px-4 py-3 text-sm text-status-error" role="alert">{error}</p>}
      {result && (
        <Card aria-live="polite" role="status" className="mb-5 space-y-3">
          <h2 className="text-base font-semibold text-text-primary">Import completed</h2>
          <p className="text-sm text-text-secondary">The Live API saved the confirmed student changes.</p>
          <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[ ["Created", result.created], ["Updated", result.updated], ["Reactivated", result.reactivated], ["Marked inactive", result.deactivated], ["Unchanged", result.unchanged], ["Blocked", result.blocked] ].map(([label, count]) => <div key={label} className="rounded-md bg-surface px-3 py-2"><dt className="text-xs font-medium text-text-secondary">{label}</dt><dd className="mt-1 text-lg font-semibold tabular-nums text-text-primary">{count}</dd></div>)}
          </dl>
          <Button type="button" variant="secondary" onClick={() => { setResult(null); setFile(null); setSheets([]); setMapping(null); setError(""); }}>Start another import</Button>
        </Card>
      )}

      <div className="space-y-4">
        <Card role="region" aria-labelledby="live-import-file-title" className="space-y-4 p-5">
          <div className="flex items-center gap-3"><span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-green-light/30 text-sm font-semibold text-brand-green-dark">1</span><div><h2 id="live-import-file-title" className="text-base font-semibold text-text-primary">Choose the student masterlist</h2><p className="mt-0.5 text-sm text-text-secondary">CSV or XLSX, up to 10 MB and 5,000 student rows.</p></div></div>
          <div onDragEnter={(event) => { event.preventDefault(); setDragging(true); }} onDragOver={(event) => { event.preventDefault(); setDragging(true); }} onDragLeave={(event) => { if (event.currentTarget === event.target) setDragging(false); }} onDrop={(event: DragEvent<HTMLDivElement>) => { event.preventDefault(); setDragging(false); void chooseFile(event.dataTransfer.files[0]); }} className={`rounded-md border-2 border-dashed px-5 py-7 text-center transition-colors duration-150 motion-reduce:transition-none ${dragging ? "border-brand-green bg-brand-green/5" : "border-border hover:border-brand-green hover:bg-surface"}`}>
            <input ref={fileInput} type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(event) => void chooseFile(event.currentTarget.files?.[0])} className="sr-only" aria-label="Choose CSV or XLSX student masterlist" />
            <Upload aria-hidden="true" className="mx-auto size-7 text-brand-green-dark" />
            <p className="mt-3 text-sm font-semibold text-text-primary">Drag and drop the masterlist here</p>
            <p className="mt-1 text-xs text-text-secondary">or</p>
            <Button type="button" variant="ghost" className="mt-1" disabled={parsing} onClick={() => fileInput.current?.click()}>Browse files</Button>
            {file && <div role="status" className="mx-auto mt-3 flex max-w-xl items-center gap-3 rounded-md border border-border bg-white px-3 py-2 text-left"><FileSpreadsheet aria-hidden="true" className="size-5 shrink-0 text-brand-green-dark" /><span className="min-w-0 flex-1 truncate text-sm font-semibold text-text-primary">{file.name} <span className="font-normal text-text-secondary"> -  {formatFileSize(file.size)}</span></span><Button type="button" variant="ghost" size="sm" disabled={parsing || previewing || applying} onClick={() => fileInput.current?.click()} aria-label="Replace selected file">Replace</Button><Button type="button" variant="ghost" size="sm" disabled={parsing || previewing || applying} onClick={() => { setFile(null); setSheets([]); setActiveSheetName(""); setMapping(null); setResult(null); clearPreview(); }} aria-label="Remove selected file"><X aria-hidden="true" className="size-4" />Remove</Button></div>}
          </div>
          <p className="text-xs text-text-secondary">Guardian details are not imported. Add or update guardian links from the student record after importing.</p>
          {parsing && <p role="status" aria-live="polite" className="text-sm text-text-secondary">Reading the file in this browser - </p>}
          {sheets.length > 1 && <div className="max-w-lg"><label className="mb-1 block text-sm font-semibold text-text-primary" htmlFor="student-import-sheet">Worksheet <span className="text-status-error">Required</span></label><DropdownSelect id="student-import-sheet" aria-label="Choose worksheet" value={activeSheetName || "__choose__"} options={[{ value: "__choose__", label: "Choose a worksheet" }, ...sheets.map(({ name }) => ({ value: name, label: name }))]} onChange={(name) => { if (name !== "__choose__") changeSheet(name); }} disabled={parsing || previewing || applying} /></div>}
        </Card>

        {activeSheet && mapping ? (
          <Card role="region" aria-labelledby="live-import-mapping-title" className="space-y-4 p-5">
            <div className="flex items-center gap-3"><span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-green-light/30 text-sm font-semibold text-brand-green-dark">2</span><div><h2 id="live-import-mapping-title" className="text-base font-semibold text-text-primary">Match the columns</h2><p className="mt-0.5 text-sm text-text-secondary">Review the suggestions and choose the source column for each supported field.</p></div></div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {STUDENT_IMPORT_FIELDS.map(({ key, label, required }) => (
                <div key={key}>
                  <p className="mb-1 text-sm font-semibold text-text-primary">{label}{required || (key === "fullName" && mapping.firstName < 0 && mapping.lastName < 0) ? <span className="ml-1 text-status-error">Required</span> : <span className="ml-1 text-text-secondary">Optional</span>}</p>
                  <DropdownSelect aria-label={`Map ${label}`} value={String(mapping[key])} options={columns} onChange={(value) => changeMapping(key, value)} disabled={previewing || applying} />
                </div>
              ))}
            </div>
            {mappingErrors.length > 0 && <ul className="list-inside list-disc text-sm text-status-error" role="status">{mappingErrors.map((message) => <li key={message}>{message}</li>)}</ul>}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
              <p className="text-sm text-text-secondary">{activeSheet.rows.length - 1} student rows detected in  - "{activeSheet.name} - .</p>
              <Button type="button" variant="secondary" disabled={mappingErrors.length > 0 || mappedRows.length === 0 || previewing || applying} onClick={() => void createPreview()}>{previewing ? "Checking records - " : "Preview against student records"}</Button>
            </div>
          </Card>
        ) : (
          <Card role="region" aria-labelledby="live-import-mapping-waiting" className="p-5"><div className="flex items-center gap-3"><span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-surface text-sm font-semibold text-text-secondary">2</span><div><h2 id="live-import-mapping-waiting" className="text-base font-semibold text-text-primary">Match the columns</h2><p className="mt-0.5 text-sm text-text-secondary">Choose a file and worksheet to continue.</p></div></div></Card>
        )}

        {preview ? (
          <section aria-labelledby="live-import-review-title" className="space-y-4">
            <Card role="region" className="space-y-4 p-5">
              <div className="flex items-center gap-3"><span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-green-light/30 text-sm font-semibold text-brand-green-dark">3</span><div><h2 id="live-import-review-title" className="text-base font-semibold text-text-primary">Review before applying</h2><p className="mt-0.5 text-sm text-text-secondary">These figures come from the Live API. No student records have changed.</p></div></div>
              <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {[["New", preview.summary.new], ["Updated", preview.summary.updated], ["Reactivated", preview.summary.reactivated], ["Unchanged", preview.summary.unchanged], ["Blocked", preview.summary.blocked], ["Missing", preview.summary.missing]].map(([label, count]) => <div key={label} className="rounded-md border border-border px-3 py-2"><dt className="text-xs font-semibold text-text-secondary">{label}</dt><dd className="mt-1 text-xl font-bold tabular-nums text-text-primary">{count}</dd></div>)}
              </dl>
              <div className="rounded-md bg-surface px-4 py-3 text-sm text-text-secondary">Import creates students as Enrolled. Existing student updates change grade and section only. A matched Inactive student will be reactivated. Guardian details and financial records are not changed.</div>
              <label className="block max-w-md text-sm font-semibold text-text-primary">Find an imported row<input type="search" className="form-control mt-1 w-full" value={rowSearch} onChange={(event) => { setRowSearch(event.target.value); setRowPage(1); }} placeholder="Name, LRN, or issue" /></label>
              {filteredRows.length === 0 ? <EmptyState message="No import rows match this search." /> : <div className="overflow-x-auto"><table className="w-full min-w-[760px] border-collapse text-left text-sm"><caption className="sr-only">Student rows checked against current records</caption><thead><tr className="border-b border-border text-xs font-semibold text-text-secondary"><th scope="col" className="px-3 py-2">Spreadsheet row</th><th scope="col" className="px-3 py-2">Student and LRN</th><th scope="col" className="px-3 py-2">Proposed change</th><th scope="col" className="px-3 py-2">Result</th></tr></thead><tbody>{visibleRows.map((row) => <tr key={row.sourceRow} className="border-b border-border last:border-b-0 align-top"><th scope="row" className="px-3 py-2 font-medium tabular-nums text-text-secondary">{row.sourceRow}</th><td className="px-3 py-2"><span className="font-semibold text-text-primary">{row.fullName || "Name missing"}</span><span className="mt-0.5 block text-xs text-text-secondary">LRN {row.lrn || "missing"}</span></td><td className="px-3 py-2 text-text-secondary">{row.status === "blocked" ? row.errors.map((item) => <span key={`${item.field}:${item.message}`} className="block">{item.field}: {item.message}</span>) : row.current ? <><span className="block">Grade: {row.current.gradeLevel ?? "-"} to {row.proposed.gradeLevel}</span><span className="block">Section: {row.current.section ?? "-"} to {row.proposed.section}</span>{row.status === "reactivate" && <span className="block">Status: Inactive to Enrolled</span>}{row.current.fullName !== row.incoming.fullName && <span className="mt-1 block text-xs">Incoming name is shown for reference; existing names are not changed.</span>}</> : <><span className="block">{row.proposed.gradeLevel} to {row.proposed.section}</span><span className="block">Status: Enrolled</span></>}</td><td className="px-3 py-2"><span className={row.status === "blocked" ? "font-semibold text-status-error" : "font-medium text-text-primary"}>{statusLabel(row.status)}</span></td></tr>)}</tbody></table></div>}
              {filteredRows.length > 0 && <PaginationControls currentPage={rowPage} lastPage={Math.max(1, Math.ceil(filteredRows.length / pageSize))} perPage={pageSize} total={filteredRows.length} label="rows" onPageChange={setRowPage} onPerPageChange={(size) => { if (PAGE_SIZE_OPTIONS.includes(size as (typeof PAGE_SIZE_OPTIONS)[number])) { setPageSize(size as (typeof PAGE_SIZE_OPTIONS)[number]); setRowPage(1); setMissingPage(1); } }} />}
            </Card>

            <Card role="region" aria-labelledby="missing-students-title" className="space-y-4 p-5">
              <div><h3 id="missing-students-title" className="text-base font-semibold text-text-primary">Enrolled students not in this file ({preview.missingStudents.length})</h3><p className="mt-1 text-sm text-text-secondary">These students will remain Enrolled unless you select them. Selections start unchecked. Any selected students will be marked Inactive; their financial history is preserved.</p></div>
              {preview.missingStudents.length === 0 ? <EmptyState message="All currently enrolled students appear in this masterlist." /> : <>
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <label className="block w-full max-w-sm text-sm font-semibold text-text-primary">Find a student<input type="search" className="form-control mt-1 w-full" value={missingSearch} onChange={(event) => { setMissingSearch(event.target.value); setMissingPage(1); }} placeholder="Name, LRN, grade, or section" /></label>
                  <SelectAllCheckbox label="Select visible" ariaLabel="Select all missing students on this page" checked={allVisibleMissingSelected} indeterminate={someVisibleMissingSelected && !allVisibleMissingSelected} onChange={(checked) => setSelectedMissing((current) => { const next = new Set(current); for (const { id } of visibleMissing) checked ? next.add(id) : next.delete(id); return next; })} />
                </div>
                {filteredMissing.length === 0 ? <EmptyState message="No missing students match this search." /> : <>
                  <ul className="divide-y divide-border rounded-md border border-border" aria-label="Enrolled students absent from the uploaded masterlist">
                    {visibleMissing.map((student) => <li key={student.id} className={`flex min-h-14 cursor-pointer items-center gap-3 px-3 py-2 transition-colors duration-150 motion-reduce:transition-none hover:bg-surface ${selectedMissing.has(student.id) ? "bg-brand-green-light/15" : ""}`} onClick={(event) => { if ((event.target as HTMLElement).closest("input,button,a")) return; toggleMissing(student.id); }}>
                      <input type="checkbox" aria-label={`Mark ${student.fullName} inactive`} checked={selectedMissing.has(student.id)} onChange={() => toggleMissing(student.id)} className="size-4 shrink-0 cursor-pointer accent-brand-green-dark" />
                      <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-text-primary">{student.fullName}</span><span className="mt-0.5 block text-xs text-text-secondary">LRN {student.lrn} to {student.gradeLevel ?? "No grade"}{student.section ? ` to ${student.section}` : ""}</span></span>
                      <span className="hidden shrink-0 text-xs text-text-secondary sm:inline">Currently Enrolled</span>
                    </li>)}
                  </ul>
                  <PaginationControls currentPage={missingPage} lastPage={Math.max(1, Math.ceil(filteredMissing.length / pageSize))} perPage={pageSize} total={filteredMissing.length} label="students" onPageChange={setMissingPage} />
                  <p className="text-sm font-semibold text-text-primary">{selectedMissing.size} selected for Inactive status</p>
                </>}
              </>}
            </Card>

            <Card className="flex flex-wrap items-center justify-between gap-3 p-5">
              <p className="max-w-2xl text-sm text-text-secondary">Import applies valid rows. Blocked rows remain unchanged. The server will recheck this preview before saving.</p>
              <Button ref={confirmButtonRef} type="button" disabled={applying || (preview.summary.valid === 0 && selectedMissing.size === 0)} onClick={() => setConfirmOpen(true)}><Check aria-hidden="true" className="size-4" />Review and confirm import</Button>
            </Card>
          </section>
        ) : (
          <Card role="region" aria-labelledby="live-import-review-waiting" className="p-5"><div className="flex items-center gap-3"><span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-surface text-sm font-semibold text-text-secondary">3</span><div><h2 id="live-import-review-waiting" className="text-base font-semibold text-text-primary">Review before applying</h2><p className="mt-0.5 text-sm text-text-secondary">Preview the mapped rows against current student records first.</p></div><LockKeyhole aria-hidden="true" className="ml-auto size-4 text-text-secondary" /></div></Card>
        )}
      </div>

      <Dialog.Root open={confirmOpen} onOpenChange={(open) => { if (!applying) setConfirmOpen(open); }}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-text-primary/40" />
          <Dialog.Content onCloseAutoFocus={(event) => { event.preventDefault(); confirmButtonRef.current?.focus(); }} className="fixed left-1/2 top-1/2 z-50 max-h-[90vh] w-[min(32rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-md bg-white p-5 shadow-raised focus:outline-none">
            <Dialog.Title className="text-lg font-semibold text-text-primary">Confirm student list import</Dialog.Title>
            <Dialog.Description className="mt-1 text-sm text-text-secondary">The Live API will apply the following changes to current student records.</Dialog.Description>
            {preview && <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">{[["Create", preview.summary.new], ["Update grade/section", preview.summary.updated], ["Reactivate", preview.summary.reactivated], ["Mark Inactive", selectedMissing.size], ["Unchanged", preview.summary.unchanged], ["Blocked / skipped", preview.summary.blocked]].map(([label, count]) => <div key={label} className="flex justify-between gap-3 border-b border-border py-2"><dt className="text-text-secondary">{label}</dt><dd className="font-semibold tabular-nums text-text-primary">{count}</dd></div>)}</dl>}
            <p className="mt-4 rounded-md bg-surface px-3 py-2 text-sm text-text-secondary">Guardian links and all billing, payment, receipt, and financial history remain unchanged.</p>
            {error && <p role="alert" className="mt-3 text-sm text-status-error">{error}</p>}
            <div className="mt-5 flex justify-end gap-2"><Dialog.Close asChild><Button type="button" variant="neutral" disabled={applying}>Cancel</Button></Dialog.Close><Button type="button" disabled={applying} onClick={() => void applyImport()}>{applying ? "Applying - " : "Confirm and apply"}</Button></div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );

}
