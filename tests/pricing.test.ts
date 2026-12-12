import test from "node:test";
import assert from "node:assert/strict";
import { breakdown } from "../lib/format";
import { addDays, weekdayOf } from "../lib/schedule";
import { weekRange } from "../lib/payroll";
import {
  actualVisits,
  expectedVisitCount,
  invoiceLine,
  serviceDates,
} from "../lib/visits";

test("per visit invoices count service days and skip cancelled dates", () => {
  const start = weekRange("2026-12-09").start;
  assert.equal(weekdayOf(start), "Mon");
  const end = addDays(start, 6);
  assert.deepEqual(
    serviceDates(start, end, ["Mon", "Wed", "Fri"]).map(weekdayOf),
    ["Mon", "Wed", "Fri"],
  );
  const dates = serviceDates(start, end, ["Mon", "Wed", "Fri"]);
  assert.equal(actualVisits(["Mon", "Wed", "Fri"], start, end, [dates[1]]), 2);
  assert.equal(actualVisits(["Mon", "Wed", "Fri"], start, end, []), 3);
});

test("per visit line math is visits times the rate", () => {
  const line = invoiceLine({
    mode: "Per visit",
    name: "Weekly cleaning",
    price: 85,
    periodStart: "2026-12-01",
    periodEnd: "2026-12-13",
    serviceDays: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
    cancelledDates: [],
  });
  assert.equal(line.quantity, 13);
  assert.equal(line.unitPrice, 85);
  assert.equal(line.description, "Weekly cleaning (13 visits x $85.00)");
  assert.equal(
    breakdown({
      lines: [{ id: "rec" + "a".repeat(14), quantity: line.quantity, unitPrice: line.unitPrice }],
      taxRate: 0,
      amountPaid: 0,
    }).total,
    1105,
  );
  const skipped = invoiceLine({
    mode: "Per visit",
    name: "Weekly cleaning",
    price: 85,
    periodStart: "2026-12-01",
    periodEnd: "2026-12-13",
    serviceDays: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
    cancelledDates: ["2026-12-01"],
  });
  assert.equal(skipped.quantity, 12);
});

test("flat per period stays one line at the period price", () => {
  const line = invoiceLine({
    mode: "Flat per period",
    name: "Weekly cleaning",
    price: 99.95,
    periodStart: "2026-12-07",
    periodEnd: "2026-12-13",
    serviceDays: ["Mon"],
    cancelledDates: ["2026-12-07"],
  });
  assert.equal(line.quantity, 1);
  assert.equal(line.unitPrice, 99.95);
  assert.equal(line.description, "Weekly cleaning (2026-12-07 to 2026-12-13)");
});

test("expected visits follow the billing period that contains today", () => {
  const result = expectedVisitCount({
    start: "2026-12-07",
    frequency: "Weekly",
    today: "2026-12-09",
    serviceDays: ["Mon", "Wed", "Fri"],
  });
  assert.equal(result.start, "2026-12-07");
  assert.equal(result.end, "2026-12-13");
  assert.equal(result.count, 3);
  assert.equal(weekRange("2026-12-09").start, "2026-12-07");
});
