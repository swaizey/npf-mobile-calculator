import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { webcrypto } from "node:crypto";
import { buildPushPayload } from "@block65/webcrypto-web-push";

globalThis.crypto ||= webcrypto;

test("builds an RFC 8291 encrypted Web Push request with VAPID authentication", async () => {
  const clientKeys = await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    true,
    ["deriveBits"]
  );
  const generatedKeys = execFileSync(process.execPath, ["scripts/generate-vapid-keys.mjs"], { encoding: "utf8" });
  const values = Object.fromEntries(generatedKeys.trim().split(/\r?\n/).map((line) => {
    const separator = line.indexOf("=");
    return [line.slice(0, separator), line.slice(separator + 1)];
  }));
  const p256dh = Buffer.from(await crypto.subtle.exportKey("raw", clientKeys.publicKey)).toString("base64url");
  const auth = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString("base64url");

  const subscription = {
      endpoint: "https://fcm.googleapis.com/fcm/send/test",
      keys: { p256dh, auth }
    };
  const request = await buildPushPayload({
    data: JSON.stringify({ kind: "due" }),
    options: { ttl: 60 }
  }, subscription, {
    subject: "https://npf-mobile-calculator.pages.dev",
    publicKey: values.VAPID_PUBLIC_KEY,
    privateKey: values.VAPID_PRIVATE_KEY
  });

  assert.equal(request.method.toUpperCase(), "POST");
  assert.equal(request.headers["content-encoding"], "aes128gcm");
  assert.match(request.headers.authorization, /^vapid t=/);
  assert.ok(request.body instanceof Uint8Array);
  assert.ok(request.body.length > 0);
});
