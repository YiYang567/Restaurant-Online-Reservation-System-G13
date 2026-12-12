import type { Pool } from "pg";

import type { ReservationRepository } from "../application/reservation-repository.js";
import { err, ok, type Result } from "../application/result.js";
import type { Reservation } from "../domain/reservation.js";
import type { TimeSlot } from "../domain/time-slot.js";
import {
  reservationFromRow,
  reservationToParams,
  type ReservationRow,
} from "./mappers.js";
import { pool as defaultPool } from "./pool.js";

const COLUMNS =
  "code, contact_email, customer_name, party_size, table_id, start_at, end_at, status";

// PostgreSQL error codes
const EXCLUSION_VIOLATION = "23P01"; // BR-2: constraint no_double_booking
const INVALID_TEXT_REPRESENTATION = "22P02"; // id is not a valid UUID

const errorCode = (e: unknown): string | undefined => (e as { code?: string }).code;


export class PostgresReservationRepository implements ReservationRepository {
  constructor(private readonly pool: Pool = defaultPool) {}



  async insert(reservation: Reservation): Promise<Result<void, "Conflict">> {
    try {
      await this.pool.query(
        `INSERT INTO reservations (${COLUMNS}) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        reservationToParams(reservation),
      );
      return ok(undefined);
    } catch (error) {
      if (errorCode(error) === EXCLUSION_VIOLATION) return err("Conflict");
      throw error; // every other database error is unexpected
    }
  }

  async getByCode(code: string): Promise<Reservation | null> {
    const result = await this.pool.query<ReservationRow>(
      `SELECT ${COLUMNS} FROM reservations WHERE code = $1`,
      [code.trim().toUpperCase()],
    );
    return result.rows[0] ? reservationFromRow(result.rows[0]) : null;
  }

  // Reservations that START inside [from, to), ordered for the daily list (FR-6)
  async listByRange(from: Date, to: Date): Promise<Reservation[]> {
    const result = await this.pool.query<ReservationRow>(
      `SELECT ${COLUMNS} FROM reservations
       WHERE start_at >= $1 AND start_at < $2
       ORDER BY start_at, code`,
      [from, to],
    );
    return result.rows.map(reservationFromRow);
  }

  // All reservations (any status) of the table that overlap the slot.
  // Half-open overlap, same as TimeSlot.overlaps: 18-20 and 20-22 do not overlap.
  // The caller filters with isActive().
  async listByTableAndRange(tableId: string, slot: TimeSlot): Promise<Reservation[]> {
    const result = await this.pool.query<ReservationRow>(
      `SELECT ${COLUMNS} FROM reservations
       WHERE table_id = $1 AND start_at < $3 AND end_at > $2`,
      [tableId, slot.start, slot.end],
    );
    return result.rows.map(reservationFromRow);
  }

  // Only the status can change on an existing reservation (immutable otherwise)
  async update(reservation: Reservation): Promise<void> {
    await this.pool.query(`UPDATE reservations SET status = $2 WHERE code = $1`, [
      reservation.code.value,
      reservation.status,
    ]);
  }

  // Any status counts (used before deleting a table)
  async existsForTable(tableId: string): Promise<boolean> {
    try {
      const result = await this.pool.query<{ found: boolean }>(
        `SELECT EXISTS (SELECT 1 FROM reservations WHERE table_id = $1) AS found`,
        [tableId],
      );
      return result.rows[0]?.found ?? false;
    } catch (error) {
      if (errorCode(error) === INVALID_TEXT_REPRESENTATION) return false;
      throw error;
    }

  }
}