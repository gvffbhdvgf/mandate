import Link from "next/link";
import type { ReactNode } from "react";
import { AppIcon, type AppIconName } from "./ui-icon";

type NavigationItem = { label: string; href: string };

function navigationIcon(label: string): AppIconName {
  const value = label.toLowerCase();
  if (value.includes("dashboard") || value.includes("overview")) return "dashboard";
  if (value.includes("election")) return "elections";
  if (value.includes("voter") || value.includes("register")) return "voters";
  if (value.includes("readiness") || value.includes("setup")) return "settings";
  if (value.includes("lifecycle") || value.includes("schedule")) return "activity";
  if (value.includes("candidate") || value.includes("contest")) return "candidates";
  if (value.includes("result") || value.includes("report")) return "results";
  if (value.includes("wallet") || value.includes("finance") || value.includes("payout")) return "finance";
  if (value.includes("billing") || value.includes("payment")) return "credit-card";
  if (value.includes("member") || value.includes("team") || value.includes("invitation")) return "members";
  if (value.includes("activity") || value.includes("audit")) return "activity";
  if (value.includes("setting")) return "settings";
  return "organization";
}

export function WorkspaceShell({
  children,
  section,
  context,
  items,
  activeHref,
  actions,
}: {
  children: ReactNode;
  section: string;
  context?: string;
  items: NavigationItem[];
  activeHref?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="app-frame">
      <aside className="app-sidebar">
        <Link className="brand" href="/dashboard" aria-label="Mandate workspace home">
          <span className="brand-mark">M</span><span>mandate</span>
        </Link>
        <div className="sidebar-group">
          <p className="sidebar-label">WORKSPACE</p>
          <nav className="workspace-nav" aria-label="Workspace navigation">
            {items.map((item) => (
              <Link
                href={item.href}
                key={item.href}
                className={`workspace-nav-link${activeHref === item.href ? " is-active" : ""}`}
                aria-current={activeHref === item.href ? "page" : undefined}
              >
                <span className="workspace-nav-icon"><AppIcon name={navigationIcon(item.label)} size={17} /></span>
                {item.label}
              </Link>
            ))}
          </nav>
        </div>
        <div className="sidebar-footer">
          <span className="sidebar-footer-mark"><AppIcon name="shield" size={16} /></span>
          <span><strong>Clear process.</strong><small>Confident decisions.</small></span>
        </div>
      </aside>
      <div className="app-main">
        <header className="app-topbar">
          <div className="app-topbar-title">
            <p className="app-context">{section}</p>
            {context && <p className="app-context-meta">{context}</p>}
          </div>
          <div className="app-topbar-actions">{actions}</div>
        </header>
        <div className="app-content" id="main-content" tabIndex={-1}>{children}</div>
      </div>
    </div>
  );
}
