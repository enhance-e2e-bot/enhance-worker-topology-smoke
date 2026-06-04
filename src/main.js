import { copy } from "./copy.js";
import { workerCopy } from "./worker-copy.js";
import "./styles.css";

const apiUrl = "http://localhost:8421";
let currentCopy = copy;
let currentWorkerCopy = workerCopy;
let eventSource = null;
let socket = null;
let moduleWorker = null;
let sharedWorker = null;
let blobWorker = null;
let blobWorkerUrl = null;

function setText(selector, value) {
  const node = document.querySelector(selector);
  if (!node) throw new Error(`Missing ${selector}`);
  node.textContent = value;
}

function applyCopy() {
  document.title = `enhance-local-mode-smoke | ${currentCopy.heading}`;
  setText("#worker-heading", currentCopy.heading);
  setText("#worker-action", currentCopy.action);
  setText("#hmr-status", currentCopy.hmrStatus);
  document.querySelector(".panel").style.borderColor = currentCopy.borderColor;
}

async function loadProfile() {
  const response = await fetch(`${apiUrl}/api/profile`);
  if (!response.ok) throw new Error(`profile failed ${response.status}`);
  const data = await response.json();
  setText("#backend-profile", data.label);
}

function connectEvents() {
  eventSource?.close();
  eventSource = new EventSource(`${apiUrl}/events`);
  eventSource.addEventListener("message", (event) => {
    const data = JSON.parse(event.data);
    setText("#backend-event", data.label);
  });
}

function connectSocket() {
  socket?.close();
  socket = new WebSocket(`${apiUrl.replace("http://", "ws://")}/socket?kind=main-page`);
  socket.addEventListener("message", (event) => {
    const data = JSON.parse(event.data);
    setText("#backend-socket", data.label);
  });
}

function stopWorkers() {
  moduleWorker?.terminate();
  moduleWorker = null;
  sharedWorker?.port.close();
  sharedWorker = null;
  blobWorker?.terminate();
  blobWorker = null;
  if (blobWorkerUrl) URL.revokeObjectURL(blobWorkerUrl);
  blobWorkerUrl = null;
}

function startModuleWorker() {
  moduleWorker = new Worker(new URL("./module-worker.js", import.meta.url), { type: "module" });
  moduleWorker.addEventListener("message", (event) => {
    if (event.data.kind === "module") setText("#module-worker-row", event.data.label);
    if (event.data.kind === "module-socket") setText("#module-worker-socket", event.data.label);
  });
  moduleWorker.postMessage({ apiUrl });
}

function startSharedWorker() {
  sharedWorker = new SharedWorker(new URL("./shared-worker.js", import.meta.url), {
    type: "module",
    name: `worker-topology-${currentWorkerCopy.version}-${Date.now()}`
  });
  sharedWorker.port.start();
  sharedWorker.port.addEventListener("message", (event) => {
    if (event.data.kind === "shared") setText("#shared-worker-row", event.data.label);
    if (event.data.kind === "shared-socket") setText("#shared-worker-socket", event.data.label);
  });
  sharedWorker.port.postMessage({ apiUrl });
}

function startBlobWorker() {
  const source = `
    const apiUrl = ${JSON.stringify(apiUrl)};
    const workerCopy = ${JSON.stringify(currentWorkerCopy)};
    self.addEventListener("message", async () => {
      const response = await fetch(apiUrl + "/api/worker?kind=blob&version=" + encodeURIComponent(workerCopy.version));
      if (!response.ok) throw new Error("blob worker fetch failed " + response.status);
      const data = await response.json();
      self.postMessage({ kind: "blob", label: workerCopy.blobText + " :: " + data.label });
      const socket = new WebSocket(apiUrl.replace("http://", "ws://") + "/socket?kind=blob-worker");
      socket.addEventListener("message", (event) => {
        const socketData = JSON.parse(event.data);
        self.postMessage({ kind: "blob-socket", label: socketData.label });
        socket.close();
      });
    });
  `;
  blobWorkerUrl = URL.createObjectURL(new Blob([source], { type: "text/javascript" }));
  blobWorker = new Worker(blobWorkerUrl, { type: "module" });
  blobWorker.addEventListener("message", (event) => {
    if (event.data.kind === "blob") setText("#blob-worker-row", event.data.label);
    if (event.data.kind === "blob-socket") setText("#blob-worker-socket", event.data.label);
  });
  blobWorker.postMessage({});
}

function restartWorkers() {
  stopWorkers();
  setText("#module-worker-row", "module worker loading");
  setText("#module-worker-socket", "module worker socket loading");
  setText("#shared-worker-row", "shared worker loading");
  setText("#shared-worker-socket", "shared worker socket loading");
  setText("#blob-worker-row", "blob worker loading");
  setText("#blob-worker-socket", "blob worker socket loading");
  startModuleWorker();
  startSharedWorker();
  startBlobWorker();
}

async function submitForm() {
  const response = await fetch(`${apiUrl}/submit`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ label: document.querySelector("#form-input").value })
  });
  if (!response.ok) throw new Error(`submit failed ${response.status}`);
  const data = await response.json();
  setText("#form-result", `${data.label} saved by worker backend`);
}

function renderCallback() {
  const query = new URLSearchParams(location.search);
  const hash = new URLSearchParams(location.hash.slice(1));
  setText("#auth-query", `state=${query.get("state") ?? ""} plain=${query.get("plain") ?? ""} code=[redacted]`);
  setText("#auth-hash", `plainHash=${hash.get("plainHash") ?? ""} access_token=[redacted]`);
}

function render() {
  document.querySelector("#root").innerHTML = `
    <section class="panel">
      <div class="toolbar">
        <div>
          <p id="hmr-status"></p>
          <h1 id="worker-heading"></h1>
        </div>
        <button id="worker-action" type="button"></button>
      </div>

      <div class="grid">
        <p id="backend-profile">backend profile loading</p>
        <p id="backend-event">backend event loading</p>
        <p id="backend-socket">backend socket loading</p>
        <p id="module-worker-row">module worker loading</p>
        <p id="module-worker-socket">module worker socket loading</p>
        <p id="shared-worker-row">shared worker loading</p>
        <p id="shared-worker-socket">shared worker socket loading</p>
        <p id="blob-worker-row">blob worker loading</p>
        <p id="blob-worker-socket">blob worker socket loading</p>
      </div>

      <form id="backend-form">
        <label for="form-input">Form value</label>
        <input id="form-input" value="worker form value" />
        <button id="form-submit" type="submit">Save form</button>
        <output id="form-result">form idle</output>
      </form>

      <div class="auth-row">
        <a id="oauth-start" href="${apiUrl}/auth/start">Start OAuth</a>
        <p id="auth-query">state pending</p>
        <p id="auth-hash">hash pending</p>
      </div>
    </section>
  `;

  document.querySelector("#backend-form").addEventListener("submit", (event) => {
    event.preventDefault();
    void submitForm();
  });

  applyCopy();
  renderCallback();
  void loadProfile();
  connectEvents();
  connectSocket();
  restartWorkers();
}

render();

if (import.meta.hot) {
  import.meta.hot.accept(["./copy.js", "./worker-copy.js"], (modules) => {
    const copyModule = modules[0];
    const workerCopyModule = modules[1];
    if (copyModule) currentCopy = copyModule.copy;
    if (workerCopyModule) currentWorkerCopy = workerCopyModule.workerCopy;
    applyCopy();
    restartWorkers();
  });
}

