import type { ReservationRepository } from "../application/reservation-repository.js";
import { Reservation } from "../domain/reservation.js";
import { TimeSlot } from "../domain/time-slot.js";
import { ReservationCode } from "../domain/reservation-code.js";
import { PartySize } from "../domain/party-size.js";
import type { ReservationStatus } from "../domain/reservation-status.js";
import { pool } from "./pool.js";
import { ok, err, type Result } from "../application/result.js";

type ReservationRow = {
  code: string;
  contact_email: string;
  customer_name: string;
  party_size: number;
  table_id: string;
  start_time: Date;
  end_time: Date;
  status: string;
};

/** Map một row từ PostgreSQL sang domain object (không để SQL leak ra domain) */
function toReservation(row: ReservationRow): Reservation {
  const codeResult = ReservationCode.create(row.code);
  if (!codeResult.ok) {
    throw new Error(`Invalid ReservationCode from DB: ${codeResult.error}`);
  }

  const partySizeResult = PartySize.create(row.party_size);
  if (!partySizeResult.ok) {
    throw new Error(`Invalid PartySize from DB: ${partySizeResult.error}`);
  }

  const slotResult = TimeSlot.create(
    new Date(row.start_time),
    new Date(row.end_time)
  );
  if (!slotResult.ok) {
    throw new Error(`Invalid TimeSlot from DB for code=${row.code}: ${slotResult.error}`);
  }

  return new Reservation({
    code: codeResult.value,
    contactEmail: row.contact_email,
    customerName: row.customer_name,
    partySize: partySizeResult.value,
    tableId: row.table_id,
    slot: slotResult.value,
    status: row.status as ReservationStatus,
  });
}

export class PostgresReservationRepository implements ReservationRepository {
  async insert(reservation: Reservation): Promise<Result<void, "Conflict">> {
    try {
      await pool.query(
        `INSERT INTO reservations (
           code,
           contact_email,
           customer_name,
           party_size,
           table_id,
           start_time,
           end_time,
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
        ]
      );
      return ok(undefined);
    } catch (error: any) {
      // PostgreSQL exclusion_violation (23P01)
      if (error?.code === "23P01") {
        return err("Conflict");
      }
      // Các lỗi database khác phải throw
      throw error;
    }
  }

  async getByCode(code: string): Promise<Reservation | null> {
    const { rows } = await pool.query<ReservationRow>(
      `SELECT
         code,
         contact_email,
         customer_name,
         party_size,
         table_id,
         start_time,
         end_time,
         status
       FROM reservations
       WHERE code = $1`,
      [code]
    );

    return rows[0] ? toReservation(rows[0]) : null;
  }

  async listByRange(from: Date, to: Date): Promise<Reservation[]> {
    // Overlap condition: start < to AND end > from
    const { rows } = await pool.query<ReservationRow>(
      `SELECT
         code,
         contact_email,
         customer_name,
         party_size,
         table_id,
         start_time,
         end_time,
         status
       FROM reservations
       WHERE start_time < $2
         AND end_time > $1
       ORDER BY start_time`,
      [from, to]
    );

    return rows.map(toReservation);
  }

  async listByTableAndRange(
    tableId: string,
    slot: TimeSlot
  ): Promise<Reservation[]> {
    const { rows } = await pool.query<ReservationRow>(
      `SELECT
         code,
         contact_email,
         customer_name,
         party_size,
         table_id,
         start_time,
         end_time,
         status
       FROM reservations
       WHERE table_id = $1
         AND start_time < $3
         AND end_time > $2
       ORDER BY start_time`,
      [tableId, slot.start, slot.end]
    );

    return rows.map(toReservation);
  }

  async update(reservation: Reservation): Promise<void> {
    await pool.query(
      `UPDATE reservations SET
         contact_email = $2,
         customer_name = $3,
         party_size    = $4,
         table_id      = $5,
         start_time    = $6,
         end_time      = $7,
         status        = $8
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
      ]
    );
  }

  async existsForTable(tableId: string): Promise<boolean> {
    const { rows } = await pool.query(
      `SELECT 1
       FROM reservations
       WHERE table_id = $1
       LIMIT 1`,
      [tableId]
    );
    return rows.length > 0;
  }
}
