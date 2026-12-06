import { describe, it, expect, beforeEach } from "vitest";
import { GetTable } from "../../../src/application/use-cases/get-table.js";
import { InMemoryTableRepository } from "../../support/InMemoryTableRepository.js";
import { makeTable } from "../../support/builders.js";

describe("GetTable", () => {
  let repo: InMemoryTableRepository;
  let useCase: GetTable;

  beforeEach(() => {
    repo = new InMemoryTableRepository();
    useCase = new GetTable(repo);
  });

  it("Returns the table when it is found", async () => {
    const table = makeTable("t1", 4);
    await repo.add(table);
    const result = await useCase.execute("t1");
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value).toEqual(table);
  });

  it("Inactive tables can also be retrieved", async () => {
    await repo.add(makeTable("t1", 4, false));
    const result = await useCase.execute("t1");
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.active).toBe(false);
  });

  it("Table does not exist -> NotFound", async () => {
    const result = await useCase.execute("missing");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.kind).toBe("NotFound");
    }
  });
});
