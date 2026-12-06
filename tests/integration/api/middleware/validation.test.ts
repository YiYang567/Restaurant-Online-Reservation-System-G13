import express from "express";
import { describe, it, expect } from "vitest";
import request from "supertest";
import { z } from "zod";
import { createValidationMiddleware } from "../../../../src/api/middleware/validation.js";

describe("Request validation middleware", () => {
  const app = express();

  app.use(express.json());

  const schema = z.object({
    body: z.object({
      email: z.email(),
      partySize: z.number().int().min(1).max(20),
    }),
  });

  app.post(
    "/reservations",
    createValidationMiddleware(schema),
    (_req, res) => {
      res.status(200).json({ message: "Validation successful" });
    },
  );

  it("should allow valid request data", async () => {
    const response = await request(app)
      .post("/reservations")
      .send({
        email: "test@example.com",
        partySize: 4,
      });

    expect(response.status).toBe(200);
    expect(response.body.message).toBe("Validation successful");
  });

  it("should return 400 for invalid email", async () => {
    const response = await request(app)
      .post("/reservations")
      .send({
        email: "invalid-email",
        partySize: 4,
      });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_FAILED");
    expect(response.body.error.details.length).toBeGreaterThan(0);
  });

  it("should return 400 for invalid party size", async () => {
    const response = await request(app)
      .post("/reservations")
      .send({
        email: "test@example.com",
        partySize: 0,
      });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_FAILED");
  });
});
