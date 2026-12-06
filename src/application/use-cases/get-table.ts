import { ok, err, type Result } from "../result.js";
import type { AppError } from "../errors.js";
import type { TableRepository } from "../table-repository.js";
import type { Table } from "../../domain/table.js";

export class GetTable {
  constructor(private readonly tables: TableRepository) {}

  async execute(id: string): Promise<Result<Table, AppError>> {
    const table = await this.tables.getById(id);
    if (table === null) {
      return err({ kind: "NotFound", what: "Table" });
    }
    return ok(table);
  }
}
