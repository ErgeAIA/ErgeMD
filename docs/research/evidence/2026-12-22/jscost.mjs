// 临时诊断：估算 100MB Markdown 上若干 JS 热路径的耗时与堆开销
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

const content = readFileSync(join(tmpdir(), "ergemd-research", "large.md"), "utf8");
const mb = (b) => (b / 1048576).toFixed(1) + "MB";
const heap = () => {
  global.gc();
  return process.memoryUsage().heapUsed;
};
const time = (label, fn) => {
  const h0 = heap();
  const t0 = performance.now();
  const result = fn();
  const ms = performance.now() - t0;
  const h1 = heap();
  console.log(`${label}: ${ms.toFixed(1)}ms, heapAfter=${mb(h1)}, delta=${mb(h1 - h0)}`);
  return { result, ms, h: h1 };
};

console.log("content chars:", content.length, "≈", mb(content.length * 2));

let lines;
time("content.split(/\\r?\\n/)", () => {
  lines = content.split(/\r?\n/);
  return lines.length;
});
console.log("lines:", lines.length);

function countLines(content) {
  if (!content) return 0;
  let n = 1;
  for (let i = 0; i < content.length; i++) if (content.charCodeAt(i) === 10) n++;
  return n;
}
time("countLines (char loop)", () => countLines(content));

function countWords(text) {
  if (!text) return 0;
  let count = 0;
  const cjkRegex = /[\u4e00-\u9fff\u3400-\u4dbf\u3000-\u303f\uff00-\uffef]/g;
  const cjkMatches = text.match(cjkRegex);
  if (cjkMatches) count += cjkMatches.length;
  const nonCjkText = text.replace(cjkRegex, " ");
  const wordRegex = /[a-zA-Z0-9]+/g;
  const wordMatches = nonCjkText.match(wordRegex);
  if (wordMatches) count += wordMatches.length;
  return count;
}
time("countWords (JS regex)", () => countWords(content));

time("encodeURIComponent(first 100KB)", () => encodeURIComponent(content.slice(0, 100000)).length);
