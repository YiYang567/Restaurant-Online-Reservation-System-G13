import { describe, it, expect } from "vitest";
import { sameEmail } from "../../../src/application/email.js";

describe("sameEmail", () => {
  it("Ignore case and leading/trailing spaces", () => {
    expect(sameEmail("A@b.com", " a@B.COM ")).toBe(true);
  });
  it("Returns false for different email addresses", () => {
    expect(sameEmail("a@b.com", "c@b.com")).toBe(false);
  });
});
