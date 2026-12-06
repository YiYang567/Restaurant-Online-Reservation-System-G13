import { ok, err, type Result } from "../result.js";
import type { AppError } from "../errors.js";
import type { ReservationRepository } from "../reservation-repository.js";
import type { TableRepository } from "../table-repository.js";
import type { Reservation } from "../../domain/reservation.js";
import type { Table } from "../../domain/table.js";
import type { ReservationPolicy } from "../../domain/reservation-policy.js";

export interface GetDailyReservationsInput {
  readonly date: string; //
}

export interface DailyReservationEntry {
  readonly reservation: Reservation;
  readonly table: Table | null;
}

export class GetDailyReservations {
  constructor(
    private readonly reservations: ReservationRepository,
    private readonly tables: TableRepository,
    private readonly policy: ReservationPolicy,
  ) {}

  async execute(
    input: GetDailyReservationsInput,
  ): Promise<Result<DailyReservationEntry[], AppError>> {
    const range = this.policy.dayRange(input.date);
    if (!range.ok) {
      return err({ kind: "ValidationFailed", details: [range.error] });
    }

    const [found, allTables] = await Promise.all([
      this.reservations.listByRange(range.value.from, range.value.to),
      this.tables.list(),
    ]);

    const tableById = new Map(allTables.map((t) => [t.id, t]));
    const entries = found.map((reservation) => ({
      reservation,
      table: tableById.get(reservation.tableId) ?? null,
    }));

    entries.sort(
      (a, b) =>
        a.reservation.slot.start.getTime() -
          b.reservation.slot.start.getTime() ||
        a.reservation.tableId.localeCompare(b.reservation.tableId) ||
        a.reservation.code.value.localeCompare(b.reservation.code.value),
    );

    return ok(entries);
  }
}
