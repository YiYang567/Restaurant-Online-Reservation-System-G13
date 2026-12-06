import type { AppError } from "../application/errors.js";

interface ErrorResponse {
  error: {
    code: string;
    message: string;
    details: string[];
  };
}

interface MappedError {
  status: number;
  body: ErrorResponse;
}

export function mapAppError(error: AppError): MappedError {
  switch (error.kind) {
    case "ValidationFailed":
      return {
        status: 400,
        body: {
          error: {
            code: "VALIDATION_FAILED",
            message: "Request validation failed",
            details: error.details,
          },
        },
      };

    case "Forbidden":
      return {
        status: 403,
        body: {
          error: {
            code: "FORBIDDEN",
            message: "Access denied",
            details: [],
          },
        },
      };

    case "NotFound":
      return {
        status: 404,
        body: {
          error: {
            code: "NOT_FOUND",
            message: `${error.what} not found`,
            details: [],
          },
        },
      };

    case "NoTableAvailable":
      return {
        status: 409,
        body: {
          error: {
            code: "NO_TABLE_AVAILABLE",
            message: "No table is available for this reservation",
            details: [],
          },
        },
      };

    case "IllegalStatusTransition":
      return {
        status: 409,
        body: {
          error: {
            code: "ILLEGAL_STATUS_TRANSITION",
            message: `Cannot change reservation status from ${error.from} to ${error.to}`,
            details: [],
          },
        },
      };

    case "InvalidTime":
      return {
        status: 422,
        body: {
          error: {
            code: "INVALID_TIME",
            message: error.reason,
            details: [],
          },
        },
      };
    case "TableHasReservations":
      return {
        status: 409,
        body: {
          error: {
            code: "TABLE_HAS_RESERVATIONS",
            message:
              "This table has reservation records and cannot be deleted. Set it to inactive instead",
            details: [],
          },
        },
      };
  }
}
