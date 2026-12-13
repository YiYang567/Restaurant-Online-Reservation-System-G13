import { beforeEach, describe, it, expect, vi } from "vitest";
import request from "supertest";

import { createApp, type AppDependencies } from "../../../src/api/app.js";

const STAFF_TOKEN = "test-staff-token";

const testTable = {
  id: "550e8400-e29b-41d4-a716-446655440000",
  capacity: 4,
  description: "Window table",
  active: true,
};

const testReservation = {
  code: { value: "TEST-CODE" },
  contactEmail: "customer@example.com",
  customerName: "Test Customer",
  partySize: { value: 2 },
  tableId: testTable.id,
  slot: {
    start: new Date("2026-12-15T16:30:00.000Z"),
    end: new Date("2026-12-15T18:30:00.000Z"),
  },
  status: "Confirmed",
};

const completeReservationExecute = vi.fn(async () => ({
  ok: true as const,
  value: testReservation,
}));

const markNoShowExecute = vi.fn(async () => ({
  ok: true as const,
  value: {
    ...testReservation,
    status: "NoShow",
  },
}));

// Mock dependencies for API integration tests
const successDependencies = {
  timeZone: "Europe/Helsinki",
  staffToken: STAFF_TOKEN,

  searchAvailableTables: {
    execute: async () => ({
      ok: true as const,
      value: [],
    }),
  },

  makeReservation: {
    execute: async () => ({
      ok: true as const,
      value: {},
    }),
  },

  getReservation: {
    execute: async () => ({
      ok: true as const,
      value: {},
    }),
  },

  cancelReservation: {
    execute: async () => ({
      ok: true as const,
      value: {},
    }),
  },

  createTable: {
    execute: async () => ({
      ok: true as const,
      value: testTable,
    }),
  },

  getTable: {
    execute: async () => ({
      ok: true as const,
      value: testTable,
    }),
  },

  listTables: {
    execute: async () => ({
      ok: true as const,
      value: [testTable],
    }),
  },

  updateTable: {
    execute: async () => ({
      ok: true as const,
      value: {
        ...testTable,
        capacity: 6,
        description: "Updated table",
      },
    }),
  },

  deleteTable: {
    execute: async () => ({
      ok: true as const,
      value: undefined,
    }),
  },

  getDailyReservations: {
    execute: async () => ({
      ok: true as const,
      value: [
        {
          reservation: testReservation,
          table: testTable,
        },
      ],
    }),
  },

  completeReservation: {
    execute: completeReservationExecute,
  },

  markNoShow: {
    execute: markNoShowExecute,
  },
} as unknown as AppDependencies;

const successApp = createApp(successDependencies);

// Mock: no available table
const errorDependencies = {
  ...successDependencies,
  searchAvailableTables: {
    execute: async () => ({
      ok: false as const,
      error: {
        kind: "NoTableAvailable" as const,
      },
    }),
  },
} as unknown as AppDependencies;

const errorApp = createApp(errorDependencies);

beforeEach(() => {
  vi.clearAllMocks();
});

describe("Express application", () => {
  it("should return 404 for an unknown route", async () => {
    const response = await request(successApp).get("/unknown");

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("NOT_FOUND");
    expect(response.body.error.message).toBe("Resource not found");
    expect(response.body.error.details).toEqual([]);
  });

  it("should return 413 for a too large request body", async () => {
    const response = await request(successApp)
      .post("/api/v1/reservations")
      .send({ customerName: "x".repeat(200_000) });

    expect(response.status).toBe(413);
  });

  it("should return 400 for a badly encoded URL", async () => {
    const response = await request(successApp).get("/api/v1/reservations/%E0%A4%A");

    expect(response.status).toBe(400);
  });

  it.each(["x".repeat(101), "a\u0000b"])(
    "should return 400 for an invalid customer name",
    async (customerName) => {
      const response = await request(successApp).post("/api/v1/reservations").send({
        customerName,
        contactEmail: "anna@example.com",
        partySize: 2,
        date: "2026-12-20",
        time: "18:00",
      });

      expect(response.status).toBe(400);
    },
  );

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
        date: "2026-12-15",
        time: "18:30",
      });

    expect(response.status).toBe(200);
    expect(response.body.tables).toEqual([]);
  });

  it("should return 400 when availability parameters are missing", async () => {
    const response = await request(successApp).get("/api/v1/availability");

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_FAILED");
  });

  it("should return 400 when the local time does not exist", async () => {
    const response = await request(successApp)
      .get("/api/v1/availability")
      .query({
        partySize: 2,
        date: "2026-03-29",
        time: "03:30",
      });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("INVALID_DATE_TIME");
  });

  it("should return 409 when no table is available", async () => {
    const response = await request(errorApp).get("/api/v1/availability").query({
      partySize: 2,
      date: "2026-12-15",
      time: "18:30",
    });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("NO_TABLE_AVAILABLE");
  });

  // Staff table API tests

  it("should return 401 when staff token is missing", async () => {
    const response = await request(successApp).get("/api/v1/staff/tables");

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHORIZED");
  });

  it("should return 403 when staff token is incorrect", async () => {
    const response = await request(successApp)
      .get("/api/v1/staff/tables")
      .set("Authorization", "Bearer wrong-token");

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("FORBIDDEN");
  });

  it("should return 200 and list tables with a valid token", async () => {
    const response = await request(successApp)
      .get("/api/v1/staff/tables")
      .set("Authorization", `Bearer ${STAFF_TOKEN}`);

    expect(response.status).toBe(200);
    expect(response.body.tables).toEqual([testTable]);
  });

  it("should return 201 when creating a table", async () => {
    const response = await request(successApp)
      .post("/api/v1/staff/tables")
      .set("Authorization", `Bearer ${STAFF_TOKEN}`)
      .send({
        capacity: 4,
        description: "Window table",
      });

    expect(response.status).toBe(201);
    expect(response.body.table).toEqual(testTable);
    expect(response.headers.location).toBe(
      `/api/v1/staff/tables/${testTable.id}`,
    );
  });

  it("should return 200 when getting one table", async () => {
    const response = await request(successApp)
      .get(`/api/v1/staff/tables/${testTable.id}`)
      .set("Authorization", `Bearer ${STAFF_TOKEN}`);

    expect(response.status).toBe(200);
    expect(response.body.table).toEqual(testTable);
  });

  it("should return 200 when updating a table", async () => {
    const response = await request(successApp)
      .put(`/api/v1/staff/tables/${testTable.id}`)
      .set("Authorization", `Bearer ${STAFF_TOKEN}`)
      .send({
        capacity: 6,
        description: "Updated table",
        active: true,
      });

    expect(response.status).toBe(200);
    expect(response.body.table.capacity).toBe(6);
    expect(response.body.table.description).toBe("Updated table");
  });

  it("should return 400 when updating a table without all required fields", async () => {
    const response = await request(successApp)
      .put(`/api/v1/staff/tables/${testTable.id}`)
      .set("Authorization", `Bearer ${STAFF_TOKEN}`)
      .send({
        capacity: 6,
      });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_FAILED");
  });

  it("should return 204 when deleting a table", async () => {
    const response = await request(successApp)
      .delete(`/api/v1/staff/tables/${testTable.id}`)
      .set("Authorization", `Bearer ${STAFF_TOKEN}`);

    expect(response.status).toBe(204);
  });

  it("should return 400 when the table ID is not a valid UUID", async () => {
    const response = await request(successApp)
      .get("/api/v1/staff/tables/not-a-uuid")
      .set("Authorization", `Bearer ${STAFF_TOKEN}`);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_FAILED");
  });

  // Staff reservation API tests

  it("should return 401 when staff token is missing for reservations", async () => {
    const response = await request(successApp)
      .get("/api/v1/staff/reservations")
      .query({ date: "2026-12-15" });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHORIZED");
  });

  it("should return 200 and list daily reservations with a valid token", async () => {
    const response = await request(successApp)
      .get("/api/v1/staff/reservations")
      .set("Authorization", `Bearer ${STAFF_TOKEN}`)
      .query({ date: "2026-12-15" });

    expect(response.status).toBe(200);
    expect(response.body.reservations).toHaveLength(1);
    expect(response.body.reservations[0].reservation.code).toBe("TEST-CODE");
    expect(response.body.reservations[0].reservation.customerName).toBe(
      "Test Customer",
    );
    expect(response.body.reservations[0].table).toEqual(testTable);
  });

  it("should return 200 and complete a reservation", async () => {
    const response = await request(successApp)
      .patch("/api/v1/staff/reservations/TEST-CODE")
      .set("Authorization", `Bearer ${STAFF_TOKEN}`)
      .send({ status: "Completed" });

    expect(response.status).toBe(200);
    expect(response.body.reservation.status).toBe("Confirmed");
    expect(completeReservationExecute).toHaveBeenCalledWith({
      code: "TEST-CODE",
    });
  });

  it("should return 200 and mark a reservation as no-show", async () => {
    const response = await request(successApp)
      .patch("/api/v1/staff/reservations/TEST-CODE")
      .set("Authorization", `Bearer ${STAFF_TOKEN}`)
      .send({ status: "NoShow" });

    expect(response.status).toBe(200);
    expect(response.body.reservation.status).toBe("NoShow");
    expect(markNoShowExecute).toHaveBeenCalledWith({
      code: "TEST-CODE",
    });
  });

  it("should return 400 when staff tries to set Cancelled status", async () => {
    const response = await request(successApp)
      .patch("/api/v1/staff/reservations/TEST-CODE")
      .set("Authorization", `Bearer ${STAFF_TOKEN}`)
      .send({ status: "Cancelled" });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_FAILED");
  });

  it("should return 400 when the daily reservation date format is invalid", async () => {
    const response = await request(successApp)
      .get("/api/v1/staff/reservations")
      .set("Authorization", `Bearer ${STAFF_TOKEN}`)
      .query({ date: "15-12-2026" });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_FAILED");
  });
});
