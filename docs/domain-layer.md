# Domain layer (`src/domain`)

Owner: Tran Nguyen (role B). Tasks B-1 – B-6.

## Responsibility

The domain layer holds the business concepts and rules of the reservation system. It is the
innermost layer of the Clean Architecture: **it imports nothing from the other layers or from any
framework** (no Express, no PostgreSQL, no `zod`). Everything here is plain TypeScript, so it changes
only when the business rules change and can be unit tested without a database or a web server.

## Contents

| Kind | Name | File | Purpose |
| --- | --- | --- | --- |
| Entity | `Table` | `table.ts` | A restaurant table: id, capacity, description, active flag |
| Entity | `Reservation` | `reservation.ts` | One booking: code, customer, party size, table, time slot, status |
| Value object | `PartySize` | `party-size.ts` | Number of guests, a whole number from 1 to 20 |
| Value object | `TimeSlot` | `time-slot.ts` | Start and end time; `overlaps()` used for BR-2 (back-to-back slots do not overlap) |
| Value object | `ReservationCode` | `reservation-code.ts` | 8 characters from a 32-character alphabet without I, O, 0 and 1 (NFR-3(3)) |
| Value object | `ReservationStatus` | `reservation-status.ts` | `Confirmed`, `Cancelled`, `Completed`, `NoShow` and the allowed transitions |
| Domain service | `ReservationPolicy` | `reservation-policy.ts` | BR-3: opening hours, advance booking window, fixed duration, cancellation cutoff |
| Strategy | `TableAllocationStrategy` | `allocation/table-allocation-strategy.ts` | Interface: rank the suitable tables, best first |
| Strategy | `BestFitStrategy` | `allocation/best-fit-strategy.ts` | BR-1: smallest table that is large enough |
| Strategy | `FirstAvailableStrategy` | `allocation/first-available-strategy.ts` | Second strategy (B-6): tables in the restaurant's own order |
| Result type | `DomainResult` | `domain-result.ts` | `success(value)` / `failure(error)` for expected failures |

All public types are exported from `src/domain/index.ts`.

## Reservation lifecycle

```mermaid
stateDiagram-v2
  [*] --> Confirmed : reservation created
  Confirmed --> Cancelled : cancel()
  Confirmed --> Completed : complete()
  Confirmed --> NoShow : markNoShow()
  Cancelled --> [*]
  Completed --> [*]
  NoShow --> [*]
```

The allowed transitions are defined in one place, `canTransition()`. An illegal change (for example
cancelling a completed reservation) returns a failure instead of throwing, and the application layer
maps it to `IllegalStatusTransition`. Only a `Confirmed` reservation occupies its table
(`isActive()`), so a cancellation frees the time slot.

## Design decisions in the domain

- **Value objects validate themselves.** `PartySize`, `TimeSlot` and `ReservationCode` have a private
  constructor and a static `create()` factory that returns a `DomainResult`. An invalid value can
  therefore never exist in the system.
- **Immutable entities.** Status changes (`cancel()`, `complete()`, `markNoShow()`) return a **new**
  `Reservation` and leave the original unchanged. This makes the behaviour easy to test and reason about.
- **No hidden clock.** `ReservationPolicy` receives the current time as a parameter (`now`) and checks
  opening hours in the configured time zone (for example `Europe/Helsinki`). The result does not depend
  on the server's clock or time zone, and edge cases can be tested exactly.
- **Strategy pattern for table allocation (BR-1, NFR-2).** The use case depends only on the
  `TableAllocationStrategy` interface. The strategy returns a ranked list, not one table, so
  `MakeReservation` can try the next table if the database reports a conflict.

## Extensibility example (B-6)

`FirstAvailableStrategy` was added later as two **new** files (the strategy and its tests, pull request
#18); no existing file was changed. With the same four bookings the two strategies behave differently:

| Party | BestFitStrategy | FirstAvailableStrategy |
| --- | --- | --- |
| Anna (2) | T3 (2 seats) | W1 (6 seats) |
| Mikko (4) | T4 | W2 |
| Linh (3) | W2 | T4 |
| Sara (6) | W1 | no table |

To switch the strategy in the running application, only the line that creates the strategy in the
composition root (`src/main.ts`) needs to change.

## Tests

Domain unit tests are in `tests/unit/domain/` and run with `npm run test:unit` (no database needed):

| Test file | What it checks |
| --- | --- |
| `value-objects.test.ts` | `PartySize`, `TimeSlot`, `ReservationCode` |
| `reservation.test.ts` | Status changes and `isActive()` |
| `reservation-policy.test.ts` | Opening hours, advance window, cancellation cutoff (edge cases to the minute and second) |
| `best-fit-strategy.test.ts` | BR-1 allocation |
| `first-available-strategy.test.ts` | Second strategy and the comparison scenario above |
