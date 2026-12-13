import { Link, NavLink, Outlet } from "react-router";

const NAV = [
  { to: "/", label: "Policies" },
  { to: "/coverage", label: "Coverage" },
];

export const Layout = () => (
  <div className="min-h-screen">
    <header className="border-b border-line bg-surface/70 backdrop-blur">
      <div className="flex h-12 items-center px-5">
        <Link to="/" className="flex items-baseline gap-2 text-sm font-semibold tracking-tight">
          <span
            aria-hidden
            className="inline-block size-2.5 translate-y-px rounded-[2px] bg-accent"
          />
          Policy Copilot
        </Link>
        <nav className="ml-8 flex gap-5 text-sm">
          {NAV.map(({ to, label }) => (
            <NavLink
              key={to}
              to={to}
              end
              className={({ isActive }) =>
                isActive ? "font-medium text-ink" : "text-muted hover:text-ink"
              }
            >
              {label}
            </NavLink>
          ))}
        </nav>
      </div>
    </header>
    <Outlet />
  </div>
);
