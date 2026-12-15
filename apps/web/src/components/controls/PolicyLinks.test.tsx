// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it } from "vitest";
import type { CoverageRow } from "../../analysis.ts";
import { Theme } from "../ui/index.ts";
import { PolicyLinks } from "./PolicyLinks.tsx";

const ids = ["a", "b", "c", "d", "e"];
const titles = new Map(ids.map((id) => [id, `Policy ${id.toUpperCase()}`]));
const row = (gapIn: string[]): CoverageRow => ({
  controlId: "A.5.1",
  status: "gap",
  coveredBy: [],
  gapIn,
  control: { id: "A.5.1", theme: "Organizational", title: "Policies for information security" },
});

const renderLinks = (gapIn: string[]) =>
  render(
    <Theme>
      <MemoryRouter>
        <PolicyLinks row={row(gapIn)} titles={titles} />
      </MemoryRouter>
    </Theme>,
  );

afterEach(cleanup);

describe("PolicyLinks", () => {
  it("shows up to three policies in full", () => {
    renderLinks(["a", "b", "c"]);
    expect(screen.getAllByRole("link")).toHaveLength(3);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("shows the first two of a longer list, and the rest on request", () => {
    renderLinks(ids);
    expect(screen.getAllByRole("link")).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "+3 more" }));
    expect(screen.getAllByRole("link")).toHaveLength(5);
  });
});
