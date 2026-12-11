import test from "node:test";
import assert from "node:assert/strict";
import { advance, periods, reminderDue, addDays } from "../lib/schedule";
import { issueOnce } from "../lib/occurrence";
test("weekly and every two weeks cross daylight-saving and year boundaries", () => {
  assert.equal(advance("2026-03-06", "Weekly"), "2026-03-13");
  assert.equal(advance("2026-12-22", "Every 2 Weeks"), "2027-01-05");
});
test("monthly and quarterly clamp without losing the original day", () => {
  assert.equal(advance("2028-01-31", "Monthly"), "2028-02-29");
  assert.equal(advance("2028-02-29", "Monthly", 31), "2028-03-31");
  assert.equal(advance("2026-11-30", "Quarterly"), "2027-02-28");
  assert.equal(advance("2027-02-28", "Quarterly", 30), "2027-05-30");
});
test("catch-up covers consecutive periods and respects agreement end", () => {
  assert.deepEqual(
    periods("2026-12-01", "Weekly", "2026-12-20", 1, "2026-12-10"),
    [
      { day: "2026-12-01", next: "2026-12-08", last: "2026-12-07" },
      { day: "2026-12-08", next: "2026-12-15", last: "2026-12-10" },
    ],
  );
  assert.equal(addDays("2026-12-31", 30), "2027-01-30");
});
test("reminders wait seven full days", () => {
  const now = new Date("2026-12-09T12:00:00Z");
  assert.equal(reminderDue("2026-12-02T12:00:00Z", now), true);
  assert.equal(reminderDue("2026-12-02T12:00:01Z", now), false);
});
test("retry after invoice creation or schedule update failure reuses the invoice", async () => {
  let row: number | undefined,
    count = 0,
    sends = 0,
    calls = 0,
    sent = false;
  const ops = {
    find: async () => row,
    create: async () => (row = ++count),
    complete: async () => {
      if (!sent) {
        sends++;
        sent = true;
      }
    },
    advance: async () => {
      if (++calls === 1) throw Error("temporary failure");
    },
  };
  await assert.rejects(issueOnce(ops));
  await issueOnce(ops);
  await issueOnce(ops);
  assert.equal(count, 1);
  assert.equal(sends, 1);
});
