import { ReservationPolicy } from "../../src/domain/reservation-policy.js";

// Default test configuration: 11:00-22:00, 2 hour reservations, 30 day window, 2 hour cutoff
export function makePolicy(
  overrides: Partial<{
    durationMinutes: number;
    openingTime: string;
    closingTime: string;
    maxDaysInAdvance: number;
    cancellationCutoffHours: number;
    timeZone: string;
  }> = {},
): ReservationPolicy {
  const result = ReservationPolicy.create({
    durationMinutes: 120,
    openingTime: "11:00",
    closingTime: "22:00",
    maxDaysInAdvance: 30,
    cancellationCutoffHours: 2,
    timeZone: "Europe/Helsinki",
    ...overrides,
  });
  if (!result.ok) throw new Error(result.error);
  return result.value;
}
