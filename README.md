# Restaurant Online Reservation System

A backend that exposes a documented REST API for a single restaurant's table reservations.
Built with TypeScript, Node.js, Express and PostgreSQL, following Clean Architecture.

Software Architecture project, group G13: Yang Yi, Wang Jia, Nguyen Tran, Pham Vu.

## Contents

- [Project overview](#project-overview)
- [Installation](#installation)
- [Configuration](#configuration)
- [Running the application](#running-the-application)
- [API access](#api-access)
- [Testing](#testing)
- [Assumptions](#assumptions)
- [Limitations](#limitations)

## Project overview

There is no graphical front end. The API is demonstrated and tested through Swagger/OpenAPI.

| User | Can |
| --- | --- |
| Customer | Search for available tables; make, view and cancel a reservation |
| Restaurant staff | Create, view, update and delete tables; view the daily reservation list; mark reservations as completed or no-show |

Main business rules:

- **Best fit:** the smallest active, free table that is large enough is chosen.
- **No double booking:** enforced by a PostgreSQL exclusion constraint, also under concurrent requests.
- **Timing:** reservations have a fixed duration, must lie within opening hours and the advance booking window, and can be cancelled only before the cutoff.

### Architecture

| Layer | Directory | Responsibility | Depends on |
| --- | --- | --- | --- |
| Domain | `src/domain` | Entities, value objects, business rules, allocation strategies | Nothing |
| Application | `src/application` | Use cases, `Result` type, ports (interfaces) | Domain |
| Infrastructure | `src/infrastructure` | PostgreSQL repositories, configuration, clock, notifications | Application, Domain |
| API | `src/api` | Express routes, validation, authentication, error mapping, OpenAPI | Application, Domain |

Dependencies point inward only. `src/main.ts` is the composition root that wires the layers together.

More documentation: [Domain layer](docs/domain-layer.md) · [Team division guide](docs/team-guide.md)

## Installation

### Prerequisites

- [Node.js](https://nodejs.org/) **22.12 or newer** (includes npm)
- [Docker](https://www.docker.com/) with Docker Compose, for the local PostgreSQL 16 database
- Git

Without Docker you can use your own PostgreSQL server. Point `DATABASE_URL` at it. The database user must be allowed to create the `btree_gist` extension.

### Get the code

```bash
git clone https://github.com/YiYang567/Restaurant-Online-Reservation-System-G13.git
cd Restaurant-Online-Reservation-System-G13
npm install
```

## Configuration

Create a `.env` file from the example. It is ignored by Git.

```bash
cp .env.example .env          # macOS / Linux
copy .env.example .env        # Windows
```

| Variable | Example | Meaning |
| --- | --- | --- |
| `PORT` | `3000` | HTTP port (optional, default 3000) |
| `DATABASE_URL` | `postgresql://user:password@localhost:5432/reservations` | PostgreSQL connection string |
| `STAFF_TOKEN` | `change-me` | Secret for the staff endpoints. Use your own value outside local testing |
| `RESERVATION_DURATION_MINUTES` | `120` | Length of every reservation |
| `OPENING_TIME` | `11:00` | Opening time (`HH:MM`) |
| `CLOSING_TIME` | `22:00` | Closing time (`HH:MM`); reservations must end by then |
| `MAX_DAYS_IN_ADVANCE` | `30` | How far ahead a reservation can be made |
| `CANCELLATION_CUTOFF_HOURS` | `2` | Cancellation is possible only more than this many hours before the start |
| `RESTAURANT_TIME_ZONE` | `Europe/Helsinki` | Time zone of all dates and times in requests |

All variables except `PORT` are required. The application stops at startup if the configuration is invalid.

The database credentials in `docker-compose.yml` and `.env.example` are for local development only.

## Running the application

```bash
docker compose up -d --wait   # 1. start PostgreSQL and wait until it is ready
npm run db:init               # 2. create the database schema
npm run dev                   # 3. start the API (restarts on file changes)
```

To run the compiled version instead of step 3:

```bash
npm run build
npm start
```

The API is then available at `http://localhost:3000`. Stop the database with `docker compose down`; the data is kept in a Docker volume.

A new database has **no tables**, so create at least one through the staff API before searching or booking.

## API access

| What | Where |
| --- | --- |
| Base URL | `http://localhost:3000/api/v1` |
| Interactive documentation (Swagger UI) | `http://localhost:3000/docs` |

### Authentication

- **Staff endpoints** need the header `Authorization: Bearer <STAFF_TOKEN>`. In Swagger UI, click **Authorize** and enter the token without the word `Bearer`. A missing token gives `401`, a wrong one `403`.
- **Customers** have no account. To view or cancel a reservation they need its reservation code and the contact e-mail, sent in the `X-Contact-Email` header.

### Endpoints

| Method | Path (after `/api/v1`) | Purpose | Access |
| --- | --- | --- | --- |
| GET | `/availability?partySize=&date=&time=` | Search available tables | Public |
| POST | `/reservations` | Make a reservation | Public |
| GET | `/reservations/{code}` | View a reservation | Code + e-mail |
| PATCH | `/reservations/{code}` | Cancel: `{"status":"Cancelled"}` | Code + e-mail |
| POST | `/staff/tables` | Create a table | Staff |
| GET | `/staff/tables` | List tables | Staff |
| GET | `/staff/tables/{id}` | View a table | Staff |
| PUT | `/staff/tables/{id}` | Replace a table (`capacity`, `description`, `active`) | Staff |
| DELETE | `/staff/tables/{id}` | Delete a table that has no reservations | Staff |
| GET | `/staff/reservations?date=` | Daily reservation list | Staff |
| PATCH | `/staff/reservations/{code}` | `{"status":"Completed"}` or `{"status":"NoShow"}` | Staff |

Dates use `YYYY-MM-DD` and times `HH:MM`, both in the restaurant's time zone. Timestamps in responses are in UTC.

### Example

The commands use bash syntax. On Windows, use Git Bash or Swagger UI. Replace `<date>` with a future date within the booking window, and `<code>` with the code returned in step 2.

```bash
# 1. Staff: create a table
curl -X POST http://localhost:3000/api/v1/staff/tables \
  -H "Authorization: Bearer change-me" -H "Content-Type: application/json" \
  -d '{"capacity":4,"description":"Window table"}'

# 2. Customer: make a reservation
curl -X POST http://localhost:3000/api/v1/reservations \
  -H "Content-Type: application/json" \
  -d '{"customerName":"Anna","contactEmail":"anna@example.com","partySize":2,"date":"<date>","time":"18:00"}'

# 3. Customer: view it
curl http://localhost:3000/api/v1/reservations/<code> \
  -H "X-Contact-Email: anna@example.com"

# 4. Customer: cancel it
curl -X PATCH http://localhost:3000/api/v1/reservations/<code> \
  -H "X-Contact-Email: anna@example.com" -H "Content-Type: application/json" \
  -d '{"status":"Cancelled"}'
```

### Errors

Errors have the form `{"error":{"code":"...","message":"...","details":[]}}`.

| Status | Codes |
| --- | --- |
| 400 | `VALIDATION_FAILED`, `INVALID_DATE_TIME`, `INVALID_JSON` |
| 401 / 403 | `UNAUTHORIZED` / `FORBIDDEN` |
| 404 | `NOT_FOUND` |
| 409 | `NO_TABLE_AVAILABLE`, `ILLEGAL_STATUS_TRANSITION`, `TABLE_HAS_RESERVATIONS` |
| 422 | `INVALID_TIME` |
| 500 | `INTERNAL_SERVER_ERROR` |

An availability search with no free table returns `200` with an empty list.

## Testing

```bash
npm run typecheck
npm run test:unit             # no database needed
```

Integration tests need PostgreSQL and use a separate database, because they **erase its data**. Create it once:

```bash
docker compose exec db createdb -U user reservations_test
npm run test:integration
```

The default connection is `postgresql://user:password@localhost:5432/reservations_test`. To override it, set `TEST_DATABASE_URL`; the database name must end in `_test`.

## Assumptions

- The system serves one restaurant.
- Opening hours are the same every day and do not cross midnight.
- A reservation uses exactly one table for a fixed duration.
- A table is free again from the moment the previous reservation ends; no cleaning buffer is added.
- To change a reservation, the customer cancels it and makes a new one.
- Booking rules come from the configuration; there is no API to change them.
- Lightweight authentication (a shared staff token; reservation code and e-mail for customers) is sufficient for this project.

## Limitations

**Out of scope**

- No graphical user interface.
- No payments or deposits.
- No real e-mail or SMS; notifications are only written to the server log.
- No combining of tables for large parties. The maximum party size is 20.
- No holidays or per-weekday opening hours.
- No user accounts or separate staff roles.

**Current technical limitations**

- A request body over about 100 KB, a null character in the customer name, or a badly encoded URL returns `500` instead of a `4xx` status.
- Customer name and e-mail have no explicit maximum length in the API validation.
- Two simultaneous status changes to the same reservation can both succeed; the later one overwrites the earlier one.
- Staff can mark a reservation as completed or no-show before its start time.
- Deactivating a table or reducing its capacity does not change existing reservations.
- Times that are skipped or repeated at a daylight saving change are rejected.
- No pagination or rate limiting.
- Swagger UI always sends requests to `http://localhost:3000`, so "Try it out" needs `PORT=3000`.
- There are no database migrations; `db:init` only creates objects that are missing.
