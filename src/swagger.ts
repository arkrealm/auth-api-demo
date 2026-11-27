const swaggerSpec = {
  openapi: "3.0.0",

  info: {
    title: "ArkRealm Auth API Demo",
    version: "1.0.0",
    description:
      "Open-source session-based authentication API demo by ArkRealm.",
  },

  components: {
    schemas: {
      User: {
        type: "object",
        properties: {
          id: {
            type: "integer",
            example: 13,
          },
          email: {
            type: "string",
            example: "auth@example.com",
          },
          createdAt: {
            type: "string",
            format: "date-time",
            example: "2026-09-30T15:15:13.000Z",
          },
        },
      },
      Session: {
        type: "object",
        properties: {
          id: {
            type: "string",
            example: "9f86d081884c7d65",
          },
          ip: {
            type: "string",
            example: "127.0.0.1",
          },
          userAgent: {
            type: "string",
            example: "Mozilla/5.0 (X11; Linux x86_64) Chrome/131.0.0.0",
          },
          createdAt: {
            type: "string",
            format: "date-time",
            example: "2026-11-27T08:30:00.000Z",
          },
          current: {
            type: "boolean",
            example: true,
          },
        },
      },
    },

    securitySchemes: {
      sessionCookie: {
        type: "apiKey",
        in: "cookie",
        name: "sessionId",
      },
    },
  },

  paths: {
    "/auth/register": {
      post: {
        summary: "Register a new user",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["email", "password"],
                properties: {
                  email: {
                    type: "string",
                    example: "swagger@example.com",
                  },
                  password: {
                    type: "string",
                    example: "secret123",
                  },
                },
              },
            },
          },
        },
        responses: {
          "201": {
            description: "User registered successfully",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/User",
                },
              },
            },
          },
          "400": { description: "Invalid input" },
          "409": { description: "Email already exists" },
          "500": { description: "Internal server error" },
        },
      },
    },

    "/auth/login": {
      post: {
        summary: "Login",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["email", "password"],
                properties: {
                  email: {
                    type: "string",
                    example: "swagger@example.com",
                  },
                  password: {
                    type: "string",
                    example: "secret123",
                  },
                },
              },
            },
          },
        },
        responses: {
          "200": {
            description: "Login successful",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    success: {
                      type: "string",
                      example: "Ok",
                    },
                  },
                },
              },
            },
          },
          "400": { description: "Invalid input" },
          "401": { description: "Invalid credentials" },
        },
      },
    },

    "/auth/me": {
      get: {
        summary: "Get current user",
        security: [{ sessionCookie: [] }],
        responses: {
          "200": {
            description: "Current user",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/User",
                },
              },
            },
          },
          "401": { description: "Not authenticated" },
        },
      },
    },

    "/auth/logout": {
      post: {
        summary: "Logout",
        security: [{ sessionCookie: [] }],
        responses: {
          "200": {
            description: "Logged out successfully",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    success: {
                      type: "string",
                      example: "Logged out",
                    },
                  },
                },
              },
            },
          },
        },
      },
    },

    "/auth/sessions": {
      get: {
        summary: "List active sessions for current user",
        security: [{ sessionCookie: [] }],
        responses: {
          "200": {
            description: "List of active sessions",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    sessions: {
                      type: "array",
                      items: {
                        $ref: "#/components/schemas/Session",
                      },
                    },
                  },
                },
              },
            },
          },
          "401": { description: "Not authenticated" },
        },
      },
    },

    "/auth/sessions/{id}": {
      delete: {
        summary: "Revoke a specific active session",
        security: [{ sessionCookie: [] }],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: {
              type: "string",
              example: "9f86d081884c7d65",
            },
          },
        ],
        responses: {
          "200": {
            description: "Session revoked",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    success: {
                      type: "string",
                      example: "Session revoked",
                    },
                  },
                },
              },
            },
          },
          "400": { description: "Invalid session ID" },
          "401": { description: "Not authenticated" },
          "404": { description: "Session not found" },
        },
      },
    },

    "/auth/logout-all": {
      post: {
        summary: "Logout from all other devices",
        security: [{ sessionCookie: [] }],
        responses: {
          "200": {
            description: "All other sessions revoked",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    success: {
                      type: "string",
                      example: "Logged out from all other devices",
                    },
                    revokedCount: {
                      type: "integer",
                      example: 2,
                    },
                  },
                },
              },
            },
          },
          "401": { description: "Not authenticated" },
        },
      },
    },
  },
};

export default swaggerSpec;
