import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { listNotificationLogs, retryNotification } from "@/api/notificationApi";
import { LiveNotificationLog } from "@/features/operations/LiveNotificationLog";

vi.mock("@/api/notificationApi", () => ({ listNotificationLogs: vi.fn(), retryNotification: vi.fn() }));

const cashier = { id: "cashier-1", name: "Casey Cashier", role: "cashier" as const };

function CurrentSearch() {
  return <output>{useLocation().search}</output>;
}

describe("live notification log", () => {
  beforeEach(() => {
    vi.mocked(listNotificationLogs).mockResolvedValue({
    data: [{
      id: "notification-1",
      studentId: "student-1",
      lrn: "SAMPLE-8001",
      studentName: "Casey Sample Student",
      paymentId: "payment-1",
      channel: "email",
      recipient: "guardian@example.test",
      type: "payment_confirmation",
      status: "queued",
      attempts: 1,
      failureReason: null,
      loadFeeCents: null,
      createdAt: "2026-10-24T10:00:00Z",
      sentAt: null,
    }],
    currentPage: 1,
    lastPage: 1,
    total: 1,
    perPage: 10,
    availableReminderChannels: ["email"],
    reminderUnavailableReason: null,
    });
  });
  afterEach(() => vi.unstubAllEnvs());

  it("shows persisted attempts and applies delivery and student filters", async () => {
    const user = userEvent.setup();
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter><LiveNotificationLog user={cashier} /><CurrentSearch /></MemoryRouter></QueryClientProvider>);

    expect(await screen.findByText("Casey Sample Student")).toBeInTheDocument();
    expect(screen.getByText(/does not confirm delivery/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^Filter/ }));
    await user.click(screen.getByRole("button", { name: "Status" }));
    await user.click(screen.getByRole("menuitemradio", { name: "Failed" }));
    await user.type(screen.getByLabelText("Student name or number"), "SAMPLE-8001");
    await user.click(screen.getByRole("button", { name: "Apply filters" }));

    await waitFor(() => expect(listNotificationLogs).toHaveBeenLastCalledWith({ status: "failed", student: "SAMPLE-8001", page: 1, perPage: 10 }));
    expect(screen.getByText("?status=failed&student=SAMPLE-8001")).toBeInTheDocument();
  });

  it("loads the failed filter from the consolidated notification workspace URL", async () => {
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={["/followup?view=notifications&status=failed"]}><LiveNotificationLog user={cashier} /></MemoryRouter></QueryClientProvider>);

    await waitFor(() => expect(listNotificationLogs).toHaveBeenCalledWith({ status: "failed", page: 1, perPage: 10 }));
    fireEvent.click(screen.getByRole("button", { name: /^Filter/ }));
    expect(screen.getByRole("button", { name: "Status" })).toHaveTextContent("Failed");
  });

  it("opens a notification entry from the functional action button", async () => {
    const user = userEvent.setup();
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={["/followup?view=notifications"]}><LiveNotificationLog user={cashier} /></MemoryRouter></QueryClientProvider>);

    await user.click(await screen.findByRole("button", { name: "View entry" }));

    const dialog = screen.getByRole("dialog", { name: "Notification entry" });
    expect(dialog).toHaveTextContent("Casey Sample Student");
    expect(dialog).toHaveTextContent("guardian@example.test");
    expect(dialog).toHaveTextContent("Delivery record");
    expect(screen.getByText("Queued")).toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Notification entry" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "View entry" }));
    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog", { name: "Notification entry" })).not.toBeInTheDocument();
  });

  it("keeps retry unavailable when no delivery provider is configured", async () => {
    vi.mocked(listNotificationLogs).mockResolvedValue({
      data: [{
        id: "notification-failed",
        studentId: "student-1",
        lrn: "SAMPLE-8001",
        studentName: "Casey Sample Student",
        paymentId: null,
        channel: "email",
        recipient: "guardian@example.test",
        type: "reminder",
        status: "failed",
        attempts: 1,
        failureReason: "Provider unavailable.",
        loadFeeCents: null,
        createdAt: "2026-10-24T10:00:00Z",
        sentAt: null,
      }],
      currentPage: 1,
      lastPage: 1,
      total: 1,
      perPage: 10,
      availableReminderChannels: [],
      reminderUnavailableReason: "Configure an outbound email provider or Twilio on the server to send reminders.",
    });
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter><LiveNotificationLog user={cashier} /></MemoryRouter></QueryClientProvider>);

    expect(await screen.findByText("Configure an outbound email provider or Twilio on the server to send reminders.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
    expect(retryNotification).not.toHaveBeenCalled();
  });

  it("shows retry only when that channel has a configured delivery provider", async () => {
    vi.mocked(listNotificationLogs).mockResolvedValue({
      data: [{
        id: "notification-failed",
        studentId: "student-1",
        lrn: "SAMPLE-8001",
        studentName: "Casey Sample Student",
        paymentId: null,
        channel: "email",
        recipient: "guardian@example.test",
        type: "reminder",
        status: "failed",
        attempts: 1,
        failureReason: "Provider unavailable.",
        loadFeeCents: null,
        createdAt: "2026-10-24T10:00:00Z",
        sentAt: null,
      }],
      currentPage: 1,
      lastPage: 1,
      total: 1,
      perPage: 10,
      availableReminderChannels: ["email"],
      reminderUnavailableReason: null,
    });
    vi.spyOn(window, "confirm").mockReturnValue(true);
    vi.mocked(retryNotification).mockResolvedValue({ data: {
      id: "notification-failed",
      studentId: "student-1",
      lrn: "SAMPLE-8001",
      studentName: "Casey Sample Student",
      paymentId: null,
      channel: "email",
      recipient: "guardian@example.test",
      type: "reminder",
      status: "queued",
      attempts: 2,
      failureReason: null,
      loadFeeCents: null,
      createdAt: "2026-10-24T10:00:00Z",
      sentAt: null,
    } });
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter><LiveNotificationLog user={cashier} /></MemoryRouter></QueryClientProvider>);

    fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
    await waitFor(() => expect(vi.mocked(retryNotification).mock.calls[0]?.[0]).toBe("notification-failed"));
  });
});
