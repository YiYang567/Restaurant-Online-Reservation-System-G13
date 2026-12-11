export type RestaurantDateTimeResult =
  | {
      ok: true;
      value: Date;
    }
  | {
      ok: false;
      error: string;
    };

interface LocalDateTimeParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}

export function parseRestaurantDateTime(
  date: string,
  time: string,
  timeZone: string,
): RestaurantDateTimeResult {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const timeMatch = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);

  if (!dateMatch) {
    return {
      ok: false,
      error: "Date must be in YYYY-MM-DD format",
    };
  }

  if (!timeMatch) {
    return {
      ok: false,
      error: "Time must be in HH:MM format",
    };
  }

  const target: LocalDateTimeParts = {
    year: Number(dateMatch[1]),
    month: Number(dateMatch[2]),
    day: Number(dateMatch[3]),
    hour: Number(timeMatch[1]),
    minute: Number(timeMatch[2]),
  };

  const calendarCheck = new Date(
    Date.UTC(target.year, target.month - 1, target.day),
  );

  if (
    calendarCheck.getUTCFullYear() !== target.year ||
    calendarCheck.getUTCMonth() !== target.month - 1 ||
    calendarCheck.getUTCDate() !== target.day
  ) {
    return {
      ok: false,
      error: "Date does not exist",
    };
  }

  let formatter: Intl.DateTimeFormat;

  try {
    formatter = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
  } catch {
    return {
      ok: false,
      error: `Unknown time zone: ${timeZone}`,
    };
  }

  const targetAsUtc = Date.UTC(
    target.year,
    target.month - 1,
    target.day,
    target.hour,
    target.minute,
  );

  const possibleOffsets = new Set<number>();

  // Check nearby offsets to detect daylight-saving-time changes.
  for (let hours = -36; hours <= 36; hours += 6) {
    const sample = new Date(targetAsUtc + hours * 60 * 60 * 1000);
    const parts = getLocalParts(formatter, sample);

    const localAsUtc = Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
    );

    possibleOffsets.add(localAsUtc - sample.getTime());
  }

  const matchingInstants: Date[] = [];

  for (const offset of possibleOffsets) {
    const candidate = new Date(targetAsUtc - offset);
    const actual = getLocalParts(formatter, candidate);

    if (sameLocalDateTime(actual, target)) {
      if (
        !matchingInstants.some(
          (existing) => existing.getTime() === candidate.getTime(),
        )
      ) {
        matchingInstants.push(candidate);
      }
    }
  }

  if (matchingInstants.length === 0) {
    return {
      ok: false,
      error:
        "This local time does not exist in the restaurant time zone, possibly because of a daylight saving time change",
    };
  }

  if (matchingInstants.length > 1) {
    return {
      ok: false,
      error:
        "This local time is ambiguous because of a daylight saving time change",
    };
  }

  return {
    ok: true,
    value: matchingInstants[0]!,
  };
}

function getLocalParts(
  formatter: Intl.DateTimeFormat,
  date: Date,
): LocalDateTimeParts {
  const parts = formatter.formatToParts(date);

  const get = (type: Intl.DateTimeFormatPartTypes): number =>
    Number(parts.find((part) => part.type === type)?.value);

  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: get("hour"),
    minute: get("minute"),
  };
}

function sameLocalDateTime(
  first: LocalDateTimeParts,
  second: LocalDateTimeParts,
): boolean {
  return (
    first.year === second.year &&
    first.month === second.month &&
    first.day === second.day &&
    first.hour === second.hour &&
    first.minute === second.minute
  );
}
