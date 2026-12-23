export interface TocScrollSample {
  /** 当前最准确的标题目标滚动位置（未减去 scrollOffset 前的文档内位置由调用方保证） */
  scrollTop: number;
  /** 标题元素是否已渲染、scrollTop 是否为真实 DOM 测量值 */
  exact: boolean;
}

export interface TocScrollTarget {
  /** 每帧读取实时目标；目标还未渲染时返回基于虚拟列表测量的近似值 */
  getTarget(container: HTMLElement): TocScrollSample | null;
}

export interface TocScrollSpringState {
  velocity: number;
}

/** easeInOutSine：峰值速度约为平均速度的 1.57 倍，比 cubic 的 3 倍更柔和 */
export function easeInOutSine(progress: number): number {
  const t = Math.min(1, Math.max(0, progress));
  return (1 - Math.cos(Math.PI * t)) / 2;
}

export interface TocScrollFlightStepOptions {
  position: number;
  target: number;
  velocity: number;
  dt: number;
  elapsedMs: number;
  durationMs: number;
  initialDistance: number;
  min: number;
  max: number;
}

/**
 * 飞行段步进：以 easeInOutCubic 的速度剖面朝实时目标前进。
 * 目标由虚拟列表实时测量更新时，只改变下一帧的目标速度，位置与已积累速度连续；
 * 通过加速度上限吸收目标突变，避免出现定点硬校正或瞬移。
 */
export function stepTocScrollFlight(
  options: TocScrollFlightStepOptions,
): { position: number; velocity: number } {
  const {
    position,
    target,
    velocity,
    dt,
    elapsedMs,
    durationMs,
    initialDistance,
    min,
    max,
  } = options;

  const durationSec = durationMs / 1000;
  const normalized = Math.min(
    0.96,
    Math.max(0, elapsedMs / durationMs),
  );
  // easeInOutSine: p' / (1 - p) = π * tan(πt / 2)
  // v = d * (p' / (1 - p)) / T，目标固定时等价于 D * p'(t) / T
  const velocityRatio = Math.min(
    80,
    Math.PI * Math.tan((Math.PI * normalized) / 2),
  );
  const error = target - position;
  let desiredVelocity = (error * velocityRatio) / durationSec;
  // 制动约束：接近目标时限制速度不超过终端弹簧的无超调包络（v <= ω|e|），
  // 避免飞行速度冲过目标后再反向回调。
  const brakeLimit = SETTLE_OMEGA * Math.abs(error);
  desiredVelocity = clamp(
    desiredVelocity,
    -brakeLimit,
    brakeLimit,
  );

  const baseAcceleration =
    (14 * Math.max(Math.abs(initialDistance), 1)) / (durationSec * durationSec);
  const maxAcceleration = Math.max(8000, baseAcceleration);
  const maxDeltaVelocity = maxAcceleration * dt;

  let nextVelocity =
    velocity +
    clamp(desiredVelocity - velocity, -maxDeltaVelocity, maxDeltaVelocity);
  nextVelocity = clamp(nextVelocity, -120_000, 120_000);

  let nextPosition = position + nextVelocity * dt;
  if (nextPosition < min) {
    nextPosition = min;
    nextVelocity = 0;
  } else if (nextPosition > max) {
    nextPosition = max;
    nextVelocity = 0;
  }

  return { position: nextPosition, velocity: nextVelocity };
}

/** 距离越远总时长略长，但限制在可控范围内，避免长文档跳转拖沓 */
export function computeTocFlightDurationMs(distance: number): number {
  const absDistance = Math.abs(distance);
  return Math.min(1100, Math.max(420, 380 + Math.sqrt(absDistance) * 3.4));
}

export interface TocScrollSpringStepOptions {
  position: number;
  target: number;
  velocity: number;
  dt: number;
  omega: number;
  maxVelocity: number;
  min: number;
  max: number;
}

/**
 * 临界阻尼弹簧的纯计算步进（与 DOM 无关，便于测试）。
 * 目标位置可随虚拟列表测量变化；积分更新速度而非直接跳位置，保证速度连续。
 */
export function stepTocScrollSpring(
  options: TocScrollSpringStepOptions,
): { position: number; velocity: number } {
  const {
    position,
    target,
    velocity,
    dt,
    omega,
    maxVelocity,
    min,
    max,
  } = options;

  const error = target - position;
  let nextVelocity =
    velocity + (omega * omega * error - 2 * omega * velocity) * dt;

  if (nextVelocity > maxVelocity) nextVelocity = maxVelocity;
  else if (nextVelocity < -maxVelocity) nextVelocity = -maxVelocity;

  let nextPosition = position + nextVelocity * dt;
  if (nextPosition < min) {
    nextPosition = min;
    nextVelocity = 0;
  } else if (nextPosition > max) {
    nextPosition = max;
    nextVelocity = 0;
  }

  return { position: nextPosition, velocity: nextVelocity };
}

const MAX_STEP_DT = 0.032;
const DEFAULT_MAX_VELOCITY = 40_000;
const SETTLE_OMEGA = 24;
const DEFAULT_EXACT_TOLERANCE = 0.75;
const DEFAULT_VELOCITY_TOLERANCE = 30;
const DEFAULT_STABLE_FRAMES = 2;
const DEFAULT_MAX_DURATION_MS = 8_000;

export interface StartTocScrollOptions {
  container: HTMLElement;
  target: TocScrollTarget;
  maxDurationMs?: number;
  onFinish?: () => void;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * TOC 标题跳转的唯一滚动控制器。
 *
 * 点击目录后由它独占 scrollTop 写入：
 * - 每帧读取实际 scrollTop（可吸收虚拟列表测量补偿对 scrollTop 的微调）
 * - 每帧读取实时目标（标题已渲染用真实 DOM 坐标，否则用虚拟列表 offset）
 * - 通过临界阻尼弹簧更新速度，轨迹 C1 连续；不再调用原生 smooth 或定时 auto 校正
 * - 用户滚轮/触摸/按键/指针操作或新的跳转立即取消
 */
export function startTocScroll(options: StartTocScrollOptions): () => void {
  const {
    container,
    target,
    maxDurationMs = DEFAULT_MAX_DURATION_MS,
    onFinish,
  } = options;

  const initialSample = target.getTarget(container);
  if (!initialSample) {
    onFinish?.();
    return () => {};
  }

  const initialMaxTop = Math.max(
    0,
    container.scrollHeight - container.clientHeight,
  );
  const initialTarget = clamp(initialSample.scrollTop, 0, initialMaxTop);
  const initialDistance = initialTarget - container.scrollTop;
  const flightDurationMs = computeTocFlightDurationMs(initialDistance);
  const springState: TocScrollSpringState = { velocity: 0 };

  let cancelled = false;
  let rafId: number | null = null;
  let lastTime = performance.now();
  let elapsedMs = 0;
  let lastTarget = initialTarget;
  let stableFrames = 0;
  let phase: "flight" | "settle" = "flight";

  const cleanup = () => {
    if (cancelled) return;
    cancelled = true;
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    container.removeEventListener("wheel", onUserInteract);
    container.removeEventListener("touchmove", onUserInteract);
    container.removeEventListener("keydown", onUserInteract);
    container.removeEventListener("pointerdown", onUserInteract);
    onFinish?.();
  };

  const onUserInteract = () => {
    cleanup();
  };

  container.addEventListener("wheel", onUserInteract, { passive: true });
  container.addEventListener("touchmove", onUserInteract, { passive: true });
  container.addEventListener("keydown", onUserInteract);
  container.addEventListener("pointerdown", onUserInteract, { passive: true });

  const frame = (now: number) => {
    if (cancelled) return;

    const rawDt = (now - lastTime) / 1000;
    lastTime = now;
    const dt = clamp(rawDt, 0.001, MAX_STEP_DT);
    elapsedMs += dt * 1000;

    const sample = target.getTarget(container);
    if (sample) lastTarget = sample.scrollTop;

    const maxTop = Math.max(
      0,
      container.scrollHeight - container.clientHeight,
    );
    const desiredTarget = clamp(lastTarget, 0, maxTop);
    const currentPosition = container.scrollTop;

    const next =
      phase === "flight"
        ? stepTocScrollFlight({
            position: currentPosition,
            target: desiredTarget,
            velocity: springState.velocity,
            dt,
            elapsedMs,
            durationMs: flightDurationMs,
            initialDistance,
            min: 0,
            max: maxTop,
          })
        : stepTocScrollSpring({
            position: currentPosition,
            target: desiredTarget,
            velocity: springState.velocity,
            dt,
            omega: SETTLE_OMEGA,
            maxVelocity: DEFAULT_MAX_VELOCITY,
            min: 0,
            max: maxTop,
          });
    let nextPosition = next.position;
    let nextVelocity = next.velocity;
    const errorBefore = desiredTarget - currentPosition;

    // 精确目标或终端阶段：不允许速度把位置带过目标，并把速度压回无超调制动包络。
    // 虚拟列表 late measurement 会让目标在最后阶段发生变化，没有这层约束会先冲过再回拉。
    if (phase === "settle" || sample?.exact === true) {
      const crossed =
        errorBefore > 0
          ? nextPosition > desiredTarget
          : errorBefore < 0
            ? nextPosition < desiredTarget
            : false;
      if (crossed) {
        nextPosition = desiredTarget;
        nextVelocity = 0;
      }
      const remainingAfter = desiredTarget - nextPosition;
      if (
        remainingAfter !== 0 &&
        Math.sign(nextVelocity) === Math.sign(remainingAfter)
      ) {
        const brakeLimit = SETTLE_OMEGA * Math.abs(remainingAfter);
        if (Math.abs(nextVelocity) > brakeLimit) {
          nextVelocity = Math.sign(remainingAfter) * brakeLimit;
        }
      }
    }

    springState.velocity = nextVelocity;
    container.scrollTop = nextPosition;

    if (phase === "flight" && elapsedMs >= flightDurationMs) {
      phase = "settle";
    }

    const remaining = Math.abs(desiredTarget - nextPosition);
    const isExact = sample?.exact === true;
    const settled =
      isExact &&
      remaining <= DEFAULT_EXACT_TOLERANCE &&
      Math.abs(nextVelocity) <= DEFAULT_VELOCITY_TOLERANCE;

    stableFrames = settled ? stableFrames + 1 : 0;

    if (
      stableFrames >= DEFAULT_STABLE_FRAMES ||
      elapsedMs >= maxDurationMs
    ) {
      cleanup();
      return;
    }

    rafId = requestAnimationFrame(frame);
  };

  rafId = requestAnimationFrame(frame);

  return cleanup;
}

function escapeSelector(value: string): string {
  if (typeof CSS !== "undefined" && typeof CSS.escape === "function") {
    return CSS.escape(value);
  }
  return value.replace(/[^a-zA-Z0-9_-]/g, (char) => `\\${char}`);
}

/** 优先匹配实际 heading 的 id，退回到带 data-toc-id 的标题块包裹元素 */
export function findHeadingElement(
  container: HTMLElement,
  headingId: string,
): HTMLElement | null {
  if (!headingId) return null;
  const escaped = escapeSelector(headingId);

  const direct = container.querySelector<HTMLElement>(`#${escaped}`);
  if (direct) return direct;

  const wrapper = container.querySelector<HTMLElement>(
    `[data-toc-id="${escaped}"]`,
  );
  if (!wrapper) return null;
  return (
    wrapper.querySelector<HTMLElement>("h1, h2, h3, h4, h5, h6") ?? wrapper
  );
}

export function measureHeadingScrollTop(
  container: HTMLElement,
  heading: HTMLElement,
  scrollOffset: number,
): number {
  const containerRect = container.getBoundingClientRect();
  const headingRect = heading.getBoundingClientRect();
  const headingTop =
    headingRect.top - containerRect.top + container.scrollTop;
  return headingTop - scrollOffset;
}
