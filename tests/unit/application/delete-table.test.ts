import { describe, it, expect, beforeEach } from "vitest";
import { DeleteTable } from "../../../src/application/use-cases/delete-table.js";
import { InMemoryTableRepository } from "../../support/InMemoryTableRepository.js";
import { InMemoryReservationRepository } from "../../support/InMemoryReservationRepository.js";
import {
  makeTable,
  makeSlot,
  makeReservation,
} from "../../support/builders.js";
import type { ReservationStatus } from "../../../src/domain/reservation-status.js";

describe("DeleteTable", () => {
  let tables: InMemoryTableRepository;
  let reservations: InMemoryReservationRepository;
  let useCase: DeleteTable;
  const slot = () => makeSlot("2026-12-02T14:00:00Z", "2026-12-02T16:00:00Z");

  beforeEach(async () => {
    tables = new InMemoryTableRepository();
    reservations = new InMemoryReservationRepository();
    useCase = new DeleteTable(tables, reservations);
    await tables.add(makeTable("t1", 4));
    await tables.add(makeTable("t2", 2));
  });

  it("A table without reservation records can be deleted", async () => {
    const result = await useCase.execute("t1");
    expect(result.ok).toBe(true);
    expect(await tables.getById("t1")).toBeNull();
  });

  it("Deleting a table does not affect other tables", async () => {
    await useCase.execute("t1");
    expect(await tables.getById("t2")).not.toBeNull();
  });

  it("Table does not exist -> NotFound", async () => {
    const result = await useCase.execute("missing");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe("NotFound");
  });

  it.each<ReservationStatus>(["Confirmed", "Cancelled", "Completed", "NoShow"])(
    "Table has a %s reservation record -> TableHasReservations, and the table is retained",
    async (status) => {
      await reservations.insert(
        makeReservation({ tableId: "t1", slot: slot(), status }),
      );
      const result = await useCase.execute("t1");
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.kind).toBe("TableHasReservations");
      expect(await tables.getById("t1")).not.toBeNull();
    },
  );

  it("Reservations belonging to other tables do not prevent this table from being deleted", async () => {
    await reservations.insert(makeReservation({ tableId: "t2", slot: slot() }));
    const result = await useCase.execute("t1");
    expect(result.ok).toBe(true);
  });

  it("A table with reservation history can be set to inactive instead of being deleted", async () => {
    await reservations.insert(makeReservation({ tableId: "t1", slot: slot() }));
    const blocked = await useCase.execute("t1");
    expect(blocked.ok).toBe(false);

    await tables.update({ ...makeTable("t1", 4), active: false });
    expect((await tables.listActive()).map((t) => t.id)).toEqual(["t2"]);
  });
});
