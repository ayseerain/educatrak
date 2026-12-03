import { request } from "@/api/cashierApi";
import type { StudentImportRow } from "@/features/students/studentImport";

export interface StudentImportPreview {
  previewToken: string;
  expiresInSeconds: number;
  summary: {
    total: number;
    valid: number;
    new: number;
    updated: number;
    reactivated: number;
    unchanged: number;
    blocked: number;
    missing: number;
  };
  rowResults: {
    sourceRow: number;
    lrn: string;
    fullName: string;
    incoming: { fullName: string; gradeLevel: string; section: string };
    status: "blocked" | "new" | "update" | "reactivate" | "unchanged";
    errors: { field: string; message: string }[];
    current: { fullName: string; gradeLevel: string | null; section: string | null; status: string } | null;
    proposed: { fullName: string; gradeLevel: string; section: string; status: string };
  }[];
  missingStudents: {
    id: string;
    fullName: string;
    lrn: string;
    gradeLevel: string | null;
    section: string | null;
    status: string;
  }[];
}

export interface StudentImportResult {
  batchId: string;
  created: number;
  updated: number;
  reactivated: number;
  deactivated: number;
  unchanged: number;
  blocked: number;
  guardianChanges: number;
}

export async function previewStudentImport(rows: StudentImportRow[]): Promise<StudentImportPreview> {
  const response = await request<{ data: StudentImportPreview }>("/students/import/preview", {
    method: "POST",
    body: JSON.stringify({ rows }),
  });
  return response.data;
}

export async function applyStudentImport(input: {
  rows: StudentImportRow[];
  inactiveStudentIds: string[];
  previewToken: string;
  idempotencyKey: string;
  sourceFileName: string;
}): Promise<StudentImportResult> {
  const response = await request<{ data: StudentImportResult }>("/students/import/apply", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return response.data;
}
