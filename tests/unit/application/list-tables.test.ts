import { describe, it, expect, beforeEach } from "vitest";
import { ListTables } from "../../../src/application/use-cases/list-tables.js";
import { InMemoryTableRepository } from "../../support/InMemoryTableRepository.js";
import { makeTable } from "../../support/builders.js";

describe("ListTables", () => {
  let repo: InMemoryTableRepository;
  let useCase: ListTables;

  beforeEach(() => {
    repo = new InMemoryTableRepository();
    useCase = new ListTables(repo);
  });

  it("No tables exist -> ok with an empty array", async () => {
    const result = await useCase.execute();
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value).toEqual([]);
  });

  it("Includes inactive tables", async () => {
    await repo.add(makeTable("t1", 2));
    await repo.add(makeTable("t2", 4, false));
    const result = await useCase.execute();
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.map((t) => t.id)).toEqual(["t1", "t2"]);
  });

  it("Sorts by capacity in ascending order, and by ID when capacities are equal", async () => {
    await repo.add(makeTable("b", 4));
    await repo.add(makeTable("c", 2));
    await repo.add(makeTable("a", 4));
    const result = await useCase.execute();
    expect(result.ok).toBe(true);
    if (result.ok)
      expect(result.value.map((t) => t.id)).toEqual(["c", "a", "b"]);
  });
});
