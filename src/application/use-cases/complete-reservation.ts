import type { Result } from "../result.js";
import type { AppError } from "../errors.js";
import type { ReservationRepository } from "../reservation-repository.js";
import { changeReservationStatus } from "../change-reservation-status.js";
import type { Reservation } from "../../domain/reservation.js";

export interface CompleteReservationInput {
  readonly code: string;
}

// FR-7：staff mark the booking as completed
export class CompleteReservation {
  constructor(private readonly reservations: ReservationRepository) {}

  execute(
    input: CompleteReservationInput,
  ): Promise<Result<Reservation, AppError>> {
    return changeReservationStatus(
      this.reservations,
      input.code,
      "Completed",
      (r) => r.complete(),
    );
  }
}
