import type { NotificationPort } from "../application/notification-port.js";
import type { Reservation } from "../domain/reservation.js";

export class ConsoleNotificationService implements NotificationPort {
  async reservationConfirmed(reservation: Reservation): Promise<void> {
    console.log("Reservation confirmed:", {
      code: reservation.code.value,
      customerName: reservation.customerName,
      contactEmail: reservation.contactEmail,
      partySize: reservation.partySize.value,
      tableId: reservation.tableId,
    });
  }

  async reservationCancelled(reservation: Reservation): Promise<void> {
    console.log("Reservation cancelled:", {
      code: reservation.code.value,
      customerName: reservation.customerName,
      contactEmail: reservation.contactEmail,
      partySize: reservation.partySize.value,
      tableId: reservation.tableId,
    });
  }
}
