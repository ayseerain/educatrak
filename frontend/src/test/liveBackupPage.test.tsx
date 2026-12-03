import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { LiveBackupPage } from "@/features/backup/LiveBackupPage";
import { BackupSettingsPage } from "@/features/backup/BackupSettingsPage";

const location = { id: "3", label: "Fictional external drive", path: "E:\\EducatraK", enabled: true, available: true, availability: "available", lastSuccessAt: null, lagging: true };
const overview = {
  latest: { id: "12", trigger: "manual", result: "succeeded", sizeBytes: 2048, checksumSha256: "a".repeat(64), error: null, startedAt: "2026-12-03T08:00:00+08:00", completedAt: "2026-12-03T08:01:00+08:00", verifiedAt: null, verifiedBy: null, destinations: [{ id: "3", label: location.label, result: "succeeded", error: null, fileName: "educatrak-2026-12-03_at_16-00.zip", path: ".educatrak/backups/2026/12/file.zip", sizeBytes: 2048, checksumSha256: "a".repeat(64) }] },
  latestSuccessfulAt: "2026-12-03T08:01:00+08:00", needsVerification: true, recentFailure: null,
  records: [], locations: [location], schedule: { nextAt: "2026-12-04T16:00:00+08:00", missed: false, schedulerRunning: true, schedulerLastSeenAt: "2026-12-03T15:59:00+08:00" },
  stale: false, manualBackupAvailable: true, unavailableReason: null,
};

function renderPage(canManage: boolean) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><MemoryRouter><LiveBackupPage canManage={canManage} /></MemoryRouter></QueryClientProvider>);
}

describe("Live backup page", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("loads real overview data and lets an Administrator confirm a backup and verification", async () => {
    let record = overview.latest;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/sanctum/csrf-cookie") return { ok: true, status: 204, json: async () => ({}) };
      if (init?.method === "POST" && url === "/api/backups") {
        record = { ...overview.latest!, result: "succeeded", completedAt: "2026-12-03T08:02:00+08:00" };
        return { ok: true, status: 201, json: async () => ({ data: record }) };
      }
      if (init?.method === "POST" && url === "/api/backups/12/verify") return { ok: true, status: 200, json: async () => ({ data: { id: "12", verifiedAt: "2026-12-03T08:03:00+08:00", verifiedBy: "Fictional Administrator" } }) };
      return { ok: true, status: 200, json: async () => ({ data: { ...overview, latest: record, records: [record] } }) };
    });
    vi.stubGlobal("fetch", fetchMock);

    renderPage(true);
    expect(await screen.findByText("Fictional external drive")).toBeInTheDocument();
    expect(screen.getByText("Heartbeat received")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Back up now" }));
    const runDialog = screen.getByRole("dialog", { name: "Run a database backup?" });
    fireEvent.click(within(runDialog).getByRole("button", { name: "Run backup" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/backups", expect.objectContaining({ method: "POST" })));
    expect(await screen.findByText("Backup run finished. Review its result and each destination below.")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Verify latest backup" }));
    const verifyDialog = screen.getByRole("dialog", { name: "Record manual verification" });
    expect(within(verifyDialog).getByText(/does not prove a full database restore succeeded/i)).toBeInTheDocument();
    fireEvent.click(within(verifyDialog).getByRole("button", { name: "Record verification" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/backups/12/verify", expect.objectContaining({ method: "POST" })));
  });

  it("keeps backup management controls hidden for a read-only viewer", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ data: overview }) })));
    renderPage(false);
    expect(await screen.findByText("Fictional external drive")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Back up now" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Verify latest backup" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add location" })).not.toBeInTheDocument();
    expect(screen.queryByText("E:\\EducatraK")).not.toBeInTheDocument();
  });

  it("persists the daily time and sign-out setting through the Live API", async () => {
    let settings = { time: "16:00", signOutBackup: true };
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input) === "/sanctum/csrf-cookie") return { ok: true, status: 204, json: async () => ({}) };
      if (init?.method === "PUT") settings = JSON.parse(String(init.body)) as typeof settings;
      return { ok: true, status: 200, json: async () => ({ data: settings }) };
    });
    vi.stubGlobal("fetch", fetchMock);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={client}><MemoryRouter><BackupSettingsPage /></MemoryRouter></QueryClientProvider>);

    const time = await screen.findByLabelText("Daily backup time");
    fireEvent.change(time, { target: { value: "17:30" } });
    fireEvent.click(screen.getByRole("checkbox", { name: /Back up automatically when a user signs out/i }));
    fireEvent.click(screen.getByRole("button", { name: "Save settings" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/settings/backup", expect.objectContaining({ method: "PUT", body: JSON.stringify({ time: "17:30", signOutBackup: false }) })));
    expect(await screen.findByText("Backup settings saved.")).toBeInTheDocument();
  });
});
