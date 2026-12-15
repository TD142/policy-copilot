import type { ReactNode } from "react";
import { Link, NavLink, Outlet, ScrollRestoration, useMatch } from "react-router";
import { useDocument } from "../queries.ts";
import { MoonIcon, SunIcon } from "@radix-ui/react-icons";
import { applyAppearance, saveAppearance } from "../appearance.ts";
import { Badge, IconButton, useThemeContext } from "./ui/index.ts";

const Icon = ({ children }: { children: ReactNode }) => (
  <svg
    aria-hidden
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.8}
    strokeLinecap="round"
    strokeLinejoin="round"
    className="size-[18px] shrink-0"
  >
    {children}
  </svg>
);

const NAV = [
  {
    to: "/",
    label: "Policies",
    icon: (
      <Icon>
        <path d="M6 3h8l4 4v14H6z" />
        <path d="M14 3v4h4M9 12h6M9 16h6" />
      </Icon>
    ),
  },
  {
    to: "/coverage",
    label: "Coverage",
    icon: (
      <Icon>
        <path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" />
      </Icon>
    ),
  },
];

/** A "P" built from a bar and a bowl, with a green seal: Policy, approved. */
const Logo = () => (
  <svg aria-hidden viewBox="0 0 24 24" className="size-7 shrink-0">
    <rect x="3.5" y="2.5" width="4.5" height="19" rx="1" className="fill-ink" />
    <path d="M8 2.5h3.5a6.25 6.25 0 0 1 0 12.5H8z" className="fill-ink" />
    <circle cx="17" cy="18.25" r="3.25" className="fill-accent" />
  </svg>
);

const Separator = () => (
  <span aria-hidden className="text-line">
    /
  </span>
);

const DocumentCrumb = ({ id }: { id: string }) => {
  const document = useDocument(id);
  return (
    <>
      <Link to="/" className="text-muted hover:text-ink">
        Policies
      </Link>
      <Separator />
      <span className="truncate font-medium">
        {document.isError ? "Not found" : (document.data?.title ?? "…")}
      </span>
    </>
  );
};

/** Where you are, after the app name: the page, or Policies / the policy's title. */
const Breadcrumb = () => {
  const document = useMatch("/documents/:id");
  const coverage = useMatch("/coverage");
  return (
    <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2.5 text-[15px]">
      {document?.params.id ? (
        <DocumentCrumb id={document.params.id} />
      ) : (
        <span className="font-medium">{coverage ? "Coverage" : "Policies"}</span>
      )}
    </nav>
  );
};

const AppearanceToggle = () => {
  const { appearance, onAppearanceChange } = useThemeContext();
  const next = appearance === "dark" ? "light" : "dark";
  return (
    <IconButton
      variant="ghost"
      color="gray"
      aria-label={`Switch to ${next} mode`}
      title={`Switch to ${next} mode`}
      onClick={() => {
        onAppearanceChange(next);
        applyAppearance(next);
        saveAppearance(next);
      }}
    >
      {appearance === "dark" ? <SunIcon /> : <MoonIcon />}
    </IconButton>
  );
};

/**
 * Top bar over a sidebar. On a policy the editor needs the width (A4 page plus the analysis
 * panel), so the sidebar shrinks to icons there.
 */
export const Layout = () => {
  const compact = useMatch("/documents/:id") !== null;

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-line bg-panel px-5">
        <Link
          to="/"
          className="flex shrink-0 items-center gap-2.5 text-base font-semibold tracking-tight"
          aria-label="Policy Copilot"
        >
          <Logo />
          <span className="hidden sm:inline">Policy Copilot</span>
        </Link>
        <Separator />
        <Breadcrumb />
        <div className="ml-auto flex shrink-0 items-center gap-3">
          <Badge variant="outline" color="gray" size="2" className="hidden sm:inline-flex">
            ISO/IEC 27001:2022
          </Badge>
          <AppearanceToggle />
        </div>
      </header>

      <div className="flex">
        <aside
          // Icons only on a policy (the editor needs the width) and on small screens.
          className={`sticky top-14 h-[calc(100vh-3.5rem)] shrink-0 border-r border-line bg-panel py-3 ${compact ? "w-14 px-2" : "w-14 px-2 md:w-56 md:px-3"}`}
        >
          <nav aria-label="Main" className="flex flex-col gap-0.5">
            {NAV.map(({ to, label, icon }) => (
              <NavLink
                key={to}
                to={to}
                end
                aria-label={compact ? label : undefined}
                title={compact ? label : undefined}
                className={({ isActive }) =>
                  `flex h-9 items-center gap-3 rounded-md px-2.5 text-sm ${
                    // A policy belongs under Policies.
                    isActive || (compact && to === "/")
                      ? "bg-accent-soft font-medium text-accent-strong"
                      : "text-muted hover:bg-canvas hover:text-ink"
                  }`
                }
              >
                {icon}
                {!compact && <span className="hidden md:inline">{label}</span>}
              </NavLink>
            ))}
          </nav>
        </aside>
        <div className="min-w-0 flex-1">
          <Outlet />
        </div>
        {/* New pages open at the top; back and forward return to where you were. */}
        <ScrollRestoration />
      </div>
    </div>
  );
};
