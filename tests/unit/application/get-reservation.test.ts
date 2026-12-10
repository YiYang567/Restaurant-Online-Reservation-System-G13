import { describe, it, expect, beforeEach } from "vitest";
import { GetReservation } from "../../../src/application/use-cases/get-reservation.js";
import { InMemoryReservationRepository } from "../../support/InMemoryReservationRepository.js";
import { makeReservation, makeSlot } from "../../support/builders.js";
import type { Reservation } from "../../../src/domain/reservation.js";

describe("GetReservation", () => {
  let repo: InMemoryReservationRepository;
  let useCase: GetReservation;
  let reservation: Reservation;

  beforeEach(async () => {
    repo = new InMemoryReservationRepository();
    useCase = new GetReservation(repo);
    reservation = makeReservation({
      tableId: "t1",
      slot: makeSlot("2026-12-02T14:00:00Z", "2026-12-02T16:00:00Z"),
      email: "guest@example.com",
    });
    await repo.insert(reservation);
  });

  it("Code and email both match -> Return booking", async () => {
    const result = await useCase.execute({
      code: reservation.code.value,
      contactEmail: "guest@example.com",
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.code.value).toBe(reservation.code.value);
  });

  it("Email address case sensitivity and leading/trailing spaces do not affect matching.", async () => {
    const result = await useCase.execute({
      code: reservation.code.value,
      contactEmail: "  Guest@Example.COM ",
    });
    expect(result.ok).toBe(true);
  });

  it("The booking code can also be found using lowercase letters.", async () => {
    const result = await useCase.execute({
      code: reservation.code.value.toLowerCase(),
      contactEmail: "guest@example.com",
    });
    expect(result.ok).toBe(true);
  });

  it("Email addresses do not match -> Forbidden (NFR-3(2))", async () => {
    const result = await useCase.execute({
      code: reservation.code.value,
      contactEmail: "other@example.com",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe("Forbidden");
  });

  it("Booking code does not exist -> NotFound", async () => {
    const result = await useCase.execute({
      code: "ZZZZZZZZ",
      contactEmail: "guest@example.com",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe("NotFound");
  });

  it("Invalid booking code format -> NotFound,not ValidationFailed", async () => {
    for (const bad of ["", "ABC", "AAAAAAA1", "AAAAAAAAA"]) {
      const result = await useCase.execute({
        code: bad,
        contactEmail: "guest@example.com",
      });
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.kind).toBe("NotFound");
    }
  });

  it("Cancelled bookings can still be viewed (records are retained)", async () => {
    const cancelled = reservation.cancel();
    if (!cancelled.ok) throw new Error(cancelled.error);
    await repo.update(cancelled.value);

    const result = await useCase.execute({
      code: reservation.code.value,
      contactEmail: "guest@example.com",
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.status).toBe("Cancelled");
  });
});
