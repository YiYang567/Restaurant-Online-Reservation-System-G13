import { describe, it, expect } from "vitest";
import { RandomReservationCodeGenerator } from "../../../src/infrastructure/random-reservation-code-generator.js";
import { ReservationCode } from "../../../src/domain/reservation-code.js";

describe("RandomReservationCodeGenerator", () => {
  const generator = new RandomReservationCodeGenerator();

  it("produces 8 characters from the 32-character alphabet", () => {
    for (let i = 0; i < 200; i++) {
      const { value } = generator.generate();
      expect(value).toHaveLength(ReservationCode.LENGTH);
      for (const char of value) {
        expect(ReservationCode.ALPHABET).toContain(char);
      }
    }
  });

  it("does not repeat codes in a sample of 1000", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 1000; i++) seen.add(generator.generate().value);
    expect(seen.size).toBe(1000);
  });
});