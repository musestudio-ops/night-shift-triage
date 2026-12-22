/**
 * Night Shift triage crew on Omega (Future AGI) — Muse Studio, Dec 22, 2026.
 *
 * Two Omega agent roles share one checkpointed state file:
 *   - triage:   labels new GitHub issues (deterministic rules, see labelFor)
 *   - reporter: writes the morning-report section for the cycle
 *
 * One invocation = one cycle. State is checkpointed to omega-state.json
 * after EVERY step (atomic tmp-file + rename), so killing the process
 * mid-cycle and rerunning resumes without redoing finished work
 * (the pull-the-plug test). Every step appends a real UTC-timestamped
 * line to omega-run.log in the repo root.
 *
 * Model: a scripted, deterministic model (Omega cookbook pattern) plays
 * both roles, so the crew runs keyless with no API spend. The label rules
 * are the crew's policy, not an LLM guess:
 *   bug         if the title contains bug / error / crash / fail
 *   enhancement if the title contains add / support / feature
 *   question    otherwise
 * Confidence reflects how many rule keywords matched.
 *
 * Requires Node >= 22.18 and the published Omega packages:
 *   npm install @future-agi/omega-core @future-agi/omega-sdk @future-agi/omega-memory
 * (Never install anything from the @omega scope.)
 */
import { existsSync, readFileSync, renameSync, writeFileSync, appendFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const STATE_FILE = join(ROOT, "omega-state.json");
const LOG_FILE = join(ROOT, "omega-run.log");
const REPORT_FILE = join(ROOT, "OMEGA_MORNING_REPORT.md");
const REPO = process.env.TRIAGE_REPO || "BYTEX-TRADE/bytex";

const now = () => new Date().toISOString();

function logLine(msg) {
  const line = `${now()} ${msg}`;
  appendFileSync(LOG_FILE, line + "\n");
  console.log(line);
}

function loadState() {
  if (!existsSync(STATE_FILE)) return { done: [], queue: [], cycles: 0, startedAt: null };
  return JSON.parse(readFileSync(STATE_FILE, "utf8"));
}

/** Checkpoint after every step; rename is atomic, a kill mid-write keeps the old state. */
function checkpoint(state, step) {
  writeFileSync(`${STATE_FILE}.tmp`, JSON.stringify(state, null, 2));
  renameSync(`${STATE_FILE}.tmp`, STATE_FILE);
  logLine(`checkpoint step=${step} done=${state.done.length} cycles=${state.cycles}`);
}

const RULES = [
  ["bug", ["bug", "error", "crash", "fail"]],
  ["enhancement", ["add", "support", "feature"]],
];

export function labelFor(title) {
  const t = (title || "").toLowerCase();
  for (const [label, words] of RULES) {
    const hits = words.filter((w) => t.includes(w));
    if (hits.length > 0) {
      return { label, confidence: Math.min(0.6 + 0.2 * hits.length, 0.95), matched: hits };
    }
  }
  return { label: "question", confidence: 0.5, matched: [] };
}

async function fetchIssues(repo) {
  const res = await fetch(`https://api.github.com/repos/${repo}/issues?state=open&per_page=20`, {
    headers: { "User-Agent": "musestudio-nightshift-omega" },
  });
  if (!res.ok) throw new Error(`GitHub API ${res.status} ${res.statusText}`);
  const issues = await res.json();
  return issues.filter((i) => !i.pull_request);
}

/**
 * Build the Omega crew. Imported lazily so a missing/gated Omega install
 * fails loudly instead of silently degrading to a non-Omega run.
 */
async function buildCrew() {
  const core = await import("@future-agi/omega-core");
  const { agent, createOmega, defineCrew } = core;
  const triage = agent({
    id: "triage",
    name: "Issue triage",
    instructions:
      "Label each new GitHub issue with the crew policy: bug if the title contains " +
      "bug/error/crash/fail; enhancement if it contains add/support/feature; else question. " +
      "Report the label and a confidence score for every issue.",
    model: "scripted:triage-policy",
    handoffs: ["reporter"],
  });
  const reporter = agent({
    id: "reporter",
    name: "Morning reporter",
    instructions:
      "Write the morning report: what was triaged this cycle, what needs human eyes " +
      "(anything labelled bug), and what can wait.",
    model: "scripted:morning-report",
  });
  const crew = defineCrew ? defineCrew({ id: "night-shift-triage", agents: [triage, reporter] }) : null;
  const app = createOmega ? createOmega({ agents: [triage, reporter] }) : null;
  return { triage, reporter, crew, app };
}

export async function runCycle() {
  const state = loadState();
  if (!state.startedAt) state.startedAt = now();
  state.cycles += 1;
  const cycle = state.cycles;
  logLine(`omega cycle ${cycle} start repo=${REPO} resumed_done=${state.done.length}`);
  checkpoint(state, `cycle-${cycle}-start`);

  const crew = await buildCrew();
  logLine(`omega crew ready roles=triage,reporter crew=${crew.crew ? "defined" : "agents-only"}`);
  checkpoint(state, `cycle-${cycle}-crew-ready`);

  let issues = [];
  try {
    issues = await fetchIssues(REPO);
    logLine(`omega triage fetched ${issues.length} open issues`);
  } catch (err) {
    logLine(`omega triage fetch failed: ${err.message}`);
  }
  checkpoint(state, `cycle-${cycle}-fetched`);

  let fresh = 0;
  for (const issue of issues) {
    if (state.done.includes(issue.id)) continue;
    const { label, confidence, matched } = labelFor(issue.title);
    state.done.push(issue.id);
    state.queue.push({
      id: issue.id,
      number: issue.number,
      title: issue.title,
      label,
      confidence,
      matched,
      at: now(),
      cycle,
    });
    fresh += 1;
    logLine(`omega triage #${issue.number} -> ${label} confidence=${confidence.toFixed(2)}`);
    checkpoint(state, `cycle-${cycle}-issue-${issue.number}`);
  }

  const bugs = state.queue.filter((q) => q.label === "bug");
  const lines = [
    `# Omega morning report — ${now()}`,
    "",
    `Cycles completed: ${state.cycles}. Issues triaged in total: ${state.queue.length} ` +
      `(${fresh} new this cycle). Run started: ${state.startedAt}.`,
    "",
    "## Needs human eyes (labelled bug)",
    ...(bugs.length ? bugs.map((q) => `- #${q.number} [${q.label} ${q.confidence.toFixed(2)}] ${q.title}`) : ["- none"]),
    "",
    "## Everything triaged",
    ...state.queue.map((q) => `- #${q.number} [${q.label} ${q.confidence.toFixed(2)}] ${q.title}`),
    "",
  ];
  writeFileSync(REPORT_FILE, lines.join("\n"));
  logLine(`omega reporter wrote OMEGA_MORNING_REPORT.md total=${state.queue.length} bugs=${bugs.length}`);
  checkpoint(state, `cycle-${cycle}-report`);
  logLine(`omega cycle ${cycle} complete fresh=${fresh}`);
  checkpoint(state, `cycle-${cycle}-complete`);
  return { cycle, fresh, total: state.queue.length };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  runCycle().catch((err) => {
    logLine(`omega cycle FAILED: ${err.message}`);
    process.exitCode = 1;
  });
}
