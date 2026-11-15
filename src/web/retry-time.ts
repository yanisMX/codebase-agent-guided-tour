/** "{local time} ({relative})" for a retry instant, in the visitor's locale and time zone (design.md, daily limit copy). */
export function describeRetry(retryAt: string, now: Date, locale?: string): { local: string; relative: string } | null {
  const at = new Date(retryAt);
  if (Number.isNaN(at.getTime())) return null;
  const sameDay = at.toDateString() === now.toDateString();
  const local = at.toLocaleString(locale, sameDay ? { hour: "numeric", minute: "2-digit" } : { weekday: "short", hour: "numeric", minute: "2-digit" });
  const minutes = Math.max(1, Math.round((at.getTime() - now.getTime()) / 60_000));
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  const relative = minutes < 60 ? rtf.format(minutes, "minute") : rtf.format(Math.round(minutes / 60), "hour");
  return { local, relative };
}
