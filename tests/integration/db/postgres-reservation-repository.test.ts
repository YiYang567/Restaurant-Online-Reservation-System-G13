import {
  createTestPool,
  ensureSchema,
  makeReservation,
  makeTable,
  resetDb,
  slotAt,
  unwrap,
} from "./test-db.js"; // keep this FIRST (sets environment variables)

import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { ReservationCode } from "../../../src/domain/reservation-code.js";
import { PostgresReservationRepository } from "../../../src/infrastructure/postgres-reservation-repository.js";
import { PostgresTableRepository } from "../../../src/infrastructure/postgres-table-repository.js";

const SLOT_18_20 = "2030-01-15T18:00:00Z";
const SLOT_20_22 = "2030-01-15T20:00:00Z";

let pool: Pool;
let tables: PostgresTableRepository;
let reservations: PostgresReservationRepository;

beforeAll(async () => {
  pool = createTestPool();
  await ensureSchema(pool);
  tables = new PostgresTableRepository(pool);
  reservations = new PostgresReservationRepository(pool);
});

beforeEach(async () => {
  await resetDb(pool);
});

afterAll(async () => {
  await pool.end();
});

describe("PostgresReservationRepository", () => {
  it("stores a reservation and reads it back unchanged", async () => {
    const table = makeTable();
    await tables.add(table);
    const reservation = makeReservation(table.id, slotAt(SLOT_18_20));

    const inserted = await reservations.insert(reservation);
    expect(inserted.ok).toBe(true);

    const found = await reservations.getByCode(reservation.code.value);
    expect(found).not.toBeNull();
    expect(found?.code.value).toBe(reservation.code.value);
    expect(found?.contactEmail).toBe("guest@example.com");
    expect(found?.partySize.value).toBe(2);
    expect(found?.tableId).toBe(table.id);
    expect(found?.status).toBe("Confirmed");
    expect(found?.slot.start.toISOString()).toBe("2030-01-15T18:00:00.000Z");
    expect(found?.slot.end.toISOString()).toBe("2030-01-15T20:00:00.000Z");
  });

  it("returns null for an unknown code", async () => {
    expect(await reservations.getByCode("ZZZZZZZZ")).toBeNull();
  });

  it("returns Conflict for an overlapping Confirmed reservation (BR-2)", async () => {
    const table = makeTable();
    await tables.add(table);
    await reservations.insert(makeReservation(table.id, slotAt(SLOT_18_20)));

    const second = await reservations.insert(
      makeReservation(table.id, slotAt("2030-01-15T19:00:00Z")),
    );

    expect(second.ok).toBe(false);
    expect(!second.ok && second.error).toBe("Conflict");
  });

  it("allows back-to-back reservations on the same table (18-20 and 20-22)", async () => {
    const table = makeTable();
    await tables.add(table);

    const first = await reservations.insert(makeReservation(table.id, slotAt(SLOT_18_20)));
    const second = await reservations.insert(makeReservation(table.id, slotAt(SLOT_20_22)));

    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
  });

  it("allows the same time slot on different tables", async () => {
    const a = makeTable();
    const b = makeTable();
    await tables.add(a);
    await tables.add(b);

    const first = await reservations.insert(makeReservation(a.id, slotAt(SLOT_18_20)));
    const second = await reservations.insert(makeReservation(b.id, slotAt(SLOT_18_20)));

    expect(first.ok && second.ok).toBe(true);
  });

  it("releases the slot when a reservation is cancelled (FR-4)", async () => {
    const table = makeTable();
    await tables.add(table);
    const original = makeReservation(table.id, slotAt(SLOT_18_20));
    await reservations.insert(original);

    await reservations.update(unwrap(original.cancel()));

    // the cancelled record is kept ...
    const kept = await reservations.getByCode(original.code.value);
    expect(kept?.status).toBe("Cancelled");

    // ... but the slot can be booked again
    const rebooked = await reservations.insert(makeReservation(table.id, slotAt(SLOT_18_20)));
    expect(rebooked.ok).toBe(true);
  });

  it("lets exactly one of 10 concurrent bookings for the last table succeed (NFR-1)", async () => {
    const table = makeTable();
    await tables.add(table);
    const slot = slotAt(SLOT_18_20);

    const results = await Promise.all(
      Array.from({ length: 10 }, () =>
        reservations.insert(makeReservation(table.id, slot)),
      ),
    );

    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok && r.error === "Conflict")).toHaveLength(9);

    const { rows } = await pool.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM reservations WHERE table_id = $1",
      [table.id],
    );
    expect(rows[0]?.n).toBe(1);
  });

  it("keeps reservations after the connection pool is closed and recreated (NFR-1)", async () => {
    const table = makeTable();
    const reservation = makeReservation(table.id, slotAt(SLOT_18_20));

    const before = createTestPool();
    await new PostgresTableRepository(before).add(table);
    await new PostgresReservationRepository(before).insert(reservation);
    await before.end();

    const after = createTestPool();
    try {
      const found = await new PostgresReservationRepository(after).getByCode(
        reservation.code.value,
      );
      expect(found?.code.value).toBe(reservation.code.value);
      expect(found?.status).toBe("Confirmed");
    } finally {
      await after.end();
    }
  });

  it("throws (does not return Conflict) for other database errors", async () => {
    // table does not exist -> foreign key violation 23503
    await expect(
      reservations.insert(makeReservation(randomUUID(), slotAt(SLOT_18_20))),
    ).rejects.toMatchObject({ code: "23503" });
  });

  it("listByRange returns reservations starting in [from, to), ordered by start then code", async () => {
    const a = makeTable();
    const b = makeTable();
    await tables.add(a);
    await tables.add(b);

    const codeA = unwrap(ReservationCode.create("AAAAAAAA"));
    const codeB = unwrap(ReservationCode.create("BBBBBBBB"));
    const codeC = unwrap(ReservationCode.create("CCCCCCCC"));

    // inserted in "wrong" order on purpose
    await reservations.insert(makeReservation(b.id, slotAt(SLOT_18_20), { code: codeB }));
    await reservations.insert(makeReservation(a.id, slotAt(SLOT_18_20), { code: codeA }));
    // next day: must not be in the list
    await reservations.insert(
      makeReservation(a.id, slotAt("2030-01-16T18:00:00Z"), { code: codeC }),
    );

    const list = await reservations.listByRange(
      new Date("2030-01-15T00:00:00Z"),
      new Date("2030-01-16T00:00:00Z"),
    );

    expect(list.map((r) => r.code.value)).toEqual(["AAAAAAAA", "BBBBBBBB"]);
  });

  it("existsForTable counts any status and tolerates an invalid id", async () => {
    const table = makeTable();
    await tables.add(table);
    expect(await reservations.existsForTable(table.id)).toBe(false);

    const reservation = makeReservation(table.id, slotAt(SLOT_18_20));
    await reservations.insert(reservation);
    await reservations.update(unwrap(reservation.cancel()));

    expect(await reservations.existsForTable(table.id)).toBe(true);
    expect(await reservations.existsForTable("not-a-uuid")).toBe(false);
  });
});