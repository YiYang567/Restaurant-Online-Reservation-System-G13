import type { Pool } from "pg";

import { err, ok, type Result } from "../application/result.js";
import type { ReservationRepository } from "../application/reservation-repository.js";

import { PartySize } from "../domain/party-size.js";
import { Reservation } from "../domain/reservation.js";
import { ReservationCode } from "../domain/reservation-code.js";
import {
  RESERVATION_STATUSES,
  type ReservationStatus,
} from "../domain/reservation-status.js";
import { TimeSlot } from "../domain/time-slot.js";
import type { TimeSlot as TimeSlotType } from "../domain/time-slot.js";

import type { Reservation as ReservationType } from "../domain/reservation.js";
import { pool as defaultPool } from "./pool.js";

interface ReservationRow {
  code: string;
  contact_email: string;
  customer_name: string;
  party_size: number;
  table_id: string;
  start_at: Date | string;
  end_at: Date | string;
  status: string;
}

export class PostgresReservationRepository implements ReservationRepository {
  constructor(private readonly pool: Pool = defaultPool) {}

  async insert(
    reservation: ReservationType,
  ): Promise<Result<void, "Conflict">> {
    try {
      await this.pool.query(
        `INSERT INTO reservations (
          code,
          contact_email,
          customer_name,
          party_size,
          table_id,
          start_at,
          end_at,
          status
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          reservation.code.value,
          reservation.contactEmail,
          reservation.customerName,
          reservation.partySize.value,
          reservation.tableId,
          reservation.slot.start,
          reservation.slot.end,
          reservation.status,
        ],
      );

      return ok(undefined);
    } catch (error: unknown) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "23P01"
      ) {
        return err("Conflict");
      }

      throw error;
    }
  }

  async getByCode(code: string): Promise<ReservationType | null> {
    const result = await this.pool.query<ReservationRow>(
      `SELECT code, contact_email, customer_name, party_size,
              table_id, start_at, end_at, status
       FROM reservations
       WHERE code = $1`,
      [code],
    );

    const row = result.rows[0];

    return row ? this.toDomain(row) : null;
  }

  async listByRange(from: Date, to: Date): Promise<ReservationType[]> {
    const result = await this.pool.query<ReservationRow>(
      `SELECT code, contact_email, customer_name, party_size,
              table_id, start_at, end_at, status
       FROM reservations
       WHERE start_at < $2 AND end_at > $1
       ORDER BY start_at, code`,
      [from, to],
    );

    return result.rows.map((row) => this.toDomain(row));
  }

  async listByTableAndRange(
    tableId: string,
    slot: TimeSlotType,
  ): Promise<ReservationType[]> {
    const result = await this.pool.query<ReservationRow>(
      `SELECT code, contact_email, customer_name, party_size,
              table_id, start_at, end_at, status
       FROM reservations
       WHERE table_id = $1
         AND start_at < $3
         AND end_at > $2
       ORDER BY start_at, code`,
      [tableId, slot.start, slot.end],
    );

    return result.rows.map((row) => this.toDomain(row));
  }

  async update(reservation: ReservationType): Promise<void> {
    await this.pool.query(
      `UPDATE reservations
       SET contact_email = $2,
           customer_name = $3,
           party_size = $4,
           table_id = $5,
           start_at = $6,
           end_at = $7,
           status = $8
       WHERE code = $1`,
      [
        reservation.code.value,
        reservation.contactEmail,
        reservation.customerName,
        reservation.partySize.value,
        reservation.tableId,
        reservation.slot.start,
        reservation.slot.end,
        reservation.status,
      ],
    );
  }

  async existsForTable(tableId: string): Promise<boolean> {
    const result = await this.pool.query<{ exists: boolean }>(
      `SELECT EXISTS (
        SELECT 1
        FROM reservations
        WHERE table_id = $1
      ) AS exists`,
      [tableId],
    );

    return result.rows[0]?.exists ?? false;
  }

  private toDomain(row: ReservationRow): ReservationType {
    const code = ReservationCode.create(row.code);

    if (!code.ok) {
      throw new Error(`Invalid reservation code in database: ${row.code}`);
    }

    const partySize = PartySize.create(row.party_size);

    if (!partySize.ok) {
      throw new Error(`Invalid party size in database: ${row.party_size}`);
    }

    if (!(RESERVATION_STATUSES as readonly string[]).includes(row.status)) {
      throw new Error(`Invalid reservation status in database: ${row.status}`);
    }

    const start =
      row.start_at instanceof Date ? row.start_at : new Date(row.start_at);

    const end = row.end_at instanceof Date ? row.end_at : new Date(row.end_at);

    const slot = TimeSlot.create(start, end);

    if (!slot.ok) {
      throw new Error(`Invalid time slot in reservation: ${row.code}`);
    }

    return new Reservation({
      code: code.value,
      contactEmail: row.contact_email,
      customerName: row.customer_name,
      partySize: partySize.value,
      tableId: row.table_id,
      slot: slot.value,
      status: row.status as ReservationStatus,
    });
  }
}
