import type { TableRepository } from "../application/table-repository.js";
import type { Table } from "../domain/table.js";

export class PostgresTableRepository implements TableRepository {
  async add(table: Table): Promise<void> {
    throw new Error("Not implemented");
  }

  async getById(id: string): Promise<Table | null> {
    throw new Error("Not implemented");
  }

  async list(): Promise<Table[]> {
    throw new Error("Not implemented");
  }

  async listActive(): Promise<Table[]> {
    throw new Error("Not implemented");
  }

  async update(table: Table): Promise<void> {
    throw new Error("Not implemented");
  }

  async delete(id: string): Promise<void> {
    throw new Error("Not implemented");
  }
}
