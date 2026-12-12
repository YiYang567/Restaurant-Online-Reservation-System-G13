import {
  createTestPool,
  ensureSchema,
  makeTable,
  randomCode,
  resetDb,
} from "./test-db.js"; // keep this FIRST (sets environment variables)

import type { Pool } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { Clock } from "../../../src/application/clock.js";
import type { NotificationPort } from "../../../src/application/notification-port.js";
import type { ReservationCodeGenerator } from "../../../src/application/reservation-code-generator.js";
import { MakeReservation } from "../../../src/application/use-cases/make-reservation.js";
import { BestFitStrategy } from "../../../src/domain/allocation/best-fit-strategy.js";
import { PostgresReservationRepository } from "../../../src/infrastructure/postgres-reservation-repository.js";
import { PostgresTableRepository } from "../../../src/infrastructure/postgres-table-repository.js";
import { makePolicy } from "../../support/policy.js";

// Same values as the unit tests, so BR-3 (opening hours, advance window) passes
const NOW = new Date("2026-06-01T10:00:00Z");
const START = new Date("2026-06-02T18:00:00Z");

const clock: Clock = { now: () => NOW };
const codes: ReservationCodeGenerator = { generate: () => randomCode() };
const notifications: NotificationPort = {
  reservationConfirmed: async () => {},
  reservationCancelled: async () => {},
};

let pool: Pool;
let tables: PostgresTableRepository;
let reservations: PostgresReservationRepository;
let makeReservation: MakeReservation;

const request = (n: number) =>
  makeReservation.execute({
    customerName: `Guest ${n}`,
    contactEmail: `guest${n}@example.com`,
    partySize: 2,
    start: START,
  });

beforeAll(async () => {
  pool = createTestPool();
  await ensureSchema(pool);
  tables = new PostgresTableRepository(pool);
  reservations = new PostgresReservationRepository(pool);
  makeReservation = new MakeReservation(
    tables,
    reservations,
    new BestFitStrategy(),
    makePolicy({ timeZone: "UTC" }),
    codes,
    notifications,
    clock,
  );
});

beforeEach(async () => {
  await resetDb(pool);
});

afterAll(async () => {
  await pool.end();
});

describe("MakeReservation against PostgreSQL (NFR-1)", () => {
  it("10 concurrent requests for the last table: exactly 1 succeeds, 9 get NoTableAvailable", async () => {
    await tables.add(makeTable({ capacity: 4 }));

    const results = await Promise.all(Array.from({ length: 10 }, (_, i) => request(i)));

    expect(results.filter((r) => r.ok)).toHaveLength(1);
    const failures = results.filter((r) => !r.ok);
    expect(failures).toHaveLength(9);
    for (const f of failures) {
      expect(!f.ok && f.error.kind).toBe("NoTableAvailable"); // a 409, never a 500
    }

    const { rows } = await pool.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM reservations WHERE status = 'Confirmed'",
    );
    expect(rows[0]?.n).toBe(1);
  });

  it("10 concurrent requests with 2 free tables: exactly 2 succeed, on different tables", async () => {
    await tables.add(makeTable({ capacity: 2 }));
    await tables.add(makeTable({ capacity: 4 }));

    const results = await Promise.all(Array.from({ length: 10 }, (_, i) => request(i)));

    const successes = results.filter((r) => r.ok);
    expect(successes).toHaveLength(2);
    expect(results.filter((r) => !r.ok)).toHaveLength(8);

    const tableIds = successes.map((r) => (r.ok ? r.value.tableId : ""));
    expect(new Set(tableIds).size).toBe(2);
  });

  it("books the smallest sufficient table when nothing competes (BR-1)", async () => {
    const small = makeTable({ capacity: 2 });
    await tables.add(makeTable({ capacity: 6 }));
    await tables.add(small);

    const result = await request(1);

    expect(result.ok && result.value.tableId).toBe(small.id);
  });
});