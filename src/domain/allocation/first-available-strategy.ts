import type { PartySize } from "../party-size.js";
import type { Table } from "../table.js";
import type { TableAllocationStrategy } from "./table-allocation-strategy.js";

// B-6 (NFR-2 demo): a second allocation strategy.
// Keeps the restaurant's own table order (e.g. window tables first) and
// returns every active, free table that is large enough, in that order.
// It does not try to save big tables for big parties like BestFitStrategy does.
export class FirstAvailableStrategy implements TableAllocationStrategy {
  rankCandidates(
    tables: readonly Table[],
    partySize: PartySize,
    occupiedTableIds: ReadonlySet<string>,
  ): Table[] {
    return tables
      .filter((table) => table.active)
      .filter((table) => table.capacity >= partySize.value)
      .filter((table) => !occupiedTableIds.has(table.id));
  }
}