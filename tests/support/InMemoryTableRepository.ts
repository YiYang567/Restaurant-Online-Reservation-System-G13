import type { Table } from "../../src/domain/table.js";
import type { TableRepository } from "../../src/application/table-repository.js";

export class InMemoryTableRepository implements TableRepository {
  private items = new Map<string, Table>();

  async add(table: Table) {
    this.items.set(table.id, table);
  }
  async getById(id: string) {
    return this.items.get(id) ?? null;
  }
  async list() {
    return [...this.items.values()];
  }
  async listActive() {
    return [...this.items.values()].filter((t) => t.active);
  }
  async update(table: Table) {
    this.items.set(table.id, table);
  }
  async delete(id: string) {
    this.items.delete(id);
  }
}
