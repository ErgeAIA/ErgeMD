import test from "node:test";
import assert from "node:assert/strict";
import {
  checkReleaseContract,
  checkCiTrigger,
  checkProgressStatus,
  checkNoTautologicalAssertions,
} from "./check-release-contract.mjs";
import { BASELINES, evaluateRatchets } from "./check-agent-contract.mjs";

test("release contract: versions, Unreleased, and README links agree", () => {
  assert.deepEqual(checkReleaseContract(), []);
});

test("CI trigger runs gates on main push and gates publishing to tag/dispatch", () => {
  assert.deepEqual(checkCiTrigger(), []);
});

test("progress 当前状态 names the latest released version", () => {
  assert.deepEqual(checkProgressStatus(), []);
});

test("no tautological assertions in tests", () => {
  assert.deepEqual(checkNoTautologicalAssertions(), []);
});

test("ratchets are ceilings: at baseline passes, one over fails", () => {
  assert.deepEqual(evaluateRatchets({ ...BASELINES }), []);
  const over = { ...BASELINES };
  const first = Object.keys(over)[0];
  over[first] += 1;
  assert.equal(evaluateRatchets(over).length, 1);
});

test("ratchet improvements (lower than baseline) pass", () => {
  const below = Object.fromEntries(Object.keys(BASELINES).map((k) => [k, 0]));
  assert.deepEqual(evaluateRatchets(below), []);
});
