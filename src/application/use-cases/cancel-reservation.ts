import { ok, err, type Result } from "../result.js";
import type { AppError } from "../errors.js";
import type { ReservationRepository } from "../reservation-repository.js";
import type { NotificationPort } from "../notification-port.js";
import type { Clock } from "../clock.js";
import { sameEmail } from "../email.js";
import type { Reservation } from "../../domain/reservation.js";
import { ReservationCode } from "../../domain/reservation-code.js";
import type { ReservationPolicy } from "../../domain/reservation-policy.js";

export interface CancelReservationInput {
  readonly code: string;
  readonly contactEmail: string;
}

export class CancelReservation {
  constructor(
    private readonly reservations: ReservationRepository,
    private readonly notification: NotificationPort,
    private readonly clock: Clock,
    private readonly policy: ReservationPolicy,
  ) {}

  async execute(
    input: CancelReservationInput,
  ): Promise<Result<Reservation, AppError>> {
    const code = ReservationCode.create(input.code);
    if (!code.ok) {
      return err({ kind: "NotFound", what: "Reservation" });
    }

    const reservation = await this.reservations.getByCode(code.value.value);
    if (reservation === null) {
      return err({ kind: "NotFound", what: "Reservation" });
    }

    if (!sameEmail(reservation.contactEmail, input.contactEmail)) {
      return err({ kind: "Forbidden" });
    }

    // check status
    if (reservation.status !== "Confirmed") {
      return err({
        kind: "IllegalStatusTransition",
        from: reservation.status,
        to: "Cancelled",
      });
    }

    const cutoff = this.policy.checkCancellation(
      reservation.slot,
      this.clock.now(),
    );
    if (!cutoff.ok) {
      return err({ kind: "InvalidTime", reason: cutoff.error });
    }

    const cancelled = reservation.cancel();
    if (!cancelled.ok) {
      return err({
        kind: "IllegalStatusTransition",
        from: reservation.status,
        to: "Cancelled",
      });
    }

    await this.reservations.update(cancelled.value);

    try {
      await this.notification.reservationCancelled(cancelled.value);
    } catch {}

    return ok(cancelled.value);
  }
}
