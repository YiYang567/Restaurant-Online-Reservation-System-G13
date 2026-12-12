import { PartySize } from "../domain/party-size.js";
import { Reservation } from "../domain/reservation.js";
import { ReservationCode } from "../domain/reservation-code.js";
import type { ReservationStatus } from "../domain/reservation-status.js";
import { TimeSlot } from "../domain/time-slot.js";
import type { DomainResult } from "../domain/domain-result.js";

export type ReservationRow = {
  code: string;
  contact_email: string;
  customer_name: string;
  party_size: number;
  table_id: string;
  start_at: Date; // pg parses TIMESTAMPTZ into Date
  end_at: Date;
  status: string;
};

const STATUSES: readonly string[] = ["Confirmed", "Cancelled", "Completed", "NoShow"];

// Data in the database was validated before it was written, so a failure here
// means corrupted data, not an expected failure -> throw.
function unwrap<T>(result: DomainResult<T>, what: string): T {
  if (!result.ok) {
    throw new Error(`Corrupt ${what} in database: ${result.error}`);
  }
  return result.value;
}

export function reservationFromRow(row: ReservationRow): Reservation {
  if (!STATUSES.includes(row.status)) {
    throw new Error(`Corrupt status in database: ${row.status}`);
  }
  return new Reservation({
    code: unwrap(ReservationCode.create(row.code), "reservation code"),
    contactEmail: row.contact_email,
    customerName: row.customer_name,
    partySize: unwrap(PartySize.create(row.party_size), "party size"),
    tableId: row.table_id,
    slot: unwrap(TimeSlot.create(row.start_at, row.end_at), "time slot"),
    status: row.status as ReservationStatus,
  });
}

export function reservationToParams(r: Reservation): unknown[] {
  return [
    r.code.value,
    r.contactEmail,
    r.customerName,
    r.partySize.value,
    r.tableId,
    r.slot.start,
    r.slot.end,
    r.status,
  ];
}