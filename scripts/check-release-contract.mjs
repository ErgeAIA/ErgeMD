import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { ROOT } from "./check-agent-contract.mjs";

function text(rel) {
  return readFileSync(join(ROOT, rel), "utf8").replace(/\r\n/g, "\n");
}

/** C1: CHANGELOG / version / README release contract. */
export function checkReleaseContract() {
  const failures = [];
  const version = JSON.parse(text("package.json")).version;
  const cargo = text("src-tauri/Cargo.toml").match(/^version = "([^"]+)"/m)?.[1];
  const tauri = JSON.parse(text("src-tauri/tauri.conf.json")).version;
  if (cargo !== version) failures.push(`Cargo.toml version ${cargo} != ${version}`);
  if (tauri !== version) failures.push(`tauri.conf.json version ${tauri} != ${version}`);

  for (const file of ["CHANGELOG.md", "CHANGELOG.en.md"]) {
    const body = text(file);
    const uStart = body.indexOf("## [Unreleased]");
    const uEnd = uStart < 0 ? -1 : body.indexOf("\n## [", uStart + 15);
    const unreleased = uStart < 0 ? "" : body.slice(uStart, uEnd < 0 ? body.length : uEnd);
    const lines = unreleased.split("\n").slice(1).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
    if (lines.length) failures.push(`${file}: [Unreleased] must be empty, found ${lines.length} line(s)`);

    const released = body.match(new RegExp(`^## \\[${version.replace(/\./g, "\\.")}\\] - \\d{4}-\\d{2}-\\d{2}`, "m"));
    if (!released) failures.push(`${file}: missing released section [${version}] - YYYY-MM-DD`);

    // No bullet duplicated between Unreleased and the released section.
    const bulletPattern = /^[-*]\s+(.+)$/gm;
    const unreleasedBullets = new Set([...unreleased.matchAll(bulletPattern)].map((m) => m[1].trim()));
    const rest = body.slice(body.indexOf(`## [${version}]`) + 1);
    for (const match of rest.matchAll(bulletPattern)) {
      if (unreleasedBullets.has(match[1].trim())) {
        failures.push(`${file}: duplicate bullet in Unreleased and [${version}]: ${match[1].slice(0, 40)}`);
        break;
      }
    }
  }

  for (const file of ["README.md", "README.en.md"]) {
    const body = text(file);
    if (!body.includes(`v${version}`)) failures.push(`${file}: missing v${version} reference`);
    // Only download URLs must track the current version. Historical prose
    // ("v0.4.0 was the first PDF release") is legitimate and must not be flagged.
    const urlVersions = [...body.matchAll(/releases\/download\/v(\d+\.\d+\.\d+)/g)].map((m) => `v${m[1]}`);
    if (urlVersions.some((v) => v !== `v${version}`)) {
      failures.push(`${file}: stale download link version ${[...new Set(urlVersions)].join(", ")}`);
    }
  }
  return failures;
}

/** C2: CI trigger must actually run gates on main push and gate publishing to tag/dispatch. */
export function checkCiTrigger() {
  const failures = [];
  const ci = text(".github/workflows/release.yml");
  if (!/^  push:\r?\n    branches:\r?\n      - main\r?$/m.test(ci)) {
    failures.push("CI: on.push.branches must include main");
  }
  for (const gate of ["pnpm check:agent-text", "pnpm test:agent-contract"]) {
    if (!ci.includes(gate)) failures.push(`CI: test job must run ${gate}`);
  }
  for (const job of ["build", "publish-updater"]) {
    const start = ci.indexOf(`  ${job}:`);
    if (start < 0) {
      failures.push(`CI: missing ${job} job`);
      continue;
    }
    const block = ci.slice(start, start + 400);
    if (!/github\.ref_type\s*==\s*'tag'|workflow_dispatch/.test(block)) {
      failures.push(`CI: ${job} must be gated to tag/dispatch`);
    }
  }
  return failures;
}

/** C3: progress status header must match the latest released version. */
export function checkProgressStatus() {
  const failures = [];
  const changelog = text("CHANGELOG.md");
  const latest = [...changelog.matchAll(/^## \[(\d+\.\d+\.\d+)\] - \d{4}-\d{2}-\d{2}/gm)]
    .map((m) => m[1])[0];
  if (!latest) return ["CHANGELOG.md: no released version found"];
  const progress = text("docs/agents/project-progress.md");
  const start = progress.indexOf("## 当前状态");
  const end = progress.indexOf("\n## ", start + 10);
  const status = start >= 0 ? progress.slice(start, end < 0 ? progress.length : end) : "";
  const stageLine = status.split("\n").find((l) => l.startsWith("- **阶段**：")) ?? "";
  if (!stageLine.includes(`v${latest}`)) {
    failures.push(`project-progress.md 阶段 line must name v${latest} (latest released version)`);
  }
  return failures;
}

/** C5: no tautological test assertions. */
export function checkNoTautologicalAssertions() {
  const failures = [];
  const isTest = (name) => /\.(test|spec)\.(mjs|ts|tsx)$/.test(name);
  const walk = (dir) => {
    return readdirSync(dir).flatMap((name) => {
      const full = join(dir, name);
      return statSync(full).isDirectory() ? walk(full) : isTest(name) ? [full] : [];
    });
  };
  // Match a constant expression as the ENTIRE expect argument (no matcher after
  // the closing paren), so legitimate `expect(typeof x === "function").toBe(true)`
  // is not flagged.
  const patterns = [
    ["|| true in expect", /expect\(\s*[^)]*?\|\|\s*true\s*\)(?!\s*\.)/],
    ["constant typeof expect", /expect\(\s*typeof\s+\w+\s*===\s*["']function["']\s*\)(?!\s*\.)/],
    ["constant true expect", /expect\(\s*true\s*\)\s*(?!\.)/],
    ["constant true assert", /assert\.(?:ok|equal|strictEqual|deepEqual)\(\s*true\s*(?:,\s*["'][^"']*["'])?\s*\)/],
  ];
  for (const dir of [join(ROOT, "src"), join(ROOT, "scripts")]) {
    for (const file of walk(dir)) {
      const body = readFileSync(file, "utf8").replace(/\r\n/g, "\n");
      for (const [name, re] of patterns) {
        if (re.test(body)) failures.push(`${relative(ROOT, file).split("\\").join("/")}: ${name}`);
      }
    }
  }
  return failures;
}

export function runReleaseChecks() {
  return {
    releaseContract: checkReleaseContract(),
    ciTrigger: checkCiTrigger(),
    progressStatus: checkProgressStatus(),
    tautology: checkNoTautologicalAssertions(),
  };
}

function main() {
  const results = runReleaseChecks();
  const failures = Object.entries(results).flatMap(([group, items]) =>
    items.map((item) => `[${group}] ${item}`),
  );
  if (failures.length) {
    console.error(`release contract failed (${failures.length}):`);
    for (const f of failures) console.error(`- ${f}`);
    process.exitCode = 1;
    return;
  }
  console.log("release contract OK");
}

import { pathToFileURL } from "node:url";
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
