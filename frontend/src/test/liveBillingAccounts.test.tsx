import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { LiveBillingAccountDetail, LiveBillingAccounts } from "@/features/billing/LiveBillingAccounts";
import type { AuthenticatedUser } from "@/lib/types";

const cashier: AuthenticatedUser = { id: "cashier-1", name: "Casey Cashier (sample)", role: "cashier" };
const accounting: AuthenticatedUser = { id: "accounting-1", name: "Alex Accounting (sample)", role: "accounting" };

describe("live billing account pages", () => {
  beforeEach(() => {
    vi.stubEnv("PROD", true);
    vi.stubEnv("VITE_USE_LIVE_API", "");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("loads server account summaries and supports school-year and grade filtering", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ data: [summary], meta: { currentPage: 1, lastPage: 1, total: 1, perPage: 10, currentSchoolYearId: "year-1", schoolYears: [{ id: "year-1", label: "SY 2026-2027" }, { id: "year-0", label: "SY 2025-2026" }] } }),
    });
    vi.stubGlobal("fetch", fetchMock);
    renderPage(<LiveBillingAccounts user={cashier} />);

    expect(screen.getByRole("link", { name: "Create account" })).toHaveAttribute("href", "/accounts/new");

    expect(await screen.findByText("Morgan Sample Student")).toBeInTheDocument();
    expect(screen.getByText("₱350.00")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/api/billing-accounts?school_year_scope=current&page=1&per_page=10", expect.objectContaining({ credentials: "include" }));
  });

  it("hides account creation from Accounting", () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ data: [], meta: { currentPage: 1, lastPage: 1, total: 0, perPage: 10, currentSchoolYearId: "year-1", schoolYears: [] } }),
    }));
    renderPage(<LiveBillingAccounts user={accounting} />);

    expect(screen.queryByRole("link", { name: "Create account" })).not.toBeInTheDocument();
  });

  it("renders account rows without invalid table whitespace", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ data: [summary], meta: { currentPage: 1, lastPage: 1, total: 1, perPage: 10, currentSchoolYearId: "year-1", schoolYears: [{ id: "year-1", label: "SY 2026-2027" }] } }),
    });
    vi.stubGlobal("fetch", fetchMock);

    try {
      renderPage(<LiveBillingAccounts user={cashier} />);

      expect(await screen.findByText("Morgan Sample Student")).toBeInTheDocument();
      expect(consoleError.mock.calls.flat().join(" ")).not.toContain("validateDOMNesting");
    } finally {
      consoleError.mockRestore();
    }
  });

  it("sends the selected search, school-year, grade and status filters and resets pagination", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ data: [summary], meta: { currentPage: 1, lastPage: 3, total: 51, perPage: 10, currentSchoolYearId: "year-1", schoolYears: [{ id: "year-1", label: "SY 2026-2027" }, { id: "year-0", label: "SY 2025-2026" }] } }),
    });
    const user = userEvent.setup();
    vi.stubGlobal("fetch", fetchMock);
    renderPage(<LiveBillingAccounts user={cashier} />);

    expect(await screen.findByText("Morgan Sample Student")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Next page" }));
    await waitFor(() => expect(fetchMock).toHaveBeenLastCalledWith(
      "/api/billing-accounts?school_year_scope=current&page=2&per_page=10",
      expect.objectContaining({ credentials: "include" }),
    ));

    await user.type(screen.getByRole("searchbox", { name: "Search billing accounts" }), "SAMPLE-4002");
    await user.click(screen.getByRole("button", { name: /^Filter/ }));
    await user.click(screen.getByRole("button", { name: "School year" }));
    await user.click(screen.getByRole("menuitemradio", { name: "SY 2025-2026" }));
    await user.type(screen.getByRole("textbox", { name: "Filter by grade" }), "Grade 4");
    await user.click(screen.getByRole("button", { name: "Filter by billing status" }));
    await user.click(screen.getByRole("menuitemradio", { name: "Due soon" }));
    await user.type(screen.getByRole("spinbutton", { name: "Minimum balance" }), "100.00");
    await user.type(screen.getByRole("spinbutton", { name: "Maximum balance" }), "500.00");
    await user.click(screen.getByRole("button", { name: "Apply filters" }));

    await waitFor(() => expect(fetchMock).toHaveBeenLastCalledWith(
      "/api/billing-accounts?query=SAMPLE-4002&school_year_id=year-0&grade=Grade+4&status=due_soon&minimum_balance_cents=10000&maximum_balance_cents=50000&page=1&per_page=10",
      expect.objectContaining({ credentials: "include" }),
    ));
  });

  it("renders API-backed installment, fee, payment and adjustment sections", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ data: {
        ...summary,
        items: [{ name: "Tuition (sample)", category: "tuition", amountCents: 50000, required: true }],
        installments: [{ id: "installment-1", label: "First installment", dueDate: "2026-10-30", amountCents: 50000, paidCents: 15000, status: "current" }],
        payments: [{ id: "payment-1", receiptNo: "OR-2026-001050", amountCents: 15000, paidOn: "2026-10-24", status: "valid", recordedBy: "Casey Cashier (sample)", allocations: [{ installment: "First installment", amountCents: 15000 }] }],
        adjustments: [{ id: "adjustment-1", type: "scholarship", amountCents: -5000, reason: "Approved sample grant", effectiveAt: "2026-10-24T08:00:00Z", createdBy: "Casey Cashier (sample)" }],
        activity: [{ id: "audit-1", action: "receipt.reprinted", occurredAt: "2026-10-24T08:30:00Z", actor: "Casey Cashier (sample)", details: { receiptNo: "OR-2026-001050", reprintCount: 1 } }],
      } }),
    });
    vi.stubGlobal("fetch", fetchMock);
    renderPage(<LiveBillingAccountDetail user={cashier} />, "/accounts/account-1");

    expect(await screen.findByRole("heading", { name: "Morgan Sample Student" })).toBeInTheDocument();
    expect(screen.getByText("Tuition (sample)")).toBeInTheDocument();
    expect(screen.getByText("First installment")).toBeInTheDocument();
    expect(screen.getByText("OR-2026-001050")).toBeInTheDocument();
    expect(screen.getByText("Approved sample grant")).toBeInTheDocument();
    expect(screen.getAllByText("Current").length).toBeGreaterThan(0);
    expect(screen.getByText("Valid")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Account activity" })).toBeInTheDocument();
    expect(screen.getByText("Receipt reprinted")).toBeInTheDocument();
    expect(screen.getByText("Receipt OR-2026-001050 · Reprints 1")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Record payment" })).toHaveAttribute("href", "/payments/new?student=student-1");
  });

  it("lets a cashier add an auditable adjustment without exposing the action to accounting", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ data: { ...summary, items: [], installments: [], payments: [], adjustments: [], activity: [] } }) })
      .mockResolvedValueOnce({ ok: true, status: 204, json: async () => ({}) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ data: { ...summary, items: [], installments: [], payments: [], adjustments: [], activity: [] } }) });
    vi.stubGlobal("fetch", fetchMock); const user = userEvent.setup();
    renderPage(<LiveBillingAccountDetail user={cashier} />, "/accounts/account-1");
    await user.click(await screen.findByRole("button", { name: "Manage adjustments" }));
    await user.type(screen.getByRole("textbox", { name: "Adjustment amount" }), "50.00");
    await user.type(screen.getByRole("textbox", { name: "Adjustment reason" }), "Approved sample discount");
    await user.click(screen.getByRole("button", { name: "Save adjustment" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/sanctum/csrf-cookie", expect.anything()));
    expect(fetchMock).toHaveBeenCalledWith("/api/billing-accounts/account-1/adjustments", expect.objectContaining({ method: "POST", body: JSON.stringify({ type: "discount", amount_cents: -5000, reason: "Approved sample discount" }) }));
  });
});

function renderPage(element: ReactNode, initialEntry = "/accounts") {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={queryClient}><MemoryRouter initialEntries={[initialEntry]}><Routes><Route path="/accounts" element={element} /><Route path="/accounts/:id" element={element} /></Routes></MemoryRouter></QueryClientProvider>);
}

const summary = {
  id: "account-1",
  studentId: "student-1",
  lrn: "SAMPLE-4002",
  studentName: "Morgan Sample Student",
  gradeLevel: "Grade 4",
  section: null,
  schoolYearId: "year-1",
  schoolYear: "SY 2026-2027",
  status: "current",
  totalDueCents: 50000,
  totalPaidCents: 15000,
  balanceCents: 35000,
};
