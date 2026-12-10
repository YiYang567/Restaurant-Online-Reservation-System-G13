import type { Pool } from "pg";
import type { TableRepository } from "../application/table-repository.js";
import type { Table } from "../domain/table.js";
import { pool as defaultPool } from "./pool.js";

const COLUMNS = "id, capacity, description, active";

export class PostgresTableRepository implements TableRepository {
  constructor(private readonly pool: Pool = defaultPool) {}

  async add(table: Table): Promise<void> {
    await this.pool.query(
      `INSERT INTO restaurant_tables (${COLUMNS}) VALUES ($1, $2, $3, $4)`,
      [table.id, table.capacity, table.description, table.active],
    );
  }

  async getById(id: string): Promise<Table | null> {
    try {
      const result = await this.pool.query<Table>(
        `SELECT ${COLUMNS} FROM restaurant_tables WHERE id = $1`,
        [id],
      );
      return result.rows[0] ?? null;
    } catch (error) {
      // 22P02 = invalid_text_representation (id is not a valid UUID)
      if ((error as { code?: string }).code === "22P02") return null;
      throw error;
    }
  }

  async list(): Promise<Table[]> {
    const result = await this.pool.query<Table>(
      `SELECT ${COLUMNS} FROM restaurant_tables ORDER BY capacity, id`,
    );
    return result.rows;
  }

  async listActive(): Promise<Table[]> {
    const result = await this.pool.query<Table>(
      `SELECT ${COLUMNS} FROM restaurant_tables WHERE active = true ORDER BY capacity, id`,
    );
    return result.rows;
  }

  async update(table: Table): Promise<void> {
    await this.pool.query(
      `UPDATE restaurant_tables SET capacity = $2, description = $3, active = $4 WHERE id = $1`,
      [table.id, table.capacity, table.description, table.active],
    );
  }

  async delete(id: string): Promise<void> {
    await this.pool.query("DELETE FROM restaurant_tables WHERE id = $1", [id]);
  }
}
