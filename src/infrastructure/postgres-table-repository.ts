import type { TableRepository } from "../application/table-repository.js";
import type { Table } from "../domain/table.js";
import { pool } from "./pool.js";

export class PostgresTableRepository implements TableRepository {
  async add(table: Table): Promise<void> {
    await pool.query(
      `
      INSERT INTO tables (id, capacity, description, active)
      VALUES ($1, $2, $3, $4)
      `,
      [
        table.id,
        table.capacity,
        table.description,
        table.active,
      ],
    );
  }

  async getById(id: string): Promise<Table | null> {
    const result = await pool.query(
      "SELECT * FROM tables WHERE id = $1",
      [id],
    );

    if (result.rows.length === 0) {
      return null;
    }

    return result.rows[0] as Table;
  }

  async list(): Promise<Table[]> {
    const result = await pool.query(
      "SELECT * FROM tables",
    );

    return result.rows as Table[];
  }

  async listActive(): Promise<Table[]> {
    const result = await pool.query(
      "SELECT * FROM tables WHERE active = true",
    );

    return result.rows as Table[];
  }

  async update(table: Table): Promise<void> {
    await pool.query(
      `
      UPDATE tables
      SET capacity = $2,
          description = $3,
          active = $4
      WHERE id = $1
      `,
      [
        table.id,
        table.capacity,
        table.description,
        table.active,
      ],
    );
  }

  async delete(id: string): Promise<void> {
    await pool.query(
      "DELETE FROM tables WHERE id = $1",
      [id],
    );
  }
}
