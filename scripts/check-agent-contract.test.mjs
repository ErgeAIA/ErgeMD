import test from "node:test";
import assert from "node:assert/strict";
import {
  BASELINES,
  checkCssCommentHygiene,
  checkDocLinks,
  checkFrontmatter,
  checkI18nParity,
  checkPackageManager,
  countRatchets,
} from "./check-agent-contract.mjs";

test("ratchet baselines match the audited tree", () => {
  assert.deepEqual(countRatchets(), BASELINES);
});

test("active agent docs contain no dead relative links", () => {
  assert.deepEqual(checkDocLinks(), []);
});

test("zh-CN and en-US expose the same i18n keys", () => {
  assert.deepEqual(checkI18nParity(), []);
});

test("core agent docs carry a valid updated date", () => {
  assert.deepEqual(checkFrontmatter(), []);
});

test("pnpm is the only package manager", () => {
  assert.deepEqual(checkPackageManager(), []);
});

test("CSS comments nest no comment openers and hold all CJK text", () => {
  assert.deepEqual(checkCssCommentHygiene(), []);
});
