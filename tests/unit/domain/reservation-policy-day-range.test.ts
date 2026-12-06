import { describe, it, expect } from "vitest";
import { ReservationPolicy } from "../../../src/domain/reservation-policy.js";

function makePolicy(timeZone: string): ReservationPolicy {
  const result = ReservationPolicy.create({
    durationMinutes: 120,
    openingTime: "11:00",
    closingTime: "22:00",
    maxDaysInAdvance: 30,
    cancellationCutoffHours: 2,
    timeZone,
  });
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

const iso = (d: Date) => d.toISOString();

describe("ReservationPolicy.dayRange", () => {
  const helsinki = makePolicy("Europe/Helsinki");

  it(" (UTC+2)： 12-02 = 12-01T22:00Z ~ 12-02T22:00Z", () => {
    const r = helsinki.dayRange("2026-12-02");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(iso(r.value.from)).toBe("2026-12-01T22:00:00.000Z");
    expect(iso(r.value.to)).toBe("2026-12-02T22:00:00.000Z");
  });

  it(" (UTC+3)： 07-01 = 06-30T21:00Z ~ 07-01T21:00Z", () => {
    const r = helsinki.dayRange("2026-07-01");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(iso(r.value.from)).toBe("2026-06-30T21:00:00.000Z");
    expect(iso(r.value.to)).toBe("2026-07-01T21:00:00.000Z");
  });

  it(" 2026-03-29 only 23H", () => {
    const r = helsinki.dayRange("2026-03-29");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(iso(r.value.from)).toBe("2026-03-28T22:00:00.000Z");
    expect(iso(r.value.to)).toBe("2026-03-29T21:00:00.000Z");
    expect((r.value.to.getTime() - r.value.from.getTime()) / 3_600_000).toBe(
      23,
    );
  });

  it("2026-10-25  25H", () => {
    const r = helsinki.dayRange("2026-10-25");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(iso(r.value.from)).toBe("2026-10-24T21:00:00.000Z");
    expect(iso(r.value.to)).toBe("2026-10-25T22:00:00.000Z");
    expect((r.value.to.getTime() - r.value.from.getTime()) / 3_600_000).toBe(
      25,
    );
  });

  it("Two consecutive days connect end-to-end, with no gaps and no overlap.", () => {
    const a = helsinki.dayRange("2026-03-28");
    const b = helsinki.dayRange("2026-03-29");
    if (!a.ok || !b.ok) throw new Error("failed");
    expect(a.value.to.getTime()).toBe(b.value.from.getTime());
  });

  it("Spanning months or years", () => {
    const r = helsinki.dayRange("2026-12-31");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(iso(r.value.to)).toBe("2026-12-31T22:00:00.000Z");
  });

  it("UTC time zone: The interval spans exactly one UTC day.", () => {
    const r = makePolicy("UTC").dayRange("2026-12-02");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(iso(r.value.from)).toBe("2026-12-02T00:00:00.000Z");
    expect(iso(r.value.to)).toBe("2026-12-03T00:00:00.000Z");
  });

  it("Time zones preceding UTC（America/New_York，Winter UTC-5）", () => {
    const r = makePolicy("America/New_York").dayRange("2026-12-02");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(iso(r.value.from)).toBe("2026-12-02T05:00:00.000Z");
    expect(iso(r.value.to)).toBe("2026-12-03T05:00:00.000Z");
  });

  it.each([
    "",
    "2026-1-2",
    "2026/12/02",
    "02-12-2026",
    "2026-12-02T10:00",
    " 2026-12-02",
    "abcd-ef-gh",
  ])("Invalid format %j -> fail", (value) => {
    expect(helsinki.dayRange(value).ok).toBe(false);
  });

  it.each([
    "2026-02-30",
    "2026-13-01",
    "2026-00-10",
    "2026-04-31",
    "2026-12-00",
  ])("Date does not exist %s -> fail", (value) => {
    expect(helsinki.dayRange(value).ok).toBe(false);
  });

  it("leap year 2028-02-29 legal，2026-02-29 Unlegal", () => {
    expect(helsinki.dayRange("2028-02-29").ok).toBe(true);
    expect(helsinki.dayRange("2026-02-29").ok).toBe(false);
  });
});
