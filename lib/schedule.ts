export const frequencies = [
  "Weekly",
  "Every 2 Weeks",
  "Monthly",
  "Quarterly",
] as const;
export type Frequency = (typeof frequencies)[number];
const weekdayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

export function weekdayOf(day: string) {
  return weekdayNames[new Date(day + "T12:00:00Z").getUTCDay()];
}

export function addDays(day: string, days: number) {
  const d = new Date(day + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
// Use the original agreement day as the anchor so a short February does not cause drift.
export function advance(
  day: string,
  frequency: Frequency,
  anchor = Number(day.slice(-2)),
) {
  if (frequency === "Weekly" || frequency === "Every 2 Weeks")
    return addDays(day, frequency === "Weekly" ? 7 : 14);
  const d = new Date(day + "T12:00:00Z");
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + (frequency === "Monthly" ? 1 : 3));
  const end = new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0),
  ).getUTCDate();
  d.setUTCDate(Math.min(anchor, end));
  return d.toISOString().slice(0, 10);
}
export function today(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: process.env.BUSINESS_TIMEZONE || "America/New_York",
  }).format(now);
}
export function periods(
  start: string,
  frequency: Frequency,
  through: string,
  anchor: number,
  end = "",
) {
  const result = [];
  for (let day = start; day && day <= through && (!end || day <= end);) {
    const next = advance(day, frequency, anchor);
    const last = addDays(next, -1);
    result.push({ day, next, last: end && end < last ? end : last });
    day = next;
  }
  return result;
}
export function reminderDue(sent: string, now = new Date()) {
  return !sent || now.getTime() - Date.parse(sent) >= 7 * 86400000;
}
