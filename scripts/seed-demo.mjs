// Seeds a small, believable cast for demos through the public API: helpers with expertise,
// learners with open doubts, upcoming seminars and group discussions. Run after
// scripts/demo-reset.sh against a stack in NODE_ENV=development (OTP codes come back in the
// response). Earned stats (minutes resolved, ratings) can only come from real sessions, so they
// are set directly in Postgres and are demo data, not usage.
//
//   node scripts/seed-demo.mjs            (BASE defaults to http://localhost:8088)
//   ASHA_TOKEN=... RAVI_TOKEN=...          reuse existing demo accounts instead of creating them
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const BASE = process.env.BASE || "http://localhost:8088";
const LOCAL_DEV = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

async function api(method, url, token, json) {
  const res = await fetch(`${BASE}/api${url}`, {
    method,
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: json ? JSON.stringify(json) : undefined,
  });
  const text = await res.text();
  let body;
  try { body = JSON.parse(text); } catch { body = text; }
  if (res.status >= 400) throw new Error(`${method} ${url} -> ${res.status} ${text.slice(0, 200)}`);
  return body;
}

function sql(q) {
  execSync(`docker compose exec -T postgres sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d unblur -q'`, { cwd: LOCAL_DEV, input: q });
}

const sub = (token) => JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString()).sub;

async function signIn(phone) {
  const send = await api("POST", "/auth/otp/send", null, { identifier: phone });
  const verify = await api("POST", "/auth/otp/verify", null, { identifier: phone, otp: send.otp });
  return verify.token;
}

// expertise level ids by "Type|Level"
async function levels(token) {
  const options = await api("GET", "/expertise-options", token);
  const map = new Map();
  for (const t of options) for (const l of t.levels ?? []) map.set(`${t.name}|${l.name}`, l.id);
  return map;
}

const at = (days, hour, minute = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
};

const PEOPLE = [
  { key: "ravi", phone: "9000000101", name: "Ravi Kumar", username: "ravi-kumar", ageGroup: "25plus", persona: "mentor",
    bio: "Maths teacher for 9 years. I like turning 'I don't get it' into 'oh, that's it?'",
    expertise: ["Mathematics|Higher Secondary — Science (Class 11-12)", "JEE Main|Maths", "JEE Advanced|Maths"],
    stats: { minutesResolved: 420, avgRating: 4.8, ratingCount: 31 } },
  { key: "priya", phone: "9000000102", name: "Dr. Priya Menon", username: "dr-priya", ageGroup: "25plus", persona: "mentor",
    bio: "MBBS, now teaching NEET biology. Genetics is my favourite thing to untangle.",
    expertise: ["NEET|Biology", "Biology|Higher Secondary — PCB (Class 11-12)"],
    stats: { minutesResolved: 365, avgRating: 4.9, ratingCount: 24 } },
  { key: "kabir", phone: "9000000103", name: "Kabir Shah", username: "kabir-codes", ageGroup: "25plus", persona: "professional",
    bio: "Backend engineer. Happy to help with DSA, interviews and GATE CS.",
    expertise: ["Data Structures and Algorithms|Engineering (B.Tech CS)", "GATE|Computer Science"],
    stats: { minutesResolved: 190, avgRating: 4.6, ratingCount: 14 } },
  { key: "ananya", phone: "9000000104", name: "Ananya Rao", username: "ananya-rao", ageGroup: "18to24", persona: "student",
    bio: "Final-year B.Com. Accounts and economics doubts welcome.",
    expertise: ["Accountancy|Higher Secondary — Commerce", "Economics|Higher Secondary — Commerce"],
    stats: { minutesResolved: 130, avgRating: 4.7, ratingCount: 9 } },
  { key: "meera", phone: "9000000105", name: "Meera Iyer", username: "meera-writes", ageGroup: "18to24", persona: "student",
    bio: "English literature student. Essays, grammar, poetry analysis.",
    expertise: ["English|Higher Secondary (Class 11-12)", "English|High School (Class 9-10)"],
    stats: { minutesResolved: 45, avgRating: 4.5, ratingCount: 4, minutesListener: 70 } },
  { key: "asha", phone: "9000000106", name: "Asha Verma", username: "asha-v", ageGroup: "18to24", persona: "student",
    bio: "Class 12, preparing for JEE.", expertise: [], stats: { minutesListener: 60 } },
  { key: "arjun", phone: "9000000107", name: "Arjun Patel", username: "arjun-p", ageGroup: "13to17", persona: "student",
    bio: "", expertise: [], stats: { minutesListener: 55 } },
  { key: "sara", phone: "9000000108", name: "Sara Khan", username: "sara-k", ageGroup: "18to24", persona: "student",
    bio: "", expertise: [], stats: {} },
  { key: "rohan", phone: "9000000109", name: "Rohan Das", username: "rohan-d", ageGroup: "18to24", persona: "student",
    bio: "", expertise: [], stats: { minutesListener: 90 } },
];

const DOUBTS = [
  { by: "asha", title: "Why does integration by parts need the LIATE order?", levels: ["Mathematics|Higher Secondary — Science (Class 11-12)"],
    description: "I can do the formula but I keep picking the wrong u. Is LIATE a rule or just a shortcut?" },
  { by: "arjun", title: "Limits: why is sin(x)/x equal to 1 as x goes to 0?", levels: ["JEE Main|Maths"],
    description: "Our teacher said to just remember it. I want to see why." },
  { by: "sara", title: "Difference between codominance and incomplete dominance", levels: ["NEET|Biology"],
    description: "Both give a mix of the parents, so how do I tell them apart in a question?" },
  { by: "rohan", title: "When do I use BFS instead of DFS?", levels: ["Data Structures and Algorithms|Engineering (B.Tech CS)"],
    description: "For shortest path questions I keep getting the wrong answer with DFS." },
  { by: "asha", title: "Depreciation: straight line vs written down value", levels: ["Accountancy|Higher Secondary — Commerce"],
    description: "Which one does the exam expect when the question doesn't say?" },
  { by: "arjun", title: "How do I start a formal letter to the editor?", levels: ["English|High School (Class 9-10)"],
    description: "I always lose marks on format." },
  { by: "sara", title: "Mendel's dihybrid cross ratio keeps coming out wrong", levels: ["Biology|Higher Secondary — PCB (Class 11-12)"],
    description: "I get 9:3:3:1 sometimes and 3:1 other times with the same parents. What am I mixing up?" },
];

async function main() {
  const tokens = {};
  const ids = {};
  for (const p of PEOPLE) {
    const reuse = process.env[`${p.key.toUpperCase()}_TOKEN`];
    const token = reuse || (await signIn(p.phone));
    tokens[p.key] = token;
    ids[p.key] = sub(token);
    await api("PATCH", "/users/me", token, { name: p.name, bio: p.bio || undefined, ageGroup: p.ageGroup, persona: p.persona });
    await api("PATCH", "/users/me", token, { username: p.username }).catch((e) => console.warn(`username for ${p.name}: ${e.message}`));
  }
  const lv = await levels(tokens.asha);
  const level = (k) => {
    const id = lv.get(k);
    if (!id) throw new Error(`no expertise level ${k}`);
    return id;
  };

  for (const p of PEOPLE) {
    for (const e of p.expertise) {
      const [typeName] = e.split("|");
      const typeId = (await api("GET", "/expertise-options", tokens[p.key])).find((t) => t.name === typeName)?.id;
      await api("POST", "/users/me/expertise", tokens[p.key], { expertiseTypeId: typeId, expertiseLevelId: level(e) }).catch((err) => {
        if (!/ 409 /.test(err.message)) throw err; // a reused account may already have it
      });
    }
    const s = { minutesResolved: 0, avgRating: 0, ratingCount: 0, minutesListener: 0, ...p.stats };
    sql(`INSERT INTO user_stats (user_id, minutes_resolved, avg_rating, rating_count, minutes_listener)
         VALUES ('${ids[p.key]}', ${s.minutesResolved}, ${s.avgRating}, ${s.ratingCount}, ${s.minutesListener})
         ON CONFLICT (user_id) DO UPDATE SET minutes_resolved = EXCLUDED.minutes_resolved, avg_rating = EXCLUDED.avg_rating,
           rating_count = EXCLUDED.rating_count, minutes_listener = EXCLUDED.minutes_listener;`);
  }
  console.log(`people: ${PEOPLE.length}`);

  for (const d of DOUBTS) {
    await api("POST", "/doubts", tokens[d.by], { authorUserId: ids[d.by], title: d.title, description: d.description, expertiseLevelIds: d.levels.map(level) });
  }
  console.log(`doubts: ${DOUBTS.length}`);

  const seminars = [
    { by: "ravi", title: "Integration by parts, without the guesswork", scheduledAt: at(1, 18), durationMins: 60, entryFeeCents: 4900,
      description: "A one-hour walk through choosing u and dv with LIATE, ten worked board-exam problems, and the three mistakes that cost the most marks." },
    { by: "priya", title: "NEET genetics: crosses you can solve in a minute", scheduledAt: at(2, 17, 30), durationMins: 45, entryFeeCents: 0,
      description: "Monohybrid to dihybrid crosses, pedigree questions, and a quick way to check your ratios." },
  ];
  for (const s of seminars) await api("POST", "/seminars", tokens[s.by], { ...s, by: undefined });
  console.log(`seminars: ${seminars.length}`);

  const gds = [
    { by: "kabir", topic: "Should freshers learn DSA before building projects?", scheduledAt: at(2, 19), durationMins: 30, entryFeeCents: 0 },
    { by: "ananya", topic: "Is an online degree as good as a campus one?", scheduledAt: at(3, 18), durationMins: 30, entryFeeCents: 0 },
  ];
  for (const g of gds) {
    const created = await api("POST", "/gds", tokens[g.by], { ...g, by: undefined });
    if (created.organizerPaymentId) await api("POST", `/payments/${created.organizerPaymentId}/confirm`, tokens[g.by]);
  }
  console.log(`gds: ${gds.length}`);
  console.log(JSON.stringify(ids));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
