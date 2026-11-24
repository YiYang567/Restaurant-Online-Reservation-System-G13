import { describe, it, expect, beforeEach } from "vitest";
import { SearchAvailableTables } from "../../../src/application/use-cases/search-available-tables.js";
import { InMemoryTableRepository } from "../../support/InMemoryTableRepository.js";
import { InMemoryReservationRepository } from "../../support/InMemoryReservationRepository.js";
import { FakeClock } from "../../support/FakeClock.js";
import { BestFitStrategy } from "../../../src/domain/allocation/best-fit-strategy.js";
import { ReservationPolicy } from "../../../src/domain/reservation-policy.js";
import {
  makeTable,
  makeSlot,
  makeReservation,
} from "../../support/builders.js";

function makePolicy(): ReservationPolicy {
  const result = ReservationPolicy.create({
    durationMinutes: 120,
    openingTime: "11:00",
    closingTime: "22:00",
    maxDaysInAdvance: 30,
    cancellationCutoffHours: 2,
    timeZone: "Europe/Helsinki",
  });
  if (!result.ok) throw new Error(result.error); // 测试配置写错时立刻报错
  return result.value;
}

describe("SearchAvailableTables", () => {
  const now = new Date("2026-12-01T10:00:00Z");
  // 赫尔辛基冬季为 UTC+2：14:00Z = 当地 16:00，预订 16:00-18:00，在营业时间内
  const validStart = new Date("2026-12-02T14:00:00Z");
  // 02:00Z = 当地 04:00，营业时间外
  const closedStart = new Date("2026-12-02T02:00:00Z");
  const slot = () => makeSlot("2026-12-02T14:00:00Z", "2026-12-02T16:00:00Z");

  let tables: InMemoryTableRepository;
  let reservations: InMemoryReservationRepository;
  let useCase: SearchAvailableTables;

  beforeEach(async () => {
    tables = new InMemoryTableRepository();
    reservations = new InMemoryReservationRepository();
    useCase = new SearchAvailableTables(
      tables,
      reservations,
      new FakeClock(now),
      makePolicy(),
      new BestFitStrategy(),
    );
    await tables.add(makeTable("t2", 2));
    await tables.add(makeTable("t4", 4));
    await tables.add(makeTable("t6", 6, false));
  });

  it("人数不是整数 -> ValidationFailed", async () => {
    const result = await useCase.execute({
      partySize: 2.5,
      startAt: validStart,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe("ValidationFailed");
  });

  it("超过 20 人 -> ValidationFailed", async () => {
    const result = await useCase.execute({
      partySize: 21,
      startAt: validStart,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe("ValidationFailed");
  });

  it("营业时间外 -> InvalidTime", async () => {
    const result = await useCase.execute({
      partySize: 2,
      startAt: closedStart,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe("InvalidTime");
  });

  it("过去的时间 -> InvalidTime", async () => {
    const result = await useCase.execute({
      partySize: 2,
      startAt: new Date("2026-11-30T14:00:00Z"),
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe("InvalidTime");
  });

  const ids = (r: { ok: boolean; value?: { id: string }[] }) =>
    r.value?.map((t) => t.id);
  it("返回容量足够的桌子，最小容量在前（BR-1），并排除 inactive", async () => {
    const result = await useCase.execute({ partySize: 2, startAt: validStart });
    expect(ids(result)).toEqual(["t2", "t4"]);
  });

  it("人数 3 时 2 人桌被排除", async () => {
    const result = await useCase.execute({ partySize: 3, startAt: validStart });
    expect(ids(result)).toEqual(["t4"]);
  });

  it("排除该时段有 Confirmed 预订的桌子", async () => {
    await reservations.insert(makeReservation({ tableId: "t2", slot: slot() }));
    const result = await useCase.execute({ partySize: 2, startAt: validStart });
    expect(ids(result)).toEqual(["t4"]);
  });

  it("部分重叠的预订也占用桌子", async () => {
    await reservations.insert(
      makeReservation({
        tableId: "t2",
        slot: makeSlot("2026-12-02T15:00:00Z", "2026-12-02T17:00:00Z"),
      }),
    );
    const result = await useCase.execute({ partySize: 2, startAt: validStart });
    expect(ids(result)).toEqual(["t4"]);
  });

  it("Cancelled / Completed / NoShow 预订不占用桌子", async () => {
    for (const status of ["Cancelled", "Completed", "NoShow"] as const) {
      await reservations.insert(
        makeReservation({ tableId: "t2", slot: slot(), status }),
      );
    }
    const result = await useCase.execute({ partySize: 2, startAt: validStart });
    expect(ids(result)).toEqual(["t2", "t4"]);
  });

  it("相邻时段不冲突（16:00 结束的预订不影响 14:00 开始的搜索）", async () => {
    await reservations.insert(
      makeReservation({
        tableId: "t2",
        slot: makeSlot("2026-12-02T12:00:00Z", "2026-12-02T14:00:00Z"),
      }),
    );
    const result = await useCase.execute({ partySize: 2, startAt: validStart });
    expect(ids(result)).toEqual(["t2", "t4"]);
  });

  it("所有桌子都被占用时返回 ok + 空数组（不是错误）", async () => {
    await reservations.insert(makeReservation({ tableId: "t2", slot: slot() }));
    await reservations.insert(makeReservation({ tableId: "t4", slot: slot() }));
    const result = await useCase.execute({ partySize: 2, startAt: validStart });
    expect(result.ok).toBe(true);
    expect(ids(result)).toEqual([]);
  });

  // 以下用例需要先用 InMemory 仓库放入桌子和预订，
  // 具体写法取决于你在 tests/support 里设计的 add / seed 方法：
  it.todo("返回容量足够的桌子，最小容量在前（BR-1）");
  it.todo("排除 inactive 桌子");
  it.todo("排除该时段有 Confirmed 预订的桌子");
  it.todo("Cancelled 预订不占用桌子");
  it.todo("相邻时段（18:00-20:00 与 20:00-22:00）不冲突");
});
