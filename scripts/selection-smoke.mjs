import {
  activateInspectorForRect,
  clearComposer,
  clickAt,
  connectPreview,
  ensureInspectorOff,
  storeSummary,
  targetRect
} from "./cdp-utils.mjs";

const port = Number(process.argv[2] ?? "55555");
const page = await connectPreview(port);

await page.waitFor(`document.querySelector("#worker-heading")?.innerText === "worker topology HMR heading"`, 20000);
await ensureInspectorOff(page);
await clearComposer(page);

async function waitForSelected(expected, label) {
  const startedAt = Date.now();
  let summary = null;
  while (Date.now() - startedAt < 8000) {
    summary = await storeSummary(page);
    if (summary.hasSecret) throw new Error(`Secret leaked into selected XML after ${label}: ${JSON.stringify(summary, null, 2)}`);
    if (summary.allXml.includes(expected)) return summary;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Selected XML missing ${expected} after ${label}: ${JSON.stringify(summary, null, 2)}`);
}

async function inspectSelector(selector, expected) {
  const rect = await targetRect(page, selector);
  if (!rect) throw new Error(`Target not found: ${selector}`);
  if (!rect.text.includes(expected)) throw new Error(`Target text mismatch for ${selector}: ${JSON.stringify(rect)}`);
  await activateInspectorForRect(page, rect);
  await clickAt(page, rect.center.x, rect.center.y);
  return await waitForSelected(expected, selector);
}

await inspectSelector("#worker-action", "Worker topology HMR action");
await inspectSelector("#module-worker-row", "module worker hmr result");
await inspectSelector("#shared-worker-row", "shared worker hmr result");
await inspectSelector("#blob-worker-row", "blob worker hmr result");
await inspectSelector("#backend-profile", "real backend worker profile");

await page.evaluate(`document.querySelector("#backend-form").requestSubmit()`);
await page.waitFor(`document.querySelector("#form-result")?.innerText.includes("worker form value saved by worker backend")`, 10000);
await inspectSelector("#form-result", "worker form value saved by worker backend");

await page.evaluate(`location.href = document.querySelector("#oauth-start").href`);
await page.waitFor(`document.querySelector("#auth-query")?.innerText.includes("state=worker-state-kept")`, 10000);
const authQuerySummary = await inspectSelector("#auth-query", "state=worker-state-kept");
const authHashSummary = await inspectSelector("#auth-hash", "plainHash=kept");
if (!authQuerySummary.includesState || !authQuerySummary.includesPlain || !authHashSummary.includesPlainHash) {
  throw new Error(`OAuth ordinary params not preserved: ${JSON.stringify({ authQuerySummary, authHashSummary }, null, 2)}`);
}

const finalSummary = await storeSummary(page);
if (finalSummary.hasSecret) throw new Error(`Final selected XML leaked secrets: ${JSON.stringify(finalSummary, null, 2)}`);

page.close();
console.log(
  JSON.stringify(
    {
      selectedCount: finalSummary.contextPills.length,
      finalSummary
    },
    null,
    2
  )
);

