import test from "node:test";
import assert from "node:assert/strict";
import {
  validatePushSubscription,
  validateReminderSchedule,
  validateTimeZone
} from "../functions/_shared.js";

test("stores only allowed reminder schedule fields", () => {
  const [stored] = validateReminderSchedule([{
    id: "loan-123",
    frequency: "weekly",
    firstDueDate: "2026-12-24",
    nextDueDate: "2026-12-24",
    paymentIndex: 0,
    leadDays: 1,
    staggeredDates: [],
    customerName: "Must remain local"
  }]);
  assert.equal("customerName" in stored, false);
  assert.equal(stored.frequency, "weekly");
});

test("rejects invalid dates and time zones", () => {
  assert.throws(() => validateReminderSchedule([{
    id: "loan-123",
    frequency: "daily",
    firstDueDate: "2026-02-30",
    nextDueDate: "2026-02-30",
    leadDays: 1
  }]), /invalid schedule/i);
  assert.throws(() => validateTimeZone("Not/A_Timezone"), /not supported/i);
});

test("requires ordered staggered dates including the first repayment", () => {
  assert.throws(() => validateReminderSchedule([{
    id: "loan-123",
    frequency: "staggered",
    firstDueDate: "2026-12-24",
    nextDueDate: "2026-12-24",
    leadDays: 1,
    staggeredDates: ["2026-12-31", "2026-12-24"]
  }]), /unique, ordered/i);
});

test("accepts push endpoints only from supported browser services", () => {
  const subscription = {
    endpoint: "https://fcm.googleapis.com/fcm/send/device-token",
    keys: {
      p256dh: Buffer.from([4, ...new Array(64).fill(0)]).toString("base64url"),
      auth: Buffer.alloc(16).toString("base64url")
    }
  };
  assert.equal(validatePushSubscription(subscription).endpoint, subscription.endpoint);
  assert.throws(() => validatePushSubscription({
    ...subscription,
    endpoint: "https://attacker.example/push"
  }), /not supported/i);
  assert.throws(() => validatePushSubscription({
    ...subscription,
    keys: { p256dh: "invalid", auth: "invalid" }
  }), /malformed/i);
});
