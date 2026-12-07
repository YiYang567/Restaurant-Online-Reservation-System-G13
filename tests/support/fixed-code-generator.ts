import type { ReservationCodeGenerator } from "../../src/application/reservation-code-generator.js";
import { ReservationCode } from "../../src/domain/reservation-code.js";

// Returns codes from a fixed list in order, so tests know the code before booking.
// When the list is used up, it generates unique valid codes from a counter.
export class FixedCodeGenerator implements ReservationCodeGenerator {
  private index = 0;
  private counter = 0;

  constructor(private readonly codes: readonly string[] = []) {}

  generate(): ReservationCode {
    const fixed = this.codes[this.index];
    this.index += 1;
    return unwrap(ReservationCode.create(fixed ?? this.fallback()));
  }

  // 8 characters, only from the allowed alphabet, unique per call
  private fallback(): string {
    this.counter += 1;
    const alphabet = ReservationCode.ALPHABET;
    let n = this.counter;
    let s = "";
    for (let i = 0; i < ReservationCode.LENGTH; i++) {
      s = alphabet[n % alphabet.length] + s;
      n = Math.floor(n / alphabet.length);
    }
    return s;
  }
}

function unwrap<T>(
  r: { ok: true; value: T } | { ok: false; error: string },
): T {
  if (!r.ok) throw new Error(r.error);
  return r.value;
}
