import { describe, it, expect } from "vitest";
import request from "supertest";
import { createApp } from "../../../src/api/app.js";

// Mock: successful availability search
const successApp = createApp({
  searchAvailableTables: {
    execute: async () => ({
      ok: true as const,
      value: [],
    }),
  },
});

// Mock: no available table
const errorApp = createApp({
  searchAvailableTables: {
    execute: async () => ({
      ok: false as const,
      error: {
        kind: "NoTableAvailable" as const,
      },
    }),
  },
});

describe("Express application", () => {
  it("should return 404 for an unknown route", async () => {
    const response = await request(successApp).get("/unknown");

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("NOT_FOUND");
    expect(response.body.error.message).toBe("Resource not found");
    expect(response.body.error.details).toEqual([]);
  });

  it("should return 400 for invalid JSON", async () => {
    const response = await request(successApp)
      .post("/unknown")
      .set("Content-Type", "application/json")
      .send('{"name":');

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("INVALID_JSON");
  });

  it("should return 200 for a valid availability request", async () => {
    const response = await request(successApp)
      .get("/api/v1/availability")
      .query({
        partySize: 2,
        startAt: "2026-12-10T18:00:00.000Z",
      });

    expect(response.status).toBe(200);
    expect(response.body.tables).toEqual([]);
  });

  it("should return 400 when availability parameters are missing", async () => {
    const response = await request(successApp).get("/api/v1/availability");

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_FAILED");
  });

  it("should return 409 when no table is available", async () => {
    const response = await request(errorApp).get("/api/v1/availability").query({
      partySize: 2,
      startAt: "2026-12-10T18:00:00.000Z",
    });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("NO_TABLE_AVAILABLE");
  });
});
