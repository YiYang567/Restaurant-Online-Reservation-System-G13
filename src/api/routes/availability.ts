import { Router } from "express";
import { z } from "zod";

import type { SearchAvailableTables } from "../../application/use-cases/search-available-tables.js";

import { mapAppError } from "../error-mapper.js";
import { createValidationMiddleware } from "../middleware/validation.js";
import { parseRestaurantDateTime } from "../restaurant-date-time.js";

const availabilityQuerySchema = z.object({
  query: z.object({
    partySize: z
      .string()
      .regex(/^[1-9]\d*$/, "Party size must be a positive number"),
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format"),
    time: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Time must be in HH:MM format"),
  }),
});

export function createAvailabilityRouter(
  searchAvailableTables: Pick<SearchAvailableTables, "execute">,
  timeZone: string,
): Router {
  const router = Router();

  router.get(
    "/",
    createValidationMiddleware(availabilityQuerySchema),
    async (req, res, next) => {
      try {
        const partySize = Number(req.query.partySize);
        const date = String(req.query.date);
        const time = String(req.query.time);

        const dateTimeResult = parseRestaurantDateTime(date, time, timeZone);

        if (!dateTimeResult.ok) {
          res.status(400).json({
            error: {
              code: "INVALID_DATE_TIME",
              message: "Invalid reservation date or time",
              details: [dateTimeResult.error],
            },
          });
          return;
        }

        const result = await searchAvailableTables.execute({
          partySize,
          startAt: dateTimeResult.value,
        });

        if (!result.ok) {
          const mapped = mapAppError(result.error);
          res.status(mapped.status).json(mapped.body);
          return;
        }

        res.status(200).json({
          tables: result.value.map((table) => ({
            id: table.id,
            capacity: table.capacity,
            description: table.description,
            active: table.active,
          })),
        });
      } catch (error) {
        next(error);
      }
    },
  );

  return router;
}
