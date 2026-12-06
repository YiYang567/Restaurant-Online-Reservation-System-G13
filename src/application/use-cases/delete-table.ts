import { ok, err, type Result } from "../result.js";
import type { AppError } from "../errors.js";
import type { TableRepository } from "../table-repository.js";
import type { ReservationRepository } from "../reservation-repository.js";

export class DeleteTable {
  constructor(
    private readonly tables: TableRepository,
    private readonly reservations: ReservationRepository,
  ) {}

  async execute(id: string): Promise<Result<void, AppError>> {
    const table = await this.tables.getById(id);
    if (table === null) {
      return err({ kind: "NotFound", what: "Table" });
    }

    // Any booking records (including those that have been cancelled or completed) cannot be deleted; instead, they should be set to "inactive."
    if (await this.reservations.existsForTable(id)) {
      return err({ kind: "TableHasReservations" });
    }

    await this.tables.delete(id);
    return ok(undefined);
  }
}
