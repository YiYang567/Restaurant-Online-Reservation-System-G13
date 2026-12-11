import { randomInt } from "node:crypto";
import { ReservationCode } from "../domain/reservation-code.js";

export class RandomReservationCodeGenerator {
  generate(): ReservationCode {
    const chars = ReservationCode.ALPHABET;

    const value = Array.from(
      { length: ReservationCode.LENGTH },
      () => chars[randomInt(chars.length)],
    ).join("");

    const result = ReservationCode.create(value);

    if (!result.ok) {
      throw new Error("Failed to generate reservation code");
    }

    return result.value;
  }
}
