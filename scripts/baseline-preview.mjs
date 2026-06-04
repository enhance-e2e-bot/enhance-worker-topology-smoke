import { connectPreview } from "./cdp-utils.mjs";

const port = Number(process.argv[2] ?? "55555");
const page = await connectPreview(port);
await page.send("Page.navigate", { url: "http://localhost:4473/" });
await page.waitFor(`document.querySelector("#worker-heading")?.innerText === "worker topology initial heading"`, 20000);
await page.waitFor(`Boolean(document.querySelector("enhance-overlay")) && !document.querySelector("[data-enhance-loading]")`, 10000);
await page.waitFor(`document.querySelector("#backend-profile")?.innerText === "real backend worker profile"`, 10000);
await page.waitFor(`document.querySelector("#backend-event")?.innerText === "real backend worker event"`, 10000);
await page.waitFor(`document.querySelector("#backend-socket")?.innerText === "real backend main-page websocket"`, 10000);
await page.waitFor(`document.querySelector("#module-worker-row")?.innerText.includes("module worker initial result :: real backend module worker initial")`, 10000);
await page.waitFor(`document.querySelector("#shared-worker-row")?.innerText.includes("shared worker initial result :: real backend shared worker initial")`, 10000);
await page.waitFor(`document.querySelector("#blob-worker-row")?.innerText.includes("blob worker initial result :: real backend blob worker initial")`, 10000);

const proof = await page.evaluate(`(() => ({
  title: document.title,
  heading: document.querySelector("#worker-heading")?.innerText,
  action: document.querySelector("#worker-action")?.innerText,
  status: document.querySelector("#hmr-status")?.innerText,
  backendProfile: document.querySelector("#backend-profile")?.innerText,
  backendEvent: document.querySelector("#backend-event")?.innerText,
  backendSocket: document.querySelector("#backend-socket")?.innerText,
  moduleWorker: document.querySelector("#module-worker-row")?.innerText,
  moduleSocket: document.querySelector("#module-worker-socket")?.innerText,
  sharedWorker: document.querySelector("#shared-worker-row")?.innerText,
  sharedSocket: document.querySelector("#shared-worker-socket")?.innerText,
  blobWorker: document.querySelector("#blob-worker-row")?.innerText,
  blobSocket: document.querySelector("#blob-worker-socket")?.innerText,
  overlay: Boolean(document.querySelector("enhance-overlay")),
  hasSecret: /backend-secret-worker-8421|worker-module-secret-8421|worker-shared-secret-8421|worker-blob-secret-8421|worker-event-secret-8421/.test(document.body.innerText)
}))()`);

if (!proof.title.includes("enhance-local-mode-smoke")) throw new Error(`Missing title prefix: ${JSON.stringify(proof)}`);
if (proof.hasSecret) throw new Error(`Worker/backend secret leaked into body: ${JSON.stringify(proof)}`);

page.close();
console.log(JSON.stringify(proof, null, 2));

