function getDatePart(
  date: Date,
  timeZone: string,
  options: Intl.DateTimeFormatOptions,
): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    ...options,
  }).format(date);
}

export function getLocalDateKey(date: Date, timeZone: string): string {
  return getDatePart(date, timeZone, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
}

export function getLocalTimeKey(date: Date, timeZone: string): string {
  return getDatePart(date, timeZone, {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}
