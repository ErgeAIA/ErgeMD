import { describe, expect, it } from "vitest";
import {
  computeTocFlightDurationMs,
  easeInOutSine,
  stepTocScrollFlight,
  stepTocScrollSpring,
} from "./tocScrollController";

describe("tocScrollController", () => {
  it("eases from 0 to 1 with zero-ish endpoints", () => {
    expect(easeInOutSine(0)).toBe(0);
    expect(easeInOutSine(0.5)).toBeCloseTo(0.5, 6);
    expect(easeInOutSine(1)).toBe(1);
    expect(easeInOutSine(-1)).toBe(0);
    expect(easeInOutSine(2)).toBe(1);
  });

  it("scales flight duration with distance inside the guard range", () => {
    expect(computeTocFlightDurationMs(0)).toBe(420);
    expect(computeTocFlightDurationMs(500)).toBeGreaterThan(
      computeTocFlightDurationMs(50),
    );
    expect(computeTocFlightDurationMs(100_000)).toBe(1100);
  });

  it("reaches a fixed target smoothly and monotonically within a bounded time", () => {
    const target = 43_271;
    const durationMs = computeTocFlightDurationMs(target);
    const dt = 1 / 60;
    let position = 0;
    let velocity = 0;
    let elapsedMs = 0;
    let previousPosition = 0;
    let maxStep = 0;

    while (elapsedMs < 1400) {
      const isFlight = elapsedMs < durationMs;
      const next = isFlight
        ? stepTocScrollFlight({
            position,
            target,
            velocity,
            dt,
            elapsedMs,
            durationMs,
            initialDistance: target,
            min: 0,
            max: 1_000_000,
          })
        : stepTocScrollSpring({
            position,
            target,
            velocity,
            dt,
            omega: 24,
            maxVelocity: 40_000,
            min: 0,
            max: 1_000_000,
          });
      velocity = next.velocity;
      position = next.position;
      elapsedMs += dt * 1000;

      expect(position).toBeGreaterThanOrEqual(previousPosition);
      maxStep = Math.max(maxStep, position - previousPosition);
      previousPosition = position;
      if (
        Math.abs(target - position) <= 0.75 &&
        Math.abs(velocity) <= 30
      ) {
        break;
      }
    }

    expect(Math.abs(target - position)).toBeLessThanOrEqual(1);
    expect(elapsedMs).toBeLessThanOrEqual(1400);
    expect(maxStep).toBeLessThan(1200);
  });

  it("absorbs a live target jump through the acceleration limit instead of teleporting", () => {
    const target = 43_271;
    const durationMs = computeTocFlightDurationMs(target);
    const dt = 1 / 60;
    const elapsedMs = 800;
    let position = 0;
    let velocity = 0;
    for (let t = 0; t < elapsedMs; t += dt * 1000) {
      const next = stepTocScrollFlight({
        position,
        target,
        velocity,
        dt,
        elapsedMs: t,
        durationMs,
        initialDistance: target,
        min: 0,
        max: 1_000_000,
      });
      position = next.position;
      velocity = next.velocity;
    }

    const before = stepTocScrollFlight({
      position,
      target,
      velocity,
      dt,
      elapsedMs,
      durationMs,
      initialDistance: target,
      min: 0,
      max: 1_000_000,
    });
    const after = stepTocScrollFlight({
      position,
      target: target + 200,
      velocity,
      dt,
      elapsedMs,
      durationMs,
      initialDistance: target,
      min: 0,
      max: 1_000_000,
    });

    // 速度变化受加速度上限约束，不能出现单帧跳变
    expect(Math.abs(after.velocity - before.velocity)).toBeLessThanOrEqual(
      9000,
    );
    expect(after.position - before.position).toBeLessThan(100);
  });
});
