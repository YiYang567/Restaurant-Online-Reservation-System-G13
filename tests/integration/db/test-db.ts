import { config as loadEnv } from "dotenv";
import { randomInt, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { Pool } from "pg";

import type { DomainResult } from "../../../src/domain/domain-result.js";
import { PartySize } from "../../../src/domain/party-size.js";
import {
  Reservation,
  type ReservationProps,
} from "../../../src/domain/reservation.js";
import { ReservationCode } from "../../../src/domain/reservation-code.js";
import type { Table } from "../../../src/domain/table.js";
import { TimeSlot } from "../../../src/domain/time-slot.js";

// ---- Environment: must run before any repository / config import ----
loadEnv();

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://user:password@localhost:5432/reservations_test";

// Safety: these tests TRUNCATE tables. Never run them on the development database.
const dbName = new URL(TEST_DATABASE_URL).pathname.slice(1);
if (!dbName.endsWith("_test")) {
  throw new Error(
    `Refusing to run integration tests on database "${dbName}": name must end with "_test"`,
  );
}

// src/infrastructure/pool.ts reads config at import time, so point it at the test DB
process.env.DATABASE_URL = TEST_DATABASE_URL;
process.env.PORT ??= "3000";
process.env.STAFF_TOKEN ??= "test-token";
process.env.RESERVATION_DURATION_MINUTES ??= "120";
process.env.OPENING_TIME ??= "11:00";
process.env.CLOSING_TIME ??= "22:00";
process.env.MAX_DAYS_IN_ADVANCE ??= "30";
process.env.CANCELLATION_CUTOFF_HOURS ??= "2";
process.env.RESTAURANT_TIME_ZONE ??= "Europe/Helsinki";

// ---- Database helpers ----
export function createTestPool(): Pool {
  return new Pool({ connectionString: TEST_DATABASE_URL });
}

export async function ensureSchema(pool: Pool): Promise<void> {
  const sql = await readFile(
    new URL("../../../src/infrastructure/db/schema.sql", import.meta.url),
    "utf8",
  );
  await pool.query(sql);
}

export async function resetDb(pool: Pool): Promise<void> {
  await pool.query("TRUNCATE reservations, restaurant_tables");
}

// ---- Test data factories ----
export function unwrap<T>(result: DomainResult<T>): T {
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

export function makeTable(overrides: Partial<Table> = {}): Table {
  return {
    id: randomUUID(),
    capacity: 4,
    description: "Test table",
    active: true,
    ...overrides,
  };
}

export function randomCode(): ReservationCode {
  const chars = Array.from(
    { length: ReservationCode.LENGTH },
    () => ReservationCode.ALPHABET[randomInt(ReservationCode.ALPHABET.length)],
  );
  return unwrap(ReservationCode.create(chars.join("")));
}

export function slotAt(startIso: string, hours = 2): TimeSlot {
  const start = new Date(startIso);
  return unwrap(
    TimeSlot.create(start, new Date(start.getTime() + hours * 3_600_000)),
  );
}

export function makeReservation(
  tableId: string,
  slot: TimeSlot,
  overrides: Partial<ReservationProps> = {},
): Reservation {
  return new Reservation({
    code: randomCode(),
    contactEmail: "guest@example.com",
    customerName: "Test Guest",
    partySize: unwrap(PartySize.create(2)),
    tableId,
    slot,
    status: "Confirmed",
    ...overrides,
  });
}