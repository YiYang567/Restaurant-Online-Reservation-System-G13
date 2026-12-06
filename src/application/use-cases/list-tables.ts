import { ok, type Result } from "../result.js";
import type { AppError } from "../errors.js";
import type { TableRepository } from "../table-repository.js";
import type { Table } from "../../domain/table.js";

export class ListTables {
  constructor(private readonly tables: TableRepository) {}

  async execute(): Promise<Result<Table[], AppError>> {
    const all = await this.tables.list();
    const sorted = [...all].sort(
      (a, b) => a.capacity - b.capacity || a.id.localeCompare(b.id),
    );
    return ok(sorted);
  }
}
