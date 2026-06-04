import { clickAt, connectPreview, targetRect } from "./cdp-utils.mjs";

const port = Number(process.argv[2] ?? "55555");
const mode = process.argv[3] ?? "down";
const page = await connectPreview(port);

if (mode === "down") {
  await page.send("Page.navigate", { url: "http://localhost:4473/" });
  await page.waitFor(`document.body?.innerText.includes("Dev server is not reachable on http://localhost:4473")`, 20000);
  const proof = await page.evaluate(`(() => ({
    title: document.title,
    body: document.body.innerText,
    overlay: Boolean(document.querySelector("enhance-overlay")),
    reloadButton: Array.from(document.querySelectorAll("button")).some((button) => button.innerText.includes("Reload")),
    mentionsDefault: document.body.innerText.includes("5173")
  }))()`);
  if (!proof.reloadButton || proof.mentionsDefault) throw new Error(`Bad stopped-server page: ${JSON.stringify(proof)}`);
  page.close();
  console.log(JSON.stringify(proof, null, 2));
} else if (mode === "recover") {
  const rect = await targetRect(page, "button");
  await clickAt(page, rect.center.x, rect.center.y);
  await page.waitFor(`document.querySelector("#worker-heading")?.innerText === "worker topology HMR heading"`, 20000);
  await page.waitFor(`document.querySelector("#module-worker-row")?.innerText.includes("module worker hmr result")`, 10000);
  await page.waitFor(`document.querySelector("#backend-socket")?.innerText === "real backend main-page websocket"`, 10000);
  const proof = await page.evaluate(`(() => ({
    title: document.title,
    heading: document.querySelector("#worker-heading")?.innerText,
    moduleWorker: document.querySelector("#module-worker-row")?.innerText,
    sharedWorker: document.querySelector("#shared-worker-row")?.innerText,
    blobWorker: document.querySelector("#blob-worker-row")?.innerText,
    backendProfile: document.querySelector("#backend-profile")?.innerText,
    backendSocket: document.querySelector("#backend-socket")?.innerText,
    overlay: Boolean(document.querySelector("enhance-overlay")),
    devServerError: document.body.innerText.includes("Dev server is not running"),
    hasSecret: /backend-secret-worker-8421|worker-module-secret-8421|worker-shared-secret-8421|worker-blob-secret-8421|worker-event-secret-8421/.test(document.body.innerText)
  }))()`);
  if (proof.devServerError || proof.hasSecret) throw new Error(`Bad recovery state: ${JSON.stringify(proof)}`);
  page.close();
  console.log(JSON.stringify(proof, null, 2));
} else {
  throw new Error("mode must be down or recover");
}

