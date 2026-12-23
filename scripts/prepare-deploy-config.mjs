import { readFile, writeFile } from "node:fs/promises";

const namespaceId = process.env.KV_NAMESPACE_ID;
const publicKey = process.env.VAPID_PUBLIC_KEY;
if (!/^[a-f0-9]{32}$/i.test(namespaceId || "")) {
  throw new Error("KV_NAMESPACE_ID must be a Cloudflare KV namespace ID.");
}
if (!/^[A-Za-z0-9_-]{80,100}$/.test(publicKey || "")) {
  throw new Error("VAPID_PUBLIC_KEY must be a base64url-encoded P-256 public key.");
}

async function createDeployConfig(sourcePath, destinationPath) {
  const config = JSON.parse(await readFile(sourcePath, "utf8"));
  for (const namespace of config.kv_namespaces || []) {
    if (namespace.id !== "__KV_NAMESPACE_ID__") {
      throw new Error(`Unexpected KV namespace ID placeholder in ${sourcePath}.`);
    }
    namespace.id = namespaceId;
  }
  if (config.vars && Object.hasOwn(config.vars, "VAPID_PUBLIC_KEY")) {
    config.vars.VAPID_PUBLIC_KEY = publicKey;
  }
  await writeFile(destinationPath, `${JSON.stringify(config, null, 2)}\n`, "utf8");
}

await createDeployConfig("wrangler.pages.jsonc.template", "wrangler.jsonc");
await createDeployConfig("worker/wrangler.jsonc", "worker/.wrangler-deploy.jsonc");
