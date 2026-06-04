const port = 8421;
const origin = "http://localhost:4473";
const encoder = new TextEncoder();

const corsHeaders = {
  "access-control-allow-origin": origin,
  "access-control-allow-methods": "GET,POST,OPTIONS",
  "access-control-allow-headers": "content-type"
};

function json(data) {
  return Response.json(data, { headers: corsHeaders });
}

Bun.serve({
  port,
  fetch(request, server) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

    if (url.pathname === "/api/profile") {
      return json({
        label: "real backend worker profile",
        secretShouldNotLeak: "backend-secret-worker-8421"
      });
    }

    if (url.pathname === "/api/worker") {
      const kind = url.searchParams.get("kind") ?? "unknown";
      const version = url.searchParams.get("version") ?? "unknown";
      return json({
        label: `real backend ${kind} worker ${version}`,
        secretShouldNotLeak: `worker-${kind}-secret-8421`
      });
    }

    if (url.pathname === "/events") {
      let timer = null;
      const stream = new ReadableStream({
        start(controller) {
          const send = () => {
            controller.enqueue(
              encoder.encode(
                `data: ${JSON.stringify({
                  label: "real backend worker event",
                  secretShouldNotLeak: "worker-event-secret-8421"
                })}\n\n`
              )
            );
          };
          send();
          timer = setInterval(send, 1000);
        },
        cancel() {
          clearInterval(timer);
        }
      });
      return new Response(stream, {
        headers: {
          ...corsHeaders,
          "content-type": "text/event-stream",
          "cache-control": "no-cache"
        }
      });
    }

    if (url.pathname === "/socket") {
      const kind = url.searchParams.get("kind") ?? "unknown";
      if (server.upgrade(request, { data: { kind } })) return undefined;
      return new Response("Upgrade required", { status: 426, headers: corsHeaders });
    }

    if (url.pathname === "/submit" && request.method === "POST") {
      return request.json().then((body) =>
        json({
          label: body.label,
          secretShouldNotLeak: "worker-form-secret-8421"
        })
      );
    }

    if (url.pathname === "/auth/start") {
      return Response.redirect(
        "http://localhost:4473/callback?code=worker-secret-code-8421&client_secret=worker-client-secret-8421&state=worker-state-kept&plain=kept#access_token=worker-access-token-8421&plainHash=kept",
        302
      );
    }

    return new Response("Not found", { status: 404, headers: corsHeaders });
  },
  websocket: {
    open(socket) {
      socket.send(
        JSON.stringify({
          label: `real backend ${socket.data.kind} websocket`,
          secretShouldNotLeak: `worker-${socket.data.kind}-socket-secret-8421`
        })
      );
    }
  }
});

console.log(`worker backend listening on http://localhost:${port}`);

