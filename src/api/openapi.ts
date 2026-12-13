const errorResponse = {
  description: "Error response",
  content: {
    "application/json": {
      schema: {
        $ref: "#/components/schemas/ErrorResponse",
      },
      example: {
        error: {
          code: "VALIDATION_FAILED",
          message: "Request validation failed",
          details: [
            {
              path: "body.partySize",
              message: "Invalid party size",
            },
          ],
        },
      },
    },
  },
};

const unauthorizedResponse = {
  description: "Staff authentication is required",
  content: {
    "application/json": {
      schema: {
        $ref: "#/components/schemas/ErrorResponse",
      },
      example: {
        error: {
          code: "UNAUTHORIZED",
          message: "Missing or invalid staff token",
          details: [],
        },
      },
    },
  },
};

const forbiddenResponse = {
  description: "Access forbidden",
  content: {
    "application/json": {
      schema: {
        $ref: "#/components/schemas/ErrorResponse",
      },
      example: {
        error: {
          code: "FORBIDDEN",
          message: "Access forbidden",
          details: [],
        },
      },
    },
  },
};

const notFoundResponse = {
  description: "Resource not found",
  content: {
    "application/json": {
      schema: {
        $ref: "#/components/schemas/ErrorResponse",
      },
    },
  },
};

const serverErrorResponse = {
  description: "Internal server error",
  content: {
    "application/json": {
      schema: {
        $ref: "#/components/schemas/ErrorResponse",
      },
    },
  },
};

export const openApiDocument = {
  openapi: "3.0.3",

  info: {
    title: "Restaurant Online Reservation System API",
    version: "1.0.0",
    description:
      "REST API for restaurant table availability, customer reservations, and staff management.",
  },

  servers: [
    {
      url: "http://localhost:3000",
      description: "Local development server",
    },
  ],

  tags: [
    {
      name: "Availability",
      description: "Check available restaurant tables",
    },
    {
      name: "Customer Reservations",
      description: "Create, view, and cancel customer reservations",
    },
    {
      name: "Staff Tables",
      description: "Manage restaurant tables",
    },
    {
      name: "Staff Reservations",
      description: "View and update daily reservations",
    },
  ],

  paths: {
    // Availability

    "/api/v1/availability": {
      get: {
        tags: ["Availability"],
        summary: "Search available tables",
        description:
          "Find tables that can accommodate the requested party size at the requested restaurant-local date and time.",

        parameters: [
          {
            name: "partySize",
            in: "query",
            required: true,
            description: "Number of guests",
            schema: {
              type: "integer",
              minimum: 1,
              example: 2,
            },
          },
          {
            name: "date",
            in: "query",
            required: true,
            description: "Reservation date in YYYY-MM-DD format",
            schema: {
              type: "string",
              format: "date",
              example: "2026-12-15",
            },
          },
          {
            name: "time",
            in: "query",
            required: true,
            description: "Reservation time in HH:MM format",
            schema: {
              type: "string",
              example: "18:30",
            },
          },
        ],

        responses: {
          "200": {
            description: "Available tables found",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    tables: {
                      type: "array",
                      items: {
                        $ref: "#/components/schemas/Table",
                      },
                    },
                  },
                  required: ["tables"],
                },
                example: {
                  tables: [
                    {
                      id: "550e8400-e29b-41d4-a716-446655440000",
                      capacity: 4,
                      description: "Window table",
                      active: true,
                    },
                  ],
                },
              },
            },
          },
          "400": errorResponse,
          "422": {
            description: "Invalid reservation time",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ErrorResponse",
                },
                example: {
                  error: {
                    code: "INVALID_TIME",
                    message: "Reservation must be within opening hours",
                    details: [],
                  },
                },
              },
            },
          },
          "500": serverErrorResponse,
        },
      },
    },

    // Customer Reservations

    "/api/v1/reservations": {
      post: {
        tags: ["Customer Reservations"],
        summary: "Create a reservation",
        description:
          "Create a reservation. The date and time are interpreted in the restaurant's local time zone.",

        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/CreateReservationRequest",
              },
              example: {
                customerName: "John Smith",
                contactEmail: "john@example.com",
                partySize: 2,
                date: "2026-12-15",
                time: "18:30",
              },
            },
          },
        },

        responses: {
          "201": {
            description: "Reservation created",
            headers: {
              Location: {
                description: "URL of the created reservation",
                schema: {
                  type: "string",
                },
                example: "/api/v1/reservations/ABC12345",
              },
            },
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    reservation: {
                      $ref: "#/components/schemas/Reservation",
                    },
                  },
                  required: ["reservation"],
                },
                example: {
                  reservation: {
                    code: "ABC12345",
                    customerName: "John Smith",
                    contactEmail: "john@example.com",
                    partySize: 2,
                    tableId: "550e8400-e29b-41d4-a716-446655440000",
                    slot: {
                      start: "2026-12-15T16:30:00.000Z",
                      end: "2026-12-15T18:30:00.000Z",
                    },
                    status: "Confirmed",
                  },
                },
              },
            },
          },
          "400": errorResponse,
          "409": errorResponse,
          "422": errorResponse,
          "500": serverErrorResponse,
        },
      },
    },

    "/api/v1/reservations/{code}": {
      parameters: [
        {
          name: "code",
          in: "path",
          required: true,
          description: "Reservation code",
          schema: {
            type: "string",
            example: "ABC12345",
          },
        },
      ],

      get: {
        tags: ["Customer Reservations"],
        summary: "Get a reservation",
        description:
          "View a reservation using its code and contact email. The email can be provided as a query parameter or request header.",

        parameters: [
          {
            name: "contactEmail",
            in: "query",
            required: false,
            description: "Customer contact email",
            schema: {
              type: "string",
              format: "email",
              example: "john@example.com",
            },
          },
          {
            name: "X-Contact-Email",
            in: "header",
            required: false,
            description: "Customer contact email",
            schema: {
              type: "string",
              format: "email",
              example: "john@example.com",
            },
          },
        ],

        responses: {
          "200": {
            description: "Reservation found",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    reservation: {
                      $ref: "#/components/schemas/Reservation",
                    },
                  },
                },
              },
            },
          },
          "400": errorResponse,
          "403": forbiddenResponse,
          "404": notFoundResponse,
          "500": serverErrorResponse,
        },
      },

      patch: {
        tags: ["Customer Reservations"],
        summary: "Cancel a reservation",
        description:
          'Cancel a reservation. The status must be "Cancelled". Contact email can be provided in the body or through the X-Contact-Email header.',

        parameters: [
          {
            name: "X-Contact-Email",
            in: "header",
            required: false,
            description: "Customer contact email",
            schema: {
              type: "string",
              format: "email",
              example: "john@example.com",
            },
          },
        ],

        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/CancelReservationRequest",
              },
              example: {
                status: "Cancelled",
                contactEmail: "john@example.com",
              },
            },
          },
        },

        responses: {
          "200": {
            description: "Reservation cancelled",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    reservation: {
                      $ref: "#/components/schemas/Reservation",
                    },
                  },
                },
              },
            },
          },
          "400": errorResponse,
          "403": forbiddenResponse,
          "404": notFoundResponse,
          "409": errorResponse,
          "422": {
            description: "Cancellation deadline has passed",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ErrorResponse",
                },
                example: {
                  error: {
                    code: "INVALID_TIME",
                    message:
                      "Reservations can only be cancelled more than 2 hours before the start",
                    details: [],
                  },
                },
              },
            },
          },
          "500": serverErrorResponse,
        },
      },
    },

    // Staff Tables

    "/api/v1/staff/tables": {
      post: {
        tags: ["Staff Tables"],
        summary: "Create a table",
        security: [{ BearerAuth: [] }],

        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/CreateTableRequest",
              },
              example: {
                capacity: 4,
                description: "Window table",
                active: true,
              },
            },
          },
        },

        responses: {
          "201": {
            description: "Table created",
            headers: {
              Location: {
                description: "URL of the created table",
                schema: {
                  type: "string",
                },
                example:
                  "/api/v1/staff/tables/550e8400-e29b-41d4-a716-446655440000",
              },
            },
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    table: {
                      $ref: "#/components/schemas/Table",
                    },
                  },
                },
              },
            },
          },
          "400": errorResponse,
          "401": unauthorizedResponse,
          "403": forbiddenResponse,
          "500": serverErrorResponse,
        },
      },

      get: {
        tags: ["Staff Tables"],
        summary: "List all tables",
        security: [{ BearerAuth: [] }],

        responses: {
          "200": {
            description: "List of restaurant tables",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    tables: {
                      type: "array",
                      items: {
                        $ref: "#/components/schemas/Table",
                      },
                    },
                  },
                },
                example: {
                  tables: [
                    {
                      id: "550e8400-e29b-41d4-a716-446655440000",
                      capacity: 4,
                      description: "Window table",
                      active: true,
                    },
                  ],
                },
              },
            },
          },
          "401": unauthorizedResponse,
          "403": forbiddenResponse,
          "500": serverErrorResponse,
        },
      },
    },

    "/api/v1/staff/tables/{id}": {
      parameters: [
        {
          name: "id",
          in: "path",
          required: true,
          description: "Table UUID",
          schema: {
            type: "string",
            format: "uuid",
            example: "550e8400-e29b-41d4-a716-446655440000",
          },
        },
      ],

      get: {
        tags: ["Staff Tables"],
        summary: "Get one table",
        security: [{ BearerAuth: [] }],

        responses: {
          "200": {
            description: "Table found",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    table: {
                      $ref: "#/components/schemas/Table",
                    },
                  },
                },
              },
            },
          },
          "400": errorResponse,
          "401": unauthorizedResponse,
          "403": forbiddenResponse,
          "404": notFoundResponse,
          "500": serverErrorResponse,
        },
      },

      put: {
        tags: ["Staff Tables"],
        summary: "Update a table",
        description: "Update a table. All three fields are required.",

        security: [{ BearerAuth: [] }],

        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/UpdateTableRequest",
              },
              example: {
                capacity: 6,
                description: "Updated table",
                active: true,
              },
            },
          },
        },

        responses: {
          "200": {
            description: "Table updated",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    table: {
                      $ref: "#/components/schemas/Table",
                    },
                  },
                },
              },
            },
          },
          "400": errorResponse,
          "401": unauthorizedResponse,
          "403": forbiddenResponse,
          "404": notFoundResponse,
          "409": errorResponse,
          "500": serverErrorResponse,
        },
      },

      delete: {
        tags: ["Staff Tables"],
        summary: "Delete a table",
        security: [{ BearerAuth: [] }],

        responses: {
          "204": {
            description: "Table deleted successfully. No response body.",
          },
          "400": errorResponse,
          "401": unauthorizedResponse,
          "403": forbiddenResponse,
          "404": notFoundResponse,
          "409": errorResponse,
          "500": serverErrorResponse,
        },
      },
    },

    // Staff Reservations

    "/api/v1/staff/reservations": {
      get: {
        tags: ["Staff Reservations"],
        summary: "Get daily reservations",
        description:
          "Get all reservations for a specific restaurant-local date, including their table information.",

        security: [{ BearerAuth: [] }],

        parameters: [
          {
            name: "date",
            in: "query",
            required: true,
            description: "Date in YYYY-MM-DD format",
            schema: {
              type: "string",
              format: "date",
              example: "2026-12-15",
            },
          },
        ],

        responses: {
          "200": {
            description: "Daily reservations",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    reservations: {
                      type: "array",
                      items: {
                        $ref: "#/components/schemas/DailyReservation",
                      },
                    },
                  },
                },
                example: {
                  reservations: [
                    {
                      reservation: {
                        code: "ABC12345",
                        customerName: "John Smith",
                        contactEmail: "john@example.com",
                        partySize: 2,
                        tableId: "550e8400-e29b-41d4-a716-446655440000",
                        slot: {
                          start: "2026-12-15T16:30:00.000Z",
                          end: "2026-12-15T18:30:00.000Z",
                        },
                        status: "Confirmed",
                      },
                      table: {
                        id: "550e8400-e29b-41d4-a716-446655440000",
                        capacity: 4,
                        description: "Window table",
                        active: true,
                      },
                    },
                  ],
                },
              },
            },
          },
          "400": errorResponse,
          "401": unauthorizedResponse,
          "403": forbiddenResponse,
          "500": serverErrorResponse,
        },
      },
    },

    "/api/v1/staff/reservations/{code}": {
      parameters: [
        {
          name: "code",
          in: "path",
          required: true,
          description: "Reservation code",
          schema: {
            type: "string",
            example: "ABC12345",
          },
        },
      ],

      patch: {
        tags: ["Staff Reservations"],
        summary: "Update reservation status",
        description:
          'Staff can set a reservation status to "Completed" or "NoShow". Other statuses are not accepted.',

        security: [{ BearerAuth: [] }],

        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/UpdateStaffReservationStatusRequest",
              },
              examples: {
                completed: {
                  summary: "Mark reservation as completed",
                  value: {
                    status: "Completed",
                  },
                },
                noShow: {
                  summary: "Mark reservation as no-show",
                  value: {
                    status: "NoShow",
                  },
                },
              },
            },
          },
        },

        responses: {
          "200": {
            description: "Reservation status updated",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    reservation: {
                      $ref: "#/components/schemas/Reservation",
                    },
                  },
                },
              },
            },
          },
          "400": errorResponse,
          "401": unauthorizedResponse,
          "403": forbiddenResponse,
          "404": notFoundResponse,
          "409": errorResponse,
          "500": serverErrorResponse,
        },
      },
    },
  },

  components: {
    securitySchemes: {
      BearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
        description: "Enter the staff token configured by STAFF_TOKEN.",
      },
    },

    schemas: {
      ErrorResponse: {
        type: "object",
        properties: {
          error: {
            type: "object",
            properties: {
              code: {
                type: "string",
                example: "VALIDATION_FAILED",
              },
              message: {
                type: "string",
                example: "Request validation failed",
              },
              details: {
                type: "array",
                items: {},
                example: [],
              },
            },
            required: ["code", "message", "details"],
          },
        },
        required: ["error"],
      },

      Table: {
        type: "object",
        properties: {
          id: {
            type: "string",
            format: "uuid",
            example: "550e8400-e29b-41d4-a716-446655440000",
          },
          capacity: {
            type: "integer",
            example: 4,
          },
          description: {
            type: "string",
            example: "Window table",
          },
          active: {
            type: "boolean",
            example: true,
          },
        },
        required: ["id", "capacity", "description", "active"],
      },

      Reservation: {
        type: "object",
        properties: {
          code: {
            type: "string",
            example: "ABC12345",
          },
          customerName: {
            type: "string",
            example: "John Smith",
          },
          contactEmail: {
            type: "string",
            format: "email",
            example: "john@example.com",
          },
          partySize: {
            type: "integer",
            example: 2,
          },
          tableId: {
            type: "string",
            format: "uuid",
            example: "550e8400-e29b-41d4-a716-446655440000",
          },
          slot: {
            type: "object",
            properties: {
              start: {
                type: "string",
                format: "date-time",
                example: "2026-12-15T16:30:00.000Z",
              },
              end: {
                type: "string",
                format: "date-time",
                example: "2026-12-15T18:30:00.000Z",
              },
            },
            required: ["start", "end"],
          },
          status: {
            type: "string",
            example: "Confirmed",
          },
        },
        required: [
          "code",
          "customerName",
          "contactEmail",
          "partySize",
          "tableId",
          "slot",
          "status",
        ],
      },

      DailyReservation: {
        type: "object",
        properties: {
          reservation: {
            $ref: "#/components/schemas/Reservation",
          },
          table: {
            allOf: [
              {
                $ref: "#/components/schemas/Table",
              },
            ],
            nullable: true,
          },
        },
        required: ["reservation", "table"],
      },

      CreateReservationRequest: {
        type: "object",
        properties: {
          customerName: {
            type: "string",
            example: "John Smith",
          },
          contactEmail: {
            type: "string",
            format: "email",
            example: "john@example.com",
          },
          partySize: {
            type: "integer",
            minimum: 1,
            example: 2,
          },
          date: {
            type: "string",
            format: "date",
            example: "2026-12-15",
          },
          time: {
            type: "string",
            example: "18:30",
          },
        },
        required: ["customerName", "contactEmail", "partySize", "date", "time"],
      },

      CancelReservationRequest: {
        type: "object",
        properties: {
          status: {
            type: "string",
            enum: ["Cancelled"],
            example: "Cancelled",
          },
          contactEmail: {
            type: "string",
            format: "email",
            example: "john@example.com",
          },
        },
        required: ["status"],
      },

      CreateTableRequest: {
        type: "object",
        properties: {
          capacity: {
            type: "integer",
            minimum: 1,
            example: 4,
          },
          description: {
            type: "string",
            example: "Window table",
          },
          active: {
            type: "boolean",
            example: true,
          },
        },
        required: ["capacity"],
      },

      UpdateTableRequest: {
        type: "object",
        properties: {
          capacity: {
            type: "integer",
            minimum: 1,
            example: 6,
          },
          description: {
            type: "string",
            example: "Updated table",
          },
          active: {
            type: "boolean",
            example: true,
          },
        },
        required: ["capacity", "description", "active"],
      },

      UpdateStaffReservationStatusRequest: {
        type: "object",
        properties: {
          status: {
            type: "string",
            enum: ["Completed", "NoShow"],
            example: "Completed",
          },
        },
        required: ["status"],
      },
    },
  },
};
