import { Router } from "express";
import { z } from "zod";

import type { GetDailyReservations } from "../../application/use-cases/get-daily-reservations.js";
import type { CompleteReservation } from "../../application/use-cases/complete-reservation.js";
import type { MarkNoShow } from "../../application/use-cases/mark-no-show.js";

import { mapAppError } from "../error-mapper.js";
import { createStaffAuthMiddleware } from "../middleware/auth.js";
import { createValidationMiddleware } from "../middleware/validation.js";

const dailyReservationsSchema = z.object({
  query: z.object({
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format"),
  }),
});

const reservationCodeSchema = z.object({
  params: z.object({
    code: z.string().min(1),
  }),
});

const updateReservationStatusSchema = z.object({
  params: z.object({
    code: z.string().min(1),
  }),
  body: z.object({
    status: z.enum(["Completed", "NoShow"]),
  }),
});

function mapReservation(reservation: {
  code: { value: string };
  contactEmail: string;
  customerName: string;
  partySize: { value: number };
  tableId: string;
  slot: { start: Date; end: Date };
  status: string;
}) {
  return {
    code: reservation.code.value,
    customerName: reservation.customerName,
    contactEmail: reservation.contactEmail,
    partySize: reservation.partySize.value,
    tableId: reservation.tableId,
    slot: {
      start: reservation.slot.start.toISOString(),
      end: reservation.slot.end.toISOString(),
    },
    status: reservation.status,
  };
}

export interface StaffReservationsDependencies {
  getDailyReservations: Pick<GetDailyReservations, "execute">;
  completeReservation: Pick<CompleteReservation, "execute">;
  markNoShow: Pick<MarkNoShow, "execute">;
}

export function createStaffReservationsRouter(
  deps: StaffReservationsDependencies,
  staffToken: string,
): Router {
  const router = Router();

  // All staff reservation endpoints require authentication.
  router.use(createStaffAuthMiddleware(staffToken));

  // Get reservations for one day
  router.get(
    "/",
    createValidationMiddleware(dailyReservationsSchema),
    async (req, res, next) => {
      try {
        const result = await deps.getDailyReservations.execute({
          date: String(req.query.date),
        });

        if (!result.ok) {
          const mapped = mapAppError(result.error);
          res.status(mapped.status).json(mapped.body);
          return;
        }

        res.status(200).json({
          reservations: result.value.map((entry) => ({
            reservation: mapReservation(entry.reservation),
            table: entry.table,
          })),
        });
      } catch (error) {
        next(error);
      }
    },
  );

  // Update reservation status
  router.patch(
    "/:code",
    createValidationMiddleware(updateReservationStatusSchema),
    async (req, res, next) => {
      try {
        const code = String(req.params.code);
        const status = req.body.status;

        const result =
          status === "Completed"
            ? await deps.completeReservation.execute({ code })
            : await deps.markNoShow.execute({ code });

        if (!result.ok) {
          const mapped = mapAppError(result.error);
          res.status(mapped.status).json(mapped.body);
          return;
        }

        res.status(200).json({
          reservation: mapReservation(result.value),
        });
      } catch (error) {
        next(error);
      }
    },
  );

  return router;
}
