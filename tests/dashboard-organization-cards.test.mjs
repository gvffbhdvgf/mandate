import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const dashboard = await readFile(new URL("../app/dashboard/page.tsx", import.meta.url), "utf8");
const styles = await readFile(new URL("../app/globals.css", import.meta.url), "utf8");

test("organization cards hide internal slugs while preserving stable organization routes", () => {
  assert.match(dashboard, /href=\{\`\/organizations\/\$\{organization\.id\}\`\}/);
  assert.doesNotMatch(dashboard, /\{organization\.slug\}/);
  assert.match(dashboard, /Organization workspace/);
});

test("organization cards provide accessible iconography and plain-language status", () => {
  assert.match(dashboard, /DashboardIcon name="building"/);
  assert.match(dashboard, /aria-label=\{\`Open \$\{organization\.name\} workspace\`\}/);
  assert.match(dashboard, /formatStatusLabel\(organization\.status\)/);
});

test("formal palette and responsive dashboard styles are present", () => {
  assert.match(styles, /--forest: #172B4D/);
  assert.match(styles, /--jade: #236B70/);
  assert.match(styles, /\.organization-card/);
  assert.match(styles, /@media \(max-width:900px\)/);
  assert.match(styles, /prefers-reduced-motion/);
});
