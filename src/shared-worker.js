import { workerCopy } from "./worker-copy.js";

self.addEventListener("connect", (event) => {
  const port = event.ports[0];
  port.start();
  port.addEventListener("message", async (messageEvent) => {
    const { apiUrl } = messageEvent.data;
    const response = await fetch(`${apiUrl}/api/worker?kind=shared&version=${encodeURIComponent(workerCopy.version)}`);
    if (!response.ok) throw new Error(`shared worker fetch failed ${response.status}`);
    const data = await response.json();
    port.postMessage({
      kind: "shared",
      label: `${workerCopy.sharedText} :: ${data.label}`
    });

    const socket = new WebSocket(`${apiUrl.replace("http://", "ws://")}/socket?kind=shared-worker`);
    socket.addEventListener("message", (socketEvent) => {
      const socketData = JSON.parse(socketEvent.data);
      port.postMessage({ kind: "shared-socket", label: socketData.label });
      socket.close();
    });
  });
});

