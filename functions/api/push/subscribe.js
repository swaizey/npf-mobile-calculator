import {
  getDeviceTokenHash,
  hasSameOrigin,
  jsonResponse,
  readJson,
  validatePushSubscription
} from "../../_shared.js";

export async function onRequestPost({ request, env }) {
  if (!hasSameOrigin(request)) return jsonResponse({ error: "Request origin is not allowed." }, 403);
  const tokenHash = await getDeviceTokenHash(request);
  if (!tokenHash) return jsonResponse({ error: "A valid device token is required." }, 401);

  let subscription;
  try {
    subscription = validatePushSubscription((await readJson(request)).subscription);
  } catch (error) {
    return jsonResponse({ error: error.message }, 400);
  }

  const key = `device:${tokenHash}`;
  const existing = await env.REMINDERS_KV.get(key, "json");
  await env.REMINDERS_KV.put(key, JSON.stringify({
    subscription,
    reminders: existing?.reminders || [],
    timeZone: existing?.timeZone || "UTC",
    updatedAt: Date.now()
  }));
  return jsonResponse({ subscribed: true });
}

export async function onRequestDelete({ request, env }) {
  if (!hasSameOrigin(request)) return jsonResponse({ error: "Request origin is not allowed." }, 403);
  const tokenHash = await getDeviceTokenHash(request);
  if (!tokenHash) return jsonResponse({ error: "A valid device token is required." }, 401);

  await env.REMINDERS_KV.delete(`device:${tokenHash}`);
  return jsonResponse({ unsubscribed: true });
}
