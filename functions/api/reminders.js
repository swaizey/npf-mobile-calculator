import {
  getDeviceTokenHash,
  hasSameOrigin,
  jsonResponse,
  readJson,
  validateReminderSchedule,
  validateTimeZone
} from "../_shared.js";

export async function onRequestPut({ request, env }) {
  if (!hasSameOrigin(request)) return jsonResponse({ error: "Request origin is not allowed." }, 403);
  const tokenHash = await getDeviceTokenHash(request);
  if (!tokenHash) return jsonResponse({ error: "A valid device token is required." }, 401);

  let reminders;
  let timeZone;
  try {
    const body = await readJson(request);
    reminders = validateReminderSchedule(body.reminders);
    timeZone = validateTimeZone(body.timeZone);
  } catch (error) {
    return jsonResponse({ error: error.message }, 400);
  }

  const key = `device:${tokenHash}`;
  const device = await env.REMINDERS_KV.get(key, "json");
  if (!device) {
    return jsonResponse({ error: "Enable push notifications before syncing reminders." }, 409);
  }
  await env.REMINDERS_KV.put(key, JSON.stringify({
    ...device,
    reminders,
    timeZone,
    updatedAt: Date.now()
  }));
  return jsonResponse({ synced: reminders.length });
}
