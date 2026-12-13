# Architecture

Restaurant Online Reservation System, group G13.

This document describes the structure of the backend, the main architectural decisions and their trade-offs, and evaluates how Clean Architecture worked for this project. Details of the innermost layer are in [domain-layer.md](domain-layer.md).

## 1. Layers and components

The application has four layers. Source code dependencies point only inward.

```mermaid
flowchart TB
  client["API client / Swagger UI"]

  subgraph API["API layer (src/api): interface adapter and web framework"]
    routes["Express routers"]
    guards["Staff auth, Zod validation"]
    mapper["Error mapper"]
    docs["OpenAPI document"]
  end

  subgraph APP["Application layer (src/application)"]
    usecases["Use cases"]
    ports["Ports: TableRepository, ReservationRepository, NotificationPort, Clock, ReservationCodeGenerator"]
  end

  subgraph DOM["Domain layer (src/domain)"]
    entities["Reservation, Table, value objects"]
    rules["ReservationPolicy, TableAllocationStrategy"]
  end

  subgraph INF["Infrastructure layer (src/infrastructure)"]
    repos["PostgreSQL repositories"]
    services["SystemClock, code generator, console notifications"]
    config["Configuration"]
  end

  db[("PostgreSQL")]

  client -->|HTTP and JSON| routes
  routes --> guards
  routes --> mapper
  routes -->|calls| usecases
  usecases -->|uses| ports
  usecases --> entities
  usecases --> rules
  ports -->|refers to| entities
  repos -.->|implements| ports
  services -.->|implements| ports
  repos -->|SQL| db
```

| Layer | Contains | May import |
| --- | --- | --- |
| Domain | Business concepts and rules (BR-1, BR-3, reservation lifecycle) | Nothing outside the domain |
| Application | One class per use case, ports, `Result`, `AppError` | Domain |
| Infrastructure | Implementations of the ports, database schema, configuration | Application, Domain |
| API | HTTP routing, authentication, input validation, error mapping | Application, Domain |

`src/main.ts` is the composition root. It is the only place that knows all concrete classes: it creates them and passes them to each other through constructors.

## 2. Making a reservation

The sequence below covers FR-2, BR-1, BR-2 and BR-3, including the case where another request takes the table first.

```mermaid
sequenceDiagram
  actor C as Customer
  participant R as Reservations router
  participant U as MakeReservation
  participant P as ReservationPolicy
  participant S as AllocationStrategy
  participant Repo as Repositories
  participant DB as PostgreSQL
  participant N as NotificationPort

  C->>R: POST /api/v1/reservations
  R->>R: validate input, convert local time
  R->>U: execute(input)
  U->>P: createSlot(start, now)
  alt time not allowed
    P-->>U: failure
    U-->>R: err(InvalidTime)
    R-->>C: 422
  else time allowed
    P-->>U: TimeSlot
    U->>Repo: active tables and overlapping reservations
    Repo->>DB: SELECT
    U->>S: rankCandidates(tables, partySize, occupied)
    S-->>U: ranked tables
    loop each candidate until an insert succeeds
      U->>Repo: insert(reservation)
      Repo->>DB: INSERT
      DB-->>Repo: ok, or exclusion violation
      Repo-->>U: ok, or Conflict
    end
    alt inserted
      U->>N: reservationConfirmed(reservation)
      U-->>R: ok(reservation)
      R-->>C: 201 with reservation code
    else no candidate left
      U-->>R: err(NoTableAvailable)
      R-->>C: 409
    end
  end
```

## 3. Data model

```mermaid
erDiagram
  RESTAURANT_TABLES ||--o{ RESERVATIONS : "is booked by"
  RESTAURANT_TABLES {
    uuid id PK
    int capacity
    text description
    boolean active
  }
  RESERVATIONS {
    text code PK
    text contact_email
    text customer_name
    int party_size
    uuid table_id FK
    timestamptz start_at
    timestamptz end_at
    text status
  }
```

The constraint `no_double_booking` forbids two `Confirmed` reservations of the same table with overlapping time ranges. The reservation status lifecycle is shown in [domain-layer.md](domain-layer.md#reservation-lifecycle).

## 4. Architectural decisions

### AD-1: Clean Architecture with four layers

**Decision.** Separate domain, application, infrastructure and API code, with dependencies pointing inward.

**Reason.** Table allocation and the reservation lifecycle are the core of the system. They should be testable and changeable without a database or web server. The layers also let four people work in separate directories.

**Alternatives.** A layered MVC application (controller, service, ORM model) needs fewer files and interfaces, but business rules tend to depend on the ORM. A single module per feature is quickest to start, but has weak boundaries.

**Trade-off.** We accept more files, interfaces and mapping code in exchange for isolation.

### AD-2: The database guarantees no double booking

**Decision.** Use a PostgreSQL exclusion constraint. The repository turns the violation into `Conflict`, and the use case tries the next candidate table.

**Reason.** Checking availability and then inserting is not atomic. The constraint holds under concurrent requests and also with several application instances.

**Alternatives.** An in-memory lock works only in one process. `SERIALIZABLE` transactions need retry handling for serialization failures. Explicit row locks on the table add locking logic to the use case or repository. A unique constraint on fixed time slots cannot express freely overlapping intervals.

**Trade-off.** The final guarantee of a business rule (BR-2) lives in infrastructure and depends on PostgreSQL features. In-memory test repositories have to imitate it, so it is also tested against a real database.

### AD-3: Expected failures are return values

**Decision.** The domain returns `DomainResult`, use cases return `Result<T, AppError>`, and only the API layer maps errors to HTTP status codes.

**Reason.** The possible failures are visible in the type signatures, and the error mapper handles every `AppError` kind in one place.

**Alternatives.** Throwing domain exceptions is shorter, but the signatures do not show what can fail. A library such as `neverthrow` offers more operators, but adds a dependency to the inner layers.

**Trade-off.** Callers must check each result, and domain errors have to be translated into application errors. Unexpected errors, such as a lost database connection, are still thrown.

### AD-4: Table allocation is a strategy that returns a ranked list

**Decision.** `TableAllocationStrategy` ranks all suitable tables. `BestFitStrategy` is used by default.

**Reason.** A new rule can be added as a new class (NFR-2), and the ranked list supports the retry in AD-2.

**Alternatives.** Hard-coding best fit in the use case is simpler but requires editing it for every new rule. Returning a single table would require asking the strategy again after each conflict.

**Trade-off.** One extra abstraction for a rule that currently has one production implementation.

### AD-5: Manual dependency injection

**Decision.** Construct all objects by hand in `main.ts` and inject them through constructors.

**Reason.** The object graph is small, the wiring is type-checked and there is nothing hidden.

**Alternatives.** A container such as InversifyJS or tsyringe automates wiring, but typically needs decorators or registration tokens.

**Trade-off.** `main.ts` grows with every new use case.

### AD-6: SQL with `pg`, no ORM

**Decision.** Write parameterised SQL in repository classes and map rows with mapper functions.

**Reason.** The exclusion constraint and range overlap are PostgreSQL features that are clearest in SQL.

**Alternatives.** Prisma or TypeORM reduce mapping code and provide migrations, but this constraint would still need custom SQL.

**Trade-off.** Mappers are maintained by hand, and there is no migration tool: `db:init` only creates objects that are missing.

### AD-7: Lightweight authentication

**Decision.** Staff use one shared bearer token. Customers use a random reservation code together with their e-mail address.

**Reason.** Matches the project scope; customers need no account.

**Alternatives.** User accounts with JWT or sessions give individual identity, roles and revocation, but need user management and password handling.

**Trade-off.** Staff actions cannot be traced to a person, and changing the token affects everyone. There is no rate limiting.

### AD-8: Booking rules come from configuration

**Decision.** Opening hours, duration, advance window, cancellation cutoff and time zone are environment variables, passed to `ReservationPolicy`.

**Reason.** The rules change rarely and no administration interface is in scope.

**Alternatives.** Storing them in the database with a staff API allows changes at runtime and per-weekday hours.

**Trade-off.** A change requires a restart, and every day has the same hours.

## 5. Evaluation of Clean Architecture in this project

### Benefits

- **Fast tests without infrastructure.** Domain and application tests run with in-memory doubles, a fake clock and a fixed code generator. Time-dependent rules can be tested exactly.
- **Extension by adding code.** `FirstAvailableStrategy` was added as new files. Switching to it changes the wiring in `main.ts`, not the use cases.
- **Changes stay local.** The fix that turned certain `500` responses into `4xx` changed only the API layer and its tests.
- **Parallel work.** Once the domain types and ports were agreed, each layer could be developed against them.

### Drawbacks

- **More code for simple operations.** `GetTable` or `ListTables` pass through a router, a use case and a repository while adding little logic.
- **Translation between layers.** Rows are mapped to domain objects, domain failures to `AppError`, and entities to JSON responses.
- **Upfront coordination.** The contracts had to exist before the outer layers could be completed.
- **Boundaries do not remove all problems.** The architecture did not prevent the issues listed below.

### Current weaknesses

| Weakness | Possible improvement |
| --- | --- |
| Occupied tables are calculated in both `SearchAvailableTables` and `MakeReservation`, with one query per table | A shared service and one repository query for all occupied table ids |
| A status update does not check the previous status, so two simultaneous changes can both succeed | Update only if the status is unchanged, and return `Conflict` otherwise |
| Response mapping is repeated in two routers | A shared presenter function |
| Domain entities are returned from use cases to the API layer | Output models per use case, at the cost of more mapping |

### Conclusion

For a system of this size, Clean Architecture costs more code than a simple layered application. It paid off where the logic is interesting: allocation, timing rules and the lifecycle are isolated and well tested. For the plain table management operations the extra layers give little benefit. We would use it again if the rules or integrations were expected to grow, for example with real notifications or combined tables, and choose a simpler structure for a pure data maintenance service.