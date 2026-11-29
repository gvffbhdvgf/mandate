import Link from "next/link";
import { redirect } from "next/navigation";
import { signOutAction } from "../actions/auth";
import { createSupabaseServerClient } from "../../lib/supabase/server";
import { CreateOrganizationForm } from "./create-organization-form";
import { WorkspaceShell } from "../components/workspace-shell";
import { formatStatusLabel } from "../../lib/ui/presentation";

function DashboardIcon({ name, size = 20 }: { name: "building" | "users" | "plus" | "arrow" | "user"; size?: number }) {
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
    focusable: false as const,
  };

  switch (name) {
    case "building":
      return <svg {...common}><path d="M3 21h18" /><path d="M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16" /><path d="M9 7h1M14 7h1M9 11h1M14 11h1M9 15h1M14 15h1M11 21v-3h2v3" /></svg>;
    case "users":
      return <svg {...common}><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="10" cy="7" r="4" /><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></svg>;
    case "plus":
      return <svg {...common}><path d="M12 5v14M5 12h14" /></svg>;
    case "user":
      return <svg {...common}><circle cx="12" cy="8" r="4" /><path d="M5 21a7 7 0 0 1 14 0" /></svg>;
    case "arrow":
      return <svg {...common}><path d="M7 17 17 7M7 7h10v10" /></svg>;
  }
}

export default async function DashboardPage() {
  const supabase = await createSupabaseServerClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  const { data: organizationRows, error } = await supabase
    .from("organizations")
    .select("id,name,slug,status,created_at")
    .order("created_at", { ascending: false });

  if (error) throw new Error("Could not load your organizations.");
  const organizations = organizationRows ?? [];

  return (
    <WorkspaceShell section="Dashboard" items={[{ label: "Dashboard", href: "/dashboard" }]} activeHref="/dashboard" actions={<form action={signOutAction}><button className="quiet-button">Sign out</button></form>}>
      <main className="dashboard-shell dashboard-shell--workspace">
        <section className="dashboard-intro dashboard-intro--workspace">
          <div className="dashboard-intro-copy">
            <p className="kicker">YOUR WORKSPACE</p>
            <h1>Organization workspaces</h1>
            <p className="muted">Manage your organizations, teams and election activity from one place.</p>
          </div>
          <div className="dashboard-account">
            <span className="dashboard-account-icon"><DashboardIcon name="user" size={18} /></span>
            <span><small>Signed in as</small><strong>{user.email}</strong></span>
          </div>
        </section>

        <section className="dashboard-grid dashboard-grid--workspace">
          <div className="panel organization-panel">
            <div className="panel-heading">
              <div>
                <p className="kicker">ORGANIZATION MANAGEMENT</p>
                <h2>Your organizations</h2>
              </div>
              <span className="organization-count" aria-label={`${organizations.length} organizations`}>{organizations.length}</span>
            </div>
            {organizations.length === 0 ? (
              <div className="empty-state dashboard-empty-state">
                <span className="dashboard-empty-icon"><DashboardIcon name="building" size={22} /></span>
                <h3>Start with your organization</h3>
                <p className="muted">Create a workspace before setting up your first election.</p>
              </div>
            ) : (
              <div className="organization-list organization-card-list">
                {organizations.map((organization) => (
                  <Link
                    className="organization-item organization-card"
                    href={`/organizations/${organization.id}`}
                    key={organization.id}
                    aria-label={`Open ${organization.name} workspace`}
                  >
                    <span className="organization-card-icon"><DashboardIcon name="building" size={21} /></span>
                    <span className="organization-card-copy">
                      <strong>{organization.name}</strong>
                      <small>Organization workspace</small>
                    </span>
                    <span className={`status-pill status-${organization.status}`}>{formatStatusLabel(organization.status)}</span>
                    <span className="organization-card-arrow"><DashboardIcon name="arrow" size={17} /></span>
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div className="panel create-panel create-panel--workspace">
            <span className="create-panel-icon"><DashboardIcon name="plus" size={21} /></span>
            <p className="kicker">GET STARTED</p>
            <h2>Create an organization</h2>
            <p className="muted">Set up a secure workspace for your election team to manage members, candidates and voting.</p>
            <CreateOrganizationForm />
          </div>
        </section>
      </main>
    </WorkspaceShell>
  );
}
