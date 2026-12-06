import { describe, it, expect, beforeEach } from "vitest";
import { CompleteReservation } from "../../../src/application/use-cases/complete-reservation.js";
import { MarkNoShow } from "../../../src/application/use-cases/mark-no-show.js";
import { InMemoryReservationRepository } from "../../support/InMemoryReservationRepository.js";
import { makeReservation, makeSlot } from "../../support/builders.js";
import type { ReservationStatus } from "../../../src/domain/reservation-status.js";

const start = "2026-12-02T14:00:00Z";
const end = "2026-12-02T16:00:00Z";

describe.each([
  {
    name: "CompleteReservation",
    target: "Completed" as const,
    make: (r: InMemoryReservationRepository) => new CompleteReservation(r),
  },
  {
    name: "MarkNoShow",
    target: "NoShow" as const,
    make: (r: InMemoryReservationRepository) => new MarkNoShow(r),
  },
])("$name", ({ target, make }) => {
  let repo: InMemoryReservationRepository;
  let useCase: {
    execute(input: {
      code: string;
    }): Promise<
      import("../../../src/application/result.js").Result<
        import("../../../src/domain/reservation.js").Reservation,
        import("../../../src/application/errors.js").AppError
      >
    >;
  };

  beforeEach(() => {
    repo = new InMemoryReservationRepository();
    useCase = make(repo);
  });

  it(`Confirmed -> ${target}，saved`, async () => {
    const reservation = makeReservation({
      tableId: "t1",
      slot: makeSlot(start, end),
    });
    await repo.insert(reservation);

    const result = await useCase.execute({ code: reservation.code.value });

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.status).toBe(target);
    expect((await repo.getByCode(reservation.code.value))?.status).toBe(target);
  });

  it("The booking code can also be found using lowercase letters.", async () => {
    const reservation = makeReservation({
      tableId: "t1",
      slot: makeSlot(start, end),
    });
    await repo.insert(reservation);

    const result = await useCase.execute({
      code: reservation.code.value.toLowerCase(),
    });
    expect(result.ok).toBe(true);
  });

  it.each<ReservationStatus>(["Cancelled", "Completed", "NoShow"])(
    " %s -> IllegalStatusTransition，status not change",
    async (status) => {
      const reservation = makeReservation({
        tableId: "t1",
        slot: makeSlot(start, end),
        status,
      });
      await repo.insert(reservation);

      const result = await useCase.execute({ code: reservation.code.value });

      expect(result.ok).toBe(false);
      if (!result.ok && result.error.kind === "IllegalStatusTransition") {
        expect(result.error.from).toBe(status);
        expect(result.error.to).toBe(target);
      } else {
        expect(result.ok).toBe(true);
      }
      expect((await repo.getByCode(reservation.code.value))?.status).toBe(
        status,
      );
    },
  );

  it("Booking code does not exist -> NotFound", async () => {
    const result = await useCase.execute({ code: "ZZZZZZZZ" });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe("NotFound");
  });

  it("Invalid booking code format -> NotFound", async () => {
    const result = await useCase.execute({ code: "abc" });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe("NotFound");
  });

  it("Once marked, the table time slot is released and becomes available for booking again.（BR-2）", async () => {
    const reservation = makeReservation({
      tableId: "t1",
      slot: makeSlot(start, end),
    });
    await repo.insert(reservation);
    await useCase.execute({ code: reservation.code.value });

    const again = makeReservation({
      tableId: "t1",
      slot: makeSlot(start, end),
    });
    expect((await repo.insert(again)).ok).toBe(true);
  });
});
