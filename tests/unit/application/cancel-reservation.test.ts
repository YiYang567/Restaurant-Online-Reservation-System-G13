import { describe, it, expect, beforeEach } from "vitest";
import { CancelReservation } from "../../../src/application/use-cases/cancel-reservation.js";
import { InMemoryReservationRepository } from "../../support/InMemoryReservationRepository.js";
import { FakeClock } from "../../support/FakeClock.js";
import { FakeNotification } from "../../support/fake-notification.js";
import { makeReservation, makeSlot } from "../../support/builders.js";
import { ReservationPolicy } from "../../../src/domain/reservation-policy.js";
import type { Reservation } from "../../../src/domain/reservation.js";
import { makePolicy } from "../../support/policy.js";

/*function makePolicy(): ReservationPolicy {
  const result = ReservationPolicy.create({
    durationMinutes: 120,
    openingTime: "11:00",
    closingTime: "22:00",
    maxDaysInAdvance: 30,
    cancellationCutoffHours: 2,
    timeZone: "Europe/Helsinki",
  });
  if (!result.ok) throw new Error(result.error);
  return result.value;
}*/

describe("CancelReservation", () => {
  const start = "2026-12-02T14:00:00Z";
  const end = "2026-12-02T16:00:00Z";
  const cutoffPoint = new Date("2026-12-02T12:00:00Z"); // 2 hours before the reservation start time

  let repo: InMemoryReservationRepository;
  let clock: FakeClock;
  let notification: FakeNotification;
  let useCase: CancelReservation;
  let reservation: Reservation;

  beforeEach(async () => {
    repo = new InMemoryReservationRepository();
    clock = new FakeClock(new Date("2026-12-01T10:00:00Z"));
    notification = new FakeNotification();
    useCase = new CancelReservation(repo, notification, clock, makePolicy());
    reservation = makeReservation({
      tableId: "t1",
      slot: makeSlot(start, end),
      email: "guest@example.com",
    });
    await repo.insert(reservation);
  });

  const input = (
    over: Partial<{ code: string; contactEmail: string }> = {},
  ) => ({
    code: reservation.code.value,
    contactEmail: "guest@example.com",
    ...over,
  });

  it("Successfully cancels before the cutoff time, changes the status to Cancelled, and retains the record", async () => {
    const result = await useCase.execute(input());
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.status).toBe("Cancelled");

    const stored = await repo.getByCode(reservation.code.value);
    expect(stored?.status).toBe("Cancelled");
  });

  it("Releases the table time slot after cancellation, allowing it to be reserved again (BR-2)", async () => {
    await useCase.execute(input());
    const again = makeReservation({
      tableId: "t1",
      slot: makeSlot(start, end),
    });
    const inserted = await repo.insert(again);
    expect(inserted.ok).toBe(true);
  });

  it("Sends a notification after successful cancellation", async () => {
    await useCase.execute(input());
    expect(notification.cancelled).toHaveLength(1);
    expect(notification.cancelled[0]?.code.value).toBe(reservation.code.value);
  });

  it("Notification failure does not affect the cancellation result", async () => {
    notification.failWith = new Error("smtp down");
    const result = await useCase.execute(input());
    expect(result.ok).toBe(true);
    const stored = await repo.getByCode(reservation.code.value);
    expect(stored?.status).toBe("Cancelled");
  });

  it("Mismatched email -> Forbidden, reservation remains unchanged, and no notification is sent (NFR-3(2))", async () => {
    const result = await useCase.execute(
      input({ contactEmail: "other@example.com" }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe("Forbidden");

    const stored = await repo.getByCode(reservation.code.value);
    expect(stored?.status).toBe("Confirmed");
    expect(notification.cancelled).toHaveLength(0);
  });

  it("Email address comparison is case-insensitive", async () => {
    const result = await useCase.execute(
      input({ contactEmail: " GUEST@Example.com " }),
    );
    expect(result.ok).toBe(true);
  });

  it("Reservation code does not exist -> NotFound", async () => {
    const result = await useCase.execute(input({ code: "ZZZZZZZZ" }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe("NotFound");
  });

  it("Invalid reservation code format -> NotFound", async () => {
    const result = await useCase.execute(input({ code: "abc" }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe("NotFound");
  });

  it("Exactly 2 hours before the reservation start time -> InvalidTime (cancellation must be strictly before the cutoff)", async () => {
    clock.set(cutoffPoint);
    const result = await useCase.execute(input());
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe("InvalidTime");
  });

  it("1 second before the cutoff -> Successful cancellation", async () => {
    clock.set(new Date(cutoffPoint.getTime() - 1000));
    const result = await useCase.execute(input());
    expect(result.ok).toBe(true);
  });

  it("1 second after the cutoff -> InvalidTime, reservation remains Confirmed", async () => {
    clock.set(new Date(cutoffPoint.getTime() + 1000));
    const result = await useCase.execute(input());
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe("InvalidTime");

    const stored = await repo.getByCode(reservation.code.value);
    expect(stored?.status).toBe("Confirmed");
  });

  it("Repeated cancellation -> IllegalStatusTransition", async () => {
    await useCase.execute(input());
    const second = await useCase.execute(input());
    expect(second.ok).toBe(false);
    if (!second.ok) {
      expect(second.error.kind).toBe("IllegalStatusTransition");
      if (second.error.kind === "IllegalStatusTransition") {
        expect(second.error.from).toBe("Cancelled");
        expect(second.error.to).toBe("Cancelled");
      }
    }
  });

  it("A completed reservation cannot be cancelled, even after the cutoff time; returns IllegalStatusTransition", async () => {
    const completed = reservation.complete();
    if (!completed.ok) throw new Error(completed.error);
    await repo.update(completed.value);
    clock.set(new Date(cutoffPoint.getTime() + 1000));

    const result = await useCase.execute(input());
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe("IllegalStatusTransition");
  });
});
