import { workerCopy } from "./worker-copy.js";

self.addEventListener("message", async (event) => {
  const { apiUrl } = event.data;
  const response = await fetch(`${apiUrl}/api/worker?kind=module&version=${encodeURIComponent(workerCopy.version)}`);
  if (!response.ok) throw new Error(`module worker fetch failed ${response.status}`);
  const data = await response.json();
  self.postMessage({
    kind: "module",
    label: `${workerCopy.moduleText} :: ${data.label}`
  });

  const socket = new WebSocket(`${apiUrl.replace("http://", "ws://")}/socket?kind=module-worker`);
  socket.addEventListener("message", (socketEvent) => {
    const socketData = JSON.parse(socketEvent.data);
    self.postMessage({ kind: "module-socket", label: socketData.label });
    socket.close();
  });
});

