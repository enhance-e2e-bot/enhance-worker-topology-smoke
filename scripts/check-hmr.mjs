import { connectPreview } from "./cdp-utils.mjs";

const port = Number(process.argv[2] ?? "55555");
const page = await connectPreview(port);

await page.waitFor(`document.querySelector("#worker-heading")?.innerText === "worker topology HMR heading"`, 20000);
await page.waitFor(`document.querySelector("#worker-action")?.innerText === "Worker topology HMR action"`, 10000);
await page.waitFor(`getComputedStyle(document.querySelector(".panel")).borderColor === "rgb(112, 73, 126)"`, 10000);
await page.waitFor(`document.querySelector("#module-worker-row")?.innerText.includes("module worker hmr result :: real backend module worker hmr")`, 10000);
await page.waitFor(`document.querySelector("#shared-worker-row")?.innerText.includes("shared worker hmr result :: real backend shared worker hmr")`, 10000);
await page.waitFor(`document.querySelector("#blob-worker-row")?.innerText.includes("blob worker hmr result :: real backend blob worker hmr")`, 10000);

const proof = await page.evaluate(`(() => ({
  heading: document.querySelector("#worker-heading")?.innerText,
  action: document.querySelector("#worker-action")?.innerText,
  status: document.querySelector("#hmr-status")?.innerText,
  border: getComputedStyle(document.querySelector(".panel")).borderColor,
  backendProfile: document.querySelector("#backend-profile")?.innerText,
  backendSocket: document.querySelector("#backend-socket")?.innerText,
  moduleWorker: document.querySelector("#module-worker-row")?.innerText,
  moduleSocket: document.querySelector("#module-worker-socket")?.innerText,
  sharedWorker: document.querySelector("#shared-worker-row")?.innerText,
  sharedSocket: document.querySelector("#shared-worker-socket")?.innerText,
  blobWorker: document.querySelector("#blob-worker-row")?.innerText,
  blobSocket: document.querySelector("#blob-worker-socket")?.innerText,
  hasSecret: /backend-secret-worker-8421|worker-module-secret-8421|worker-shared-secret-8421|worker-blob-secret-8421|worker-event-secret-8421/.test(document.body.innerText)
}))()`);

if (proof.hasSecret) throw new Error(`Worker/backend secret leaked into body after HMR: ${JSON.stringify(proof)}`);

page.close();
console.log(JSON.stringify(proof, null, 2));

