import Link from "next/link";
import { redirect } from "next/navigation";
import { signOutAction } from "../actions/auth";
import { createSupabaseServerClient } from "../../lib/supabase/server";
import { CreateOrganizationForm } from "./create-organization-form";
import { WorkspaceShell } from "../components/workspace-shell";
import { formatStatusLabel } from "../../lib/ui/presentation";
import { AppIcon } from "../components/ui-icon";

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
    <WorkspaceShell section="Dashboard" items={[{ label: "Dashboard", href: "/dashboard" }]} activeHref="/dashboard" actions={<form action={signOutAction}><button className="quiet-button"><AppIcon name="logout" size={15} /> Sign out</button></form>}>
      <main className="dashboard-shell dashboard-shell--workspace">
        <section className="dashboard-intro dashboard-intro--workspace">
          <div className="dashboard-intro-copy">
            <p className="kicker">YOUR WORKSPACE</p>
            <h1>Organization workspaces</h1>
            <p className="muted">Manage your organizations, teams and election activity from one place.</p>
          </div>
          <div className="dashboard-account">
            <span className="dashboard-account-icon"><AppIcon name="user" size={18} /></span>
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
                <span className="dashboard-empty-icon"><AppIcon name="building" size={22} /></span>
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
                    <span className="organization-card-icon"><AppIcon name="building" size={21} /></span>
                    <span className="organization-card-copy">
                      <strong>{organization.name}</strong>
                      <small>Organization workspace</small>
                    </span>
                    <span className={`status-pill status-${organization.status}`}>{formatStatusLabel(organization.status)}</span>
                    <span className="organization-card-arrow"><AppIcon name="arrow-up-right" size={17} /></span>
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div className="panel create-panel create-panel--workspace">
            <span className="create-panel-icon"><AppIcon name="plus" size={21} /></span>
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
