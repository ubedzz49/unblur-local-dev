#!/usr/bin/env node
// SAMPLE DATA, local only. Fills the admin revenue dashboard with about four months of generated
// payments so its charts, filters and comparisons have something to show in a demo. Nothing here
// is real usage: every payer and helper is a "Sample learner NN" / "Sample helper NN" account
// whose id starts with eeeeeeee-, and `--remove` deletes all of it again (demo-reset.sh does too).
//
//   node scripts/seed-revenue-sample.mjs            # add (replaces an earlier sample)
//   node scripts/seed-revenue-sample.mjs --remove   # take it all out
//
// Writes straight to Postgres through `docker compose exec`, the same way demo-reset.sh does.
// Refuses to run unless the database looks like the local stack (see the guard below).

import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const composeDir = path.join(here, "..");
const PREFIX = "eeeeeeee";
const DAYS = 120;

function psql(sql) {
  return execFileSync("docker", ["compose", "exec", "-T", "postgres", "sh", "-c", 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d unblur -q -At'], {
    cwd: composeDir,
    input: sql,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
}

const REMOVE = `
DELETE FROM payouts WHERE payment_id IN (SELECT id FROM payments WHERE user_id::text LIKE '${PREFIX}%');
DELETE FROM payments WHERE user_id::text LIKE '${PREFIX}%';
DELETE FROM users WHERE id::text LIKE '${PREFIX}%';
`;

// the local stack only: the compose project must be the one in this folder, and the database
// must hold the demo cast that seed-demo.mjs creates
const guard = psql(`SELECT count(*) FROM users WHERE username IN ('asha-v', 'ravi-kumar')`).trim();
if (guard === "0" && !process.argv.includes("--force")) {
  console.error("This doesn't look like the local demo database (no demo cast). Not touching it.");
  process.exit(1);
}

if (process.argv.includes("--remove")) {
  psql(`BEGIN;${REMOVE}COMMIT;`);
  console.log("sample revenue removed");
  process.exit(0);
}

// a small seeded random generator, so every run makes the same sample
let seed = 20261226;
const rand = () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};
const pick = (weighted) => {
  const total = weighted.reduce((s, [, w]) => s + w, 0);
  let r = rand() * total;
  for (const [v, w] of weighted) if ((r -= w) < 0) return v;
  return weighted[weighted.length - 1][0];
};
const between = (lo, hi) => lo + Math.floor(rand() * (hi - lo + 1));
const hex = (n, width) => n.toString(16).padStart(width, "0");
const sampleId = (kind, n) => `${PREFIX}-0000-4000-8${kind}00-${hex(n, 12)}`;
const uuid = () => [8, 4, 4, 4, 12].map((w) => Array.from({ length: w }, () => hex(Math.floor(rand() * 16), 1)).join("")).join("-");

const HELPERS = Array.from({ length: 14 }, (_, i) => ({ id: sampleId("1", i + 1), name: `Sample helper ${String(i + 1).padStart(2, "0")}`, pull: 1 / (i + 1.5) }));
const LEARNERS = Array.from({ length: 60 }, (_, i) => ({ id: sampleId("2", i + 1), name: `Sample learner ${String(i + 1).padStart(2, "0")}` }));

const SHARE = { resolution: 0.1, seminar_entry: 0.1, gd_organizer: 1, gd_entry: 0, answer_clip: 0.3 };
const REF = { resolution: "booking", seminar_entry: "seminar_registration", gd_organizer: "gd", gd_entry: "gd_participant", answer_clip: "clip_purchase" };

const users = [...HELPERS, ...LEARNERS].map(
  (u, i) => `('${u.id}', '${u.name}', '${u.name.toLowerCase().replace(/ /g, "-")}', 'sample-${i}@example.invalid', '25plus')`,
);

const rows = [];
const payouts = [];
const now = Date.now();
for (let d = DAYS - 1; d >= 0; d--) {
  const day = new Date(now - d * 86_400_000);
  const weekday = day.getDay();
  // grows over the period, busier on weekends and around exams
  const base = 4 + (DAYS - d) * 0.09;
  const count = Math.round(base * (weekday === 0 || weekday === 6 ? 1.35 : 1) * (0.75 + rand() * 0.5));
  for (let k = 0; k < count; k++) {
    const hour = pick([[7, 1], [9, 1], [12, 1], [15, 2], [17, 4], [18, 5], [19, 6], [20, 7], [21, 6], [22, 4], [23, 2]]);
    const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, between(0, 59), between(0, 59));
    if (at.getTime() > now) continue;
    const type = pick([["resolution", 55], ["answer_clip", 20], ["seminar_entry", 12], ["gd_entry", 8], ["gd_organizer", 5]]);
    const credits = type === "resolution" && rand() < 0.18;
    const amount = credits
      ? between(10, 60)
      : { resolution: between(10, 60) * 1000, answer_clip: 1000, seminar_entry: pick([[4900, 3], [9900, 2], [19900, 1]]), gd_entry: pick([[2900, 2], [4900, 2], [9900, 1]]), gd_organizer: 4900 }[type];
    const status = credits ? pick([["completed", 97], ["refunded", 3]]) : pick([["completed", 90], ["refunded", 4], ["failed", 3], ["pending", 3]]);
    const fee = status === "completed" || status === "refunded" ? Math.round(amount * (credits ? 0 : SHARE[type])) : null;
    const helper = pick(HELPERS.map((h) => [h, h.pull]));
    const learner = LEARNERS[between(0, LEARNERS.length - 1)];
    const id = uuid();
    const recipient = type === "gd_organizer" ? null : helper.id;
    rows.push(
      `('${id}', '${learner.id}', ${amount}, '${credits ? "CREDITS" : "INR"}', '${type}', '${REF[type]}', '${uuid()}', ${recipient ? `'${recipient}'` : "NULL"}, ${fee ?? "NULL"}, ${fee === null ? "NULL" : amount - fee}, '${status}', '${at.toISOString()}', '${at.toISOString()}')`,
    );
    if (recipient && fee !== null && amount - fee > 0) {
      // no "held" payouts: the hold sweep would try to settle them against bookings that don't exist
      const payout = status === "refunded" ? "withheld" : "completed";
      payouts.push(`('${recipient}', ${amount - fee}, '${id}', '${payout}', '${at.toISOString()}')`);
    }
  }
}

const chunks = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));
const sql = [
  "BEGIN;",
  REMOVE,
  `INSERT INTO users (id, name, username, email, age_group) VALUES ${users.join(",\n")};`,
  // a person's public card (the admin name lookup) needs a stats row
  `INSERT INTO user_stats (user_id) SELECT id FROM users WHERE id::text LIKE '${PREFIX}%';`,
  ...chunks(rows, 500).map(
    (c) => `INSERT INTO payments (id, user_id, amount_cents, currency, type, reference_type, reference_id, recipient_user_id, platform_fee_cents, recipient_amount_cents, status, created_at, updated_at) VALUES ${c.join(",\n")};`,
  ),
  ...chunks(payouts, 500).map((c) => `INSERT INTO payouts (user_id, amount_cents, payment_id, status, created_at) VALUES ${c.join(",\n")};`),
  "COMMIT;",
].join("\n");
psql(sql);
console.log(`sample revenue: ${rows.length} payments and ${payouts.length} payouts over ${DAYS} days, ${HELPERS.length} sample helpers, ${LEARNERS.length} sample learners`);
