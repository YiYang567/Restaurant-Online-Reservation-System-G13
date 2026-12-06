import { describe, it, expect, beforeEach } from "vitest";
import { SearchAvailableTables } from "../../../src/application/use-cases/search-available-tables.js";
import { InMemoryTableRepository } from "../../support/InMemoryTableRepository.js";
import { InMemoryReservationRepository } from "../../support/InMemoryReservationRepository.js";
import { FakeClock } from "../../support/FakeClock.js";
import { BestFitStrategy } from "../../../src/domain/allocation/best-fit-strategy.js";
import { ReservationPolicy } from "../../../src/domain/reservation-policy.js";
import {
  makeTable,
  makeSlot,
  makeReservation,
} from "../../support/builders.js";

function makePolicy(): ReservationPolicy {
  const result = ReservationPolicy.create({
    durationMinutes: 120,
    openingTime: "11:00",
    closingTime: "22:00",
    maxDaysInAdvance: 30,
    cancellationCutoffHours: 2,
    timeZone: "Europe/Helsinki",
  });
  if (!result.ok) throw new Error(result.error); //
  return result.value;
}

describe("SearchAvailableTables", () => {
  const now = new Date("2026-12-01T10:00:00Z");

  const validStart = new Date("2026-12-02T14:00:00Z");

  const closedStart = new Date("2026-12-02T02:00:00Z");
  const slot = () => makeSlot("2026-12-02T14:00:00Z", "2026-12-02T16:00:00Z");

  let tables: InMemoryTableRepository;
  let reservations: InMemoryReservationRepository;
  let useCase: SearchAvailableTables;

  beforeEach(async () => {
    tables = new InMemoryTableRepository();
    reservations = new InMemoryReservationRepository();
    useCase = new SearchAvailableTables(
      tables,
      reservations,
      new FakeClock(now),
      makePolicy(),
      new BestFitStrategy(),
    );
    await tables.add(makeTable("t2", 2));
    await tables.add(makeTable("t4", 4));
    await tables.add(makeTable("t6", 6, false));
  });

  it("Non-integer party size -> ValidationFailed", async () => {
    const result = await useCase.execute({
      partySize: 2.5,
      startAt: validStart,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe("ValidationFailed");
  });

  it("Party size exceeds 20 -> ValidationFailed", async () => {
    const result = await useCase.execute({
      partySize: 21,
      startAt: validStart,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe("ValidationFailed");
  });

  it("Outside opening hours -> InvalidTime", async () => {
    const result = await useCase.execute({
      partySize: 2,
      startAt: closedStart,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe("InvalidTime");
  });

  it("Past time -> InvalidTime", async () => {
    const result = await useCase.execute({
      partySize: 2,
      startAt: new Date("2026-11-30T14:00:00Z"),
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe("InvalidTime");
  });

  const ids = (r: { ok: boolean; value?: { id: string }[] }) =>
    r.value?.map((t) => t.id);

  it("Returns tables with sufficient capacity, ordered by smallest capacity first (BR-1), and excludes inactive tables", async () => {
    const result = await useCase.execute({ partySize: 2, startAt: validStart });
    expect(ids(result)).toEqual(["t2", "t4"]);
  });

  it("Excludes 2-person tables when the party size is 3", async () => {
    const result = await useCase.execute({ partySize: 3, startAt: validStart });
    expect(ids(result)).toEqual(["t4"]);
  });

  it("Excludes tables with Confirmed reservations during the requested time slot", async () => {
    await reservations.insert(makeReservation({ tableId: "t2", slot: slot() }));
    const result = await useCase.execute({ partySize: 2, startAt: validStart });
    expect(ids(result)).toEqual(["t4"]);
  });

  it("Partially overlapping reservations also occupy tables", async () => {
    await reservations.insert(
      makeReservation({
        tableId: "t2",
        slot: makeSlot("2026-12-02T15:00:00Z", "2026-12-02T17:00:00Z"),
      }),
    );
    const result = await useCase.execute({ partySize: 2, startAt: validStart });
    expect(ids(result)).toEqual(["t4"]);
  });

  it("Cancelled / Completed / NoShow reservations do not occupy tables", async () => {
    for (const status of ["Cancelled", "Completed", "NoShow"] as const) {
      await reservations.insert(
        makeReservation({ tableId: "t2", slot: slot(), status }),
      );
    }
    const result = await useCase.execute({ partySize: 2, startAt: validStart });
    expect(ids(result)).toEqual(["t2", "t4"]);
  });

  it("Adjacent time slots do not conflict (a reservation ending at 14:00 does not affect a search starting at 14:00)", async () => {
    await reservations.insert(
      makeReservation({
        tableId: "t2",
        slot: makeSlot("2026-12-02T12:00:00Z", "2026-12-02T14:00:00Z"),
      }),
    );
    const result = await useCase.execute({ partySize: 2, startAt: validStart });
    expect(ids(result)).toEqual(["t2", "t4"]);
  });

  it("Returns ok with an empty array when all tables are occupied (not an error)", async () => {
    await reservations.insert(makeReservation({ tableId: "t2", slot: slot() }));
    await reservations.insert(makeReservation({ tableId: "t4", slot: slot() }));
    const result = await useCase.execute({ partySize: 2, startAt: validStart });
    expect(result.ok).toBe(true);
    expect(ids(result)).toEqual([]);
  });

  // The following test cases require tables and reservations to be added
  // to the InMemory repositories first.
  // The implementation depends on the add / seed methods designed in tests/support:
  it.todo(
    "Returns tables with sufficient capacity, ordered by smallest capacity first (BR-1)",
  );
  it.todo("Excludes inactive tables");
  it.todo(
    "Excludes tables with Confirmed reservations during the requested time slot",
  );
  it.todo("Cancelled reservations do not occupy tables");
  it.todo("Adjacent time slots (18:00-20:00 and 20:00-22:00) do not conflict");
});
