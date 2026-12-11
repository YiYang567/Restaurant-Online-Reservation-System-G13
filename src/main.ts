import { randomUUID } from "node:crypto";

import { createApp } from "./api/app.js";

import { CancelReservation } from "./application/use-cases/cancel-reservation.js";
import { CompleteReservation } from "./application/use-cases/complete-reservation.js";
import { CreateTable } from "./application/use-cases/create-table.js";
import { DeleteTable } from "./application/use-cases/delete-table.js";
import { GetDailyReservations } from "./application/use-cases/get-daily-reservations.js";
import { GetReservation } from "./application/use-cases/get-reservation.js";
import { GetTable } from "./application/use-cases/get-table.js";
import { ListTables } from "./application/use-cases/list-tables.js";
import { MakeReservation } from "./application/use-cases/make-reservation.js";
import { MarkNoShow } from "./application/use-cases/mark-no-show.js";
import { SearchAvailableTables } from "./application/use-cases/search-available-tables.js";
import { UpdateTable } from "./application/use-cases/update-table.js";

import { BestFitStrategy } from "./domain/allocation/best-fit-strategy.js";
import { ReservationPolicy } from "./domain/reservation-policy.js";

import { config } from "./infrastructure/config.js";
import { ConsoleNotificationService } from "./infrastructure/console-notification-service.js";
import { PostgresReservationRepository } from "./infrastructure/postgres-reservation-repository.js";
import { PostgresTableRepository } from "./infrastructure/postgres-table-repository.js";
import { pool } from "./infrastructure/pool.js";
import { RandomReservationCodeGenerator } from "./infrastructure/random-reservation-code-generator.js";
import { SystemClock } from "./infrastructure/system-clock.js";

// 1. Create infrastructure dependencies
const tables = new PostgresTableRepository(pool);
const reservations = new PostgresReservationRepository(pool);

const clock = new SystemClock();
const codeGenerator = new RandomReservationCodeGenerator();
const notification = new ConsoleNotificationService();

// 2. Create the table allocation strategy
const strategy = new BestFitStrategy();

// 3. Create reservation policy from configuration
const policyResult = ReservationPolicy.create(config.reservationPolicy);

if (!policyResult.ok) {
  console.error("Invalid reservation policy:", policyResult.error);
  throw new Error("Application cannot start with invalid reservation policy");
}

const policy = policyResult.value;

// 4. Create application use cases
const searchAvailableTables = new SearchAvailableTables(
  tables,
  reservations,
  clock,
  policy,
  strategy,
);

const makeReservation = new MakeReservation(
  tables,
  reservations,
  strategy,
  policy,
  codeGenerator,
  notification,
  clock,
);

const getReservation = new GetReservation(reservations);

const cancelReservation = new CancelReservation(
  reservations,
  notification,
  clock,
  policy,
);

const createTable = new CreateTable(tables, randomUUID);
const getTable = new GetTable(tables);
const listTables = new ListTables(tables);
const updateTable = new UpdateTable(tables);

const deleteTable = new DeleteTable(tables, reservations);

const getDailyReservations = new GetDailyReservations(
  reservations,
  tables,
  policy,
);

const completeReservation = new CompleteReservation(reservations);
const markNoShow = new MarkNoShow(reservations);

// 5. Create the Express application
const app = createApp({
  timeZone: config.reservationPolicy.timeZone,
  staffToken: config.staffToken,

  searchAvailableTables,
  makeReservation,
  getReservation,
  cancelReservation,
  createTable,
  getTable,
  listTables,
  updateTable,
  deleteTable,
  getDailyReservations,
  completeReservation,
  markNoShow,
});

// 6. Start the server
app.listen(config.port, () => {
  console.log(`Restaurant Reservation API is running on port ${config.port}`);
  console.log(`API documentation: http://localhost:${config.port}/docs`);
});
