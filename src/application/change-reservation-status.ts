import { ok, err, type Result } from "./result.js";
import type { AppError } from "./errors.js";
import type { ReservationRepository } from "./reservation-repository.js";
import type { Reservation } from "../domain/reservation.js";
import type { DomainResult } from "../domain/domain-result.js";
import { ReservationCode } from "../domain/reservation-code.js";

// FR-7 / FR-8 Shared process: Retrieve booking via booking code -> Process through state machine -> Save
export async function changeReservationStatus(
  reservations: ReservationRepository,
  rawCode: string,
  target: "Completed" | "NoShow",
  transition: (reservation: Reservation) => DomainResult<Reservation>,
): Promise<Result<Reservation, AppError>> {
  const code = ReservationCode.create(rawCode);
  if (!code.ok) {
    return err({ kind: "NotFound", what: "Reservation" });
  }

  const reservation = await reservations.getByCode(code.value.value);
  if (reservation === null) {
    return err({ kind: "NotFound", what: "Reservation" });
  }

  const changed = transition(reservation);
  if (!changed.ok) {
    return err({
      kind: "IllegalStatusTransition",
      from: reservation.status,
      to: target,
    });
  }

  await reservations.update(changed.value);
  return ok(changed.value);
}
