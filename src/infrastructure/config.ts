import { z } from "zod";

const schema = z.object({
  PORT: z.string(),
  DATABASE_URL: z.string(),
  STAFF_TOKEN: z.string(),
});

export const config = schema.parse(process.env);
