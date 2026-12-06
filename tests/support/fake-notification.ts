import type { NotificationPort } from "../../src/application/notification-port.js";
import type { Reservation } from "../../src/domain/reservation.js";

export class FakeNotification implements NotificationPort {
  readonly confirmed: Reservation[] = [];
  readonly cancelled: Reservation[] = [];
  failWith: Error | null = null;

  async reservationConfirmed(reservation: Reservation): Promise<void> {
    if (this.failWith) throw this.failWith;
    this.confirmed.push(reservation);
  }

  async reservationCancelled(reservation: Reservation): Promise<void> {
    if (this.failWith) throw this.failWith;
    this.cancelled.push(reservation);
  }
}
