import { ok, err, type Result } from "../result.js";
import type { AppError } from "../errors.js";
import type { TableRepository } from "../table-repository.js";
import { validateTableFields } from "../table-validation.js";
import type { Table } from "../../domain/table.js";

// PUT semantics: all three fields are required, and the entire resource is replaced.
// The ID comes from the URL and cannot be modified.
// Use unknown to detect missing fields; type validation is performed once by Zod
// at the API layer, and this serves as a second layer of validation.
export interface UpdateTableInput {
  readonly id: string;
  readonly capacity?: number;
  readonly description?: string;
  readonly active?: boolean;
}

export class UpdateTable {
  constructor(private readonly tables: TableRepository) {}

  async execute(input: UpdateTableInput): Promise<Result<Table, AppError>> {
    const { capacity, description, active } = input;

    const missing: string[] = [];
    if (capacity === undefined) missing.push("Capacity is required");
    if (description === undefined) missing.push("Description is required");
    if (active === undefined) missing.push("Active is required");
    if (
      capacity === undefined ||
      description === undefined ||
      active === undefined
    ) {
      return err({ kind: "ValidationFailed", details: missing });
    }
    const fields = validateTableFields({ capacity, description, active });
    if (!fields.ok) {
      return err({ kind: "ValidationFailed", details: fields.error });
    }

    const existing = await this.tables.getById(input.id);
    if (existing === null) {
      return err({ kind: "NotFound", what: "Table" });
    }

    // Only the table itself is replaced; existing reservations are not affected (see design documentation).
    const updated: Table = { id: existing.id, ...fields.value };
    await this.tables.update(updated);
    return ok(updated);
  }
}
