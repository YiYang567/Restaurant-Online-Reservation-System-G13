import { Router } from "express";
import { z } from "zod";
import type { SearchAvailableTables } from "../../application/use-cases/search-available-tables.js";
import { createValidationMiddleware } from "../middleware/validation.js";
import { mapAppError } from "../error-mapper.js";

const availabilityQuerySchema = z.object({
  query: z.object({
    partySize: z.string().regex(/^\d+$/, "Party size must be a number"),
    startAt: z.iso.datetime(),
  }),
});

export function createAvailabilityRouter(
  searchAvailableTables: Pick<SearchAvailableTables, "execute">,
): Router {
  const router = Router();

  router.get(
    "/",
    createValidationMiddleware(availabilityQuerySchema),
    async (req, res, next) => {
      try {
        const partySize = Number(req.query.partySize);
        const startAt = new Date(String(req.query.startAt));

        const result = await searchAvailableTables.execute({
          partySize,
          startAt,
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
