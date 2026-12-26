import { NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";
import { createHash } from "node:crypto";
import { z } from "zod";
import { db } from "../../../lib/db";
import { active } from "../../../lib/auth";
import { policy, files, save } from "../../../lib/exams";
import { alert, audit, throttled, ipOf } from "../../../lib/security";
import { risk } from "../../../lib/rules";
import { simulate } from "../../../lib/lab";
const ref = (id: string) => createHash("sha256").update(id).digest("hex");
const input = z.object({
  action: z.enum([
    "Dashboard",
    "Exams",
    "Account",
    "Download",
    "Upload",
    "Save",
    "Incident",
    "Revoke",
    "Role",
    "Unlock",
    "Run",
    "Logs",
  ]),
  id: z
    .string()
    .regex(/^[\w-]+$/)
    .max(80)
    .default("none"),
  kind: z.enum(["paper", "key"]).default("paper"),
  value: z.unknown().optional(),
});
export async function POST(req: NextRequest) {
  if (
    req.headers.get("origin") !== new URL(process.env.NEXTAUTH_URL!).origin ||
    req.headers.get("content-type") !== "application/json"
  )
    return new Response(null, { status: 403 });
  const s = await active((await getToken({ req }))?.sub);
  if (!s) return Response.json({ error: "Session expired" }, { status: 401 });
  const { user: u } = s,
    admin = u.role === "Admin";
  const c = {
    userId: u.id,
    role: u.role,
    device: s.device,
    ip: ipOf(req.headers.get("x-real-ip")),
    origin: u.lab ? "Lab" : "Portal",
  };
  const parsed = input.safeParse(await req.json().catch(() => null));
  const { action, id, kind, value } = parsed.data ?? {
    action: "Invalid",
    id: "none",
    kind: "paper",
    value: null,
  };
  const resource = ["Download", "Upload"].includes(action)
    ? id + "/" + kind
    : action === "Revoke"
      ? "Session"
      : id;
  async function reply(data: unknown = {}, status = 200, reason = "") {
    if (reason) await alert(c, reason, resource);
    await audit(c, action, resource, status);
    return Response.json(
      status >= 400
        ? {
            error:
              reason ||
              (status === 429
                ? "Rate limit reached. Wait one minute."
                : "Invalid request or missing record"),
          }
        : data,
      { status },
    );
  }
  try {
    await db.session.updateMany({
      where: { id: s.id },
      data: { last: new Date() },
    });
    if (await throttled(c)) return reply({}, 429);
    if (!parsed.success) return reply({}, 400);
    const sessions = async () =>
      (
        await db.session.findMany({
          where: {
            expires: { gt: new Date() },
            ...(!admin || action === "Account" ? { userId: u.id } : {}),
          },
        })
      ).map((x) => ({ ...x, id: ref(x.id), current: x.id === s.id }));
    if (action === "Account")
      return reply({
        name: u.name,
        email: u.email,
        role: u.role,
        sessions: await sessions(),
      });
    if (action === "Exams") {
      const exams = await db.examination.findMany({
        where: {
          id: { not: { startsWith: "fixture" } },
          ...(admin
            ? {}
            : u.role === "Faculty"
              ? { facultyId: u.id }
              : { students: { some: { userId: u.id } } }),
        },
        include: {
          faculty: { select: { name: true } },
          students: admin,
          resources: { select: { kind: true } },
        },
        orderBy: { start: "asc" },
      });
      return reply({
        exams: exams.map((e) => ({
          ...e,
          access: ["paper", "key"].map((k) =>
            policy(u, { ...e, students: [{ userId: u.id, examId: e.id }] }, k),
          ),
        })),
        people: admin
          ? await db.user.findMany({
              where: { lab: false },
              select: { id: true, name: true, role: true },
            })
          : [],
      });
    }
    if (action === "Upload" || action === "Download") {
      if (action === "Upload" && u.role === "Student")
        return reply({}, 403, "Role violation");
      const e = await db.examination.findUnique({
        where: { id },
        include: { students: true },
      });
      if (!e || (!u.lab && id.startsWith("fixture"))) return reply({}, 404);
      const denied = policy(u, e, kind);
      if (denied) return reply({}, 403, denied);
      if (action === "Upload") {
        await files.write(
          id,
          kind,
          z.string().trim().min(1).max(100000).parse(value),
        );
        return reply();
      }
      if (await throttled(c, true)) return reply({}, 429);
      const file = await files.read(id, kind);
      return file
        ? reply({ text: Buffer.from(file.content).toString() })
        : reply({}, 404);
    }
    if (!admin) return reply({}, 403, "Role violation");
    if (action === "Save")
      return (await save(value)) ? reply() : reply({}, 400);
    if (action === "Incident") {
      await db.securityIncident.update({
        where: { id: Number(id) },
        data: {
          status: z.enum(["Open", "Acknowledged", "Resolved"]).parse(value),
        },
      });
    }
    if (action === "Revoke") {
      const target = (await db.session.findMany()).find(
        (x) => ref(x.id) === id,
      );
      if (!target) return reply({}, 404);
      await db.session.delete({ where: { id: target.id } });
    }
    if (action === "Role" || action === "Unlock") {
      if (id === u.id || id.startsWith("lab")) return reply({}, 400);
      const role =
        action === "Role"
          ? z.enum(["Admin", "Faculty", "Student"]).parse(value)
          : undefined;
      if (
        role &&
        (await db.examination.count({
          where: {
            OR: [{ facultyId: id }, { students: { some: { userId: id } } }],
          },
        }))
      )
        return reply({}, 409, "Remove exam assignments first");
      await db.$transaction([
        db.session.deleteMany({ where: { userId: id } }),
        db.user.update({ where: { id }, data: { role, locked: null } }),
      ]);
    }
    if (action === "Run") {
      const result = await simulate(Number(id));
      if (result === false)
        return reply({}, 503, "Local authentication service unreachable");
      return result ? reply(result) : reply({}, 409, "Scenario cooling down");
    }
    if (action === "Logs")
      return reply(await db.auditLog.findMany({ orderBy: { id: "desc" } }));
    if (action === "Dashboard") {
      const incidents = await db.securityIncident.findMany({
        orderBy: { id: "desc" },
      });
      const users = await db.user.findMany({
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          locked: true,
          lab: true,
        },
      });
      return reply({
        users: users.map((x) => ({
          ...x,
          ...risk(incidents.filter((i) => i.userId === x.id)),
        })),
        sessions: await sessions(),
        incidents,
        runs: await db.securityTestRun.findMany({ orderBy: { id: "desc" } }),
        recent: await db.auditLog.findMany({
          take: 8,
          orderBy: { id: "desc" },
        }),
        failed: await db.loginAttempt.count({ where: { success: false } }),
        blocked: await db.auditLog.count({
          where: { action: { in: ["Upload", "Download"] }, decision: "Denied" },
        }),
      });
    }
    return reply();
  } catch (error) {
    if (error instanceof z.ZodError) return reply({}, 400);
    console.error(action, error instanceof Error ? error.name : "Error");
    return reply({}, 500, "Operation failed");
  }
}
