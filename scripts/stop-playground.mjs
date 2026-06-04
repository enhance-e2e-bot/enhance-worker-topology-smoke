import { connectDashboard } from "./cdp-utils.mjs";

const playgroundId = process.argv[2];
if (!playgroundId) throw new Error("Usage: bun scripts/stop-playground.mjs <playgroundId>");

const dashboard = await connectDashboard();
const stopResult = await dashboard.evaluate(`window.enhanceDesktop.stopPlayground(${JSON.stringify(playgroundId)})`);
const status = await dashboard.evaluate(`window.enhanceDesktop.getPlaygroundStatus(${JSON.stringify(playgroundId)})`);
const chromeStatus = await dashboard.evaluate(`window.enhanceDesktop.chromeStatus(${JSON.stringify(playgroundId)})`);
dashboard.close();

console.log(JSON.stringify({ stopResult, status, chromeStatus }, null, 2));

