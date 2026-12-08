import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { join, dirname, resolve, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
export const ROOT = resolve(HERE, "..");

// Ratchets are ceilings, not targets: new violations fail; existing debt is tracked.
// Baselines derived from the clean audit commit (2026-12-08). On 2026-12-08 the
// over-broad `stopPropagation` and `layoutAnimation` counts were narrowed to the
// original rule intent (see BUG-027 / F2: only SYNTHETIC propagation blocking of
// NATIVE events is banned; paint-only CSS transitions do not trigger reflow).
//   stopPropagation: /\bstopPropagation\b/g over src/**/*.{ts,tsx} = 54 (tracked total, unchanged)
//   syntheticWheelStopPropagation: synthetic onWheel calling stopPropagation = 2 → fixed to 0
//   componentInvoke: /\binvoke\s*\(/g over src/components/**/*.{ts,tsx} = 11 → migrated to 0
//   layoutAnimation: transition/animation of LAYOUT properties (width/height/top/left/
//     right/bottom/margin/padding/font-size/gap/inset/flex*) over src/styles/**/*.css = 0
export const BASELINES = Object.freeze({
  stopPropagation: 52,
  componentInvoke: 0,
  layoutAnimation: 0,
});

// Paint-only properties are deliberately NOT layout animations: they cause a
// repaint, never a reflow, and are the standard hover/focus feedback mechanism.
const LAYOUT_PROPERTIES =
  /\b(?:width|height|min-width|max-width|min-height|max-height|top|left|right|bottom|inset|inset-block|inset-inline|margin(?:-[a-z]+)?|padding(?:-[a-z]+)?|font-size|gap|row-gap|column-gap|flex|flex-basis|grid-template(?:-rows|-columns)?|border-width(?:-[a-z]+)?)\s*:/gi;

const ACTIVE_DOCS = Object.freeze([
  "AGENTS.md",
  "DESIGN.md",
  "docs/theme-token-contract-design.md",
  "docs/agents/project-progress.md",
  "docs/agents/decision-log.md",
  "docs/agents/debug-log.md",
  "docs/agents/agents-changelog.md",
  "docs/agents/audit/agent-text-audit-2026-12-08.md",
  "docs/agents/audit/ablation-preregistration-2026-12-08.md",
  "docs/agents/audit/ablation-second-pass-preregistration-2026-12-08.md",
  "docs/agents/experience/README.md",
  "docs/agents/experience/frontend/README.md",
  "docs/agents/experience/frontend/interaction.md",
  "docs/agents/experience/frontend/react-patterns.md",
  "docs/agents/experience/frontend/theme-tokens.md",
  "docs/agents/experience/markdown/README.md",
  "docs/agents/experience/markdown/render-export.md",
  "docs/agents/experience/mermaid/README.md",
  "docs/agents/experience/mermaid/theme-variables.md",
  "docs/agents/experience/tauri/README.md",
  "docs/agents/experience/tauri/desktop-runtime.md",
  "docs/agents/experience/workflow/README.md",
  "docs/agents/experience/workflow/engineering-discipline.md",
]);

const FRONTMATTER_DOCS = Object.freeze([
  "docs/agents/project-progress.md",
  "docs/agents/decision-log.md",
  "docs/agents/debug-log.md",
  "docs/agents/agents-changelog.md",
  "docs/agents/experience/changelog.md",
  "docs/agents/audit/agent-text-audit-2026-12-08.md",
  "docs/agents/audit/ablation-preregistration-2026-12-08.md",
  "docs/agents/audit/ablation-second-pass-preregistration-2026-12-08.md",
  "docs/agents/audit/second-pass-evidence-2026-12-08.md",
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
    layoutAnimation: countLayoutAnimations(),
  };
}

// Count only declarations whose transition/animation list actually names a
// LAYOUT property. Paint-only transitions (background/color/border-color/
// opacity/text-decoration-color) are hover feedback, not reflow triggers.
function countLayoutAnimations() {
  let total = 0;
  for (const file of walk(join(ROOT, "src", "styles"), [".css"])) {
    const text = readFileSync(file, "utf8").replace(/\r\n/g, "\n");
    for (const match of text.matchAll(/(?:transition|animation(?:-name)?)\s*:\s*([^;]+);/gi)) {
      const list = match[1];
      // A layout property may appear either as the animated property itself
      // ("transition: width ...") or as an @keyframes target handled below.
      if (list.match(LAYOUT_PROPERTIES)) total += 1;
    }
    // @keyframes bodies animate the property named on the left of the colon.
    for (const block of text.matchAll(/@(?:-webkit-)?keyframes[\s\S]*?\{([\s\S]*?)\n\}/gi)) {
      for (const declaration of block[1].matchAll(LAYOUT_PROPERTIES)) {
        total += 1;
      }
    }
  }
  return total;
}

// BUG-077 twice-bit this project: a `/*`-style comment body that itself contains
// the star-slash sequence closes early and silently swallows the next declaration.
// Also, CJK prose outside comments in CSS is a parse hazard for the same family.
// Detection uses comment/`*/` balance over the ORIGINAL text: a comment whose
// body contains `*/` closes early, so the naive per-match body check misses it.
export function checkCssCommentHygiene() {
  const failures = [];
  for (const file of walk(join(ROOT, "src", "styles"), [".css"])) {
    const rel = relative(ROOT, file).split("\\").join("/");
    const text = readFileSync(file, "utf8").replace(/\r\n/g, "\n");
    let open = 0;
    for (const match of text.matchAll(/\/\*|\*\//g)) {
      if (match[0] === "/*") {
        open += 1;
        if (open > 1) {
          const line = text.slice(0, match.index).split("\n").length;
          failures.push(`${rel}:${line} /* inside an already-open CSS comment`);
          open = 1; // resync so one broken comment does not cascade
        }
      } else {
        if (open === 0) {
          const line = text.slice(0, match.index).split("\n").length;
          failures.push(`${rel}:${line} */ without a matching /*`);
        }
        open = Math.max(0, open - 1);
      }
    }
    if (open !== 0) {
      failures.push(`${rel}: unterminated CSS comment (${open} open)`);
    }
    const commentPattern = /\/\*[\s\S]*?\*\//g;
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

export function evaluateRatchets(counts) {
  const failures = [];
  for (const [name, baseline] of Object.entries(BASELINES)) {
    if ((counts[name] ?? 0) > baseline) {
      failures.push(`${name}: ${counts[name]} exceeds baseline ${baseline}`);
    }
  }
  return failures;
}

export function checkRatchets() {
  return evaluateRatchets(countRatchets());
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
