import type { ReservationRepository } from "../application/reservation-repository.js";
import type { Reservation } from "../domain/reservation.js";
import type { TimeSlot } from "../domain/time-slot.js";
import type { Result } from "../application/result.js";
import { pool } from "./pool.js";

export class PostgresReservationRepository implements ReservationRepository {
  async insert(reservation: Reservation): Promise<Result<void, "Conflict">> {
    throw new Error("Not implemented");
  }

  async getByCode(code: string): Promise<Reservation | null> {
    throw new Error("Not implemented");
  }

  async listByRange(from: Date, to: Date): Promise<Reservation[]> {
    throw new Error("Not implemented");
  }

  async listByTableAndRange(
    tableId: string,
    slot: TimeSlot,
  ): Promise<Reservation[]> {
    throw new Error("Not implemented");
  }

  async update(reservation: Reservation): Promise<void> {
    throw new Error("Not implemented");
  }

  async existsForTable(tableId: string): Promise<boolean> {
    throw new Error("Not implemented");
  }
}
