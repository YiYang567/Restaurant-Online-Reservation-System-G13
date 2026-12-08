import { describe, expect, it } from "vitest";
import { PartySize, type Table } from "../../../src/domain/index.js";
import { BestFitStrategy } from "../../../src/domain/allocation/best-fit-strategy.js";
import { FirstAvailableStrategy } from "../../../src/domain/allocation/first-available-strategy.js";
import type { TableAllocationStrategy } from "../../../src/domain/allocation/table-allocation-strategy.js";

function table(id: string, capacity: number, active = true): Table {
  return { id, capacity, description: "", active };
}

function party(size: number): PartySize {
  const result = PartySize.create(size);
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

const ids = (tables: Table[]): string[] => tables.map((t) => t.id);

describe("FirstAvailableStrategy (B-6)", () => {
  const strategy = new FirstAvailableStrategy();

  it("keeps the original table order", () => {
    const tables = [table("W1", 6), table("T2", 2), table("T4", 4)];
    expect(ids(strategy.rankCandidates(tables, party(2), new Set()))).toEqual(["W1", "T2", "T4"]);
  });

  it("skips inactive, too small and occupied tables", () => {
    const tables = [table("A", 8, false), table("B", 2), table("C", 4), table("D", 6)];
    expect(ids(strategy.rankCandidates(tables, party(3), new Set(["C"])))).toEqual(["D"]);
  });

  it("does not change the original list", () => {
    const tables = [table("T6", 6), table("T4", 4)];
    strategy.rankCandidates(tables, party(2), new Set());
    expect(ids(tables)).toEqual(["T6", "T4"]);
  });
});

// Same scenario with both strategies: book one party after another and
// mark the chosen table as occupied (one time slot).
function bookAll(strategy: TableAllocationStrategy): Record<string, string> {
  const tables = [table("W1", 6), table("W2", 4), table("T3", 2), table("T4", 4)];
  const occupied = new Set<string>();
  const result: Record<string, string> = {};
  for (const [customer, size] of [["Anna", 2], ["Mikko", 4], ["Linh", 3], ["Sara", 6]] as const) {
    const best = strategy.rankCandidates(tables, party(size), occupied)[0];
    result[customer] = best ? best.id : "no table";
    if (best) occupied.add(best.id);
  }
  return result;
}

describe("Same scenario, two strategies (B-6, NFR-2)", () => {
  it("BestFitStrategy seats every party", () => {
    expect(bookAll(new BestFitStrategy())).toEqual({ Anna: "T3", Mikko: "T4", Linh: "W2", Sara: "W1" });
  });

  it("FirstAvailableStrategy gives the big table away early, so the party of 6 gets nothing", () => {
    expect(bookAll(new FirstAvailableStrategy())).toEqual({ Anna: "W1", Mikko: "W2", Linh: "T4", Sara: "no table" });
  });
});