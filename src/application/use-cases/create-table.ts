import { ok, err, type Result } from "../result.js";
import type { AppError } from "../errors.js";
import type { TableRepository } from "../table-repository.js";
import {
  validateTableFields,
  type TableFieldsInput,
} from "../table-validation.js";
import type { Table } from "../../domain/table.js";

export type CreateTableInput = TableFieldsInput;

export class CreateTable {
  constructor(
    private readonly tables: TableRepository,
    private readonly newId: () => string,
  ) {}

  async execute(input: CreateTableInput): Promise<Result<Table, AppError>> {
    const fields = validateTableFields(input);
    if (!fields.ok) {
      return err({ kind: "ValidationFailed", details: fields.error });
    }

    const table: Table = { id: this.newId(), ...fields.value };
    await this.tables.add(table);
    return ok(table);
  }
}
