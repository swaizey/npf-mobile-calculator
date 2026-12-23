import { jsonResponse } from "../../_shared.js";

export function onRequestGet({ env }) {
  if (!env.VAPID_PUBLIC_KEY || env.VAPID_PUBLIC_KEY === "__VAPID_PUBLIC_KEY__") {
    return jsonResponse({ error: "Push notifications are not configured." }, 503);
  }
  return jsonResponse({ publicKey: env.VAPID_PUBLIC_KEY });
}
