const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
const apiToken = process.env.CLOUDFLARE_API_TOKEN;
const outputPath = process.env.GITHUB_OUTPUT;
if (!/^[a-f0-9]{32}$/i.test(accountId || "")) {
  throw new Error("CLOUDFLARE_ACCOUNT_ID is missing or invalid.");
}
if (!apiToken) throw new Error("CLOUDFLARE_API_TOKEN is required.");

const accountUrl = `https://api.cloudflare.com/client/v4/accounts/${accountId}`;

async function cloudflareRequest(path, options = {}) {
  const response = await fetch(`${accountUrl}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${apiToken}`,
      "Content-Type": "application/json",
      ...options.headers
    }
  });
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error(`Cloudflare API returned invalid JSON (HTTP ${response.status}).`);
  }
  return { response, result };
}

async function ensureKvNamespace() {
  const { response, result } = await cloudflareRequest("/storage/kv/namespaces?per_page=1000");
  if (!response.ok || !result.success) {
    throw new Error(`Could not list Cloudflare KV namespaces (HTTP ${response.status}).`);
  }
  const existing = result.result.find((namespace) => namespace.title === "npf-mobile-reminders");
  if (existing) return existing.id;

  const created = await cloudflareRequest("/storage/kv/namespaces", {
    method: "POST",
    body: JSON.stringify({ title: "npf-mobile-reminders" })
  });
  if (!created.response.ok || !created.result.success) {
    throw new Error(`Could not create the Cloudflare KV namespace (HTTP ${created.response.status}).`);
  }
  return created.result.result.id;
}

async function ensurePagesProject() {
  const path = "/pages/projects/npf-mobile-calculator";
  const current = await cloudflareRequest(path);
  if (current.response.ok && current.result.success) return;
  if (current.response.status !== 404) {
    throw new Error(`Could not inspect the Cloudflare Pages project (HTTP ${current.response.status}).`);
  }

  const created = await cloudflareRequest("/pages/projects", {
    method: "POST",
    body: JSON.stringify({ name: "npf-mobile-calculator", production_branch: "main" })
  });
  if (!created.response.ok || !created.result.success) {
    throw new Error(`Could not create the Cloudflare Pages project (HTTP ${created.response.status}).`);
  }
}

const [namespaceId] = await Promise.all([ensureKvNamespace(), ensurePagesProject()]);
if (outputPath) {
  const { appendFile } = await import("node:fs/promises");
  await appendFile(outputPath, `kv_namespace_id=${namespaceId}\n`, "utf8");
}
console.log("Cloudflare KV namespace and Pages project are ready.");
