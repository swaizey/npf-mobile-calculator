import { spawnSync } from "node:child_process";
import { unlink, writeFile } from "node:fs/promises";

if (!process.env.VAPID_PRIVATE_KEY) {
  throw new Error("VAPID_PRIVATE_KEY is required.");
}

const secretFile = "worker/.wrangler-secrets.json";
await writeFile(secretFile, JSON.stringify({
  VAPID_PRIVATE_KEY: process.env.VAPID_PRIVATE_KEY
}), { encoding: "utf8", mode: 0o600 });

const command = process.platform === "win32" ? "npx.cmd" : "npx";
let result;
try {
  result = spawnSync(command, [
    "wrangler",
    "deploy",
    "--config",
    "worker/.wrangler-deploy.jsonc",
    "--secrets-file",
    secretFile
  ], { stdio: "inherit" });
} finally {
  await unlink(secretFile);
}

if (result.error || result.status !== 0) {
  throw new Error(`Push Worker deployment failed (exit ${result.status}).`);
}
