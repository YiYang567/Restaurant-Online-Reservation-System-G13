import { describe, it, expect } from "vitest";

import { parseRestaurantDateTime } from "./restaurant-date-time.js";

describe("parseRestaurantDateTime", () => {
  const timeZone = "Europe/Helsinki";

  it("should convert Finnish local time to the correct UTC time", () => {
    const result = parseRestaurantDateTime(
      "2026-12-15",
      "18:30",
      timeZone,
    );

    expect(result.ok).toBe(true);

    if (result.ok) {
      expect(result.value.toISOString()).toBe(
        "2026-12-15T16:30:00.000Z",
      );
    }
  });

  it("should reject an invalid date", () => {
    const result = parseRestaurantDateTime(
      "2026-02-30",
      "18:30",
      timeZone,
    );

    expect(result.ok).toBe(false);
  });

  it("should reject an invalid time", () => {
    const result = parseRestaurantDateTime(
      "2026-12-15",
      "25:30",
      timeZone,
    );

    expect(result.ok).toBe(false);
  });

  it("should reject a local time that does not exist during spring DST change", () => {
    const result = parseRestaurantDateTime(
      "2026-03-29",
      "03:30",
      timeZone,
    );

    expect(result.ok).toBe(false);
  });

  it("should reject an ambiguous local time during autumn DST change", () => {
    const result = parseRestaurantDateTime(
      "2026-10-25",
      "03:30",
      timeZone,
    );

    expect(result.ok).toBe(false);
  });

  it("should reject an unknown time zone", () => {
    const result = parseRestaurantDateTime(
      "2026-12-15",
      "18:30",
      "Invalid/TimeZone",
    );

    expect(result.ok).toBe(false);
  });
});
