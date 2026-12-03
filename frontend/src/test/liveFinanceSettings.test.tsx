import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { SettingsPage } from "@/features/operations/OperationalPages";

describe("live finance settings", () => {
  beforeEach(() => {
    vi.stubEnv("VITE_DATA_SOURCE", "live");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  function renderSettings(section: "fees" | "plans", editable = false) {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(<QueryClientProvider client={queryClient}><MemoryRouter><SettingsPage section={section} editable={editable} /></MemoryRouter></QueryClientProvider>);
  }

  it("lets Accounting switch between Fees and Plans in live settings", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockImplementation(async (url: string) => {
      if (url === "/api/settings/finance/fees" || url === "/api/settings/finance/plans") {
        return { ok: true, status: 200, json: async () => ({ data: [] }) };
      }
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={queryClient}><MemoryRouter initialEntries={["/settings/fees"]}><Routes>
      <Route path="/settings/fees" element={<SettingsPage section="fees" editable />} />
      <Route path="/settings/plans" element={<SettingsPage section="plans" editable />} />
    </Routes></MemoryRouter></QueryClientProvider>);

    expect(screen.getByRole("tablist", { name: "Finance settings views" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Fees" })).toHaveAttribute("aria-selected", "true");
    await user.click(screen.getByRole("tab", { name: "Plans" }));
    expect(screen.getByRole("heading", { name: "Plans" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Plans" })).toHaveAttribute("aria-selected", "true");
    await user.click(screen.getByRole("tab", { name: "Fees" }));
    expect(screen.getByRole("heading", { name: "Fees" })).toBeInTheDocument();
    expect(screen.getByRole("tablist", { name: "Finance settings views" })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/api/settings/finance/plans", expect.anything());
  });

  it("shows persisted fee schedules to read-only roles without mock edit actions", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ data: [{
        id: "schedule-1",
        schoolYear: "SY sample-current",
        gradeLevel: "Grade 4",
        name: "Grade 4 sample schedule",
        active: true,
        items: [{ id: "fee-1", name: "Tuition (sample)", category: "tuition", amountCents: 250000, required: true, active: true, version: 1 }],
      }] }),
    });
    fetchMock.mockImplementation((url: string) => Promise.resolve(url === "/api/settings/grade-levels?section_view=active"
      ? { ok: true, status: 200, json: async () => ({ data: [{ id: "grade-4", name: "Grade 4", sortOrder: 4, active: true, sections: [] }] }) }
      : { ok: true, status: 200, json: async () => ({ data: [{
        id: "schedule-1", schoolYear: "SY sample-current", gradeLevel: "Grade 4", name: "Grade 4 sample schedule", active: true,
        items: [{ id: "fee-1", name: "Tuition (sample)", category: "tuition", amountCents: 250000, required: true, active: true, version: 1 }],
      }] }) }));
    vi.stubGlobal("fetch", fetchMock);
    renderSettings("fees");

    expect(screen.getByRole("heading", { name: "Fees" })).toBeInTheDocument();
    expect(await screen.findByText(/Grade 4 sample schedule/, { selector: "p" })).toBeInTheDocument();
    expect(screen.getByText("Tuition")).toBeInTheDocument();
    expect(screen.queryByText("tuition")).not.toBeInTheDocument();
    expect(screen.getByText("₱2,500.00")).toBeInTheDocument();
    expect(screen.getByText("These finance settings are read-only for your role.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /add fee item/i })).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/api/settings/finance/fees", expect.objectContaining({ credentials: "include" }));
  });

  it("lets Accounting add the first fee item for a grade without a schedule", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockImplementation(async (url: string, options?: RequestInit) => {
      if (url === "/api/settings/finance/fees") return { ok: true, status: 200, json: async () => ({ data: [] }) };
      if (url === "/api/settings/grade-levels?section_view=active") return { ok: true, status: 200, json: async () => ({ data: [{ id: "grade-6", name: "Grade 6", sortOrder: 6, active: true, sections: [] }] }) };
      if (url === "/api/settings/finance/grades/grade-6/fee-items" && options?.method === "POST") return { ok: true, status: 201, json: async () => ({ data: { id: "fee-first" } }) };
      if (url === "/sanctum/csrf-cookie") return { ok: true, status: 204, json: async () => ({}) };
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    renderSettings("fees", true);

    expect(await screen.findByText("No fee schedule is configured for the current school year.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Add fee item" }));
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Tuition (sample)" } });
    fireEvent.change(screen.getByLabelText("Amount (PHP)"), { target: { value: "1250" } });
    await user.click(screen.getByRole("button", { name: "Add fee item" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/settings/finance/grades/grade-6/fee-items", expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ name: "Tuition (sample)", category: "tuition", amount_cents: 125000, required: true, apply_to_all: false }),
    })));
  });

  it("lets Accounting add a fee item to one grade or all grades", async () => {
    const fetchMock = vi.fn().mockImplementation(async (url: string, options?: RequestInit) => {
      if (url === "/api/settings/finance/fees") {
        return { ok: true, status: 200, json: async () => ({ data: [{
          id: "schedule-1", schoolYear: "SY sample-current", gradeLevel: "Grade 4", name: "Grade 4 sample schedule", active: true, items: [],
        }] }) };
      }
      if (url === "/api/settings/grade-levels?section_view=active") return { ok: true, status: 200, json: async () => ({ data: [{ id: "grade-4", name: "Grade 4", sortOrder: 4, active: true, sections: [] }] }) };
      if (url === "/api/settings/finance/fees/schedule-1/items" && options?.method === "POST") {
        return { ok: true, status: 201, json: async () => ({ data: { id: "fee-2" } }) };
      }
      if (url === "/sanctum/csrf-cookie") return { ok: true, status: 204, json: async () => ({}) };
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    renderSettings("fees", true);

    fireEvent.click(await screen.findByRole("button", { name: "Add fee item" }));
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Materials (sample)" } });
    fireEvent.change(screen.getByLabelText("Amount (PHP)"), { target: { value: "125.50" } });
    fireEvent.click(screen.getByRole("button", { name: "Add fee item" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/settings/finance/fees/schedule-1/items", expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ name: "Materials (sample)", category: "tuition", amount_cents: 12550, required: true, apply_to_all: false }),
    })));
    expect(screen.getByText("New fee items update existing accounts in the selected grade. Revisions create a new version for future accounts.")).toBeInTheDocument();
  });

  it("sends the All grades selection when saving a fee item", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockImplementation(async (url: string, options?: RequestInit) => {
      if (url === "/api/settings/finance/fees") return { ok: true, status: 200, json: async () => ({ data: [{ id: "schedule-1", schoolYear: "SY sample-current", gradeLevel: "Grade 4", name: "Grade 4 sample schedule", active: true, items: [] }] }) };
      if (url === "/api/settings/grade-levels?section_view=active") return { ok: true, status: 200, json: async () => ({ data: [{ id: "grade-4", name: "Grade 4", sortOrder: 4, active: true, sections: [] }] }) };
      if (url === "/api/settings/finance/fees/schedule-1/items" && options?.method === "POST") return { ok: true, status: 201, json: async () => ({ data: { id: "fee-2" } }) };
      if (url === "/sanctum/csrf-cookie") return { ok: true, status: 204, json: async () => ({}) };
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    renderSettings("fees", true);

    await user.click(await screen.findByRole("button", { name: "Add fee item" }));
    await user.click(screen.getByRole("button", { name: "Apply to" }));
    await user.click(await screen.findByRole("menuitemradio", { name: "All grades" }));
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "School supplies (sample)" } });
    fireEvent.change(screen.getByLabelText("Amount (PHP)"), { target: { value: "25" } });
    fireEvent.click(screen.getByRole("button", { name: "Add fee item" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/settings/finance/fees/schedule-1/items", expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ name: "School supplies (sample)", category: "tuition", amount_cents: 2500, required: true, apply_to_all: true }),
    })));
  });

  it("shows persisted plan structure with the versioning rule for managers", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ data: [{
        id: "plan-1",
        name: "Two-part sample plan",
        downPaymentType: "amount",
        downPaymentValue: 25000,
        active: true,
        installments: [{ label: "First installment", sequence: 1, dueDayOffset: 30, percentOfRemainingBasisPoints: 10000 }],
      }] }),
    }));
    renderSettings("plans", true);

    expect(screen.getByRole("heading", { name: "Plans" })).toBeInTheDocument();
    expect(await screen.findByText("Two-part sample plan")).toBeInTheDocument();
    expect(screen.getByText("First installment")).toBeInTheDocument();
    expect(screen.getByText("Revising a plan creates a new version for new accounts only. Existing accounts keep their version.")).toBeInTheDocument();
  });

  it("uses a general API error when finance settings cannot be loaded", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation((url: string) => Promise.resolve(url === "/api/settings/grade-levels?section_view=active"
      ? { ok: true, status: 200, json: async () => ({ data: [{ id: "grade-4", name: "Grade 4", sortOrder: 4, active: true, sections: [] }] }) }
      : {
      ok: false,
      status: 500,
      json: async () => ({}),
    })));
    renderSettings("fees");

    expect(await screen.findByRole("alert")).toHaveTextContent("The request could not be completed. Please try again.");
    expect(screen.queryByText(/payment could not be saved/i)).not.toBeInTheDocument();
  });
});
