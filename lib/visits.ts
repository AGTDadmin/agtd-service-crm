import { dollars } from "./format";
import { addDays, advance, weekdayOf, type Frequency } from "./schedule";

export function serviceDates(
  start: string,
  end: string,
  days: readonly string[],
) {
  if (!start || !end || end < start) return [];
  const wanted = new Set(days);
  const dates: string[] = [];
  for (let day = start; day <= end; day = addDays(day, 1)) {
    if (wanted.has(weekdayOf(day))) dates.push(day);
  }
  return dates;
}

export function actualVisits(
  days: readonly string[],
  start: string,
  end: string,
  cancelledDates: readonly string[],
) {
  const cancelled = new Set(cancelledDates.filter(Boolean));
  return serviceDates(start, end, days).filter((day) => !cancelled.has(day))
    .length;
}

export function periodContaining(input: {
  start: string;
  frequency: Frequency;
  end?: string;
  today: string;
}) {
  if (!input.start) return undefined;
  const anchor = Number(input.start.slice(-2)) || 1;
  let cursor = input.start;
  let last: { start: string; end: string } | undefined;
  for (let i = 0; i < 520; i++) {
    const next = advance(cursor, input.frequency, anchor);
    const periodEnd = addDays(next, -1);
    const clipped =
      input.end && input.end < periodEnd ? input.end : periodEnd;
    const window = { start: cursor, end: clipped };
    last = window;
    if (input.today <= clipped) return window;
    if (input.end && next > input.end) return window;
    cursor = next;
  }
  return last;
}

export function expectedVisitCount(input: {
  start: string;
  frequency: Frequency;
  end?: string;
  today: string;
  serviceDays: readonly string[];
}) {
  const window = periodContaining(input);
  if (!window) return { count: 0, start: "", end: "" };
  return {
    count: serviceDates(window.start, window.end, input.serviceDays).length,
    start: window.start,
    end: window.end,
  };
}

export function invoiceLine(input: {
  mode: string;
  name: string;
  price: number;
  periodStart: string;
  periodEnd: string;
  serviceDays: readonly string[];
  cancelledDates: readonly string[];
}) {
  if (input.mode === "Per visit") {
    const quantity = actualVisits(
      input.serviceDays,
      input.periodStart,
      input.periodEnd,
      input.cancelledDates,
    );
    return {
      description:
        input.name +
        " (" +
        quantity +
        " visits x " +
        dollars(input.price) +
        ")",
      quantity,
      unitPrice: input.price,
    };
  }
  return {
    description:
      input.name + " (" + input.periodStart + " to " + input.periodEnd + ")",
    quantity: 1,
    unitPrice: input.price,
  };
}
