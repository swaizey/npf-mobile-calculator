function shiftDate(value, days) {
  const date = new Date(`${value}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function nextMonthlyDate(firstDueDate, paymentIndex) {
  const anchorDate = new Date(`${firstDueDate}T00:00:00Z`);
  const nextMonth = new Date(Date.UTC(
    anchorDate.getUTCFullYear(),
    anchorDate.getUTCMonth() + paymentIndex,
    1
  ));
  const lastDay = new Date(Date.UTC(
    nextMonth.getUTCFullYear(),
    nextMonth.getUTCMonth() + 1,
    0
  )).getUTCDate();
  nextMonth.setUTCDate(Math.min(anchorDate.getUTCDate(), lastDay));
  return nextMonth.toISOString().slice(0, 10);
}

function nextDue(reminder, currentDate, paymentIndex) {
  if (reminder.frequency === "daily") {
    return { date: shiftDate(currentDate, 1), paymentIndex };
  }
  if (reminder.frequency === "weekly") {
    return { date: shiftDate(currentDate, 7), paymentIndex };
  }
  if (reminder.frequency === "monthly") {
    const nextIndex = paymentIndex + 1;
    return {
      date: nextMonthlyDate(reminder.firstDueDate, nextIndex),
      paymentIndex: nextIndex
    };
  }
  const date = reminder.staggeredDates.find((scheduledDate) => scheduledDate > currentDate) || "";
  return { date, paymentIndex };
}

function currentDueDate(reminder, today) {
  if (reminder.complete) return "";
  let date = reminder.nextDueDate;
  let paymentIndex = reminder.paymentIndex;
  for (let count = 0; date && date < today && count < 10000; count += 1) {
    const next = nextDue(reminder, date, paymentIndex);
    date = next.date;
    paymentIndex = next.paymentIndex;
  }
  return date;
}

export function getDateInTimeZone(timeZone, timestamp) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date(timestamp));
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function getDueEvents(reminders, today) {
  const events = [];
  for (const reminder of reminders) {
    const dueDate = currentDueDate(reminder, today);
    if (!dueDate) continue;
    const advanceDate = shiftDate(dueDate, -reminder.leadDays);
    if (advanceDate === today) {
      events.push({
        reminderId: reminder.id,
        dueDate,
        kind: "advance",
        leadDays: reminder.leadDays
      });
    }
    if (dueDate === today) {
      events.push({
        reminderId: reminder.id,
        dueDate,
        kind: "due",
        leadDays: reminder.leadDays
      });
    }
  }
  return events;
}
