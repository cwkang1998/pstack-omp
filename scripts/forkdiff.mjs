#!/usr/bin/env node
import { execFileSync, spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const usage = "Usage: forkdiff.mjs [--check] [--out FILE] [--source DIR] [--open]";
const forkdiffInstall = "go install github.com/protolambda/forkdiff@2f86c6bc60d8d963ec23d4f959fda8cdfff82c1e";
const upstreamRef = "refs/heads/upstream";
const forkRef = "refs/heads/omp";
const extraRoots = [
  { source: "pstack/agents", destination: "agents" },
  { source: "pstack/README.md", destination: "README.md" },
  { source: "pstack/LICENSE", destination: "LICENSE" },
];
// commit-tree needs an identity, and CI runners have none. Fixed dates make the synthetic commits reproducible.
const commitEnv = {
  ...process.env,
  GIT_AUTHOR_NAME: "forkdiff",
  GIT_AUTHOR_EMAIL: "forkdiff@localhost",
  GIT_AUTHOR_DATE: "2000-01-01T00:00:00Z",
  GIT_COMMITTER_NAME: "forkdiff",
  GIT_COMMITTER_EMAIL: "forkdiff@localhost",
  GIT_COMMITTER_DATE: "2000-01-01T00:00:00Z",
};

class ExitError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

function git(args, cwd, options = {}) {
  return execFileSync("git", args, { cwd, encoding: "utf8", maxBuffer: 1 << 28, env: commitEnv, ...options });
}

function parseArgs(argv) {
  const args = { out: join(root, "forkdiff", "index.html"), source: null, open: false, check: false };
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    if (flag === "--open") args.open = true;
    else if (flag === "--check") args.check = true;
    else if (flag === "--out" || flag === "--source") {
      const value = argv[++i];
      if (!value || value.startsWith("--")) throw new ExitError(2, `${flag} needs a value\n${usage}`);
      args[flag.slice(2)] = resolve(value);
    } else throw new ExitError(2, `unknown argument ${flag}\n${usage}`);
  }
  return args;
}

function objectsDir(repo) {
  return join(git(["rev-parse", "--path-format=absolute", "--git-common-dir"], repo).trim(), "objects");
}

function upstreamSource(lock, sourceArg, scratch) {
  const path = sourceArg ?? join(scratch, "upstream");
  if (!sourceArg) {
    try {
      git(["init", "--quiet", "--bare", path]);
      git(["fetch", "--quiet", "--depth", "1", "--no-tags", lock.repository, lock.commit], path, { stdio: "inherit" });
    } catch {
      throw new ExitError(2, `could not fetch ${lock.repository} at ${lock.commit}`);
    }
  }
  try {
    git(["cat-file", "-e", `${lock.commit}^{commit}`], path, { stdio: "ignore" });
  } catch {
    throw new ExitError(2, `${path} does not contain the pinned upstream commit ${lock.commit}`);
  }
  return path;
}

function upstreamEntries(lock, source) {
  const roots = [...lock.sourceRoots, ...extraRoots];
  const entries = new Map();
  const listing = git(["ls-tree", "-r", "-z", lock.commit, "--", ...roots.map((r) => r.source)], source);
  for (const record of listing.split("\0")) {
    if (!record) continue;
    const tab = record.indexOf("\t");
    const [mode, , object] = record.slice(0, tab).split(" ");
    const path = record.slice(tab + 1);
    for (const { source: from, destination: to } of roots) {
      if (path !== from && !path.startsWith(`${from}/`)) continue;
      // Later roots win, matching the copy order in sync-upstream.mjs.
      entries.set(to + path.slice(from.length), { mode, object, path });
    }
  }
  return entries;
}

function commitTree(repo, tree, message) {
  return git(["commit-tree", tree, "-m", message], repo).trim();
}

async function buildRepo(lock, source, scratch) {
  const repo = join(scratch, "repo.git");
  git(["init", "--quiet", "--bare", repo]);
  const alternates = join(repo, "objects", "info", "alternates");
  await writeFile(alternates, `${objectsDir(root)}\n${objectsDir(source)}\n`);

  const entries = upstreamEntries(lock, source);
  const index = join(scratch, "upstream.index");
  const indexInfo = [...entries].map(([path, e]) => `${e.mode} ${e.object}\t${path}`).join("\0");
  git(["update-index", "-z", "--index-info"], repo, { input: indexInfo, env: { ...commitEnv, GIT_INDEX_FILE: index } });
  const upstreamTree = git(["write-tree"], repo, { env: { ...commitEnv, GIT_INDEX_FILE: index } }).trim();
  const upstreamCommit = commitTree(repo, upstreamTree, `upstream ${lock.commit}`);
  git(["update-ref", upstreamRef, upstreamCommit], repo);

  const head = git(["rev-parse", "HEAD"], root).trim();
  const forkCommit = commitTree(repo, `${head}^{tree}`, `omp ${head}`);
  git(["update-ref", forkRef, forkCommit], repo);

  return { repo, alternates, head, upstreamCommit, forkCommit, entries };
}

function changedPaths(repo) {
  const output = git(["diff", "--no-renames", "--name-status", "-z", upstreamRef, forkRef], repo);
  const parts = output.split("\0").filter(Boolean);
  const changes = [];
  for (let i = 0; i < parts.length; i += 2) changes.push({ status: parts[i], path: parts[i + 1] });
  return changes;
}

// The subset of github.com/bmatcuk/doublestar v1 Match that fork.yaml uses: `**` as a whole
// component matches zero or more components; `*`, `?` and `{a,b}` match within one component.
function globToRegExp(pattern) {
  const component = (text) => {
    let out = "";
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (c === "*") out += "[^/]*";
      else if (c === "?") out += "[^/]";
      else if (c === "\\" && i + 1 < text.length) out += escapeRegExp(text[++i]);
      else if (c === "{") {
        let depth = 1;
        let j = i + 1;
        const alternatives = [];
        let start = j;
        for (; j < text.length && depth > 0; j++) {
          if (text[j] === "{") depth++;
          else if (text[j] === "}" && --depth === 0) break;
          else if (text[j] === "," && depth === 1) {
            alternatives.push(text.slice(start, j));
            start = j + 1;
          }
        }
        if (depth !== 0) throw new ExitError(2, `unbalanced brace in glob ${pattern}`);
        alternatives.push(text.slice(start, j));
        out += `(?:${alternatives.map(component).join("|")})`;
        i = j;
      } else if (c === "[" || c === "]" || c === "}") throw new ExitError(2, `unsupported glob syntax in ${pattern}`);
      else out += escapeRegExp(c);
    }
    return out;
  };
  const parts = pattern.split("/");
  let out = "";
  for (let i = 0; i < parts.length; i++) {
    const last = i === parts.length - 1;
    if (parts[i] === "**") out += last ? ".*" : "(?:[^/]+/)*";
    else out += component(parts[i]) + (last ? "" : "/");
  }
  return new RegExp(`^${out}$`);
}

function escapeRegExp(c) {
  return c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Reads every item under a `globs:` or `ignore:` key, at any depth, from the block-style YAML in fork.yaml.
function forkGlobs(text) {
  const globs = [];
  let list = null;
  let scalar = null;
  for (const raw of text.split("\n")) {
    const line = raw.replace(/\s+#.*$/, "");
    if (!line.trim()) continue;
    const indent = line.length - line.trimStart().length;
    if (scalar !== null) {
      if (indent > scalar) continue;
      scalar = null;
    }
    const item = /^(\s*)- (?!\w+:)(.+)$/.exec(line);
    if (list !== null && item && indent >= list) {
      globs.push(unquote(item[2].trim()));
      continue;
    }
    list = null;
    const key = /^(\s*)(- )?([\w-]+):\s*(.*)$/.exec(line);
    if (!key) continue;
    const keyIndent = key[1].length + (key[2] ? 2 : 0);
    if (key[3] === "globs" || key[3] === "ignore") {
      if (key[4]) throw new ExitError(2, `fork.yaml: write ${key[3]} as a block list, one glob per line`);
      list = keyIndent;
    } else if (/^[|>][-+]?$/.test(key[4])) scalar = keyIndent;
  }
  return globs;
}

function unquote(value) {
  if (value.startsWith('"') && value.endsWith('"')) return JSON.parse(value);
  if (value.startsWith("'") && value.endsWith("'")) return value.slice(1, -1).replaceAll("''", "'");
  return value;
}

function check(changes, forkYaml) {
  const matchers = forkGlobs(forkYaml).map(globToRegExp);
  const unclassified = changes.filter(({ path }) => !matchers.some((m) => m.test(path)));
  if (unclassified.length === 0) {
    console.log(`fork.yaml classifies all ${changes.length} changed files.`);
    return 0;
  }
  console.error(`${unclassified.length} changed files have no section in fork.yaml:`);
  for (const { status, path } of unclassified) console.error(`  ${status}\t${path}`);
  console.error("Add a glob that covers each path to a section in fork.yaml.");
  return 1;
}

function hasForkdiff() {
  return spawnSync("forkdiff", ["-h"], { stdio: "ignore" }).error === undefined;
}

async function render(build, lock, forkYaml, args, scratch) {
  // forkdiff reads objects with go-git, so copy the borrowed objects in and drop the alternates.
  git(["repack", "-a", "-d", "-q"], build.repo);
  await rm(build.alternates);
  const definition = join(scratch, "fork.yaml");
  await writeFile(definition, forkYaml);
  await mkdir(dirname(args.out), { recursive: true });
  const result = spawnSync("forkdiff", ["-repo", build.repo, "-fork", definition, "-out", args.out], {
    encoding: "utf8",
    maxBuffer: 1 << 28,
  });
  if (result.status !== 0) {
    process.stderr.write(result.stdout + result.stderr);
    throw new ExitError(1, "forkdiff failed");
  }
  // forkdiff links files at the synthetic commits; point them at the real upstream path and our HEAD.
  const html = (await readFile(args.out, "utf8"))
    .replace(/href="([^"]*)\/blob\/([0-9a-f]{40})\/([^"]*)"/g, (match, base, commit, path) => {
      if (commit === build.forkCommit) return `href="${base}/blob/${build.head}/${path}"`;
      if (commit === build.upstreamCommit) return `href="${base}/blob/${lock.commit}/${build.entries.get(path).path}"`;
      return match;
    });
  await writeFile(args.out, html);
  console.log(`Wrote ${args.out}`);
  if (args.open) spawnSync(process.platform === "darwin" ? "open" : "xdg-open", [args.out], { stdio: "inherit" });
  return 0;
}

export async function main(argv = process.argv.slice(2)) {
  const args = parseArgs(argv);
  if (!args.check && !hasForkdiff()) throw new ExitError(2, `forkdiff is not on PATH. Install it with:\n  ${forkdiffInstall}`);
  const lock = JSON.parse(await readFile(join(root, "upstream.lock.json"), "utf8"));
  const forkYaml = (await readFile(join(root, "fork.yaml"), "utf8")).replaceAll("{{upstream}}", lock.commit);
  const scratch = await mkdtemp(join(tmpdir(), "pstack-forkdiff-"));
  try {
    const source = upstreamSource(lock, args.source, scratch);
    const build = await buildRepo(lock, source, scratch);
    if (args.check) return check(changedPaths(build.repo), forkYaml);
    return await render(build, lock, forkYaml, args, scratch);
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}

if (resolve(process.argv[1] ?? "") === fileURLToPath(import.meta.url)) {
  main().then((code) => {
    process.exitCode = code;
  }).catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = error instanceof ExitError ? error.code : 1;
  });
}
