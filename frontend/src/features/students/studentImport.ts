
export const STUDENT_IMPORT_MAX_FILE_BYTES = 10 * 1024 * 1024;
export const STUDENT_IMPORT_MAX_ROWS = 5000;

export const STUDENT_IMPORT_FIELDS = [
  { key: "lrn", label: "LRN", required: true, aliases: /\b(lrn|learner reference number)\b/i },
  { key: "fullName", label: "Full name", required: false, aliases: /\b(full\s*name|student\s*name|complete\s*name)\b/i },
  { key: "firstName", label: "First name", required: false, aliases: /\b(first|given)\s*name\b/i },
  { key: "middleName", label: "Middle name", required: false, aliases: /\bmiddle\s*name\b/i },
  { key: "lastName", label: "Last name", required: false, aliases: /\b(last|family|sur)\s*name\b/i },
  { key: "gradeLevel", label: "Grade level", required: true, aliases: /\b(grade|grade level)\b/i },
  { key: "section", label: "Section", required: true, aliases: /\b(section|class)\b/i },
] as const;

export type StudentImportField = (typeof STUDENT_IMPORT_FIELDS)[number]["key"];
export type StudentImportMapping = Record<StudentImportField, number>;
export type StudentImportCell = string;

export interface StudentImportSheet {
  name: string;
  rows: { sourceRow: number; cells: StudentImportCell[] }[];
}

export interface StudentImportRow {
  source_row: number;
  lrn: string;
  full_name: string;
  grade_level: string;
  section: string;
}

export class StudentImportFileError extends Error {}

function cellText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) {
    if (Number.isNaN(value.valueOf())) return "";
    return `${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, "0")}-${String(value.getUTCDate()).padStart(2, "0")}`;
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return "";
    // Do not infer leading zeroes that Excel discarded from numeric LRNs.
    return Number.isInteger(value) ? String(value) : String(value);
  }
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  return String(value);
}

function isBlankRow(cells: string[]): boolean {
  return cells.every((cell) => cell.trim() === "");
}

function parseCsvRecords(text: string): string[][] {
  const source = text.replace(/^\uFEFF/, "");
  const records: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  let afterQuote = false;

  const finishField = () => {
    row.push(field);
    field = "";
    afterQuote = false;
  };
  const finishRecord = () => {
    finishField();
    records.push(row);
    row = [];
  };

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (char === undefined) continue;
    if (quoted) {
      if (char === '"') {
        if (source[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          quoted = false;
          afterQuote = true;
        }
      } else {
        field += char;
      }
      continue;
    }

    if (afterQuote && char !== "," && char !== "\r" && char !== "\n" && !/\s/.test(char)) {
      throw new StudentImportFileError("The CSV contains characters after a closing quote. Check the file and try again.");
    }
    if (char === '"') {
      if (field.length > 0 || afterQuote) {
        throw new StudentImportFileError("The CSV has a misplaced quote. Check the file and try again.");
      }
      quoted = true;
    } else if (char === ",") {
      finishField();
    } else if (char === "\r" || char === "\n") {
      if (char === "\r" && source[index + 1] === "\n") index += 1;
      finishRecord();
    } else if (!afterQuote) {
      field += char;
    }
  }

  if (quoted) throw new StudentImportFileError("The CSV has an unclosed quoted value. Check the file and try again.");
  if (field !== "" || row.length > 0 || afterQuote || source.length === 0 || !/[\r\n]$/.test(source)) finishRecord();
  return records;
}

function toSheet(name: string, values: unknown[][]): StudentImportSheet {
  const rows = values
    .map((valuesRow, index) => ({ sourceRow: index + 1, cells: valuesRow.map(cellText) }))
    .filter(({ cells }) => !isBlankRow(cells));
  return { name, rows };
}

export async function readStudentImportFile(file: File): Promise<StudentImportSheet[]> {
  if (file.size === 0) throw new StudentImportFileError("This file is empty. Choose another file.");
  if (file.size > STUDENT_IMPORT_MAX_FILE_BYTES) throw new StudentImportFileError("Choose a file smaller than 10 MB.");

  const extension = file.name.split(".").pop()?.toLowerCase();
  let sheets: StudentImportSheet[];
  if (extension === "csv") {
    sheets = [toSheet(file.name, parseCsvRecords(await file.text()))];
  } else if (extension === "xlsx") {
    try {
      const { default: readExcelFile } = await import("read-excel-file/browser");
      const workbooks = await readExcelFile(file, { trim: false });
      sheets = workbooks.map(({ sheet, data }) => toSheet(sheet, data));
    } catch {
      throw new StudentImportFileError("Excel could not read this workbook. Check that it is a valid .xlsx file.");
    }
  } else {
    throw new StudentImportFileError("Choose a CSV or XLSX file.");
  }

  sheets = sheets.filter((sheet) => sheet.rows.length > 0);
  if (sheets.length === 0) throw new StudentImportFileError("No non-empty worksheets were found in this file.");
  if (sheets.some((sheet) => sheet.rows.length - 1 > STUDENT_IMPORT_MAX_ROWS)) {
    throw new StudentImportFileError("A worksheet has more than 5,000 student rows. Split the masterlist and try again.");
  }
  return sheets;
}

function normalizeHeader(header: string): string {
  return header.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export function suggestStudentImportMapping(headers: string[]): StudentImportMapping {
  const mapping = Object.fromEntries(STUDENT_IMPORT_FIELDS.map(({ key }) => [key, -1])) as StudentImportMapping;
  const claimed = new Set<number>();
  for (const field of STUDENT_IMPORT_FIELDS) {
    const matches = headers
      .map((header, index) => ({ header: normalizeHeader(header), index }))
      .filter(({ header, index }) => !claimed.has(index)
        && (field.key === "fullName" && header === "name" || field.aliases.test(header)));
    const match = matches.length === 1 ? matches[0] : undefined;
    if (matches.length === 1 && match) {
      mapping[field.key] = match.index;
      claimed.add(match.index);
    }
  }
  return mapping;
}

export function studentImportMappingErrors(mapping: StudentImportMapping): string[] {
  const errors: string[] = [];
  const selected = STUDENT_IMPORT_FIELDS.filter(({ key }) => mapping[key] >= 0);
  const indexes = selected.map(({ key }) => mapping[key]);
  if (new Set(indexes).size !== indexes.length) errors.push("Each destination must use a different spreadsheet column.");

  for (const key of ["lrn", "gradeLevel", "section"] as const) {
    if (mapping[key] < 0) errors.push(`Match a column to ${STUDENT_IMPORT_FIELDS.find((field) => field.key === key)?.label}.`);
  }

  const hasFullName = mapping.fullName >= 0;
  const hasSplitName = mapping.firstName >= 0 || mapping.middleName >= 0 || mapping.lastName >= 0;
  if (hasFullName && hasSplitName) errors.push("Use either one full-name column or separate name columns, not both.");
  if (!hasFullName && (mapping.firstName < 0 || mapping.lastName < 0)) errors.push("Match a full-name column or both first-name and last-name columns.");
  return errors;
}

export function mapStudentImportRows(
  sheet: StudentImportSheet,
  mapping: StudentImportMapping,
): StudentImportRow[] {
  return sheet.rows.slice(1).map(({ sourceRow, cells }) => {
    const value = (field: StudentImportField) => {
      const index = mapping[field];
      return index < 0 ? "" : (cells[index] ?? "").trim();
    };
    const fullName = mapping.fullName >= 0
      ? value("fullName")
      : [value("firstName"), value("middleName"), value("lastName")].filter(Boolean).join(" ");
    return {
      source_row: sourceRow,
      lrn: value("lrn"),
      full_name: fullName,
      grade_level: value("gradeLevel"),
      section: value("section"),
    };
  });
}
