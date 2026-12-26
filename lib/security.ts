import { db } from "./db";
import { rules, limits } from "./rules";
export { limits };
export const ipOf = (value: unknown) =>
  process.env.TRUST_PROXY === "true" && typeof value === "string"
    ? value.slice(0, 64)
    : "127.0.0.1";
export type Context = {
  userId: string;
  role: string;
  ip: string;
  device: string;
  origin: string;
};
export async function audit(
  ctx: Context,
  action: string,
  resource: string,
  status: number,
) {
  await db.auditLog.create({
    data: {
      ...ctx,
      action,
      resource,
      status,
      decision: status < 400 ? "Allowed" : "Denied",
    },
  });
}
export async function alert(
  { userId, ip, origin }: Context,
  type: string,
  resource: string,
) {
  if (!rules[type]) return;
  const severity = rules[type][0] >= 25 ? "High" : "Medium";
  await db.$transaction(async (tx) => {
    if (
      !(await tx.securityIncident.findFirst({
        where: { userId, type, time: { gte: new Date(Date.now() - 60000) } },
      }))
    )
      await tx.securityIncident.create({
        data: {
          type,
          severity,
          resource,
          userId,
          ip,
          origin,
          reason: rules[type][1],
        },
      });
  });
}
export async function throttled(c: Context, download = false) {
  const count = await db.auditLog.count({
    where: {
      userId: c.userId,
      time: { gte: new Date(Date.now() - 60000) },
      ...(download
        ? { action: "Download", status: 200 }
        : { action: { not: "Login" } }),
    },
  });
  if (count < (download ? limits.downloads : limits.requests)) return false;
  await alert(
    c,
    download ? "Download burst" : "API burst",
    download ? "Exam resources" : "API",
  );
  return true;
}
