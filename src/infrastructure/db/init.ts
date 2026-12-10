import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { pool } from "../pool.js";

const schemaPath = fileURLToPath(new URL("./schema.sql", import.meta.url));

async function main(): Promise<void> {
  const sql = await readFile(schemaPath, "utf8");
  await pool.query(sql);
  console.log("Database schema is ready");
  await pool.end();
}

main().catch((error: unknown) => {
  console.error("Failed to initialise the database", error);
  process.exit(1);
});
