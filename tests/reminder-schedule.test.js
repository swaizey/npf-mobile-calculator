import test from "node:test";
import assert from "node:assert/strict";
import { getDateInTimeZone, getDueEvents } from "../worker/reminder-schedule.js";

function reminder(overrides = {}) {
  return {
    id: "loan-123",
    frequency: "monthly",
    firstDueDate: "2026-01-31",
    nextDueDate: "2026-01-31",
    paymentIndex: 0,
    leadDays: 3,
    staggeredDates: [],
    complete: false,
    ...overrides
  };
}

test("returns the advance reminder on the selected lead date", () => {
  assert.deepEqual(getDueEvents([reminder()], "2026-01-28"), [
    { reminderId: "loan-123", dueDate: "2026-01-31", kind: "advance", leadDays: 3 }
  ]);
});

test("catches up an overdue monthly schedule using the anchored day", () => {
  assert.deepEqual(getDueEvents([reminder()], "2026-02-28"), [
    { reminderId: "loan-123", dueDate: "2026-02-28", kind: "due", leadDays: 3 }
  ]);
});

test("catches up daily schedules without repeating missed advance alerts", () => {
  assert.deepEqual(getDueEvents([reminder({
    frequency: "daily",
    firstDueDate: "2026-12-21",
    nextDueDate: "2026-12-21",
    leadDays: 1
  })], "2026-12-23"), [
    { reminderId: "loan-123", dueDate: "2026-12-23", kind: "due", leadDays: 1 }
  ]);
});

test("uses the device time zone when determining the current date", () => {
  assert.equal(getDateInTimeZone("Africa/Lagos", Date.parse("2026-12-23T23:30:00Z")), "2026-12-24");
});

test("ignores completed loans and advances staggered dates", () => {
  const completed = reminder({ complete: true });
  const staggered = reminder({
    frequency: "staggered",
    nextDueDate: "2026-12-24",
    firstDueDate: "2026-12-24",
    staggeredDates: ["2026-12-24", "2026-12-31"],
    leadDays: 1
  });
  assert.deepEqual(getDueEvents([completed, staggered], "2026-12-30"), [
    { reminderId: "loan-123", dueDate: "2026-12-31", kind: "advance", leadDays: 1 }
  ]);
});
