import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import app from "../src/app.js";

const registerEmail = `test-${randomUUID()}@example.com`;
const loginEmail = `login-${randomUUID()}@example.com`;
const testPassword = "secret123";

beforeAll(async () => {
  await request(app).post("/auth/register").send({
    email: loginEmail,
    password: testPassword,
  });
});

describe("POST /auth/register", () => {
  it("registers a new user", async () => {
    const response = await request(app).post("/auth/register").send({
      email: registerEmail,
      password: testPassword,
    });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      email: registerEmail,
    });
    expect(response.body.passwordHash).toBeUndefined();
  });

  it("rejects invalid registration data", async () => {
    const response = await request(app).post("/auth/register").send({
      email: "not-an-email",
      password: "short",
    });

    expect(response.status).toBe(400);
  });

  it("rejects a duplicate email", async () => {
    const response = await request(app).post("/auth/register").send({
      email: registerEmail,
      password: testPassword,
    });

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: "Email already exists",
    });
  });
});

describe("POST /auth/login", () => {
  it("logs in with valid credentials", async () => {
    const response = await request(app).post("/auth/login").send({
      email: loginEmail,
      password: testPassword,
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: "Ok",
    });
    expect(response.headers["set-cookie"]).toBeDefined();
  });

  it("rejects an incorrect password", async () => {
    const response = await request(app).post("/auth/login").send({
      email: loginEmail,
      password: "wrongpassword",
    });

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: "Invalid credentials",
    });
  });

  it("rejects an unknown email", async () => {
    const response = await request(app).post("/auth/login").send({
      email: "does-not-exist@example.com",
      password: testPassword,
    });

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: "Invalid credentials",
    });
  });
});

describe("GET /auth/me", () => {
  it("rejects an unauthenticated request", async () => {
    const response = await request(app).get("/auth/me");

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: "Not authenticated",
    });
  });
});

describe("Authentication session flow", () => {
  it("logs in, accesses /me, logs out, and invalidates the session", async () => {
    const loginResponse = await request(app).post("/auth/login").send({
      email: loginEmail,
      password: testPassword,
    });

    expect(loginResponse.status).toBe(200);

    const setCookie = loginResponse.headers["set-cookie"];
    expect(setCookie).toBeDefined();

    const sessionCookie = Array.isArray(setCookie)
      ? setCookie.find((cookie) => cookie.startsWith("sessionId="))
      : setCookie.startsWith("sessionId=")
        ? setCookie
        : undefined;

    expect(sessionCookie).toBeDefined();

    const cookie = sessionCookie!.split(";")[0];
    const meResponse = await request(app).get("/auth/me").set("Cookie", cookie);

    expect(meResponse.status).toBe(200);
    expect(meResponse.body).toMatchObject({
      email: loginEmail,
    });

    const logoutResponse = await request(app)
      .post("/auth/logout")
      .set("Cookie", cookie);

    expect(logoutResponse.status).toBe(200);
    expect(logoutResponse.body).toEqual({
      success: "Logged out",
    });

    const staleSessionResponse = await request(app)
      .get("/auth/me")
      .set("Cookie", cookie);

    expect(staleSessionResponse.status).toBe(401);
    expect(staleSessionResponse.body).toEqual({
      error: "Invalid session",
    });
  });
});

function extractSessionCookie(headers: Record<string, unknown>): string {
  const setCookie = headers["set-cookie"];
  expect(setCookie).toBeDefined();

  const rawCookie = Array.isArray(setCookie)
    ? setCookie.find((c: string) => c.startsWith("sessionId="))
    : typeof setCookie === "string" && setCookie.startsWith("sessionId=")
      ? setCookie
      : undefined;

  expect(rawCookie).toBeDefined();
  return rawCookie!.split(";")[0];
}

describe("Session management", () => {
  it("lists active sessions without exposing raw session tokens", async () => {
    const email = `sessions-${randomUUID()}@example.com`;
    await request(app)
      .post("/auth/register")
      .send({ email, password: testPassword });

    const login1 = await request(app)
      .post("/auth/login")
      .set("User-Agent", "Browser-One")
      .send({ email, password: testPassword });
    const cookie1 = extractSessionCookie(login1.headers);

    const login2 = await request(app)
      .post("/auth/login")
      .set("User-Agent", "Browser-Two")
      .send({ email, password: testPassword });
    const cookie2 = extractSessionCookie(login2.headers);

    const res = await request(app).get("/auth/sessions").set("Cookie", cookie1);

    expect(res.status).toBe(200);
    expect(res.body.sessions).toHaveLength(2);

    const rawToken1 = cookie1.replace("sessionId=", "");
    const rawToken2 = cookie2.replace("sessionId=", "");

    const currentSession = res.body.sessions.find(
      (s: { current: boolean }) => s.current,
    );
    const otherSession = res.body.sessions.find(
      (s: { current: boolean }) => !s.current,
    );

    expect(currentSession).toMatchObject({
      userAgent: "Browser-One",
      current: true,
    });
    expect(otherSession).toMatchObject({
      userAgent: "Browser-Two",
      current: false,
    });
    expect(currentSession.id).not.toBe(rawToken1);
    expect(otherSession.id).not.toBe(rawToken2);
  });

  it("revokes a specific other session while keeping current session active", async () => {
    const email = `revoke-${randomUUID()}@example.com`;
    await request(app)
      .post("/auth/register")
      .send({ email, password: testPassword });

    const login1 = await request(app)
      .post("/auth/login")
      .send({ email, password: testPassword });
    const cookie1 = extractSessionCookie(login1.headers);

    const login2 = await request(app)
      .post("/auth/login")
      .send({ email, password: testPassword });
    const cookie2 = extractSessionCookie(login2.headers);

    const listRes = await request(app)
      .get("/auth/sessions")
      .set("Cookie", cookie1);

    const otherSession = listRes.body.sessions.find(
      (s: { current: boolean }) => !s.current,
    );
    expect(otherSession).toBeDefined();

    const revokeRes = await request(app)
      .delete(`/auth/sessions/${otherSession.id}`)
      .set("Cookie", cookie1);

    expect(revokeRes.status).toBe(200);
    expect(revokeRes.body).toEqual({ success: "Session revoked" });

    // Second device is immediately invalidated
    const me2 = await request(app).get("/auth/me").set("Cookie", cookie2);
    expect(me2.status).toBe(401);

    // Primary device remains valid
    const me1 = await request(app).get("/auth/me").set("Cookie", cookie1);
    expect(me1.status).toBe(200);
  });

  it("prevents a user from revoking another user's session", async () => {
    const userA = `user-a-${randomUUID()}@example.com`;
    const userB = `user-b-${randomUUID()}@example.com`;

    await request(app)
      .post("/auth/register")
      .send({ email: userA, password: testPassword });
    await request(app)
      .post("/auth/register")
      .send({ email: userB, password: testPassword });

    const loginA = await request(app)
      .post("/auth/login")
      .send({ email: userA, password: testPassword });
    const cookieA = extractSessionCookie(loginA.headers);

    const loginB = await request(app)
      .post("/auth/login")
      .send({ email: userB, password: testPassword });
    const cookieB = extractSessionCookie(loginB.headers);

    const sessionsA = await request(app)
      .get("/auth/sessions")
      .set("Cookie", cookieA);
    const sessionAId = sessionsA.body.sessions[0].id;

    // User B tries to revoke User A's session
    const attackRes = await request(app)
      .delete(`/auth/sessions/${sessionAId}`)
      .set("Cookie", cookieB);

    expect(attackRes.status).toBe(404);
    expect(attackRes.body).toEqual({ error: "Session not found" });

    // User A's session is untouched
    const meA = await request(app).get("/auth/me").set("Cookie", cookieA);
    expect(meA.status).toBe(200);
  });

  it("rejects malformed session IDs on DELETE /auth/sessions/:id", async () => {
    const email = `invalid-id-${randomUUID()}@example.com`;
    await request(app)
      .post("/auth/register")
      .send({ email, password: testPassword });

    const loginRes = await request(app)
      .post("/auth/login")
      .send({ email, password: testPassword });
    const cookie = extractSessionCookie(loginRes.headers);

    const res = await request(app)
      .delete("/auth/sessions/not-a-valid-hex-id")
      .set("Cookie", cookie);

    expect(res.status).toBe(400);
  });

  it("logs out of all other devices via POST /auth/logout-all", async () => {
    const email = `logout-all-${randomUUID()}@example.com`;
    await request(app)
      .post("/auth/register")
      .send({ email, password: testPassword });

    const login1 = await request(app)
      .post("/auth/login")
      .send({ email, password: testPassword });
    const cookie1 = extractSessionCookie(login1.headers);

    const login2 = await request(app)
      .post("/auth/login")
      .send({ email, password: testPassword });
    const cookie2 = extractSessionCookie(login2.headers);

    const login3 = await request(app)
      .post("/auth/login")
      .send({ email, password: testPassword });
    const cookie3 = extractSessionCookie(login3.headers);

    const logoutAllRes = await request(app)
      .post("/auth/logout-all")
      .set("Cookie", cookie1);

    expect(logoutAllRes.status).toBe(200);
    expect(logoutAllRes.body).toEqual({
      success: "Logged out from all other devices",
      revokedCount: 2,
    });

    // Other devices are revoked
    expect(
      (await request(app).get("/auth/me").set("Cookie", cookie2)).status,
    ).toBe(401);
    expect(
      (await request(app).get("/auth/me").set("Cookie", cookie3)).status,
    ).toBe(401);

    // Current device stays active
    expect(
      (await request(app).get("/auth/me").set("Cookie", cookie1)).status,
    ).toBe(200);
  });
});
