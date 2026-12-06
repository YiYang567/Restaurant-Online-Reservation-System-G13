import { randomInt } from "node:crypto";

export class RandomReservationCodeGenerator {
  generate(length = 8): string {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

    return Array.from(
      { length },
      () => chars[randomInt(chars.length)],
    ).join("");
  }
}
