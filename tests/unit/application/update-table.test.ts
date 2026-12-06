import { describe, it, expect, beforeEach } from "vitest";
import { UpdateTable } from "../../../src/application/use-cases/update-table.js";
import { SearchAvailableTables } from "../../../src/application/use-cases/search-available-tables.js";
import { CancelReservation } from "../../../src/application/use-cases/cancel-reservation.js";
import { InMemoryTableRepository } from "../../support/InMemoryTableRepository.js";
import { InMemoryReservationRepository } from "../../support/InMemoryReservationRepository.js";
import { FakeClock } from "../../support/FakeClock.js";
import { FakeNotification } from "../../support/fake-notification.js";
import {
  makeTable,
  makeSlot,
  makeReservation,
} from "../../support/builders.js";
import { BestFitStrategy } from "../../../src/domain/allocation/best-fit-strategy.js";
import { ReservationPolicy } from "../../../src/domain/reservation-policy.js";

function makePolicy(): ReservationPolicy {
  const result = ReservationPolicy.create({
    durationMinutes: 120,
    openingTime: "11:00",
    closingTime: "22:00",
    maxDaysInAdvance: 30,
    cancellationCutoffHours: 2,
    timeZone: "Europe/Helsinki",
  });
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

describe("UpdateTable", () => {
  let tables: InMemoryTableRepository;
  let useCase: UpdateTable;

  beforeEach(async () => {
    tables = new InMemoryTableRepository();
    useCase = new UpdateTable(tables);
    await tables.add({
      id: "t1",
      capacity: 4,
      description: "Window",
      active: true,
    });
  });

  it("Replaces the entire table: all three fields are updated, and the ID remains unchanged", async () => {
    const result = await useCase.execute({
      id: "t1",
      capacity: 6,
      description: "Corner",
      active: false,
    });
    expect(result.ok).toBe(true);
    expect(await tables.getById("t1")).toEqual({
      id: "t1",
      capacity: 6,
      description: "Corner",
      active: false,
    });
  });

  it("Can reactivate an inactive table", async () => {
    await tables.update({
      id: "t1",
      capacity: 4,
      description: "Window",
      active: false,
    });
    const result = await useCase.execute({
      id: "t1",
      capacity: 4,
      description: "Window",
      active: true,
    });
    expect(result.ok).toBe(true);
    expect((await tables.getById("t1"))?.active).toBe(true);
  });

  it("Table does not exist -> NotFound, and no table is created", async () => {
    const result = await useCase.execute({
      id: "missing",
      capacity: 4,
      description: "x",
      active: true,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe("NotFound");
    expect(await tables.getById("missing")).toBeNull();
  });

  it.each([
    ["capacity", { description: "x", active: true }],
    ["description", { capacity: 4, active: true }],
    ["active", { capacity: 4, description: "x" }],
  ])(
    "Missing %s -> ValidationFailed, and the original data remains unchanged",
    async (_name, partial) => {
      const result = await useCase.execute({ id: "t1", ...partial });
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.kind).toBe("ValidationFailed");
      expect((await tables.getById("t1"))?.capacity).toBe(4);
      expect((await tables.getById("t1"))?.description).toBe("Window");
    },
  );

  it("Invalid capacity -> ValidationFailed, and the original data remains unchanged", async () => {
    const result = await useCase.execute({
      id: "t1",
      capacity: 0,
      description: "x",
      active: true,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe("ValidationFailed");
    expect((await tables.getById("t1"))?.capacity).toBe(4);
  });

  it("Missing fields take precedence over NotFound", async () => {
    const result = await useCase.execute({ id: "missing", capacity: 4 });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe("ValidationFailed");
  });

  describe("Impact on existing reservations (design decision: no retroactive changes)", () => {
    const start = "2026-12-02T14:00:00Z";
    const end = "2026-12-02T16:00:00Z";
    let reservations: InMemoryReservationRepository;
    let clock: FakeClock;

    beforeEach(() => {
      reservations = new InMemoryReservationRepository();
      clock = new FakeClock(new Date("2026-12-01T10:00:00Z"));
    });

    it("Setting a table to inactive does not modify existing reservations; they remain Confirmed", async () => {
      const reservation = makeReservation({
        tableId: "t1",
        slot: makeSlot(start, end),
      });
      await reservations.insert(reservation);

      await useCase.execute({
        id: "t1",
        capacity: 4,
        description: "Window",
        active: false,
      });

      const stored = await reservations.getByCode(reservation.code.value);
      expect(stored?.status).toBe("Confirmed");
    });

    it("After setting a table to inactive, new searches no longer return that table", async () => {
      await useCase.execute({
        id: "t1",
        capacity: 4,
        description: "Window",
        active: false,
      });
      const search = new SearchAvailableTables(
        tables,
        reservations,
        clock,
        makePolicy(),
        new BestFitStrategy(),
      );
      const result = await search.execute({
        partySize: 2,
        startAt: new Date(start),
      });
      expect(result.ok).toBe(true);
      if (result.ok) expect(result.value).toEqual([]);
    });

    it("Customers can still cancel future reservations on inactive tables through the normal cancellation process", async () => {
      const reservation = makeReservation({
        tableId: "t1",
        slot: makeSlot(start, end),
        email: "guest@example.com",
      });
      await reservations.insert(reservation);
      await useCase.execute({
        id: "t1",
        capacity: 4,
        description: "Window",
        active: false,
      });

      const cancel = new CancelReservation(
        reservations,
        new FakeNotification(),
        clock,
        makePolicy(),
      );
      const result = await cancel.execute({
        code: reservation.code.value,
        contactEmail: "guest@example.com",
      });
      expect(result.ok).toBe(true);
    });

    it("Reducing table capacity does not affect existing reservations (known limitation)", async () => {
      const reservation = makeReservation({
        tableId: "t1",
        slot: makeSlot(start, end),
      });
      await reservations.insert(reservation);

      const result = await useCase.execute({
        id: "t1",
        capacity: 1,
        description: "Window",
        active: true,
      });
      expect(result.ok).toBe(true);
      const stored = await reservations.getByCode(reservation.code.value);
      expect(stored?.status).toBe("Confirmed");
    });
  });
});
