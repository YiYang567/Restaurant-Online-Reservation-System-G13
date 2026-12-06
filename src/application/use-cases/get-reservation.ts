import { ok, err, type Result } from "../result.js";
import type { AppError } from "../errors.js";
import type { ReservationRepository } from "../reservation-repository.js";
import { sameEmail } from "../email.js";
import type { Reservation } from "../../domain/reservation.js";
import { ReservationCode } from "../../domain/reservation-code.js";

export interface GetReservationInput {
  readonly code: string;
  readonly contactEmail: string;
}

export class GetReservation {
  constructor(private readonly reservations: ReservationRepository) {}

  async execute(
    input: GetReservationInput,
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

    return ok(reservation);
  }
}
