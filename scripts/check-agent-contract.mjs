import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
export const ROOT = resolve(HERE, "..");

// Ratchet baselines were derived from the clean audit commit (2026-12-08) with:
//   stopPropagation: /\bstopPropagation\b/g over src/**/*.{ts,tsx} = 54
//   componentInvoke: /\binvoke\s*\(/g over src/components/**/*.{ts,tsx} = 11
//   layoutAnimation: /(?:transition|animation)[^;]*\b(?:background|background-color|color|border-color|text-decoration-color|width|height|top|left|margin|padding|font-size)\b/gi over src/styles/**/*.css = 8
// They are ceilings, not targets: new violations fail; existing debt is tracked.
export const BASELINES = Object.freeze({
  stopPropagation: 54,
  componentInvoke: 11,
  layoutAnimation: 8,
});

const ACTIVE_DOCS = Object.freeze([
  "AGENTS.md",
  "PRODUCT.md",
  "DESIGN.md",
  "docs/theme-token-contract-design.md",
  "docs/agents/project-overview.md",
  "docs/agents/audit/agent-text-audit-2026-12-08.md",
]);

const FRONTMATTER_DOCS = Object.freeze([
  "docs/agents/project-progress.md",
  "docs/agents/decision-log.md",
  "docs/agents/debug-log.md",
  "docs/agents/agents-changelog.md",
  "docs/agents/audit/audit-2026-10-17.md",
  "docs/agents/audit/agent-text-audit-2026-12-08.md",
  "docs/handoff/handoff-2026-11-19-sidebar-folder.md",
]);

export function walk(dir, extensions) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return walk(full, extensions);
    return extensions.some((ext) => name.endsWith(ext)) ? [full] : [];
  });
}

function read(rel) {
  return readFileSync(join(ROOT, rel), "utf8").replace(/\r\n/g, "\n");
}

function flatten(value, prefix = "", out = {}) {
  for (const [key, child] of Object.entries(value ?? {})) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (child && typeof child === "object" && !Array.isArray(child)) {
      flatten(child, path, out);
    } else {
      out[path] = child;
    }
  }
  return out;
}

export function checkPackageManager() {
  const failures = [];
  const pkg = JSON.parse(read("package.json"));
  if (!String(pkg.packageManager ?? "").startsWith("pnpm@11.16.0")) {
    failures.push("packageManager must be pnpm@11.16.0");
  }
  for (const lock of ["package-lock.json", "yarn.lock", "bun.lockb", "npm-shrinkwrap.json"]) {
    if (existsSync(join(ROOT, lock))) failures.push(`forbidden lockfile: ${lock}`);
  }
  return failures;
}

export function checkI18nParity() {
  const zh = flatten(JSON.parse(read("src/i18n/zh-CN.json")));
  const en = flatten(JSON.parse(read("src/i18n/en-US.json")));
  const failures = [];
  for (const key of Object.keys(zh)) {
    if (!(key in en)) failures.push(`missing in en-US.json: ${key}`);
  }
  for (const key of Object.keys(en)) {
    if (!(key in zh)) failures.push(`missing in zh-CN.json: ${key}`);
  }
  return failures;
}

export function checkDocLinks() {
  const failures = [];
  for (const rel of ACTIVE_DOCS) {
    if (!existsSync(join(ROOT, rel))) continue;
    const text = read(rel);
    for (const match of text.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
      const target = match[1].split("#")[0].trim().replace(/^<|>$/g, "");
      if (!target || /^[a-z]+:/i.test(target)) continue;
      const fromDoc = resolve(dirname(join(ROOT, rel)), target);
      const fromRoot = resolve(ROOT, target);
      if (!existsSync(fromDoc) && !existsSync(fromRoot)) {
        const line = text.slice(0, match.index).split("\n").length;
        failures.push(`${rel}:${line} dead link: ${target}`);
      }
    }
  }
  return failures;
}

export function checkFrontmatter() {
  const failures = [];
  for (const rel of FRONTMATTER_DOCS) {
    if (!existsSync(join(ROOT, rel))) continue;
    const text = read(rel);
    const match = text.match(/^---\n([\s\S]*?)\n---/);
    if (!match) {
      failures.push(`${rel}: missing YAML frontmatter`);
      continue;
    }
    const updated = match[1].match(/^updated:\s*(\d{4}-\d{2}-\d{2})\s*$/m);
    if (!updated) {
      failures.push(`${rel}: missing updated: YYYY-MM-DD`);
      continue;
    }
    const date = new Date(`${updated[1]}T00:00:00Z`);
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== updated[1]) {
      failures.push(`${rel}: invalid updated date ${updated[1]}`);
    }
  }
  return failures;
}

function countMatches(files, pattern) {
  return files.reduce((total, file) => {
    const text = readFileSync(file, "utf8").replace(/\r\n/g, "\n");
    return total + (text.match(pattern) ?? []).length;
  }, 0);
}

export function countRatchets() {
  return {
    stopPropagation: countMatches(
      walk(join(ROOT, "src"), [".ts", ".tsx"]),
      /\bstopPropagation\b/g,
    ),
    componentInvoke: countMatches(
      walk(join(ROOT, "src", "components"), [".ts", ".tsx"]),
      /\binvoke\s*\(/g,
    ),
    layoutAnimation: countMatches(
      walk(join(ROOT, "src", "styles"), [".css"]),
      /(?:transition|animation)[^;]*\b(?:background|background-color|color|border-color|text-decoration-color|width|height|top|left|margin|padding|font-size)\b/gi,
    ),
  };
}

// BUG-077 twice-bit this project: a `/*`-style comment body that itself contains
// the star-slash sequence closes early and silently swallows the next declaration.
// Also, CJK prose outside comments in CSS is a parse hazard for the same family.
export function checkCssCommentHygiene() {
  const failures = [];
  for (const file of walk(join(ROOT, "src", "styles"), [".css"])) {
    const rel = file.split("ErgeMD")[1]?.replace(/^[\\/]/, "") ?? file;
    const text = readFileSync(file, "utf8").replace(/\r\n/g, "\n");
    const commentPattern = /\/\*[\s\S]*?\*\//g;
    for (const match of text.matchAll(commentPattern)) {
      const inner = match[0].slice(2, -2);
      if (inner.includes("/*")) {
        const line = text.slice(0, match.index).split("\n").length;
        failures.push(`${rel}:${line} nested /* inside CSS comment`);
      }
    }
    const outside = text.replace(commentPattern, " ");
    const cjk = outside.match(/[\u3000-\u9fff\uff01-\uffee]/);
    if (cjk) {
      const offset = outside.search(/[\u3000-\u9fff\uff01-\uffee]/);
      const line = text.slice(0, offset).split("\n").length;
      failures.push(`${rel}:${line} CJK text outside a CSS comment`);
    }
  }
  return failures;
}

export function checkRatchets() {
  const counts = countRatchets();
  const failures = [];
  for (const [name, baseline] of Object.entries(BASELINES)) {
    if (counts[name] > baseline) {
      failures.push(`${name}: ${counts[name]} exceeds baseline ${baseline}`);
    }
  }
  return failures;
}

export function runAllChecks() {
  return {
    packageManager: checkPackageManager(),
    i18nParity: checkI18nParity(),
    docLinks: checkDocLinks(),
    frontmatter: checkFrontmatter(),
    ratchets: checkRatchets(),
    cssCommentHygiene: checkCssCommentHygiene(),
  };
}

function main() {
  const results = runAllChecks();
  const failures = Object.entries(results).flatMap(([group, items]) =>
    items.map((item) => `[${group}] ${item}`),
  );
  if (failures.length) {
    console.error(`agent-text contract failed (${failures.length}):`);
    for (const failure of failures) console.error(`- ${failure}`);
    process.exitCode = 1;
    return;
  }
  console.log("agent-text contract OK");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
