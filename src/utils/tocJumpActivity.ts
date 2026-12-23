/**
 * TOC 跳转动效状态（非持久化、不触发 React 重渲染的轻量事件）。
 * 跳转飞行期间延迟 Mermaid / PlantUML 等会改变块高度、阻塞主线程的异步渲染，
 * 避免经过图表时触发布局高度变化与长任务，破坏滚动轨迹。
 */
let active = false;
const listeners = new Set<(active: boolean) => void>();

export function isTocJumpActive(): boolean {
  return active;
}

export function setTocJumpActive(next: boolean): void {
  if (active === next) return;
  active = next;
  listeners.forEach((listener) => {
    try {
      listener(next);
    } catch (error) {
      console.error("Failed to notify TOC jump listener:", error);
    }
  });
}

export function onTocJumpActiveChange(
  listener: (active: boolean) => void,
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
