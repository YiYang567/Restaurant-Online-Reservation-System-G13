import { describe, it, expect, beforeEach } from "vitest";
import { CreateTable } from "../../../src/application/use-cases/create-table.js";
import { InMemoryTableRepository } from "../../../tests/support/InMemoryTableRepository.js";

describe("CreateTable", () => {
  let repo: InMemoryTableRepository;
  let useCase: CreateTable;

  beforeEach(() => {
    repo = new InMemoryTableRepository();
    let n = 0;
    useCase = new CreateTable(repo, () => `id-${++n}`);
  });

  it("Successfully creates a table with active=true by default, an empty description, and saves it", async () => {
    const result = await useCase.execute({ capacity: 4 });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toEqual({
      id: "id-1",
      capacity: 4,
      description: "",
      active: true,
    });
    expect(await repo.getById("id-1")).toEqual(result.value);
  });

  it("Can create an inactive table", async () => {
    const result = await useCase.execute({ capacity: 2, active: false });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.active).toBe(false);
  });

  it("Trims leading and trailing whitespace from the description", async () => {
    const result = await useCase.execute({
      capacity: 2,
      description: "  Window table ",
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.description).toBe("Window table");
  });

  it("Generates different IDs for two table creations", async () => {
    const a = await useCase.execute({ capacity: 2 });
    const b = await useCase.execute({ capacity: 2 });
    if (!a.ok || !b.ok) throw new Error("create failed");
    expect(a.value.id).not.toBe(b.value.id);
    expect(await repo.list()).toHaveLength(2);
  });

  it.each([0, -1, 2.5, 21, Number.NaN])(
    "Invalid capacity %s -> ValidationFailed",
    async (capacity) => {
      const result = await useCase.execute({ capacity });
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.kind).toBe("ValidationFailed");
    },
  );

  it("Capacity boundary values 1 and 20 are valid", async () => {
    expect((await useCase.execute({ capacity: 1 })).ok).toBe(true);
    expect((await useCase.execute({ capacity: 20 })).ok).toBe(true);
  });

  it("Description exceeding 200 characters -> ValidationFailed", async () => {
    const result = await useCase.execute({
      capacity: 2,
      description: "x".repeat(201),
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe("ValidationFailed");
  });

  it("Returns multiple validation errors and does not save the table", async () => {
    const result = await useCase.execute({
      capacity: 0,
      description: "x".repeat(201),
    });
    expect(result.ok).toBe(false);
    if (!result.ok && result.error.kind === "ValidationFailed") {
      expect(result.error.details).toHaveLength(2);
    }
    expect(await repo.list()).toHaveLength(0);
  });
});
