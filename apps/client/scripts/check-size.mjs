// Fails when the first download of the web app (the entry script) grows past the budget.
// Phones on slow connections should see the menu quickly; big screens load on demand.
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const BUDGET_KB = 500;
const dist = join(import.meta.dirname, "..", "dist");
const html = readFileSync(join(dist, "index.html"), "utf8");
const entry = html.match(/<script[^>]*type="module"[^>]*src="\.?\/?([^"]+\.js)"/)?.[1];
if (!entry) {
  console.error("check-size: no entry script found in dist/index.html — build first (npm run build -w apps/client).");
  process.exit(1);
}
const kb = statSync(join(dist, entry)).size / 1000;
const line = `entry ${entry}: ${kb.toFixed(1)} kB (budget ${BUDGET_KB} kB)`;
if (kb > BUDGET_KB) {
  console.error(`check-size: too big — ${line}`);
  process.exit(1);
}
console.log(`check-size: ok — ${line}`);
