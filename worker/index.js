import { buildPushPayload } from "@block65/webcrypto-web-push";
import { getDateInTimeZone, getDueEvents } from "./reminder-schedule.js";

const SENT_EVENT_TTL_SECONDS = 60 * 60 * 24 * 60;
const DEVICE_KEY_PREFIX = "device:";

async function hashEvent(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function sendReminder(env, subscription, event, sentKey) {
  if (await env.REMINDERS_KV.get(sentKey)) return false;

  const payload = await buildPushPayload({
    data: JSON.stringify({
      kind: event.kind,
      leadDays: event.leadDays,
      tag: `repayment-${event.reminderId}-${event.dueDate}-${event.kind}`
    }),
    options: { ttl: 86400, urgency: "high" }
  }, subscription, {
    subject: env.VAPID_SUBJECT,
    publicKey: env.VAPID_PUBLIC_KEY,
    privateKey: env.VAPID_PRIVATE_KEY
  });

  const response = await fetch(subscription.endpoint, payload);
  if (response.status === 404 || response.status === 410) {
    return { expired: true };
  }
  if (!response.ok) {
    throw new Error(`Push service returned HTTP ${response.status}.`);
  }

  await env.REMINDERS_KV.put(sentKey, "1", { expirationTtl: SENT_EVENT_TTL_SECONDS });
  return true;
}

async function processDevice(env, key, today) {
  const device = await env.REMINDERS_KV.get(key, "json");
  if (!device || !device.subscription || !Array.isArray(device.reminders)) return 0;

  const date = getDateInTimeZone(device.timeZone || "UTC", today);
  const dueEvents = getDueEvents(device.reminders, date);
  let sent = 0;
  for (const dueEvent of dueEvents) {
    const eventId = `${key}:${dueEvent.reminderId}:${dueEvent.dueDate}:${dueEvent.kind}`;
    const sentKey = `sent:${await hashEvent(eventId)}`;
    const result = await sendReminder(env, device.subscription, dueEvent, sentKey);
    if (result?.expired) {
      await env.REMINDERS_KV.delete(key);
      return sent;
    }
    if (result) sent += 1;
  }
  return sent;
}

async function sendScheduledReminders(env, scheduledTime) {
  if (!env.VAPID_PRIVATE_KEY) {
    throw new Error("VAPID_PRIVATE_KEY is not configured.");
  }

  let cursor;
  let sent = 0;
  let scanned = 0;
  do {
    const page = await env.REMINDERS_KV.list({
      prefix: DEVICE_KEY_PREFIX,
      cursor,
      limit: 1000
    });
    for (const { name } of page.keys) {
      try {
        sent += await processDevice(env, name, scheduledTime);
        scanned += 1;
      } catch (error) {
        console.error(JSON.stringify({
          event: "reminder-device-failed",
          device: name.slice(0, DEVICE_KEY_PREFIX.length + 12),
          error: error instanceof Error ? error.message : String(error)
        }));
      }
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);

  console.log(JSON.stringify({ event: "reminder-cron-complete", scanned, sent }));
}

export default {
  async scheduled(controller, env) {
    await sendScheduledReminders(env, controller.scheduledTime);
  }
};
