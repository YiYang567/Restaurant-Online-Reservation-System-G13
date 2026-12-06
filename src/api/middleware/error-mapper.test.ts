import { describe, it, expect } from "vitest";
import { mapAppError } from "../../../src/api/error-mapper.js";

describe("mapAppError", () => {
  it("maps ValidationFailed to 400", () => {
    const result = mapAppError({
      kind: "ValidationFailed",
      details: ["Invalid email"],
    });

    expect(result.status).toBe(400);
    expect(result.body.error.code).toBe("VALIDATION_FAILED");
  });

  it("maps Forbidden to 403", () => {
    const result = mapAppError({ kind: "Forbidden" });

    expect(result.status).toBe(403);
  });

  it("maps NotFound to 404", () => {
    const result = mapAppError({
      kind: "NotFound",
      what: "Reservation",
    });

    expect(result.status).toBe(404);
  });

  it("maps NoTableAvailable to 409", () => {
    const result = mapAppError({ kind: "NoTableAvailable" });

    expect(result.status).toBe(409);
  });

  it("maps IllegalStatusTransition to 409", () => {
    const result = mapAppError({
      kind: "IllegalStatusTransition",
      from: "Confirmed",
      to: "Completed",
    });

    expect(result.status).toBe(409);
  });

  it("maps InvalidTime to 422", () => {
    const result = mapAppError({
      kind: "InvalidTime",
      reason: "Outside operating hours",
    });

    expect(result.status).toBe(422);
  });
});
