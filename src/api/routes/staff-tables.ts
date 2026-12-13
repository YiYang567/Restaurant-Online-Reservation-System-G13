import { Router } from "express";
import { z } from "zod";

import type { CreateTable } from "../../application/use-cases/create-table.js";
import type { GetTable } from "../../application/use-cases/get-table.js";
import type { ListTables } from "../../application/use-cases/list-tables.js";
import type { UpdateTable } from "../../application/use-cases/update-table.js";
import type { DeleteTable } from "../../application/use-cases/delete-table.js";

import { PartySize } from "../../domain/party-size.js";
import { TABLE_DESCRIPTION_MAX_LENGTH } from "../../application/table-validation.js";

import { mapAppError } from "../error-mapper.js";
import { createStaffAuthMiddleware } from "../middleware/auth.js";
import { createValidationMiddleware } from "../middleware/validation.js";

const descriptionSchema = z
  .string()
  .max(TABLE_DESCRIPTION_MAX_LENGTH)
  .regex(/^\P{Cc}*$/u, "Control characters are not allowed");

const tableFieldsSchema = {
  capacity: z.number().int().min(1).max(PartySize.MAX),
  description: descriptionSchema.optional(),
  active: z.boolean().optional(),
};

const createTableSchema = z.object({
  body: z.object(tableFieldsSchema),
});

const tableIdSchema = z.object({
  params: z.object({
    id: z.string().uuid(),
  }),
});

const updateTableSchema = z.object({
  params: z.object({
    id: z.string().uuid(),
  }),
  body: z.object({
    capacity: z.number().int().min(1).max(PartySize.MAX),
    description: descriptionSchema,
    active: z.boolean(),
  }),
});

export interface StaffTablesDependencies {
  createTable: Pick<CreateTable, "execute">;
  getTable: Pick<GetTable, "execute">;
  listTables: Pick<ListTables, "execute">;
  updateTable: Pick<UpdateTable, "execute">;
  deleteTable: Pick<DeleteTable, "execute">;
}

export function createStaffTablesRouter(
  deps: StaffTablesDependencies,
  staffToken: string,
): Router {
  const router = Router();

  // All staff table endpoints require authentication.
  router.use(createStaffAuthMiddleware(staffToken));

  // Create a table
  router.post(
    "/",
    createValidationMiddleware(createTableSchema),
    async (req, res, next) => {
      try {
        const result = await deps.createTable.execute(req.body);

        if (!result.ok) {
          const mapped = mapAppError(result.error);
          res.status(mapped.status).json(mapped.body);
          return;
        }

        res
          .status(201)
          .location(`/api/v1/staff/tables/${result.value.id}`)
          .json({
            table: result.value,
          });
      } catch (error) {
        next(error);
      }
    },
  );

  // List all tables
  router.get("/", async (_req, res, next) => {
    try {
      const result = await deps.listTables.execute();

      if (!result.ok) {
        const mapped = mapAppError(result.error);
        res.status(mapped.status).json(mapped.body);
        return;
      }

      res.status(200).json({
        tables: result.value,
      });
    } catch (error) {
      next(error);
    }
  });

  // Get one table
  router.get(
    "/:id",
    createValidationMiddleware(tableIdSchema),
    async (req, res, next) => {
      try {
        const result = await deps.getTable.execute(String(req.params.id));

        if (!result.ok) {
          const mapped = mapAppError(result.error);
          res.status(mapped.status).json(mapped.body);
          return;
        }

        res.status(200).json({
          table: result.value,
        });
      } catch (error) {
        next(error);
      }
    },
  );

  // Update a table (PUT: all fields are required)
  router.put(
    "/:id",
    createValidationMiddleware(updateTableSchema),
    async (req, res, next) => {
      try {
        const result = await deps.updateTable.execute({
          id: String(req.params.id),
          capacity: req.body.capacity,
          description: req.body.description,
          active: req.body.active,
        });

        if (!result.ok) {
          const mapped = mapAppError(result.error);
          res.status(mapped.status).json(mapped.body);
          return;
        }

        res.status(200).json({
          table: result.value,
        });
      } catch (error) {
        next(error);
      }
    },
  );

  // Delete a table
  router.delete(
    "/:id",
    createValidationMiddleware(tableIdSchema),
    async (req, res, next) => {
      try {
        const result = await deps.deleteTable.execute(String(req.params.id));

        if (!result.ok) {
          const mapped = mapAppError(result.error);
          res.status(mapped.status).json(mapped.body);
          return;
        }

        res.status(204).send();
      } catch (error) {
        next(error);
      }
    },
  );

  return router;
}
