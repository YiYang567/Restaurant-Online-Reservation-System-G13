import type { Table } from "../../src/domain/table.js";
import { Reservation } from "../../src/domain/reservation.js";
import { PartySize } from "../../src/domain/party-size.js";
import { TimeSlot } from "../../src/domain/time-slot.js";
import { ReservationCode } from "../../src/domain/reservation-code.js";
import type { ReservationStatus } from "../../src/domain/reservation-status.js";

const ALPHABET = ReservationCode.ALPHABET;
function unwrap<T>(
  r: { ok: true; value: T } | { ok: false; error: string },
): T {
  if (!r.ok) throw new Error(r.error);
  return r.value;
}
function nextCode(): ReservationCode {
  counter += 1;
  let n = counter;
  let s = "";
  for (let i = 0; i < ReservationCode.LENGTH; i++) {
    s = ALPHABET[n % ALPHABET.length] + s;
    n = Math.floor(n / ALPHABET.length);
  }
  return unwrap(ReservationCode.create(s));
}
export const makeTable = (
  id: string,
  capacity: number,
  active = true,
): Table => ({
  id,
  capacity,
  description: `table ${id}`,
  active,
});

export const makeSlot = (startIso: string, endIso: string): TimeSlot =>
  unwrap(TimeSlot.create(new Date(startIso), new Date(endIso)));

let counter = 0;
export function makeReservation(opts: {
  tableId: string;
  slot: TimeSlot;
  status?: ReservationStatus;
  email?: string;
}): Reservation {
  return new Reservation({
    code: nextCode(),
    contactEmail: opts.email ?? "guest@example.com",
    customerName: "Guest",
    partySize: unwrap(PartySize.create(2)),
    tableId: opts.tableId,
    slot: opts.slot,
    status: opts.status ?? "Confirmed",
  });
}
