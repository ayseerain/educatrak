import { act, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ViewTabs } from "@/components/ui/ViewTabs";

afterEach(() => vi.unstubAllGlobals());

it("keeps the selected indicator aligned when a tab strip expands after its first render", () => {
  let onResize: ResizeObserverCallback = () => {};
  const observe = vi.fn();
  const disconnect = vi.fn();
  vi.stubGlobal("ResizeObserver", class {
    constructor(callback: ResizeObserverCallback) { onResize = callback; }
    observe = observe;
    disconnect = disconnect;
  });

  const { container, unmount } = render(<ViewTabs label="School year views resize test" items={[
    { key: "active", label: "Active", selected: true },
    { key: "archived", label: "Archived", selected: false },
  ]} />);
  const track = screen.getByRole("tablist", { name: "School year views resize test" });
  const selected = within(track).getByRole("tab", { name: "Active" });
  expect(observe).toHaveBeenCalledWith(track);
  expect(observe).toHaveBeenCalledWith(selected);

  let width = 146;
  Object.defineProperty(selected, "offsetLeft", { configurable: true, get: () => 5 });
  Object.defineProperty(selected, "offsetWidth", { configurable: true, get: () => width });
  act(() => onResize([], {} as ResizeObserver));
  const indicator = container.querySelector("[aria-hidden='true']") as HTMLElement;
  expect(indicator).toHaveStyle({ width: "146px", transform: "translateX(5px)" });

  width = 580;
  act(() => onResize([], {} as ResizeObserver));
  expect(indicator).toHaveStyle({ width: "580px", transform: "translateX(5px)" });
  unmount();
  expect(disconnect).toHaveBeenCalledOnce();
});
