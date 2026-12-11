import { randomInt } from "node:crypto";
import type { ReservationCodeGenerator } from "../application/reservation-code-generator.js";
import { ReservationCode } from "../domain/reservation-code.js";

export class RandomReservationCodeGenerator implements ReservationCodeGenerator {
  generate(): ReservationCode {
    const alphabet = ReservationCode.ALPHABET;
    let value = "";

    for (let i = 0; i < ReservationCode.LENGTH; i++) {
      value += alphabet[randomInt(alphabet.length)];
    }

    const code = ReservationCode.create(value);

    if (!code.ok) {
      // Cannot happen: the characters come from the allowed alphabet
      throw new Error(code.error);
    }

    return code.value;
  }
}
