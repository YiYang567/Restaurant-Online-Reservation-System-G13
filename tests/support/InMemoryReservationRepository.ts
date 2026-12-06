import { err, ok, type Result } from "../../src/application/result.js";
import type { Reservation } from "../../src/domain/reservation.js";
import type { TimeSlot } from "../../src/domain/time-slot.js";
import type { ReservationRepository } from "../../src/application/reservation-repository.js";

export class InMemoryReservationRepository implements ReservationRepository {
  private items = new Map<string, Reservation>();

  //  Confirmed
  async insert(reservation: Reservation): Promise<Result<void, "Conflict">> {
    if (reservation.isActive()) {
      const clash = [...this.items.values()].some(
        (r) =>
          r.isActive() &&
          r.tableId === reservation.tableId &&
          r.slot.overlaps(reservation.slot),
      );
      if (clash) return err("Conflict");
    }
    this.items.set(reservation.code.value, reservation); // if ReservationCode have .value
    return ok(undefined);
  }

  async getByCode(code: string) {
    return this.items.get(code) ?? null;
  }
  async listByRange(from: Date, to: Date): Promise<Reservation[]> {
    return [...this.items.values()]
      .filter(
        (r) =>
          r.slot.start.getTime() >= from.getTime() &&
          r.slot.start.getTime() < to.getTime(),
      )
      .sort(
        (a, b) =>
          a.slot.start.getTime() - b.slot.start.getTime() ||
          a.code.value.localeCompare(b.code.value),
      );
  }

  async listByTableAndRange(tableId: string, slot: TimeSlot) {
    return [...this.items.values()].filter(
      (r) => r.tableId === tableId && r.slot.overlaps(slot),
    );
  }

  async update(reservation: Reservation) {
    this.items.set(reservation.code.value, reservation);
  }
  async existsForTable(tableId: string): Promise<boolean> {
    return [...this.items.values()].some((r) => r.tableId === tableId);
  }
}
