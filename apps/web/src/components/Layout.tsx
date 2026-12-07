import { Link, Outlet } from "react-router";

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
      </div>
    </header>
    <Outlet />
  </div>
);
