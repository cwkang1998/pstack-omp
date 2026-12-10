import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, extname, isAbsolute, join, resolve } from "node:path";
import { parseArgs } from "node:util";

const USAGE =
  "usage: bun build.ts --out DIR [--title TEXT] [--repo DIR] [--overview FILE.mmd] [--no-open] [--force] FOLDER...";
const scripts = import.meta.dir;
const RENDER = { limit: 1_000_000, outputLimit: 8_000_000, maxEdges: 10_000, responsive: false };
const STYLE = `<style>
.pele {
  --pele-bg: #ffffff;
  --pele-fg: #1c1c1c;
  --pele-muted: #656565;
  --pele-line: #808080;
  --pele-surface: #fcfcfc;
  --pele-surface-alt: #f1f1f1;
  --pele-border: #c9c9c9;
}
.pele .blue rect { fill: #c3e0ff; }
.pele .orange rect { fill: #f0d3bf; }
.pele .purple rect { fill: #e3d5ff; }
.pele .yellow rect { fill: #f0dcbf; }
.pele .teal rect { fill: #bfe3df; }
.pele .tan rect { fill: #e5d9ce; }
.pele .pink rect { fill: #ffcbe6; }
.pele .breaks rect {
  fill: #ffecee !important;
  stroke: #e72e3b !important;
  stroke-width: 2.5px !important;
}
.pele .breaks text {
  fill: #cd2834 !important;
}
.pele .mayBreak rect {
  fill: #fff3e6 !important;
  stroke: #e8730c !important;
  stroke-width: 2.5px !important;
}
.pele .mayBreak text {
  fill: #b85a06 !important;
}
.pele .bugPath rect {
  stroke: #1680f3 !important;
  stroke-width: 2.5px !important;
}
.pele .repeats rect {
  stroke: #9b35d6 !important;
  stroke-width: 2.5px !important;
  stroke-dasharray: 6 3;
}
.pele .target rect, .pele .target polygon, .pele .target circle {
  fill: #e8f2ff !important;
  stroke: #1680f3 !important;
  stroke-width: 2.5px !important;
}
.pele .target text { fill: #0d4ea6 !important; }
.pele .goalRoot rect, .pele .goalRoot polygon, .pele .goalRoot circle {
  fill: #e8f2ff !important;
  stroke: #1680f3 !important;
  stroke-width: 2px !important;
}
.pele .goalRoot text { fill: #0d4ea6 !important; }
.pele .subRoot rect, .pele .subRoot polygon, .pele .subRoot circle {
  fill: #eef2ff !important;
  stroke: #6366f1 !important;
  stroke-width: 2px !important;
}
.pele .subRoot text { fill: #3730a3 !important; }
.pele .termRoot rect, .pele .termRoot polygon, .pele .termRoot circle {
  fill: #f0fdfa !important;
  stroke: #0d9488 !important;
  stroke-width: 2px !important;
}
.pele .termRoot text { fill: #115e59 !important; }
.pele .closed rect, .pele .closed polygon, .pele .closed circle {
  fill: #e9f7ef !important;
  stroke: #229954 !important;
  stroke-width: 1.5px !important;
}
.pele .closed text { fill: #145a32 !important; }
.pele .folded rect, .pele .folded polygon, .pele .folded circle {
  fill: #f3ecff !important;
  stroke: #8b5cf6 !important;
  stroke-width: 1.5px !important;
}
.pele .folded text { fill: #5b21b6 !important; }
.pele .stub rect, .pele .stub polygon, .pele .stub circle {
  fill: #f4f4f5 !important;
  stroke: #71717a !important;
  stroke-width: 1.5px !important;
  stroke-dasharray: 5 3;
}
.pele .stub text { fill: #52525b !important; }
.pele .note rect, .pele .note polygon, .pele .note circle {
  fill: #fafafa !important;
  stroke: #d4d4d8 !important;
  stroke-width: 1px !important;
}
.pele .note text { fill: #52525b !important; }
.pele .doubtPath rect, .pele .doubtPath polygon, .pele .doubtPath circle {
  stroke: #e72e3b !important;
  stroke-width: 2.5px !important;
}
.pele .open rect, .pele .open polygon, .pele .open circle,
.pele .axiom rect, .pele .axiom polygon, .pele .axiom circle,
.pele .restsOn rect, .pele .restsOn polygon, .pele .restsOn circle {
  fill: #fff3e6 !important;
  stroke: #e8730c !important;
  stroke-width: 2.5px !important;
}
.pele .open text, .pele .axiom text, .pele .restsOn text {
  fill: #b85a06 !important;
}
.pele .sorry rect, .pele .sorry polygon, .pele .sorry circle,
.pele .error rect, .pele .error polygon, .pele .error circle,
.pele .native rect, .pele .native polygon, .pele .native circle {
  fill: #ffecee !important;
  stroke: #e72e3b !important;
  stroke-width: 2.5px !important;
}
.pele .sorry text, .pele .error text, .pele .native text {
  fill: #cd2834 !important;
}
@media (prefers-color-scheme: dark) {
  .pele {
    --pele-bg: #1f1f1f;
    --pele-fg: #f5f5f5;
    --pele-muted: #acacac;
    --pele-line: #939393;
    --pele-surface: #121212;
    --pele-surface-alt: #2c2c2c;
    --pele-border: #4e4e4e;
  }
  .pele .blue rect { fill: #1b3857; }
  .pele .orange rect { fill: #573117; }
  .pele .purple rect { fill: #3c2e57; }
  .pele .yellow rect { fill: #573d17; }
  .pele .teal rect { fill: #174641; }
  .pele .tan rect { fill: #3d3127; }
  .pele .pink rect { fill: #57233e; }
  .pele .breaks rect {
    fill: #2e2021 !important;
    stroke: #cf2b35 !important;
  }
  .pele .breaks text {
    fill: #ff6463 !important;
  }
  .pele .mayBreak rect {
    fill: #2e2619 !important;
    stroke: #d0700f !important;
  }
  .pele .mayBreak text {
    fill: #ffa257 !important;
  }
  .pele .bugPath rect {
    stroke: #116dd2 !important;
  }
  .pele .repeats rect {
    stroke: #9a3fcf !important;
  }
  .pele .target rect, .pele .target polygon, .pele .target circle {
    fill: #172d47 !important;
    stroke: #4c9aff !important;
  }
  .pele .target text { fill: #9cc9ff !important; }
  .pele .goalRoot rect, .pele .goalRoot polygon, .pele .goalRoot circle {
    fill: #172d47 !important;
    stroke: #4c9aff !important;
  }
  .pele .goalRoot text { fill: #9cc9ff !important; }
  .pele .subRoot rect, .pele .subRoot polygon, .pele .subRoot circle {
    fill: #1e1b4b !important;
    stroke: #818cf8 !important;
  }
  .pele .subRoot text { fill: #c7d2fe !important; }
  .pele .termRoot rect, .pele .termRoot polygon, .pele .termRoot circle {
    fill: #134e4a !important;
    stroke: #2dd4bf !important;
  }
  .pele .termRoot text { fill: #99f6e4 !important; }
  .pele .closed rect, .pele .closed polygon, .pele .closed circle {
    fill: #153323 !important;
    stroke: #34d399 !important;
  }
  .pele .closed text { fill: #86efac !important; }
  .pele .folded rect, .pele .folded polygon, .pele .folded circle {
    fill: #2c1f4a !important;
    stroke: #a78bfa !important;
  }
  .pele .folded text { fill: #ddd6fe !important; }
  .pele .stub rect, .pele .stub polygon, .pele .stub circle {
    fill: #27272a !important;
    stroke: #a1a1aa !important;
  }
  .pele .stub text { fill: #d4d4d8 !important; }
  .pele .note rect, .pele .note polygon, .pele .note circle {
    fill: #262626 !important;
    stroke: #52525b !important;
  }
  .pele .note text { fill: #d4d4d8 !important; }
  .pele .doubtPath rect, .pele .doubtPath polygon, .pele .doubtPath circle {
    stroke: #cf2b35 !important;
  }
  .pele .open rect, .pele .open polygon, .pele .open circle,
  .pele .axiom rect, .pele .axiom polygon, .pele .axiom circle,
  .pele .restsOn rect, .pele .restsOn polygon, .pele .restsOn circle {
    fill: #2e2619 !important;
    stroke: #d0700f !important;
  }
  .pele .open text, .pele .axiom text, .pele .restsOn text {
    fill: #ffa257 !important;
  }
  .pele .sorry rect, .pele .sorry polygon, .pele .sorry circle,
  .pele .error rect, .pele .error polygon, .pele .error circle,
  .pele .native rect, .pele .native polygon, .pele .native circle {
    fill: #2e2021 !important;
    stroke: #cf2b35 !important;
  }
  .pele .sorry text, .pele .error text, .pele .native text {
    fill: #ff6463 !important;
  }
}
</style>`;

type Status = "breaks" | "holds" | "not checked";
type Rule = { name: string; status: Status; detail: string };
type State = { label: string; parent: boolean; classes: string[]; within: string | null };
type Edge = { id: string; from: string; to: string; label: string };
type Source = { path: string; start: number; end: number; note: string; text: string };
type SourceNote = { path: string; start: number; end: number; note?: string };
type ArrowNote = { description: string; sources?: number[] };
type Notes = {
  id?: string;
  title?: string;
  group?: string;
  summary?: string;
  scope?: string;
  assumptions?: string[];
  omissions?: string[];
  links?: string[];
  stateNotes?: Record<string, string>;
  arrowNotes?: Record<string, ArrowNote>;
  sources?: SourceNote[];
};
type Tone = "bad" | "warn" | "good";
type Flow = {
  title: string | undefined;
  mmd: string;
  svg: string | null;
  states: Record<string, State>;
  edges: Edge[];
  legend: { cls: string; text: string }[];
};
type LeanVerdict = { clean: true; text: string } | { clean: false; text: string; findings: string[]; unproven: number };
type Base = {
  id: string;
  title: string;
  group: string;
  summary: string;
  scope: string;
  assumptions: string[];
  omissions: string[];
  links: string[];
  tone: Tone;
  intro: string;
  folder: string;
  specDir: string;
  report: string;
  spec: { name: string; text: string }[];
  stateNotes: Record<string, string>;
  arrowNotes: Record<string, ArrowNote>;
  sources: Source[];
  notesPath: string | null;
};
type TlaFields = {
  kind: "tla";
  states: Record<string, State>;
  edges: Edge[];
  starts: string[];
  legend: Record<string, string>;
  rules: Rule[];
  mmd: string | null;
  svg: string | null;
  tlc: string | null;
};
type LeanFields = {
  kind: "lean";
  theorem: string;
  verdict: LeanVerdict;
  doubtPaths: { doubt: string; path: string[] }[];
  axioms: { name: string; kind: string }[];
  lemmas: Flow;
  proof: Flow | null;
};
type Chart = Base & (TlaFields | LeanFields);
type Loaded = { title: string; intro: string; tone: Tone; fields: TlaFields | LeanFields };

const inputs: [string, string][] = [];
const readInput = (path: string) => {
  const text = readFileSync(path, "utf8");
  inputs.push([path, text]);
  return text;
};
const isDirectory = (path: string) => existsSync(path) && statSync(path).isDirectory();
const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const isLine = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 1;
const unescapeLabel = (s: string) => s.replace(/#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
const quote = (s: string) => (/^[\w@%+=:,./-]+$/.test(s) ? s : `'${s.replaceAll("'", `'\\''`)}'`);

function parseNotes(file: string, text: string): Notes {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (error) {
    throw new Error(`${file} is not valid JSON: ${(error as Error).message}`);
  }
  if (!isRecord(raw)) throw new Error(`${file} must hold a JSON object`);
  const wrong = (key: string, want: string) => new Error(`${file}: "${key}" must be ${want}`);
  for (const [key, value] of Object.entries(raw)) {
    switch (key) {
      case "id":
      case "title":
      case "group":
      case "summary":
      case "scope":
        if (typeof value !== "string") throw wrong(key, "a string");
        break;
      case "assumptions":
      case "omissions":
      case "links":
        if (!Array.isArray(value) || !value.every((x) => typeof x === "string"))
          throw wrong(key, "an array of strings");
        break;
      case "stateNotes":
        if (!isRecord(value) || !Object.values(value).every((v) => typeof v === "string"))
          throw wrong(key, "an object that maps state labels to strings");
        break;
      case "arrowNotes":
        if (!isRecord(value)) throw wrong(key, "an object that maps arrow labels to notes");
        for (const [label, note] of Object.entries(value)) {
          const at = `arrowNotes[${JSON.stringify(label)}]`;
          if (!isRecord(note) || typeof note.description !== "string")
            throw wrong(at, 'an object with a string "description"');
          for (const k of Object.keys(note))
            if (k !== "description" && k !== "sources") throw new Error(`${file}: unknown key "${at}.${k}"`);
          if (note.sources !== undefined && !(Array.isArray(note.sources) && note.sources.every(Number.isInteger)))
            throw wrong(`${at}.sources`, "an array of source indexes");
        }
        break;
      case "sources":
        if (!Array.isArray(value)) throw wrong(key, "an array");
        for (const [i, s] of value.entries()) {
          const at = `sources[${i}]`;
          if (!isRecord(s)) throw wrong(at, "an object");
          for (const k of Object.keys(s))
            if (!["path", "start", "end", "note"].includes(k)) throw new Error(`${file}: unknown key "${at}.${k}"`);
          if (typeof s.path !== "string") throw wrong(`${at}.path`, "a string");
          if (!isLine(s.start)) throw wrong(`${at}.start`, "a line number from 1");
          if (!isLine(s.end) || s.end < s.start) throw wrong(`${at}.end`, "a line number not before start");
          if (s.note !== undefined && typeof s.note !== "string") throw wrong(`${at}.note`, "a string");
        }
        break;
      default:
        throw new Error(`${file}: unknown key "${key}"`);
    }
  }
  const notes = raw as Notes;
  const count = notes.sources?.length ?? 0;
  for (const [label, note] of Object.entries(notes.arrowNotes ?? {}))
    for (const i of note.sources ?? [])
      if (i < 0 || i >= count)
        throw new Error(`${file}: "arrowNotes[${JSON.stringify(label)}].sources" names source ${i}, but there are ${count}`);
  return notes;
}

function frontMatter(lines: string[]) {
  let title: string | undefined;
  let i = 0;
  if (lines[0]?.trim() === "---") {
    for (i = 1; i < lines.length && lines[i].trim() !== "---"; i++) {
      const value = lines[i].match(/^title:\s*(.*)$/)?.[1];
      if (value !== undefined)
        title = (value.startsWith('"') ? JSON.parse(value) : value).replace(
          /ﬂ°°(\d+)¶ß/g,
          (_: string, n: string) => String.fromCodePoint(Number(n)),
        );
    }
    i++;
  }
  return { title, start: i };
}

function parseChart(mmd: string) {
  const states: Record<string, State> = {};
  const edges: Edge[] = [];
  const starts: string[] = [];
  const legendText: Record<string, string> = {};
  const legend: Record<string, string> = {};
  const enclosing: (string | null)[] = [];
  const kept = (id: string) => id !== "legend" && id !== "all" && !/^(lg|r)\d+$/.test(id);
  const within = () => enclosing.findLast((id) => id !== null) ?? null;
  const lines = mmd.split("\n");
  const { title, start } = frontMatter(lines);
  let arrows = 0;
  for (let i = start; i < lines.length; i++) {
    const line = lines[i].trim();
    let m: RegExpMatchArray | null;
    if ((m = line.match(/^(\S+) --> (\S+?)(?:: (.*))?$/))) {
      const id = `edge${arrows++}`;
      if (m[1] === "[*]") starts.push(m[2]);
      else if (m[2] !== "[*]") edges.push({ id, from: m[1], to: m[2], label: unescapeLabel(m[3] ?? "") });
    } else if ((m = line.match(/^state "(.*)" as (\S+) \{$/))) {
      if (kept(m[2])) states[m[2]] = { label: unescapeLabel(m[1]), parent: true, classes: [], within: within() };
      enclosing.push(kept(m[2]) ? m[2] : null);
    } else if (line === "}") enclosing.pop();
    else if ((m = line.match(/^class (\S+) (\S+)$/))) {
      if (states[m[1]]) states[m[1]].classes.push(m[2]);
      else if (m[1] in legendText) legend[m[2]] = legendText[m[1]];
    } else if ((m = line.match(/^(\S+): (.*)$/))) {
      if (kept(m[1])) states[m[1]] = { label: unescapeLabel(m[2]), parent: false, classes: [], within: within() };
      else if (/^lg\d+$/.test(m[1])) legendText[m[1]] = unescapeLabel(m[2]);
    }
  }
  return { title, states, edges, starts, legend };
}

function splitReport(file: string, text: string) {
  const lines = text.split("\n");
  const name = lines[0]?.match(/^# (.+)$/)?.[1];
  if (name === undefined) throw new Error(`${file} does not start with "# Name", so it is not a statechart report`);
  const sections: { heading: string; body: string[] }[] = [];
  const intro: string[] = [];
  let fenced = false;
  for (const line of lines.slice(1)) {
    if (!fenced && line.startsWith("## ")) sections.push({ heading: line.slice(3).trim(), body: [] });
    else (sections.at(-1)?.body ?? intro).push(line);
    if (line.startsWith("```")) fenced = !fenced;
  }
  return { name, intro: intro.join("\n").trim(), sections };
}

function parseReport(file: string, text: string) {
  const { name, intro, sections } = splitReport(file, text);
  const rules: Rule[] = [];
  const trailing: { text: string; section: Rule[] }[] = [];
  for (const { heading, body } of sections) {
    const broken = heading.match(/^(.+) breaks$/)?.[1];
    if (broken !== undefined) {
      rules.push({ name: broken, status: "breaks", detail: body.join("\n").trim() });
      continue;
    }
    const status = heading === "Rules that hold" ? "holds" : heading === "Rules not checked" ? "not checked" : null;
    if (!status) continue;
    const [list = "", ...rest] = body;
    const section = list.split(",").map((n) => n.trim()).filter(Boolean).map((n) => ({ name: n, status, detail: "" }));
    rules.push(...section);
    let inFence = false;
    for (const line of rest) {
      const fence = line.startsWith("```");
      const last = trailing.at(-1);
      if ((inFence || fence) && last?.section === section) last.text += `\n${line}`;
      else trailing.push({ text: line, section });
      if (fence) inFence = !inFence;
    }
  }
  for (const { text, section } of trailing) {
    if (!text.trim()) continue;
    const first = text.split("\n", 1)[0];
    const named = rules.filter((r) => new RegExp(`\\b${RegExp.escape(r.name)}\\b`).test(first));
    for (const rule of named.length ? named : section) rule.detail = rule.detail ? `${rule.detail}\n${text}` : text;
  }
  return { name, intro, rules };
}

function parseLeanReport(file: string, text: string) {
  const { name, intro, sections } = splitReport(file, text);
  const line = intro.split("\n").find((l) => l.startsWith("Clean. ") || l.startsWith("Audit findings: "));
  if (line === undefined)
    throw new Error(`${file} has no "Clean." or "Audit findings:" line, so it is not a Lean statechart report`);
  let verdict: LeanVerdict = { clean: true, text: line };
  if (line.startsWith("Audit findings: ")) {
    const findings = line.slice("Audit findings: ".length).replace(/\.$/, "").split(", ").filter(Boolean);
    const unproven = findings.map((f) => f.match(/^(\d+) unproven paths?$/)?.[1]).find((n) => n !== undefined);
    verdict = { clean: false, text: line, findings, unproven: Number(unproven ?? 0) };
  }
  const body = (heading: string) => sections.find((s) => s.heading === heading)?.body ?? [];
  const doubtPaths = body("Doubt paths").flatMap((l) => {
    const entry = l.match(/^\d+\. (.+)$/)?.[1];
    if (entry === undefined) return [];
    const at = entry.lastIndexOf(": ");
    return [at < 0 ? { doubt: entry, path: [] } : { doubt: entry.slice(0, at), path: entry.slice(at + 2).split(" -> ") }];
  });
  const axioms = body("Axioms").flatMap((l) => {
    if (!l.startsWith("- ")) return [];
    const m = l.match(/^- `(.+)` \((.+)\)$/);
    return [m ? { name: m[1], kind: m[2] } : { name: l.slice(2), kind: "" }];
  });
  return { theorem: name, intro, verdict, doubtPaths, axioms };
}

function parseFlow(mmd: string): Flow {
  const states: Record<string, State> = {};
  const edges: Edge[] = [];
  const legendText: Record<string, string> = {};
  const legend: { cls: string; text: string }[] = [];
  const enclosing: (string | null)[] = [];
  const repeats = new Map<string, number>();
  const kept = (id: string) => id !== "lg" && !/^lg\d+$/.test(id);
  const within = () => enclosing.findLast((id) => id !== null) ?? null;
  const text = (s: string) => s.split("<br/>").map(unescapeLabel).join("\n");
  const lines = mmd.split("\n");
  const { title, start } = frontMatter(lines);
  for (let i = start; i < lines.length; i++) {
    const line = lines[i].trim();
    let m: RegExpMatchArray | null;
    if ((m = line.match(/^subgraph (\S+) \["(.*)"\]$/))) {
      if (kept(m[1])) states[m[1]] = { label: text(m[2]), parent: true, classes: [], within: within() };
      enclosing.push(kept(m[1]) ? m[1] : null);
    } else if (line === "end") enclosing.pop();
    else if ((m = line.match(/^(\S+) (?:-->|==>|-\.->)(?:\|"(.*)"\|)? (\S+)$/))) {
      const pair = `${m[1]} ${m[3]}`;
      const n = repeats.get(pair) ?? 0;
      repeats.set(pair, n + 1);
      // Pele numbers repeated arrows between the same two boxes 0, 2, 3, and so on, as Mermaid does.
      edges.push({ id: `L_${m[1]}_${m[3]}_${n === 0 ? 0 : n + 1}`, from: m[1], to: m[3], label: unescapeLabel(m[2] ?? "") });
    } else if ((m = line.match(/^class (\S+) (\S+)$/))) {
      if (states[m[1]]) states[m[1]].classes.push(m[2]);
      else if (m[1] in legendText) legend.push({ cls: m[2], text: legendText[m[1]] });
    } else if ((m = line.match(/^(\w+)[[({]+"(.*)"[\])}]+$/))) {
      if (kept(m[1])) states[m[1]] = { label: text(m[2]), parent: false, classes: [], within: within() };
      else legendText[m[1]] = text(m[2]);
    }
  }
  return { title, mmd, svg: null, states, edges, legend };
}

function detectKind(folder: string): "tla" | "lean" {
  if (existsSync(join(folder, "chart.mmd"))) return "tla";
  if (existsSync(join(folder, "lemmas.mmd"))) return "lean";
  const holds = (ext: string) => [folder, dirname(folder)].some((dir) => readdirSync(dir).some((n) => n.endsWith(ext)));
  if (holds(".tla")) return "tla";
  if (holds(".lean")) return "lean";
  throw new Error(
    `${folder} has no chart.mmd or lemmas.mmd, and neither it nor its parent holds a .tla or .lean file, so it is not a TLA+ or Lean statechart output folder`,
  );
}

function excerpt(file: string, i: number, source: SourceNote, base: string): Source {
  const path = isAbsolute(source.path) ? source.path : join(base, source.path);
  if (!existsSync(path) || !statSync(path).isFile())
    throw new Error(`${file}: sources[${i}] names ${path}, which does not exist`);
  const lines = readFileSync(path, "utf8").split("\n");
  if (lines.at(-1) === "") lines.pop();
  if (source.start > lines.length)
    throw new Error(`${file}: sources[${i}] starts at line ${source.start}, but ${path} has ${lines.length} lines`);
  const end = Math.min(source.end, lines.length);
  const text = lines.slice(source.start - 1, end).join("\n");
  inputs.push([`${path}:${source.start}-${end}`, text]);
  return { path: source.path, start: source.start, end, note: source.note ?? "", text };
}

function loadTla(folder: string, reportPath: string, report: string): Loaded {
  const { name, intro, rules } = parseReport(reportPath, report);
  const mmdPath = join(folder, "chart.mmd");
  const mmd = existsSync(mmdPath) ? readInput(mmdPath) : null;
  const chart = mmd === null ? null : parseChart(mmd);
  const tlcPath = join(folder, "tlc.out");
  const tlc = existsSync(tlcPath) ? readInput(tlcPath) : null;
  return {
    title: chart?.title ?? name,
    intro,
    tone: rules.some((r) => r.status === "breaks") ? "bad" : rules.some((r) => r.status === "not checked") ? "warn" : "good",
    fields: {
      kind: "tla",
      states: chart?.states ?? {},
      edges: chart?.edges ?? [],
      starts: chart?.starts ?? [],
      legend: chart?.legend ?? {},
      rules,
      mmd,
      svg: null,
      tlc,
    },
  };
}

function loadLean(folder: string, reportPath: string, report: string): Loaded {
  const { theorem, intro, verdict, doubtPaths, axioms } = parseLeanReport(reportPath, report);
  const lemmasPath = join(folder, "lemmas.mmd");
  if (!existsSync(lemmasPath)) throw new Error(`${folder} has no lemmas.mmd, so it is not a Lean statechart output folder`);
  const lemmas = parseFlow(readInput(lemmasPath));
  const proofPath = join(folder, "proof.mmd");
  const proof = existsSync(proofPath) ? parseFlow(readInput(proofPath)) : null;
  // Without a view title, statechart titles the lemma chart "<short name> - lemmas", which reads worse than the theorem.
  const untitled = `${theorem.split(".").at(-1)} - lemmas`;
  return {
    title: lemmas.title && lemmas.title !== untitled ? lemmas.title : theorem,
    intro,
    tone: verdict.clean ? "good" : "bad",
    fields: { kind: "lean", theorem, verdict, doubtPaths, axioms, lemmas, proof },
  };
}

function load(folder: string, repo: string | null): Chart {
  if (!isDirectory(folder)) throw new Error(`${folder} is not a folder`);
  const reportPath = join(folder, "report.md");
  if (!existsSync(reportPath)) throw new Error(`${folder} has no report.md, so it is not a statechart output folder`);
  const kind = detectKind(folder);
  const specDir = readdirSync(folder).some((n) => n.endsWith(`.${kind}`)) ? folder : dirname(folder);
  const report = readInput(reportPath);
  const loaded = kind === "tla" ? loadTla(folder, reportPath, report) : loadLean(folder, reportPath, report);
  const specFile = kind === "tla" ? /\.(tla|cfg)$/ : /\.lean$/;
  const spec = readdirSync(specDir)
    .filter((n) => (specFile.test(n) || n === "view.mjs") && statSync(join(specDir, n)).isFile())
    .sort()
    .map((n) => ({ name: n, text: readInput(join(specDir, n)) }));
  const notesPath = join(specDir, "dashboard.json");
  const notes = existsSync(notesPath) ? parseNotes(notesPath, readInput(notesPath)) : {};
  const sources = (notes.sources ?? []).map((s, i) => excerpt(notesPath, i, s, repo ?? specDir));
  return {
    ...loaded.fields,
    id: notes.id ?? basename(specDir),
    title: notes.title ?? loaded.title,
    group: notes.group ?? "Charts",
    summary: notes.summary ?? loaded.intro,
    scope: notes.scope ?? "",
    assumptions: notes.assumptions ?? [],
    omissions: notes.omissions ?? [],
    links: notes.links ?? [],
    tone: loaded.tone,
    intro: loaded.intro,
    folder,
    specDir,
    report,
    spec,
    stateNotes: notes.stateNotes ?? {},
    arrowNotes: notes.arrowNotes ?? {},
    sources,
    notesPath: existsSync(notesPath) ? notesPath : null,
  };
}

// A static import would fail before the first `bun install`, so Pele loads after it.
async function loadPele() {
  const key = createHash("sha256")
    .update(readFileSync(join(scripts, "package.json")))
    .update("\0")
    .update(readFileSync(join(scripts, "bun.lock")))
    .digest("hex");
  const keyPath = join(scripts, "node_modules", ".statechart-dashboard-install-key");
  if (
    existsSync(join(scripts, "node_modules", "pele", "package.json")) &&
    existsSync(keyPath) &&
    readFileSync(keyPath, "utf8").trim() === key
  )
    return await import("pele");
  const result = Bun.spawnSync([process.execPath, "install", "--frozen-lockfile"], { cwd: scripts });
  if (result.exitCode !== 0)
    throw new Error(`bun install --frozen-lockfile failed in ${scripts}\n${result.stderr.toString().trim()}`);
  writeFileSync(keyPath, `${key}\n`);
  return await import("pele");
}

function openInChrome(path: string) {
  const command = process.platform === "darwin" ? ["open", "-a", "Google Chrome", path] : ["xdg-open", path];
  let exitCode: number | null;
  try {
    exitCode = Bun.spawnSync(command, { stdout: "inherit", stderr: "inherit" }).exitCode;
  } catch (error) {
    throw new Error(`${command.join(" ")} failed: ${(error as Error).message}`);
  }
  if (exitCode !== 0) throw new Error(`${command.join(" ")} exited with status ${exitCode}`);
}

async function main(argv: string[]) {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        out: { type: "string" },
        title: { type: "string" },
        repo: { type: "string" },
        overview: { type: "string" },
        "no-open": { type: "boolean" },
        force: { type: "boolean" },
      },
    });
  } catch (error) {
    throw new Error(`${(error as Error).message}\n${USAGE}`);
  }
  const { values, positionals } = parsed;
  if (!values.out || !positionals.length) throw new Error(USAGE);
  const out = resolve(values.out);
  const index = join(out, "index.html");
  const repo = values.repo === undefined ? null : resolve(values.repo);
  if (repo !== null && !isDirectory(repo)) throw new Error(`--repo ${repo} is not a folder`);
  const folders = positionals.map((f) => resolve(f));
  const charts: Chart[] = folders.map((f) => load(f, repo));

  const taken = new Set<string>();
  for (const chart of charts) {
    let id = chart.id;
    if (taken.has(id)) id = `${chart.id}-${basename(chart.folder)}`;
    for (let n = 2; taken.has(id); n++) id = `${chart.id}-${basename(chart.folder)}-${n}`;
    taken.add(id);
    chart.id = id;
  }
  for (const chart of charts)
    for (const link of chart.links)
      if (!taken.has(link))
        throw new Error(`${chart.notesPath}: "links" names ${JSON.stringify(link)}, which is not a chart on this page`);

  const overviewPath = values.overview === undefined ? null : resolve(values.overview);
  if (overviewPath !== null && !existsSync(overviewPath)) throw new Error(`--overview ${overviewPath} does not exist`);
  const overviewMmd = overviewPath === null ? null : readInput(overviewPath);

  const template = readFileSync(join(scripts, "template.html"), "utf8");
  const pele = JSON.parse(readFileSync(join(scripts, "package.json"), "utf8")).dependencies.pele;
  const pageArgs = argv.filter((arg) => arg !== "--no-open" && arg !== "--force");
  const command = `cd ${quote(process.cwd())} && bun ${quote(import.meta.path)} ${pageArgs.map(quote).join(" ")}`;
  const hasher = createHash("sha256")
    .update(readFileSync(import.meta.path))
    .update("\0")
    .update(template)
    .update("\0")
    .update(pele)
    .update("\0")
    .update(JSON.stringify({ title: values.title ?? null, repo, overview: overviewPath, folders, command }));
  for (const [path, text] of inputs) hasher.update("\0").update(path).update("\0").update(text);
  const hash = hasher.digest("hex");

  const existing = existsSync(index) ? readFileSync(index, "utf8") : "";
  if (!values.force && existing.includes(`<meta name="statechart-dashboard" content="${hash}">`)) {
    console.log(`Reused ${index}`);
  } else {
    const { render, PeleError } = await loadPele();
    const draw = (path: string, mmd: string) => {
      try {
        return render(mmd, RENDER).svg.replace(/^(<svg[^>]*>)/, (tag: string) => tag + STYLE);
      } catch (error) {
        if (error instanceof PeleError) throw new Error(`${path}: Pele failed: ${error.message}`);
        throw error;
      }
    };
    for (const chart of charts) {
      if (chart.kind === "lean") {
        for (const [name, flow] of [["lemmas", chart.lemmas], ["proof", chart.proof]] as const) {
          if (flow === null) continue;
          flow.svg = draw(join(chart.folder, `${name}.mmd`), flow.mmd);
          writeFileSync(join(chart.folder, `${name}.svg`), flow.svg);
        }
        continue;
      }
      if (chart.mmd === null) continue;
      chart.svg = draw(join(chart.folder, "chart.mmd"), chart.mmd);
      writeFileSync(join(chart.folder, "chart.svg"), chart.svg);
    }
    let overview = null;
    if (overviewPath !== null && overviewMmd !== null) {
      const svg = draw(overviewPath, overviewMmd);
      writeFileSync(join(dirname(overviewPath), `${basename(overviewPath, extname(overviewPath))}.svg`), svg);
      overview = { mmd: overviewMmd, svg };
    }
    const title = values.title ?? "Statecharts";
    const data = {
      title,
      built: new Date().toISOString(),
      command,
      overview,
      charts: charts.map(({ notesPath, ...chart }) => chart),
    };
    const fills: Record<string, string> = {
      "{{hash}}": hash,
      "{{title}}": title.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`),
      "/*DATA*/": JSON.stringify(data).replaceAll("<", "\\u003c"),
    };
    const page = template.replace(/\{\{hash\}\}|\{\{title\}\}|\/\*DATA\*\//g, (placeholder) => fills[placeholder]);
    mkdirSync(out, { recursive: true });
    const temp = join(out, `.index.html.${process.pid}.tmp`);
    try {
      writeFileSync(temp, page);
      renameSync(temp, index);
    } catch (error) {
      rmSync(temp, { force: true });
      throw error;
    }
    console.log(`Built ${index}`);
  }
  if (!values["no-open"]) openInChrome(index);
}

try {
  await main(Bun.argv.slice(2));
} catch (error) {
  console.error(`statechart-dashboard: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
