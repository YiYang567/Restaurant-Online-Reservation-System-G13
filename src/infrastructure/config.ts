import "dotenv/config";
import { z } from "zod";

const timeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Time must be in HH:MM format");

const timeZoneSchema = z
  .string()
  .min(1)
  .refine((timeZone) => {
    try {
      new Intl.DateTimeFormat("en-US", { timeZone });
      return true;
    } catch {
      return false;
    }
  }, "Invalid time zone");

const configSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),

  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),

  STAFF_TOKEN: z.string().min(1, "STAFF_TOKEN is required"),

  RESERVATION_DURATION_MINUTES: z.coerce.number().int().positive(),

  OPENING_TIME: timeSchema,

  CLOSING_TIME: timeSchema,

  MAX_DAYS_IN_ADVANCE: z.coerce.number().int().positive(),

  CANCELLATION_CUTOFF_HOURS: z.coerce.number().min(0),

  RESTAURANT_TIME_ZONE: timeZoneSchema,
});

const parsedConfig = configSchema.safeParse(process.env);

if (!parsedConfig.success) {
  console.error("Invalid environment configuration:");
  console.error(parsedConfig.error.flatten().fieldErrors);
  throw new Error("Application configuration is invalid");
}

export const config = {
  port: parsedConfig.data.PORT,
  databaseUrl: parsedConfig.data.DATABASE_URL,
  staffToken: parsedConfig.data.STAFF_TOKEN,

  reservationPolicy: {
    durationMinutes: parsedConfig.data.RESERVATION_DURATION_MINUTES,
    openingTime: parsedConfig.data.OPENING_TIME,
    closingTime: parsedConfig.data.CLOSING_TIME,
    maxDaysInAdvance: parsedConfig.data.MAX_DAYS_IN_ADVANCE,
    cancellationCutoffHours: parsedConfig.data.CANCELLATION_CUTOFF_HOURS,
    timeZone: parsedConfig.data.RESTAURANT_TIME_ZONE,
  },
};
