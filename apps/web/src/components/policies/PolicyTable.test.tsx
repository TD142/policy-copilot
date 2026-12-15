// @vitest-environment jsdom
import type { Coverage, DocumentSummary } from "@policy-copilot/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, describe, expect, it } from "vitest";
import type { PolicyCounts } from "@policy-copilot/core";
import { Theme } from "../ui/index.ts";
import { PolicyTable } from "./PolicyTable.tsx";

const doc: DocumentSummary = {
  id: "d1",
  title: "Access Control Policy",
  createdAt: "2026-12-01T09:00:00.000Z",
  updatedAt: "2026-12-01T09:00:00.000Z",
};
const status: Coverage["policies"][number] = {
  id: "d1",
  title: doc.title,
  analysis: "stale",
  analysedAt: "2026-12-02T09:00:00.000Z",
};
const counts: PolicyCounts = { covered: 9, partial: 4, gaps: 3 };

/** The table on the home route, with a policy route that shows where a click went. */
const renderTable = (docs: DocumentSummary[] = [doc]) => {
  const router = createMemoryRouter([
    {
      path: "/",
      element: (
        <PolicyTable
          docs={docs}
          statuses={new Map([[doc.id, status]])}
          counts={new Map([[doc.id, counts]])}
        />
      ),
    },
    { path: "/documents/:id", element: <p>Opened policy</p> },
  ]);
  // The row's rename and delete dialogs hold mutations; nothing here runs them.
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Theme>
        <RouterProvider router={router} />
      </Theme>
    </QueryClientProvider>,
  );
  return router;
};

afterEach(cleanup);

describe("PolicyTable", () => {
  it("shows the counts, flags gaps and an out-of-date analysis", () => {
    renderTable();
    expect(screen.getByRole("link", { name: doc.title })).toBeTruthy();
    expect(screen.getByText("9")).toBeTruthy();
    expect(screen.getByText("Edited since")).toBeTruthy();
  });

  it("opens the policy when any part of the row is clicked", () => {
    const router = renderTable();
    fireEvent.click(screen.getByText("4"));
    expect(router.state.location.pathname).toBe("/documents/d1");
  });

  it("leaves the row menu to itself", () => {
    const router = renderTable();
    fireEvent.click(screen.getByRole("button", { name: `Actions for ${doc.title}` }));
    expect(router.state.location.pathname).toBe("/");
  });

  it("says so when nothing matches", () => {
    renderTable([]);
    expect(screen.getByText("No policies match.")).toBeTruthy();
  });
});
