import { describe, it, expect, beforeEach } from "vitest";
import { GetDailyReservations } from "../../../src/application/use-cases/get-daily-reservations.js";
import { InMemoryReservationRepository } from "../../support/InMemoryReservationRepository.js";
import { InMemoryTableRepository } from "../../support/InMemoryTableRepository.js";
import {
  makeTable,
  makeSlot,
  makeReservation,
} from "../../support/builders.js";
import { ReservationPolicy } from "../../../src/domain/reservation-policy.js";

function makePolicy(): ReservationPolicy {
  const result = ReservationPolicy.create({
    durationMinutes: 120,
    openingTime: "11:00",
    closingTime: "22:00",
    maxDaysInAdvance: 30,
    cancellationCutoffHours: 2,
    timeZone: "Europe/Helsinki", // UTC+2 in winter
  });
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

describe("GetDailyReservations", () => {
  let reservations: InMemoryReservationRepository;
  let tables: InMemoryTableRepository;
  let useCase: GetDailyReservations;

  beforeEach(async () => {
    reservations = new InMemoryReservationRepository();
    tables = new InMemoryTableRepository();
    useCase = new GetDailyReservations(reservations, tables, makePolicy());
    await tables.add(makeTable("t1", 2));
    await tables.add(makeTable("t2", 4));
    await tables.add(makeTable("t3", 6, false)); // Reservations may also exist for inactive tables
  });

  const ids = (r: {
    ok: boolean;
    value?: { reservation: { code: { value: string } } }[];
  }) => r.value?.map((e) => e.reservation.code.value);

  it("No reservations -> ok + empty array", async () => {
    const result = await useCase.execute({ date: "2026-12-02" });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value).toEqual([]);
  });

  it("Sorts by start time ascending and includes table information and party size", async () => {
    const late = makeReservation({
      tableId: "t2",
      slot: makeSlot("2026-12-02T16:00:00Z", "2026-12-02T18:00:00Z"),
    });
    const early = makeReservation({
      tableId: "t1",
      slot: makeSlot("2026-12-02T09:00:00Z", "2026-12-02T11:00:00Z"),
    });
    await reservations.insert(late);
    await reservations.insert(early);

    const result = await useCase.execute({ date: "2026-12-02" });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(ids(result)).toEqual([early.code.value, late.code.value]);
    expect(result.value[0]?.table).toEqual(makeTable("t1", 2));
    expect(result.value[0]?.reservation.partySize.value).toBe(2);
  });

  it("Sorts by table ID when start times are identical", async () => {
    const slot = () => makeSlot("2026-12-02T12:00:00Z", "2026-12-02T14:00:00Z");
    const b = makeReservation({ tableId: "t2", slot: slot() });
    const a = makeReservation({ tableId: "t1", slot: slot() });
    await reservations.insert(b);
    await reservations.insert(a);

    const result = await useCase.execute({ date: "2026-12-02" });
    expect(ids(result)).toEqual([a.code.value, b.code.value]);
  });

  it("Returns only reservations for the local date, with boundaries based on the restaurant's time zone ([00:00, next day 00:00))", async () => {
    // Local date 12-02 = 12-01T22:00Z ~ 12-02T22:00Z
    const atStart = makeReservation({
      tableId: "t1",
      slot: makeSlot("2026-12-01T22:00:00Z", "2026-12-02T00:00:00Z"), // Local 00:00, included
    });
    const lateNight = makeReservation({
      tableId: "t2",
      slot: makeSlot("2026-12-02T21:30:00Z", "2026-12-02T21:45:00Z"), // Local 23:30, included
    });
    const justBefore = makeReservation({
      tableId: "t1",
      slot: makeSlot("2026-12-01T20:00:00Z", "2026-12-01T21:59:00Z"), // Local 12-01 22:00, excluded
    });
    const atNextStart = makeReservation({
      tableId: "t2",
      slot: makeSlot("2026-12-02T22:00:00Z", "2026-12-03T00:00:00Z"), // Local 12-03 00:00, excluded
    });
    for (const r of [atStart, lateNight, justBefore, atNextStart]) {
      await reservations.insert(r);
    }

    const result = await useCase.execute({ date: "2026-12-02" });
    expect(ids(result)).toEqual([atStart.code.value, lateNight.code.value]);
  });

  it("Includes Cancelled / Completed / NoShow reservations and their statuses", async () => {
    const slot = (h: number) =>
      makeSlot(`2026-12-02T${h}:00:00Z`, `2026-12-02T${h + 1}:00:00Z`);
    await reservations.insert(
      makeReservation({ tableId: "t1", slot: slot(10), status: "Confirmed" }),
    );
    await reservations.insert(
      makeReservation({ tableId: "t1", slot: slot(11), status: "Cancelled" }),
    );
    await reservations.insert(
      makeReservation({ tableId: "t1", slot: slot(12), status: "Completed" }),
    );
    await reservations.insert(
      makeReservation({ tableId: "t1", slot: slot(13), status: "NoShow" }),
    );

    const result = await useCase.execute({ date: "2026-12-02" });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.map((e) => e.reservation.status)).toEqual([
        "Confirmed",
        "Cancelled",
        "Completed",
        "NoShow",
      ]);
    }
  });

  it("Also lists reservations for inactive tables and includes table information", async () => {
    await reservations.insert(
      makeReservation({
        tableId: "t3",
        slot: makeSlot("2026-12-02T12:00:00Z", "2026-12-02T14:00:00Z"),
      }),
    );
    const result = await useCase.execute({ date: "2026-12-02" });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value).toHaveLength(1);
      expect(result.value[0]?.table?.active).toBe(false);
    }
  });

  it("Covers the entire day when daylight saving time ends (25 hours)", async () => {
    // Local date 2026-10-25 = 10-24T21:00Z ~ 10-25T22:00Z
    const first = makeReservation({
      tableId: "t1",
      slot: makeSlot("2026-10-24T21:00:00Z", "2026-10-24T22:00:00Z"),
    });
    const last = makeReservation({
      tableId: "t2",
      slot: makeSlot("2026-10-25T21:30:00Z", "2026-10-25T21:45:00Z"),
    });
    await reservations.insert(first);
    await reservations.insert(last);

    const result = await useCase.execute({ date: "2026-10-25" });
    expect(ids(result)).toEqual([first.code.value, last.code.value]);
  });

  it.each(["", "2026-12-2", "2026-02-30", "12/02/2026"])(
    "Invalid date %j -> ValidationFailed",
    async (date) => {
      const result = await useCase.execute({ date });
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.kind).toBe("ValidationFailed");
    },
  );
});
