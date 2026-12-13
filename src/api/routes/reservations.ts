import { Router, type Response } from "express";
import { z } from "zod";

import type { MakeReservation } from "../../application/use-cases/make-reservation.js";
import type { GetReservation } from "../../application/use-cases/get-reservation.js";
import type { CancelReservation } from "../../application/use-cases/cancel-reservation.js";

import { mapAppError } from "../error-mapper.js";
import { createValidationMiddleware } from "../middleware/validation.js";
import { parseRestaurantDateTime } from "../restaurant-date-time.js";

// Rejects control characters such as \u0000, which PostgreSQL cannot store
const NO_CONTROL_CHARS = /^\P{Cc}*$/u;

const createReservationSchema = z.object({
  body: z.object({
    customerName: z
      .string()
      .max(100)
      .regex(NO_CONTROL_CHARS, "Control characters are not allowed")
      .trim()
      .min(1),
    contactEmail: z.string().email(),
    partySize: z.number().int().positive(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  }),
});

const getReservationSchema = z.object({
  params: z.object({
    code: z.string().min(1),
  }),
  query: z.object({
    contactEmail: z.string().email().optional(),
  }),
});

const cancelReservationSchema = z.object({
  params: z.object({
    code: z.string().min(1),
  }),
  body: z.object({
    status: z.literal("Cancelled"),
    contactEmail: z.string().email().optional(),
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

function getContactEmail(
  queryEmail: unknown,
  bodyEmail: unknown,
  headerEmail: string | undefined,
): string | undefined {
  if (typeof bodyEmail === "string" && bodyEmail.length > 0) {
    return bodyEmail;
  }

  if (typeof queryEmail === "string" && queryEmail.length > 0) {
    return queryEmail;
  }

  if (headerEmail) {
    return headerEmail;
  }

  return undefined;
}

function sendMissingEmail(res: Response): void {
  res.status(400).json({
    error: {
      code: "VALIDATION_FAILED",
      message: "Contact email is required",
      details: ["Provide contactEmail or the X-Contact-Email header"],
    },
  });
}

export function createReservationsRouter(
  makeReservation: Pick<MakeReservation, "execute">,
  getReservation: Pick<GetReservation, "execute">,
  cancelReservation: Pick<CancelReservation, "execute">,
  timeZone: string,
): Router {
  const router = Router();

  // Create a reservation
  router.post(
    "/",
    createValidationMiddleware(createReservationSchema),
    async (req, res, next) => {
      try {
        const { customerName, contactEmail, partySize, date, time } = req.body;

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

        const result = await makeReservation.execute({
          customerName,
          contactEmail,
          partySize,
          start: dateTimeResult.value,
        });

        if (!result.ok) {
          const mapped = mapAppError(result.error);
          res.status(mapped.status).json(mapped.body);
          return;
        }

        const reservation = mapReservation(result.value);

        res
          .status(201)
          .location(`/api/v1/reservations/${reservation.code}`)
          .json({ reservation });
      } catch (error) {
        next(error);
      }
    },
  );

  // Get a reservation
  router.get(
    "/:code",
    createValidationMiddleware(getReservationSchema),
    async (req, res, next) => {
      try {
        const contactEmail = getContactEmail(
          req.query.contactEmail,
          undefined,
          req.get("X-Contact-Email"),
        );

        if (!contactEmail) {
          sendMissingEmail(res);
          return;
        }

        const result = await getReservation.execute({
          code: String(req.params.code),
          contactEmail,
        });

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

  // Cancel a reservation
  router.patch(
    "/:code",
    createValidationMiddleware(cancelReservationSchema),
    async (req, res, next) => {
      try {
        const contactEmail = getContactEmail(
          undefined,
          req.body.contactEmail,
          req.get("X-Contact-Email"),
        );

        if (!contactEmail) {
          sendMissingEmail(res);
          return;
        }

        const result = await cancelReservation.execute({
          code: String(req.params.code),
          contactEmail,
        });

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
