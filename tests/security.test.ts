import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { execFileSync } from "node:child_process";
import { writeFileSync, unlinkSync } from "node:fs";
import bcrypt from "bcrypt";
import { db } from "../lib/db";
import { login, active } from "../lib/auth";
import { policy } from "../lib/exams";
import { audit, alert, throttled } from "../lib/security";
import { risk } from "../lib/rules";
const path = "test-" + process.pid + ".db";
process.env.DATABASE_URL = "file:./" + path;
const email = "test@campus.test",
  creds = { email, password: "example", device: "one" };
const c = {
  userId: "test",
  role: "Student",
  device: "one",
  ip: "local",
  origin: "Test",
};
beforeAll(async () => {
  writeFileSync("prisma/" + path, "", { flag: "wx" });
  execFileSync(process.execPath, [
    "node_modules/prisma/build/index.js",
    "db",
    "push",
    "--skip-generate",
  ]);
  await db.user.create({
    data: {
      id: "test",
      name: "Test",
      email,
      role: "Student",
      hash: await bcrypt.hash("example", 4),
    },
  });
}, 30000);
afterAll(async () => {
  await db.$disconnect();
  unlinkSync("prisma/" + path);
});
describe("Authentication and monitoring", () => {
  it("authenticates and flags concurrent devices, supports revocation", async () => {
    const s = await login(creds, "local");
    expect(await active(s?.id)).toBeTruthy();
    await login({ ...creds, device: "two" }, "local");
    expect(
      await db.securityIncident.count({
        where: { type: "Concurrent devices" },
      }),
    ).toBe(1);
    await db.session.delete({ where: { id: s!.id } });
    expect(await active(s?.id)).toBeNull();
  });
  it("rejects failures, persists one incident and locks even with correct password", async () => {
    for (let i = 0; i < 5; i++)
      expect(await login({ ...creds, password: "bad" }, "local")).toBeNull();
    expect(await login(creds, "local")).toBeNull();
    expect(
      await db.securityIncident.count({ where: { type: "Failed logins" } }),
    ).toBe(1);
  });
  it("detects download and request thresholds and deduplicates", async () => {
    for (let i = 0; i < 40; i++) {
      if (i === 4) expect(await throttled(c, true)).toBe(false);
      if (i === 5) expect(await throttled(c, true)).toBe(true);
      expect(await throttled(c)).toBe(false);
      await audit(c, "Download", "paper", 200);
    }
    expect(await throttled(c)).toBe(true);
    await alert(c, "API burst", "api");
    expect(
      await db.securityIncident.count({
        where: { type: { in: ["API burst", "Download burst"] } },
      }),
    ).toBe(2);
  });
});
it("enforces assignment, role, inclusive start, exclusive end and release", () => {
  const exam = {
    id: "x",
    code: "CS",
    subject: "Test",
    facultyId: "f",
    students: [{ userId: "test", examId: "x" }],
    start: new Date(10),
    end: new Date(20),
    release: new Date(30),
  };
  const check = (id: string, role: string, t: number, k = "paper") =>
    policy({ id, role }, exam, k, new Date(t));
  expect(check("test", "Student", 9)).toBe("Early paper");
  expect(check("test", "Student", 10)).toBe("");
  expect(check("test", "Student", 20)).toBe("Window closed");
  expect(check("test", "Student", 29, "key")).toBe("Unpublished key");
  expect(check("test", "Student", 30, "key")).toBe("");
  expect(check("other", "Student", 15)).toBe("Cross-exam access");
  expect(check("other", "Faculty", 15)).toBe("Cross-exam access");
  expect(check("f", "Faculty", 0)).toBe("");
  expect(check("other", "Admin", 0)).toBe("");
});
it("scores distinct recent types and caps risk", () => {
  const event = (type: string) => ({ type, time: new Date() });
  expect(
    risk([
      event("Early paper"),
      event("Early paper"),
      { type: "Failed logins", time: new Date(0) },
    ]).score,
  ).toBe(30);
  expect(
    risk(
      ["Early paper", "Role violation", "Unpublished key", "API burst"].map(
        event,
      ),
    ).score,
  ).toBe(100);
});
