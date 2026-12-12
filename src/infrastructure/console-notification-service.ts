import type { NotificationPort } from "../application/notification-port.js";
import type { Reservation } from "../domain/reservation.js";

export class ConsoleNotificationService implements NotificationPort {
  async reservationConfirmed(reservation: Reservation): Promise<void> {
    console.log(
      `[notification] Reservation ${reservation.code.value} confirmed`,
    );
  }

  async reservationCancelled(reservation: Reservation): Promise<void> {
    console.log(
      `[notification] Reservation ${reservation.code.value} cancelled`,
    );
  }
}
