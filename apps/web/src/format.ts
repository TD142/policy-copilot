const dateTime = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" });

export const formatDateTime = (iso: string) => dateTime.format(new Date(iso));

const relative = new Intl.RelativeTimeFormat("en-GB", { numeric: "auto" });
const STEPS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 365 * 24 * 3600],
  ["month", 30.44 * 24 * 3600],
  ["week", 7 * 24 * 3600],
  ["day", 24 * 3600],
  ["hour", 3600],
  ["minute", 60],
];

/**
 * "3 days ago", "yesterday", "just now". Whole units, rounded towards zero, so 59 minutes is
 * "59 minutes ago" rather than "60 minutes ago". Worked out when rendered; it doesn't tick.
 */
export const formatRelative = (iso: string, now = Date.now()) => {
  const seconds = (Date.parse(iso) - now) / 1000;
  for (const [unit, size] of STEPS) {
    const whole = Math.trunc(seconds / size);
    if (whole !== 0) return relative.format(whole, unit);
  }
  return "just now";
};
