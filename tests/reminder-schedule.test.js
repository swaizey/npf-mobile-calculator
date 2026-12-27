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

test("catches up biweekly schedules every fourteen days", () => {
  assert.deepEqual(getDueEvents([reminder({
    frequency: "biweekly",
    firstDueDate: "2026-12-24",
    nextDueDate: "2026-12-24",
    leadDays: 1
  })], "2027-01-07"), [
    { reminderId: "loan-123", dueDate: "2027-01-07", kind: "due", leadDays: 1 }
  ]);
});

test("keeps two-month and quarterly schedules anchored to the first due date", () => {
  assert.deepEqual(getDueEvents([reminder({
    frequency: "bimonthly",
    firstDueDate: "2026-01-31",
    nextDueDate: "2026-01-31",
    leadDays: 1
  })], "2026-03-31"), [
    { reminderId: "loan-123", dueDate: "2026-03-31", kind: "due", leadDays: 1 }
  ]);
  assert.deepEqual(getDueEvents([reminder({
    frequency: "quarterly",
    firstDueDate: "2026-01-31",
    nextDueDate: "2026-01-31",
    leadDays: 1
  })], "2026-04-30"), [
    { reminderId: "loan-123", dueDate: "2026-04-30", kind: "due", leadDays: 1 }
  ]);
});

test("caps due dates at maturity and stops reminders after the final payment", () => {
  const loan = reminder({
    frequency: "monthly",
    firstDueDate: "2026-01-15",
    nextDueDate: "2026-01-15",
    paymentIndex: 0,
    leadDays: 1,
    bookedDate: "2026-01-01",
    durationMonths: 1,
    scheduleAnchorDate: "2026-01-15"
  });
  assert.deepEqual(getDueEvents([loan], "2026-01-31"), [
    { reminderId: "loan-123", dueDate: "2026-02-01", kind: "advance", leadDays: 1 }
  ]);
  assert.deepEqual(getDueEvents([loan], "2026-02-02"), []);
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
