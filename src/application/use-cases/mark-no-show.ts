import type { Result } from "../result.js";
import type { AppError } from "../errors.js";
import type { ReservationRepository } from "../reservation-repository.js";
import { changeReservationStatus } from "../change-reservation-status.js";
import type { Reservation } from "../../domain/reservation.js";

export interface MarkNoShowInput {
  readonly code: string;
}

// FR-8：staff Mark reservation as no-show
export class MarkNoShow {
  constructor(private readonly reservations: ReservationRepository) {}

  execute(input: MarkNoShowInput): Promise<Result<Reservation, AppError>> {
    return changeReservationStatus(
      this.reservations,
      input.code,
      "NoShow",
      (r) => r.markNoShow(),
    );
  }
}
