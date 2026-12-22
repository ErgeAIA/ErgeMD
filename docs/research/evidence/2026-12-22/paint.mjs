// 临时诊断：读取 ErgeMD WebView2 页面首帧绘制时间
const port = process.argv[2] ?? "9335";
const deadline = Date.now() + 20000;
let page = null;
while (Date.now() < deadline) {
  try {
    const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
    page = list.find((t) => t.type === "page");
    if (page) break;
  } catch {}
  await new Promise((r) => setTimeout(r, 120));
}
if (!page) {
  console.log(JSON.stringify({ error: "no page target" }));
  process.exit(2);
}
const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0;
const pending = new Map();
const send = (method, params = {}) =>
  new Promise((resolve) => {
    const mid = ++id;
    pending.set(mid, resolve);
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
await new Promise((r) => ws.addEventListener("open", r));
ws.addEventListener("message", (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg);
    pending.delete(msg.id);
  }
});
const evaluate = async (expression) => {
  const r = await send("Runtime.evaluate", { expression, returnByValue: true });
  return r.result?.result?.value;
};

// 等待 paint entry 出现（最多 15s）
let data = null;
const paintDeadline = Date.now() + 15000;
while (Date.now() < paintDeadline) {
  data = await evaluate(`JSON.stringify({
    timeOrigin: performance.timeOrigin,
    now: performance.now(),
    dateNow: Date.now(),
    readyState: document.readyState,
    paints: performance.getEntriesByType('paint').map(e => ({name: e.name, startTime: e.startTime})),
    domNodes: document.querySelectorAll('*').length,
    resources: performance.getEntriesByType('resource').filter(r => /\\.js$/.test(new URL(r.name).pathname)).map(r => ({u: new URL(r.name).pathname, kb: Math.round(r.transferSize/1024)})).slice(0, 30),
  })`);
  try {
    const parsed = JSON.parse(data);
    if (parsed.paints.length > 0) break;
  } catch {}
  await new Promise((r) => setTimeout(r, 100));
}
console.log(data);
ws.close();
