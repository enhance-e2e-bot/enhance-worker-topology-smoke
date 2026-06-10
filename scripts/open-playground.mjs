import { connectDashboard } from "./cdp-utils.mjs";

const projectPath = "/Users/haziqnordin/Development/enhance-adversarial-smoke-fixtures/enhance-worker-topology-smoke";
const canonicalProjectPath = "/Users/haziqnordin/Development/enhance-adversarial-smoke-fixtures/enhance-worker-topology-smoke";
const devServerUrl = "http://localhost:4473";

const dashboard = await connectDashboard();
const existingLocal = await dashboard.evaluate("window.enhanceDesktop.getLocalPlaygrounds()");
const existing = existingLocal.find(
  (playground) =>
    (playground.host?.projectPath === projectPath || playground.host?.projectPath === canonicalProjectPath) &&
    playground.host?.devServerUrl === devServerUrl
);

let playgroundId = existing?.playgroundId;
let createResult = null;
if (!playgroundId) {
  createResult = await dashboard.evaluate(`window.enhanceDesktop.createLocalPlayground({
    name: "Worker Topology Smoke 4473",
    projectPath: ${JSON.stringify(projectPath)},
    devServerUrl: ${JSON.stringify(devServerUrl)}
  })`);
  playgroundId = createResult.playgroundId;
}

const jumpResult = await dashboard.evaluate(`window.enhanceDesktop.jumpIn(${JSON.stringify(playgroundId)})`);
const status = await dashboard.evaluate(`window.enhanceDesktop.getPlaygroundStatus(${JSON.stringify(playgroundId)})`);
const chromeStatus = await dashboard.evaluate(`window.enhanceDesktop.chromeStatus(${JSON.stringify(playgroundId)})`);
dashboard.close();

console.log(JSON.stringify({ reused: Boolean(existing), createResult, playgroundId, jumpResult, status, chromeStatus }, null, 2));

