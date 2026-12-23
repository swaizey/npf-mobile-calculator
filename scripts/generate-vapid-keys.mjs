import { webcrypto } from "node:crypto";

const keyPair = await webcrypto.subtle.generateKey(
  { name: "ECDSA", namedCurve: "P-256" },
  true,
  ["sign", "verify"]
);
const publicJwk = await webcrypto.subtle.exportKey("jwk", keyPair.publicKey);
const privateJwk = await webcrypto.subtle.exportKey("jwk", keyPair.privateKey);
const publicBytes = new Uint8Array(65);
publicBytes[0] = 4;
publicBytes.set(Buffer.from(publicJwk.x, "base64url"), 1);
publicBytes.set(Buffer.from(publicJwk.y, "base64url"), 33);

console.log(`VAPID_PUBLIC_KEY=${Buffer.from(publicBytes).toString("base64url")}`);
console.log(`VAPID_PRIVATE_KEY=${privateJwk.d}`);
