import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const dashboard = await readFile(new URL("../app/dashboard/page.tsx", import.meta.url), "utf8");
const styles = await readFile(new URL("../app/globals.css", import.meta.url), "utf8");

test("organization cards hide internal slugs while preserving stable organization routes", () => {
  assert.ok(dashboard.includes('href={`/organizations/${organization.id}`}'));
  assert.ok(!dashboard.includes("{organization.slug}"));
  assert.ok(dashboard.includes("Organization workspace"));
});

test("organization cards provide accessible iconography and plain-language status", () => {
  assert.ok(dashboard.includes('DashboardIcon name="building"'));
  assert.ok(dashboard.includes('aria-label={`Open ${organization.name} workspace`}'));
  assert.ok(dashboard.includes("formatStatusLabel(organization.status)"));
});

test("formal palette and responsive dashboard styles are present", () => {
  assert.ok(styles.includes("--forest: #172B4D"));
  assert.ok(styles.includes("--jade: #236B70"));
  assert.ok(styles.includes(".organization-card"));
  assert.ok(styles.includes("@media (max-width:900px)"));
  assert.ok(styles.includes("prefers-reduced-motion"));
});
