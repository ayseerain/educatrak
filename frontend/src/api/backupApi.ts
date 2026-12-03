import { request } from "@/api/cashierApi";

export interface BackupDestinationResult {
  id: string;
  label: string;
  result: string;
  error: string | null;
  fileName: string | null;
  path: string | null;
  sizeBytes: number | null;
  checksumSha256: string | null;
}

export interface BackupRecord {
  id: string;
  trigger?: "scheduled" | "manual" | "signout" | null;
  requestedBy?: string | null;
  result: string;
  sizeBytes: number | null;
  checksumSha256?: string | null;
  error: string | null;
  startedAt?: string | null;
  completedAt: string | null;
  verifiedAt?: string | null;
  verifiedBy?: string | null;
  destinations?: BackupDestinationResult[];
}

export interface BackupLocation {
  id: string;
  label: string;
  path?: string;
  enabled: boolean;
  available: boolean;
  availability: "available" | "unavailable" | "not_writable";
  lastSuccessAt: string | null;
  lagging: boolean;
}

export interface BackupScheduleStatus {
  nextAt: string;
  missed: boolean;
  schedulerRunning: boolean;
  schedulerLastSeenAt: string | null;
}

export interface BackupOverview {
  latest: BackupRecord | null;
  latestSuccessfulAt: string | null;
  needsVerification: boolean;
  recentFailure: BackupRecord | null;
  records: BackupRecord[];
  locations: BackupLocation[];
  schedule: BackupScheduleStatus;
  stale: boolean;
  manualBackupAvailable: boolean;
  unavailableReason: string | null;
}

export interface BackupSettings {
  time: string;
  signOutBackup: boolean;
}

export interface FolderListing {
  drives: Array<{ root: string; name: string; kind: string; freeBytes: number | null }>;
  folders: string[];
  current: string | null;
}

export async function getLiveBackupOverview(summary = false): Promise<BackupOverview> {
  const response = await request<{ data: BackupOverview }>(`/backups${summary ? "?summary=1" : ""}`);
  return response.data;
}

export async function listBackupRecords(): Promise<BackupRecord[]> {
  return (await getLiveBackupOverview()).records;
}

export async function runManualBackup(): Promise<BackupRecord> {
  const response = await request<{ data: BackupRecord }>("/backups", { method: "POST" });
  return response.data;
}

export async function verifyBackup(id: string): Promise<{ id: string; verifiedAt: string; verifiedBy: string }> {
  const response = await request<{ data: { id: string; verifiedAt: string; verifiedBy: string } }>(`/backups/${encodeURIComponent(id)}/verify`, { method: "POST" });
  return response.data;
}

export async function setBackupLocationEnabled(id: string, enabled: boolean): Promise<BackupLocation> {
  const response = await request<{ data: BackupLocation }>(`/backups/locations/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify({ enabled }) });
  return response.data;
}

export async function addBackupLocation(input: { label: string; path: string }): Promise<BackupLocation> {
  const response = await request<{ data: BackupLocation }>("/backups/locations", { method: "POST", body: JSON.stringify(input) });
  return response.data;
}

export async function browseBackupFolders(path?: string): Promise<FolderListing> {
  const params = path ? `?path=${encodeURIComponent(path)}` : "";
  const response = await request<{ data: FolderListing }>(`/backups/folders${params}`);
  return response.data;
}

export async function getBackupSettings(): Promise<BackupSettings> {
  const response = await request<{ data: BackupSettings }>("/settings/backup");
  return response.data;
}

export async function saveBackupSettings(settings: BackupSettings): Promise<BackupSettings> {
  const response = await request<{ data: BackupSettings }>("/settings/backup", { method: "PUT", body: JSON.stringify(settings) });
  return response.data;
}
