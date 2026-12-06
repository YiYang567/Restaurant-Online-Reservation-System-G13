import express from "express";
import { describe, it, expect } from "vitest";
import request from "supertest";
import { createStaffAuthMiddleware } from "../../../../src/api/middleware/auth.js";

describe("Staff authentication middleware", () => {
  const app = express();

  app.use(
    "/api/v1/staff",
    createStaffAuthMiddleware("test-secret"),
  );

  app.get("/api/v1/staff/test", (_req, res) => {
    res.status(200).json({ message: "Access granted" });
  });

  it("should return 401 when the token is missing", async () => {
    const response = await request(app).get("/api/v1/staff/test");

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHORIZED");
  });

  it("should return 403 when the token is incorrect", async () => {
    const response = await request(app)
      .get("/api/v1/staff/test")
      .set("Authorization", "Bearer wrong-token");

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("FORBIDDEN");
  });

  it("should allow access when the token is correct", async () => {
    const response = await request(app)
      .get("/api/v1/staff/test")
      .set("Authorization", "Bearer test-secret");

    expect(response.status).toBe(200);
    expect(response.body.message).toBe("Access granted");
  });
});
