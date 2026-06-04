export class CdpClient {
  constructor(url) {
    this.url = url;
    this.nextId = 1;
    this.pending = new Map();
    this.events = [];
  }

  async connect() {
    this.ws = new WebSocket(this.url);
    await new Promise((resolve, reject) => {
      this.ws.addEventListener("open", resolve, { once: true });
      this.ws.addEventListener("error", reject, { once: true });
    });
    this.ws.addEventListener("message", (event) => {
      const message = JSON.parse(event.data);
      if (message.id && this.pending.has(message.id)) {
        const pending = this.pending.get(message.id);
        this.pending.delete(message.id);
        if (message.error) pending.reject(new Error(JSON.stringify(message.error)));
        else pending.resolve(message.result);
        return;
      }
      this.events.push(message);
    });
  }

  send(method, params = {}) {
    const id = this.nextId++;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
  }

  async evaluate(expression) {
    const result = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
      userGesture: true
    });
    if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
    return result.result.value;
  }

  async waitFor(expression, timeoutMs = 10000) {
    const startedAt = Date.now();
    let lastValue = null;
    while (Date.now() - startedAt < timeoutMs) {
      lastValue = await this.evaluate(expression);
      if (lastValue) return lastValue;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error(`Timed out waiting for ${expression}; last=${JSON.stringify(lastValue)}`);
  }

  close() {
    this.ws?.close();
  }
}

export async function connectDashboard() {
  const targets = await (await fetch("http://127.0.0.1:9223/json/list")).json();
  const target = targets.find((item) => item.type === "page" && item.url.startsWith("http://localhost:18100/"));
  if (!target) throw new Error(`Enhance dashboard target not found: ${JSON.stringify(targets)}`);
  const client = new CdpClient(target.webSocketDebuggerUrl);
  await client.connect();
  await client.send("Runtime.enable");
  return client;
}

export async function connectPreview(port) {
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const target = targets.find((item) => item.type === "page" && item.url.startsWith("http://localhost:4473"));
  if (!target) throw new Error(`Page target not found: ${JSON.stringify(targets)}`);
  const client = new CdpClient(target.webSocketDebuggerUrl);
  await client.connect();
  await client.send("Runtime.enable");
  await client.send("Network.enable").catch(() => {});
  await client.send("Page.enable").catch(() => {});
  await client.send("Page.bringToFront").catch(() => {});
  await client.send("Input.setIgnoreInputEvents", { ignore: false }).catch(() => {});
  return client;
}

export async function clickAt(page, x, y) {
  await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y, button: "none" });
  await page.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", buttons: 1, clickCount: 1 });
  await page.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", buttons: 0, clickCount: 1 });
}

function queryDeepExpression(selector) {
  return `(() => {
    const node = document.querySelector(${JSON.stringify(selector)});
    return node;
  })()`;
}

export async function targetRect(page, selector) {
  return await page.evaluate(`(() => {
    const node = ${queryDeepExpression(selector)};
    if (!node) return null;
    node.scrollIntoView({ block: "center", inline: "center" });
    const rect = node.getBoundingClientRect();
    const center = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
    const hit = document.elementFromPoint(center.x, center.y);
    return {
      selector: ${JSON.stringify(selector)},
      text: node.innerText || node.textContent || node.value || "",
      tag: node.tagName,
      id: node.id,
      center,
      rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
      hit: hit ? { tag: hit.tagName, id: hit.id, text: hit.innerText || hit.textContent || "" } : null
    };
  })()`);
}

export async function overlayButtonRect(page, labels) {
  return await page.evaluate(`(() => {
    const labels = new Set(${JSON.stringify(labels)});
    const root = document.querySelector("enhance-overlay")?.shadowRoot;
    if (!root) return null;
    for (const button of root.querySelectorAll("button")) {
      const label = button.getAttribute("aria-label") || button.innerText || button.getAttribute("title") || "";
      const style = getComputedStyle(button);
      if (!labels.has(label)) continue;
      const rect = button.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0 || style.display === "none" || style.visibility === "hidden" || style.pointerEvents === "none") continue;
      return { label, x: rect.x, y: rect.y, width: rect.width, height: rect.height };
    }
    return null;
  })()`);
}

export async function clickOverlayButton(page, labels) {
  let rect = null;
  const startedAt = Date.now();
  while (!rect && Date.now() - startedAt < 8000) {
    rect = await overlayButtonRect(page, labels);
    if (!rect) await new Promise((resolve) => setTimeout(resolve, 100));
  }
  if (!rect) throw new Error(`Overlay button not found: ${labels.join(", ")}`);
  await clickAt(page, rect.x + rect.width / 2, rect.y + rect.height / 2);
  await new Promise((resolve) => setTimeout(resolve, 300));
  return rect;
}

export async function ensureInspectorOff(page) {
  const rect = await overlayButtonRect(page, ["Disable inspector"]);
  if (!rect) return;
  await clickAt(page, rect.x + rect.width / 2, rect.y + rect.height / 2);
  const startedAt = Date.now();
  while (Date.now() - startedAt < 3000) {
    const disabled = await overlayButtonRect(page, ["Disable inspector"]);
    if (!disabled) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error("Inspector did not turn off");
}

export async function activateInspectorForRect(page, rect) {
  const active = await overlayButtonRect(page, ["Disable inspector"]);
  if (!active) {
    await clickOverlayButton(page, ["Inspect Element", "Enable inspector"]);
  }
  await page.send("Input.dispatchMouseEvent", {
    type: "mouseMoved",
    x: rect.center.x,
    y: rect.center.y,
    button: "none"
  });
  const startedAt = Date.now();
  let proof = null;
  while (Date.now() - startedAt < 5000) {
    proof = await page.evaluate(`(() => {
      for (const host of document.querySelectorAll("*")) {
        const root = host.shadowRoot;
        if (!root) continue;
        for (const node of root.querySelectorAll('[data-enhance-inspect="hover"],[data-enhance-inspect="selected"]')) {
          const rect = node.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) return true;
        }
      }
      return false;
    })()`);
    if (proof) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Inspector hover overlay did not attach for ${rect.selector}`);
}

export async function clearComposer(page) {
  await page.evaluate(`(() => {
    const sessionParam = new URLSearchParams(location.search).get("session") || sessionStorage.getItem("enhance:last-session-id") || "";
    const activeSessionId = sessionParam.includes(":") ? sessionParam.slice(sessionParam.indexOf(":") + 1) : sessionParam;
    const keys = activeSessionId
      ? ["enhance.session." + activeSessionId + ".pills.v1"]
      : Object.keys(localStorage).filter((key) => key.startsWith("enhance.session.") && key.endsWith(".pills.v1"));
    for (const key of keys) {
      const store = JSON.parse(localStorage.getItem(key) || "null");
      if (!store) continue;
      store.pills = {};
      store.composerPillIds = [];
      store.historyPillIds = [];
      store.composerDoc = { type: "doc", content: [{ type: "paragraph" }] };
      localStorage.setItem(key, JSON.stringify(store));
    }
  })()`);
}

export async function storeSummary(page) {
  return await page.evaluate(`(() => {
    const sessionParam = new URLSearchParams(location.search).get("session") || sessionStorage.getItem("enhance:last-session-id") || "";
    const activeSessionId = sessionParam.includes(":") ? sessionParam.slice(sessionParam.indexOf(":") + 1) : sessionParam;
    const key = activeSessionId
      ? "enhance.session." + activeSessionId + ".pills.v1"
      : Object.keys(localStorage).find((item) => item.startsWith("enhance.session.") && item.endsWith(".pills.v1"));
    const store = key ? JSON.parse(localStorage.getItem(key) || "null") : null;
    const contextPills = [];
    function visit(node) {
      if (!node || typeof node !== "object") return;
      if (node.type === "contextPill") contextPills.push(node.attrs);
      for (const child of node.content || []) visit(child);
    }
    visit(store?.composerDoc);
    const allXml = contextPills.map((pill) => pill.xml || "").join("\\n\\n");
    return {
      key,
      composerPillIds: store?.composerPillIds || [],
      contextPills,
      allXml,
      hasSecret: /backend-secret-worker-8421|worker-module-secret-8421|worker-shared-secret-8421|worker-blob-secret-8421|worker-event-secret-8421|worker-form-secret-8421|worker-secret-code-8421|worker-client-secret-8421|worker-access-token-8421/.test(allXml),
      includesState: allXml.includes("state=worker-state-kept"),
      includesPlain: allXml.includes("plain=kept"),
      includesPlainHash: allXml.includes("plainHash=kept"),
      url: location.href
    };
  })()`);
}

