import { describe, it, expect } from "vitest";
import { FixedCodeGenerator } from "../../support/fixed-code-generator.js";

describe("FixedCodeGenerator", () => {
  it("returns the given codes in order", () => {
    const generator = new FixedCodeGenerator(["K7MQ2XRA", "ABCDEFGH"]);
    expect(generator.generate().value).toBe("K7MQ2XRA");
    expect(generator.generate().value).toBe("ABCDEFGH");
  });

  it("keeps producing unique valid codes after the list is used up", () => {
    const generator = new FixedCodeGenerator(["K7MQ2XRA"]);
    generator.generate();
    const seen = new Set<string>();
    for (let i = 0; i < 50; i++) seen.add(generator.generate().value);
    expect(seen.size).toBe(50);
  });

  it("works without any fixed codes", () => {
    const generator = new FixedCodeGenerator();
    expect(generator.generate().value).toHaveLength(8);
  });

  it("throws when a fixed code is invalid, so a wrong test setup fails loudly", () => {
    const generator = new FixedCodeGenerator(["BAD"]);
    expect(() => generator.generate()).toThrow();
  });
});
