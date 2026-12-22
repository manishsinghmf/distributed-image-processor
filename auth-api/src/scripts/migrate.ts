import "dotenv/config";
import { readFile } from "node:fs/promises";
import pg from "pg";
import { z } from "zod";

const { DATABASE_URL } = z
  .object({ DATABASE_URL: z.string().url() })
  .parse(process.env);
const pool = new pg.Pool({ connectionString: DATABASE_URL });
try {
  for (const migrationFile of [
    "001_create_auth_tables.sql",
    "002_remove_role.sql",
  ]) {
    const migration = await readFile(
      new URL(`../../migrations/${migrationFile}`, import.meta.url),
      "utf8",
    );
    await pool.query(migration);
  }
  console.log("Auth API database migrations applied.");
} finally {
  await pool.end();
}
