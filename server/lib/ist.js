const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

// Calendar date in India, as YYYY-MM-DD.
export function istDate(date) {
  return new Date(date.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

// The moment that date begins in India. The offset is explicit because Lambda's clock is UTC.
export function istMidnight(ymd) {
  return new Date(`${ymd}T00:00:00+05:30`);
}
