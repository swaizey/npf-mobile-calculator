const MAX_REQUEST_BYTES = 64 * 1024;

export function jsonResponse(body, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" }
  });
}

export function hasSameOrigin(request) {
  const origin = request.headers.get("Origin");
  return origin === new URL(request.url).origin;
}

export async function readJson(request) {
  const reader = request.body?.getReader();
  if (!reader) throw new Error("A JSON request body is required.");
  const chunks = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_REQUEST_BYTES) {
        await reader.cancel();
        throw new Error("Request body is too large.");
      }
      chunks.push(value);
    }
  } catch (error) {
    if (error instanceof Error && error.message === "Request body is too large.") throw error;
    throw new Error("Could not read the request body.");
  }

  const body = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder().decode(body));
  } catch {
    throw new Error("Request body must be valid JSON.");
  }
}

export async function getDeviceTokenHash(request) {
  const authorization = request.headers.get("Authorization") || "";
  const match = /^Bearer ([a-f0-9]{64})$/.exec(authorization);
  if (!match) return null;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(match[1]));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function isValidDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function addMonths(value, months) {
  const anchor = new Date(`${value}T00:00:00Z`);
  const nextMonth = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() + months, 1));
  const lastDay = new Date(Date.UTC(nextMonth.getUTCFullYear(), nextMonth.getUTCMonth() + 1, 0)).getUTCDate();
  nextMonth.setUTCDate(Math.min(anchor.getUTCDate(), lastDay));
  return nextMonth.toISOString().slice(0, 10);
}

export function validateTimeZone(value) {
  if (typeof value !== "string" || value.length > 64) {
    throw new Error("A valid device time zone is required.");
  }
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
  } catch {
    throw new Error("The device time zone is not supported.");
  }
  return value;
}

export function validateReminderSchedule(value) {
  if (!Array.isArray(value) || value.length > 500) {
    throw new Error("Reminders must be an array containing no more than 500 entries.");
  }

  return value.map((reminder) => {
    if (!reminder || typeof reminder !== "object" || Array.isArray(reminder)
        || typeof reminder.id !== "string" || !/^[A-Za-z0-9:_-]{1,100}$/.test(reminder.id)
        || !["daily", "weekly", "biweekly", "monthly", "bimonthly", "quarterly", "staggered"].includes(reminder.frequency)
        || !isValidDate(reminder.firstDueDate)
        || !isValidDate(reminder.nextDueDate)
        || ![1, 3].includes(Number(reminder.leadDays))) {
      throw new Error("A reminder has invalid schedule details.");
    }

    const hasLoanTerm = reminder.durationMonths !== undefined
      || reminder.bookedDate !== undefined
      || reminder.scheduleAnchorDate !== undefined;
    const durationMonths = Number(reminder.durationMonths);
    const bookedDate = reminder.bookedDate;
    const scheduleAnchorDate = reminder.scheduleAnchorDate === undefined
      ? reminder.firstDueDate
      : reminder.scheduleAnchorDate;
    if (hasLoanTerm && (!Number.isInteger(durationMonths) || durationMonths < 1 || durationMonths > 24
        || !isValidDate(bookedDate) || !isValidDate(scheduleAnchorDate)
        || bookedDate > reminder.firstDueDate
        || reminder.firstDueDate > addMonths(bookedDate, durationMonths)
        || scheduleAnchorDate < bookedDate
        || scheduleAnchorDate > addMonths(bookedDate, durationMonths)
        || reminder.nextDueDate > addMonths(bookedDate, durationMonths))) {
      throw new Error("A reminder has invalid loan term details.");
    }

    const paymentIndex = Number(reminder.paymentIndex || 0);
    if (!Number.isInteger(paymentIndex) || paymentIndex < 0 || paymentIndex > 10000) {
      throw new Error("A reminder has an invalid payment index.");
    }

    const staggeredDates = reminder.frequency === "staggered"
      ? reminder.staggeredDates
      : [];
    if (!Array.isArray(staggeredDates) || staggeredDates.length > 1000
        || staggeredDates.some((date) => !isValidDate(date))) {
      throw new Error("A reminder has invalid staggered dates.");
    }
    if (reminder.frequency === "staggered"
        && (!staggeredDates.length
          || !staggeredDates.includes(reminder.firstDueDate)
          || staggeredDates.some((date, index) => index > 0 && date <= staggeredDates[index - 1]))) {
      throw new Error("Staggered reminder dates must be unique, ordered, and include the first due date.");
    }

    return {
      id: reminder.id,
      frequency: reminder.frequency,
      firstDueDate: reminder.firstDueDate,
      nextDueDate: reminder.nextDueDate,
      paymentIndex,
      leadDays: Number(reminder.leadDays),
      ...(hasLoanTerm ? { durationMonths, bookedDate, scheduleAnchorDate } : {}),
      staggeredDates,
      complete: reminder.complete === true
    };
  });
}

export function validatePushSubscription(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)
      || typeof value.endpoint !== "string" || value.endpoint.length > 2048
      || !value.keys || typeof value.keys.p256dh !== "string" || typeof value.keys.auth !== "string") {
    throw new Error("The browser push subscription is invalid.");
  }

  const endpoint = new URL(value.endpoint);
  const allowedHost = endpoint.hostname === "fcm.googleapis.com"
    || endpoint.hostname === "web.push.apple.com"
    || endpoint.hostname === "push.services.mozilla.com"
    || endpoint.hostname.endsWith(".push.services.mozilla.com");
  if (endpoint.protocol !== "https:" || !allowedHost || endpoint.username || endpoint.password) {
    throw new Error("The browser push endpoint is not supported.");
  }
  if (value.keys.p256dh.length !== 87 || value.keys.auth.length !== 22
      || !/^[A-Za-z0-9_-]+$/.test(value.keys.p256dh)
      || !/^[A-Za-z0-9_-]+$/.test(value.keys.auth)) {
    throw new Error("The browser push keys are malformed.");
  }
  const decodeBase64Url = (encoded) => {
    const padded = encoded.replace(/-/g, "+").replace(/_/g, "/").padEnd(
      Math.ceil(encoded.length / 4) * 4,
      "="
    );
    const decoded = atob(padded);
    return Uint8Array.from(decoded, (character) => character.charCodeAt(0));
  };
  const publicKey = decodeBase64Url(value.keys.p256dh);
  const authSecret = decodeBase64Url(value.keys.auth);
  if (publicKey.length !== 65 || publicKey[0] !== 4 || authSecret.length !== 16) {
    throw new Error("The browser push keys have invalid lengths.");
  }

  return {
    endpoint: endpoint.href,
    expirationTime: Number.isFinite(value.expirationTime) ? value.expirationTime : null,
    keys: {
      p256dh: value.keys.p256dh,
      auth: value.keys.auth
    }
  };
}
