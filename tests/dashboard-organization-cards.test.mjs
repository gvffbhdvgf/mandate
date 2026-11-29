import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const dashboard = await readFile(new URL("../app/dashboard/page.tsx", import.meta.url), "utf8");
const icons = await readFile(new URL("../app/components/ui-icon.tsx", import.meta.url), "utf8");
const shell = await readFile(new URL("../app/components/workspace-shell.tsx", import.meta.url), "utf8");
const wizard = await readFile(new URL("../app/organizations/[organizationId]/create-election-form.tsx", import.meta.url), "utf8");
const styles = await readFile(new URL("../app/globals.css", import.meta.url), "utf8");
const login = await readFile(new URL("../app/login/login-form.tsx", import.meta.url), "utf8");
const signup = await readFile(new URL("../app/signup/signup-form.tsx", import.meta.url), "utf8");
const publicBallot = await readFile(new URL("../app/public-vote/[slug]/public-paid-ballot.tsx", import.meta.url), "utf8");
const finance = await readFile(new URL("../app/organizations/[organizationId]/finance/page.tsx", import.meta.url), "utf8");
const results = await readFile(new URL("../app/results/[electionId]/page.tsx", import.meta.url), "utf8");

test("organization cards hide internal slugs while preserving stable organization routes", () => {
  assert.ok(dashboard.includes('href={`/organizations/${organization.id}`}'));
  assert.ok(!dashboard.includes("{organization.slug}"));
  assert.ok(dashboard.includes("Organization workspace"));
});

test("dashboard and shared navigation use the centralized Lucide icon system", () => {
  assert.ok(dashboard.includes('AppIcon name="building"'));
  assert.ok(!dashboard.includes("DashboardIcon"));
  assert.ok(!dashboard.includes("<svg"));
  assert.ok(icons.includes('from "lucide-react"'));
  assert.ok(icons.includes("LayoutDashboard"));
  assert.ok(icons.includes("Vote"));
  assert.ok(icons.includes("UsersRound"));
  assert.ok(shell.includes("navigationIcon(item.label)"));
  assert.ok(shell.includes("<AppIcon"));
});

test("election wizard actions have consistent icons and truthful pending states", () => {
  assert.ok(wizard.includes('AppIcon name="plus"'));
  assert.ok(wizard.includes('AppIcon name="loader"'));
  assert.ok(wizard.includes("Confirm authority and create election"));
});

test("formal palette, responsive layout and reduced-motion support remain present", () => {
  assert.ok(styles.includes("--forest: #172B4D"));
  assert.ok(styles.includes("--jade: #236B70"));
  assert.ok(styles.includes(".organization-card"));
  assert.ok(styles.includes("@media (max-width:900px)"));
  assert.ok(styles.includes("prefers-reduced-motion"));
});

test("application-wide polish includes focused fields, restrained motion and navigation icon states", () => {
  assert.ok(styles.includes(".workspace-nav-icon"));
  assert.ok(styles.includes(".form-stack input:focus-visible"));
  assert.ok(styles.includes("@keyframes ui-page-enter"));
  assert.ok(styles.includes("@keyframes ui-toast-enter"));
  assert.ok(styles.includes("--ui-normal: 180ms"));
  assert.ok(styles.includes("background-attachment: fixed"));
});


test("authentication, public ballots, finance and published results share Lucide affordances", () => {
  assert.ok(login.includes('AppIcon name="user"'));
  assert.ok(login.includes('AppIcon name="mail"'));
  assert.ok(signup.includes('AppIcon name="loader"'));
  assert.ok(publicBallot.includes('AppIcon name="check"'));
  assert.ok(finance.includes('AppIcon name="credit-card"'));
  assert.ok(finance.includes('AppIcon name="shield"'));
  assert.ok(results.includes('AppIcon name="bar-chart"'));
});

test("the shared icon map includes every icon used by the application", () => {
  const used = new Set();
  for (const source of [dashboard, shell, wizard, login, signup, publicBallot, finance, results]) {
    for (const match of source.matchAll(/AppIcon\s+name="([^"]+)"/g)) used.add(match[1]);
  }
  const declared = new Set([...icons.matchAll(/\| "([^"]+)"/g)].map((match) => match[1]));
  for (const name of used) assert.ok(declared.has(name), "Missing icon mapping: " + name);
});
