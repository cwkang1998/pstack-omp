import { afterEach, expect, setDefaultTimeout, test } from "bun:test";
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

setDefaultTimeout(60_000);

const corpus = join(import.meta.dir, "../../statechart/scripts/test/corpus");
const leanCorpus = join(import.meta.dir, "../../statechart/scripts/test/lean-corpus");
const build = join(import.meta.dir, "build.ts");
const roots: string[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

function scratch() {
  const root = mkdtempSync(join(tmpdir(), "statechart-dashboard-"));
  roots.push(root);
  return root;
}

function copyRun(root: string, name: string) {
  const spec = join(root, name);
  const out = join(spec, "out");
  mkdirSync(out, { recursive: true });
  for (const file of readdirSync(join(corpus, name))) {
    if (/\.(tla|cfg)$/.test(file) || file === "view.mjs") cpSync(join(corpus, name, file), join(spec, file));
    if (file === "chart.mmd" || file === "report.md") cpSync(join(corpus, name, file), join(out, file));
  }
  return out;
}

function copyLeanRun(root: string, name: string) {
  const spec = join(root, name);
  const out = join(spec, "out");
  mkdirSync(out, { recursive: true });
  for (const file of readdirSync(join(leanCorpus, name))) {
    if (file.endsWith(".lean")) cpSync(join(leanCorpus, name, file), join(spec, file));
    if (["lemmas.mmd", "proof.mmd", "report.md"].includes(file)) cpSync(join(leanCorpus, name, file), join(out, file));
  }
  return out;
}

function run(...args: string[]) {
  const result = Bun.spawnSync([process.execPath, build, "--no-open", ...args]);
  return { code: result.exitCode, stdout: result.stdout.toString(), stderr: result.stderr.toString() };
}

type Embedded = {
  id: string;
  report: string;
  states: Record<string, { label: string; parent: boolean; classes: string[] }>;
  edges: { id: string; from: string; to: string; label: string }[];
  starts: string[];
  rules: { name: string; status: string; detail: string }[];
};

type Flow = {
  mmd: string;
  states: Record<string, { label: string; parent: boolean; classes: string[] }>;
  edges: { id: string; from: string; to: string; label: string }[];
};

type LeanEmbedded = {
  id: string;
  kind: "lean";
  tone: string;
  title: string;
  theorem: string;
  report: string;
  verdict: { clean: boolean; text: string; findings?: string[]; unproven?: number };
  doubtPaths: { doubt: string; path: string[] }[];
  axioms: { name: string; kind: string }[];
  lemmas: Flow;
  proof: Flow | null;
  spec: { name: string; text: string }[];
};

function embedded<Chart = Embedded>(index: string): { title: string; charts: Chart[] } {
  const json = readFileSync(index, "utf8").match(/<script type="application\/json" id="dashboard-data">([\s\S]*?)<\/script>/)?.[1];
  return JSON.parse(json ?? "null");
}

const verdicts = (chart: Embedded) => Object.fromEntries(chart.rules.map((r) => [r.name, r.status]));

test("embeds the states, arrows and verdicts of a flat chart and a regions chart", () => {
  const root = scratch();
  const flat = copyRun(root, "CounterRules");
  const regions = copyRun(root, "LoginParallel");
  const page = join(root, "page");

  const result = run("--out", page, "--title", "Review /*DATA*/", flat, regions);

  expect(result.code).toBe(0);
  expect(result.stdout).toContain("Built");
  expect(existsSync(join(flat, "chart.svg"))).toBe(true);
  const data = embedded(join(page, "index.html"));
  expect(data.title).toBe("Review /*DATA*/");
  const [counter, login] = data.charts;
  expect(counter.id).toBe("CounterRules");
  expect(Object.fromEntries(Object.entries(counter.states).map(([id, s]) => [id, s.label]))).toEqual({
    s0: "0",
    s1: "1",
    s2: "3",
    s3: "2",
  });
  expect(counter.edges.map((e) => [e.id, e.from, e.to, e.label])).toEqual([
    ["edge1", "s0", "s1", "Step"],
    ["edge2", "s0", "s2", "M!Jump"],
    ["edge3", "s1", "s3", "Step"],
  ]);
  expect(verdicts(counter)).toEqual({ NotThree: "breaks", AtMostTwo: "breaks", NotTwo: "breaks", NoDeadlock: "holds" });
  expect(counter.rules[2].detail).toContain("2. Step: 2");

  expect(Object.keys(login.states)).toEqual(["s0", "s1", "s2", "s3", "s4", "s5", "s6"]);
  expect(login.states.s6).toMatchObject({ label: "Locked out", parent: false, classes: ["mayBreak", "bugPath"] });
  expect(login.starts).toEqual(["s0", "s3"]);
  expect(login.edges.find((e) => e.from === "s3")).toEqual({ id: "edge6", from: "s3", to: "s4", label: "ThePasswordIsWrong" });
  expect(login.edges).toHaveLength(10);
  expect(verdicts(login)).toEqual({ SignedInWhileLocked: "breaks", TypeOK: "holds", NoDeadlock: "holds" });
});

test("reuses an unchanged page and rebuilds it from another working folder or after report.md changes", () => {
  const root = scratch();
  const folder = copyRun(root, "Login");
  const page = join(root, "page");
  const index = join(page, "index.html");
  expect(run("--out", page, folder).stdout).toContain("Built");
  const built = statSync(index).mtimeMs;

  const again = run("--out", page, folder);

  expect(again.code).toBe(0);
  expect(again.stdout).toContain(`Reused ${index}`);
  expect(statSync(index).mtimeMs).toBe(built);
  const elsewhere = Bun.spawnSync([process.execPath, build, "--no-open", "--out", page, folder], { cwd: root });
  expect(elsewhere.stdout.toString()).toContain(`Built ${index}`);
  expect(run("--force", "--out", page, folder).stdout).toContain(`Built ${index}`);
  expect(run("--out", page, folder).stdout).toContain(`Reused ${index}`);

  appendFileSync(join(folder, "report.md"), "\nEdited after the first build.\n");
  const rebuilt = run("--out", page, folder);

  expect(rebuilt.stdout).toContain(`Built ${index}`);
  expect(embedded(index).charts[0].report).toContain("Edited after the first build.");
});

test("fails without touching the page when report.md is missing or dashboard.json is invalid", () => {
  const root = scratch();
  const folder = copyRun(root, "MediaPlayer");
  const page = join(root, "page");
  const index = join(page, "index.html");
  expect(run("--out", page, folder).code).toBe(0);
  const before = readFileSync(index, "utf8");

  const empty = join(root, "Empty", "out");
  mkdirSync(empty, { recursive: true });
  const missing = run("--out", page, folder, empty);
  expect(missing.code).toBe(1);
  expect(missing.stderr).toStartWith("statechart-dashboard: ");
  expect(missing.stderr).toContain("report.md");
  expect(readFileSync(index, "utf8")).toBe(before);

  for (const [notes, key] of [
    [{ colour: "red" }, "colour"],
    [{ links: "Login" }, "links"],
  ] as const) {
    writeFileSync(join(root, "MediaPlayer", "dashboard.json"), JSON.stringify(notes));
    const invalid = run("--out", page, folder);
    expect(invalid.code).toBe(1);
    expect(invalid.stderr).toContain(join(root, "MediaPlayer", "dashboard.json"));
    expect(invalid.stderr).toContain(`"${key}"`);
    expect(readFileSync(index, "utf8")).toBe(before);
  }
});

test("embeds the theorem, verdict, doubt paths and both charts of Lean proofs", () => {
  const root = scratch();
  const sorry = copyLeanRun(root, "WithSorry");
  const clean = copyLeanRun(root, "Clean");
  const term = copyLeanRun(root, "TermMode");
  const page = join(root, "page");
  const index = join(page, "index.html");

  const result = run("--out", page, sorry, clean, term);

  expect(result.code).toBe(0);
  expect(existsSync(join(sorry, "lemmas.svg"))).toBe(true);
  expect(existsSync(join(sorry, "proof.svg"))).toBe(true);
  expect(existsSync(join(term, "lemmas.svg"))).toBe(true);
  expect(existsSync(join(term, "proof.svg"))).toBe(false);
  const html = readFileSync(index, "utf8");
  expect(html).toContain("WithSorry.main");
  expect(html).toContain("Audit findings: 2 unproven paths.");
  expect(html).toContain("unproven gap (sorry) in WithSorry.bad_helper (5:2)");
  const [withSorry, proven, termMode] = embedded<LeanEmbedded>(index).charts;

  expect(withSorry).toMatchObject({
    id: "WithSorry",
    kind: "lean",
    tone: "bad",
    title: "WithSorry.main",
    theorem: "WithSorry.main",
    verdict: { clean: false, text: "Audit findings: 2 unproven paths.", findings: ["2 unproven paths"], unproven: 2 },
  });
  expect(withSorry.doubtPaths).toEqual([
    { doubt: "unproven gap (sorry) in WithSorry.main (12:4)", path: ["WithSorry.main"] },
    { doubt: "unproven gap (sorry) in WithSorry.bad_helper (5:2)", path: ["WithSorry.main", "WithSorry.bad_helper"] },
  ]);
  expect(withSorry.axioms).toEqual([{ name: "sorryAx", kind: "unproven gap (sorry)" }]);
  expect(withSorry.lemmas.states.n1).toMatchObject({
    label: "Unfinished helper lemma.\nbad_helper\nUnproven gap (sorry)",
    parent: false,
    classes: ["sorry"],
  });
  expect(withSorry.lemmas.edges).toEqual([{ id: "L_n0_n1_0", from: "n0", to: "n1", label: "" }]);
  expect(withSorry.proof?.states.b0.label).toBe("n + 1 > 0");
  expect(withSorry.proof?.edges.map((e) => [e.id, e.label])).toEqual([
    ["L_b0_b1_0", "When true"],
    ["L_b0_b2_0", "When false"],
  ]);
  expect(withSorry.spec.map((f) => f.name)).toEqual(["WithSorry.lean"]);

  expect(proven).toMatchObject({
    tone: "good",
    verdict: { clean: true, text: "Clean. Closed proof resting on standard axioms at most (Quot.sound, propext)." },
    doubtPaths: [],
    axioms: [
      { name: "Quot.sound", kind: "standard" },
      { name: "propext", kind: "standard" },
    ],
  });
  expect(termMode).toMatchObject({ tone: "good", theorem: "TermMode.main", proof: null });
  expect(Object.keys(termMode.lemmas.states)).toEqual(["n0", "n1"]);
});

test("counts a Lean proof with findings next to a broken TLA+ rule on one page", () => {
  const root = scratch();
  const model = copyRun(root, "CounterRules");
  const sorry = copyLeanRun(root, "WithSorry");
  const clean = copyLeanRun(root, "Clean");
  const page = join(root, "page");

  const result = run("--out", page, model, sorry, clean);

  expect(result.code).toBe(0);
  expect(existsSync(join(model, "chart.svg"))).toBe(true);
  const charts = embedded<{ id: string; kind: string; tone: string; rules?: unknown[] }>(join(page, "index.html")).charts;
  expect(charts.map((c) => [c.id, c.kind, c.tone])).toEqual([
    ["CounterRules", "tla", "bad"],
    ["WithSorry", "lean", "bad"],
    ["Clean", "lean", "good"],
  ]);
  expect(charts[0].rules).toHaveLength(4);
  expect(charts.filter((c) => c.tone === "bad").map((c) => c.id)).toEqual(["CounterRules", "WithSorry"]);
});

test("rebuilds a Lean page after lemmas.mmd or the .lean file changes", () => {
  const root = scratch();
  const folder = copyLeanRun(root, "Clean");
  const page = join(root, "page");
  const index = join(page, "index.html");
  expect(run("--out", page, folder).stdout).toContain(`Built ${index}`);
  expect(run("--out", page, folder).stdout).toContain(`Reused ${index}`);

  const lemmas = join(folder, "lemmas.mmd");
  writeFileSync(lemmas, readFileSync(lemmas, "utf8").replace("Helper for successor doubling.", "Doubles a successor."));
  const edited = run("--out", page, folder);

  expect(edited.stdout).toContain(`Built ${index}`);
  expect(embedded<LeanEmbedded>(index).charts[0].lemmas.states.n1.label).toBe("Doubles a successor.\ndouble_succ");
  expect(run("--out", page, folder).stdout).toContain(`Reused ${index}`);

  appendFileSync(join(root, "Clean", "Clean.lean"), "\n-- Edited after the first build.\n");
  expect(run("--out", page, folder).stdout).toContain(`Built ${index}`);
});

test("fails on a folder that is neither a TLA+ nor a Lean output folder", () => {
  const root = scratch();
  const folder = join(root, "Unknown", "out");
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, "report.md"), "# Unknown\n");

  const result = run("--out", join(root, "page"), folder);

  expect(result.code).toBe(1);
  expect(result.stderr).toStartWith("statechart-dashboard: ");
  expect(result.stderr).toContain("chart.mmd or lemmas.mmd");
  expect(existsSync(join(root, "page", "index.html"))).toBe(false);
});
