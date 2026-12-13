import express, { type ErrorRequestHandler, type Express } from "express";
import swaggerUi from "swagger-ui-express";

import type { CancelReservation } from "../application/use-cases/cancel-reservation.js";
import type { CompleteReservation } from "../application/use-cases/complete-reservation.js";
import type { CreateTable } from "../application/use-cases/create-table.js";
import type { DeleteTable } from "../application/use-cases/delete-table.js";
import type { GetDailyReservations } from "../application/use-cases/get-daily-reservations.js";
import type { GetReservation } from "../application/use-cases/get-reservation.js";
import type { GetTable } from "../application/use-cases/get-table.js";
import type { ListTables } from "../application/use-cases/list-tables.js";
import type { MakeReservation } from "../application/use-cases/make-reservation.js";
import type { MarkNoShow } from "../application/use-cases/mark-no-show.js";
import type { SearchAvailableTables } from "../application/use-cases/search-available-tables.js";
import type { UpdateTable } from "../application/use-cases/update-table.js";

import { openApiDocument } from "./openapi.js";
import { createAvailabilityRouter } from "./routes/availability.js";
import { createReservationsRouter } from "./routes/reservations.js";
import { createStaffTablesRouter } from "./routes/staff-tables.js";
import { createStaffReservationsRouter } from "./routes/staff-reservations.js";

export interface AppDependencies {
  timeZone: string;
  staffToken: string;

  searchAvailableTables: Pick<SearchAvailableTables, "execute">;
  makeReservation: Pick<MakeReservation, "execute">;
  getReservation: Pick<GetReservation, "execute">;
  cancelReservation: Pick<CancelReservation, "execute">;

  createTable: Pick<CreateTable, "execute">;
  getTable: Pick<GetTable, "execute">;
  listTables: Pick<ListTables, "execute">;
  updateTable: Pick<UpdateTable, "execute">;
  deleteTable: Pick<DeleteTable, "execute">;

  getDailyReservations: Pick<GetDailyReservations, "execute">;
  completeReservation: Pick<CompleteReservation, "execute">;
  markNoShow: Pick<MarkNoShow, "execute">;
}

export function createApp(deps: AppDependencies): Express {
  const app = express();

  // Store dependencies for application routes
  app.locals.deps = deps;

  // Parse JSON request bodies
  app.use(express.json());

  // Swagger API documentation
  app.use("/docs", swaggerUi.serve, swaggerUi.setup(openApiDocument));

  // Public availability API
  app.use(
    "/api/v1/availability",
    createAvailabilityRouter(deps.searchAvailableTables, deps.timeZone),
  );

  // Customer reservation API
  app.use(
    "/api/v1/reservations",
    createReservationsRouter(
      deps.makeReservation,
      deps.getReservation,
      deps.cancelReservation,
      deps.timeZone,
    ),
  );

  // Staff table management API
  app.use(
    "/api/v1/staff/tables",
    createStaffTablesRouter(
      {
        createTable: deps.createTable,
        getTable: deps.getTable,
        listTables: deps.listTables,
        updateTable: deps.updateTable,
        deleteTable: deps.deleteTable,
      },
      deps.staffToken,
    ),
  );

  // Staff reservation management API
  app.use(
    "/api/v1/staff/reservations",
    createStaffReservationsRouter(
      {
        getDailyReservations: deps.getDailyReservations,
        completeReservation: deps.completeReservation,
        markNoShow: deps.markNoShow,
      },
      deps.staffToken,
    ),
  );

  // 404 handler
  app.use((_req, res) => {
    res.status(404).json({
      error: {
        code: "NOT_FOUND",
        message: "Resource not found",
        details: [],
      },
    });
  });

  // Central error handler
  const errorHandler: ErrorRequestHandler = (
    error: unknown,
    _req,
    res,
    _next,
  ) => {
    const isInvalidJson =
      error instanceof SyntaxError &&
      "status" in error &&
      error.status === 400 &&
      "type" in error &&
      error.type === "entity.parse.failed";

    if (isInvalidJson) {
      res.status(400).json({
        error: {
          code: "INVALID_JSON",
          message: "Invalid JSON request body",
          details: [],
        },
      });
      return;
    }

    // Errors raised by Express itself (body too large, bad URL encoding, ...)
    // carry their own 4xx status: they are client errors, not server faults.
    const status = (error as { status?: unknown } | null)?.status;

    if (typeof status === "number" && status >= 400 && status < 500) {
      res.status(status).json({
        error: {
          code: status === 413 ? "PAYLOAD_TOO_LARGE" : "BAD_REQUEST",
          message:
            status === 413 ? "Request body is too large" : "Invalid request",
          details: [],
        },
      });
      return;
    }

    console.error("Unhandled API error:", error);

    res.status(500).json({
      error: {
        code: "INTERNAL_SERVER_ERROR",
        message: "Internal server error",
        details: [],
      },
    });
  };

  app.use(errorHandler);

  return app;
}
