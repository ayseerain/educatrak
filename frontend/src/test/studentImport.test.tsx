import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StudentImportPage } from "@/features/students/StudentImportPage";
import { applyStudentImport, previewStudentImport } from "@/api/studentImportApi";
import type { StudentImportPreview } from "@/api/studentImportApi";
import {
  mapStudentImportRows,
  readStudentImportFile,
  studentImportMappingErrors,
  suggestStudentImportMapping,
} from "@/features/students/studentImport";

vi.mock("@/api/studentImportApi", () => ({
  previewStudentImport: vi.fn(),
  applyStudentImport: vi.fn(),
}));

function csvFile(contents: string, name = "students.csv") {
  const file = new File([contents], name, { type: "text/csv" });
  Object.defineProperty(file, "text", { value: async () => contents });
  return file;
}

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={queryClient}><MemoryRouter><StudentImportPage /></MemoryRouter></QueryClientProvider>);
}

describe("StudentImportPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("VITE_DATA_SOURCE", "mock");
    vi.stubEnv("VITE_USE_LIVE_API", "");
  });

  afterEach(() => vi.unstubAllEnvs());

  it("accepts a non-empty CSV selection and lets the Registrar remove it", async () => {
    const user = userEvent.setup();
    renderPage();

    const input = screen.getByLabelText("Choose CSV or XLSX file");
    await user.upload(input, new File(["LRN,Name\n000000000001,Sample Student"], "students.csv", { type: "text/csv" }));

    expect(screen.getByRole("status")).toHaveTextContent("students.csv");
    expect(screen.getByRole("status")).toHaveTextContent("Selected");
    expect(screen.getByText("Column matching will appear after the file headers are checked.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Confirm and apply import" })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Remove selected file" }));

    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.getByText("Choose a file to continue to column matching.")).toBeInTheDocument();
  });

  it("rejects unsupported and empty file selections without selecting a file", async () => {
    const user = userEvent.setup({ applyAccept: false });
    renderPage();

    const input = screen.getByLabelText("Choose CSV or XLSX file");
    await user.upload(input, new File(["not a roster"], "students.pdf", { type: "application/pdf" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Choose a CSV or XLSX file.");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();

    await user.upload(input, new File([], "students.xlsx", { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
    expect(screen.getByRole("alert")).toHaveTextContent("This file is empty. Choose another file.");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("shows the live import workflow instead of the MockDB prototype", () => {
    vi.stubEnv("VITE_DATA_SOURCE", "live");
    renderPage();

    expect(screen.getByRole("heading", { name: "Import Student List" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Back to students" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Choose CSV or XLSX student masterlist")).toBeInTheDocument();
    expect(screen.getByText(/Guardian details are not imported/)).toBeInTheDocument();
    expect(screen.queryByText("Student list import is available in the MockDB workspace only.")).not.toBeInTheDocument();
  });

  it("previews against the Live API, confirms, and applies only selected missing students", async () => {
    vi.stubEnv("VITE_DATA_SOURCE", "live");
    const preview: StudentImportPreview = {
      previewToken: "fictional-preview-token",
      expiresInSeconds: 900,
      summary: { total: 1, valid: 1, new: 1, updated: 0, reactivated: 0, unchanged: 0, blocked: 0, missing: 1 },
      rowResults: [{
        sourceRow: 2,
        lrn: "000000000001",
        fullName: "Fictional Student",
        incoming: { fullName: "Fictional Student", gradeLevel: "Grade 7", section: "Rizal" },
        status: "new",
        errors: [],
        current: null,
        proposed: { fullName: "Fictional Student", gradeLevel: "Grade 7", section: "Rizal", status: "enrolled" },
      }],
      missingStudents: [{ id: "17", fullName: "Absent Sample", lrn: "000000000017", gradeLevel: "Grade 7", section: "Rizal", status: "enrolled" }],
    };
    vi.mocked(previewStudentImport).mockResolvedValue(preview);
    vi.mocked(applyStudentImport).mockResolvedValue({ batchId: "fictional-batch-id", created: 1, updated: 0, reactivated: 0, deactivated: 1, unchanged: 0, blocked: 0, guardianChanges: 0 });
    const user = userEvent.setup();
    renderPage();

    await user.upload(screen.getByLabelText("Choose CSV or XLSX student masterlist"), csvFile("LRN,Student Name,Grade,Section\n000000000001,Fictional Student,Grade 7,Rizal"));
    await user.click(screen.getByRole("button", { name: "Preview against student records" }));
    expect(await screen.findByText("Fictional Student")).toBeInTheDocument();
    expect(previewStudentImport).toHaveBeenCalledWith([{
      source_row: 2,
      lrn: "000000000001",
      full_name: "Fictional Student",
      grade_level: "Grade 7",
      section: "Rizal",
    }]);

    await user.click(screen.getByRole("checkbox", { name: "Mark Absent Sample inactive" }));
    await user.click(screen.getByRole("button", { name: "Review and confirm import" }));
    expect(screen.getByRole("dialog")).toHaveTextContent("Guardian links and all billing, payment, receipt, and financial history remain unchanged.");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Review and confirm import" })).toHaveFocus();
    await user.click(screen.getByRole("button", { name: "Review and confirm import" }));
    await user.click(screen.getByRole("button", { name: "Confirm and apply" }));
    expect(await screen.findByText("Import completed")).toBeInTheDocument();
    expect(applyStudentImport).toHaveBeenCalledWith(expect.objectContaining({
      rows: [{ source_row: 2, lrn: "000000000001", full_name: "Fictional Student", grade_level: "Grade 7", section: "Rizal" }],
      inactiveStudentIds: ["17"],
      previewToken: "fictional-preview-token",
      sourceFileName: "students.csv",
    }));
  });
});

describe("student import file mapping", () => {
  it("reads quoted CSV values and preserves text LRNs with leading zeroes", async () => {
    const file = csvFile("LRN,Student Name,Grade,Section\r\n\"000000000001\",\"Fictional, Student\",Grade 7,Rizal\r\n");
    const [sheet] = await readStudentImportFile(file);
    expect(sheet?.rows[1]?.cells[0]).toBe("000000000001");
    const mapping = suggestStudentImportMapping(sheet?.rows[0]?.cells ?? []);
    expect(mapStudentImportRows(sheet!, mapping)).toEqual([{
      source_row: 2,
      lrn: "000000000001",
      full_name: "Fictional, Student",
      grade_level: "Grade 7",
      section: "Rizal",
    }]);
  });

  it("supports separate name columns and requires each mapped field to be distinct", async () => {
    const file = csvFile("LRN,First Name,Middle Name,Last Name,Grade,Section\n000000000001,Sample,A,Student,Grade 7,Rizal");
    const [sheet] = await readStudentImportFile(file);
    const mapping = suggestStudentImportMapping(sheet?.rows[0]?.cells ?? []);
    expect(studentImportMappingErrors(mapping)).toEqual([]);
    expect(mapStudentImportRows(sheet!, mapping)[0]?.full_name).toBe("Sample A Student");
    expect(studentImportMappingErrors({ ...mapping, section: mapping.gradeLevel })).toContain("Each destination must use a different spreadsheet column.");
  });

  it("suggests a plain Name header and leaves duplicate headers for manual selection", () => {
    const mapping = suggestStudentImportMapping(["LRN", "Name", "Name", "Grade", "Section"]);
    expect(mapping.fullName).toBe(-1);
    expect(mapping.lrn).toBe(0);
    expect(mapping.gradeLevel).toBe(3);
    const plainName = suggestStudentImportMapping(["LRN", "Name", "Grade", "Section"]);
    expect(plainName.fullName).toBe(1);
  });

  it("rejects malformed CSV quoting and unsupported files", async () => {
    await expect(readStudentImportFile(csvFile('LRN,Name\n000000000001,"unfinished', "bad.csv"))).rejects.toThrow("unclosed quoted value");
    await expect(readStudentImportFile(new File(["data"], "roster.xls"))).rejects.toThrow("Choose a CSV or XLSX file.");
  });
});
