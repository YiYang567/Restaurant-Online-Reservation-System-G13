import { describe, expect, it } from "vitest";
import { PartySize, ReservationCode, TimeSlot, type DomainResult } from "../../../src/domain/index.js";

function unwrap<T>(result: DomainResult<T>): T {
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

const at = (time: string): Date => new Date(`2026-12-05T${time}:00Z`);

describe("PartySize (B-5)", () => {
  it("accepts the minimum and maximum size", () => {
    expect(unwrap(PartySize.create(1)).value).toBe(1);
    expect(unwrap(PartySize.create(20)).value).toBe(20);
  });

  it("rejects zero, negative and too large sizes", () => {
    expect(PartySize.create(0).ok).toBe(false);
    expect(PartySize.create(-3).ok).toBe(false);
    expect(PartySize.create(21)).toEqual({ ok: false, error: "Party size must be between 1 and 20" });
  });

  it("rejects a number that is not whole", () => {
    expect(PartySize.create(2.5)).toEqual({ ok: false, error: "Party size must be a whole number" });
  });
});

describe("TimeSlot (B-5)", () => {
  it("creates a slot from a start time and a duration", () => {
    const slot = unwrap(TimeSlot.startingAt(at("18:00"), 120));
    expect(slot.end.toISOString()).toBe("2026-12-05T20:00:00.000Z");
  });

  it("rejects an end time that is not after the start time", () => {
    expect(TimeSlot.create(at("18:00"), at("18:00")).ok).toBe(false);
    expect(TimeSlot.create(at("20:00"), at("18:00")).ok).toBe(false);
  });

  it("rejects an invalid date and a non-positive duration", () => {
    expect(TimeSlot.create(new Date("not a date"), at("18:00")).ok).toBe(false);
    expect(TimeSlot.startingAt(at("18:00"), 0).ok).toBe(false);
  });

  it("detects overlapping slots in both directions", () => {
    const a = unwrap(TimeSlot.create(at("18:00"), at("20:00")));
    const b = unwrap(TimeSlot.create(at("19:00"), at("21:00")));
    expect(a.overlaps(b)).toBe(true);
    expect(b.overlaps(a)).toBe(true);
  });

  it("treats a slot inside another slot as overlapping", () => {
    const outer = unwrap(TimeSlot.create(at("18:00"), at("22:00")));
    const inner = unwrap(TimeSlot.create(at("19:00"), at("20:00")));
    expect(outer.overlaps(inner)).toBe(true);
  });

  it("does not treat back-to-back slots as overlapping (BR-2)", () => {
    const first = unwrap(TimeSlot.create(at("18:00"), at("20:00")));
    const next = unwrap(TimeSlot.create(at("20:00"), at("22:00")));
    expect(first.overlaps(next)).toBe(false);
    expect(next.overlaps(first)).toBe(false);
  });
});

describe("ReservationCode (B-5, NFR-3(3))", () => {
  it("uses an alphabet of 32 characters without I, O, 0 and 1", () => {
    const alphabet = ReservationCode.ALPHABET;
    expect(alphabet.length).toBe(32);
    expect(new Set(alphabet).size).toBe(32);
    for (const confusing of ["I", "O", "0", "1"]) {
      expect(alphabet.includes(confusing)).toBe(false);
    }
  });

  it("accepts a valid 8-character code", () => {
    expect(unwrap(ReservationCode.create("K7MQ2XRA")).value).toBe("K7MQ2XRA");
  });

  it("accepts lower case and surrounding spaces, and normalises them", () => {
    expect(unwrap(ReservationCode.create("  k7mq2xra ")).value).toBe("K7MQ2XRA");
  });

  it("rejects a code with the wrong length", () => {
    expect(ReservationCode.create("K7MQ2XR").ok).toBe(false);
    expect(ReservationCode.create("K7MQ2XRAB").ok).toBe(false);
  });

  it("rejects a code with a character outside the alphabet", () => {
    expect(ReservationCode.create("K7MQ2XR0")).toEqual({
      ok: false,
      error: "Reservation code contains an invalid character: 0",
    });
  });

  it("compares two codes by value", () => {
    const a = unwrap(ReservationCode.create("K7MQ2XRA"));
    const b = unwrap(ReservationCode.create("k7mq2xra"));
    const c = unwrap(ReservationCode.create("ABCDEFGH"));
    expect(a.equals(b)).toBe(true);
    expect(a.equals(c)).toBe(false);
  });
});