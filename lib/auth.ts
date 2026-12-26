import Credentials from "next-auth/providers/credentials";
import type { NextAuthOptions } from "next-auth";
import bcrypt from "bcrypt";
import { z } from "zod";
import { db } from "./db";
import { audit, alert, limits, ipOf } from "./security";
export const age = 8 * 3600;
export async function login(input: unknown, ip: string) {
  const parsed = z
    .object({
      email: z.string().trim().toLowerCase().email().max(120),
      password: z.string().min(1).max(72),
      device: z.string().regex(/^[\w-]{1,64}$/),
    })
    .safeParse(input);
  if (!parsed.success) return null;
  const { email, password, device } = parsed.data;
  const u = await db.user.findUnique({ where: { email } });
  const ctx = {
    userId: u?.id ?? email,
    role: u?.role ?? "Unknown",
    ip,
    device,
    origin: u?.lab ? "Lab" : "Portal",
  };
  if (u?.locked && u.locked > new Date()) {
    await audit(ctx, "Login", "Account", 423);
    return null;
  }
  const since = new Date(Date.now() - limits.loginMinutes * 60000);
  const failures = () =>
    db.loginAttempt.count({
      where: { email, success: false, time: { gte: since } },
    });
  if (!u && (await failures()) >= limits.failed) return null;
  const success = !!u && (await bcrypt.compare(password, u.hash));
  await db.loginAttempt.create({ data: { email, success } });
  await audit(ctx, "Login", "Account", success ? 200 : 401);
  if (!u || !success) {
    if (u && (await failures()) >= limits.failed) {
      await db.user.update({
        where: { id: u.id },
        data: { locked: new Date(Date.now() + limits.lockMinutes * 60000) },
      });
      await alert(ctx, "Failed logins", "Account");
    }
    return null;
  }
  const s = await db.session.create({
    data: { userId: u.id, device, expires: new Date(Date.now() + age * 1000) },
  });
  if (
    await db.session.findFirst({
      where: {
        userId: u.id,
        device: { not: device },
        expires: { gt: new Date() },
      },
    })
  )
    await alert(ctx, "Concurrent devices", "Account");
  return { id: s.id, name: u.name, email };
}
export async function active(id?: string) {
  if (!id) return null;
  return db.session.findFirst({
    where: { id, expires: { gt: new Date() } },
    include: { user: true },
  });
}
export const options: NextAuthOptions = {
  providers: [
    Credentials({
      credentials: { email: {}, password: {}, device: {} },
      authorize: (c, r) => login(c, ipOf(r.headers?.["x-real-ip"])),
    }),
  ],
  session: { strategy: "jwt", maxAge: age },
  pages: { signIn: "/" },
  events: {
    async signOut({ token }) {
      if (token?.sub) await db.session.deleteMany({ where: { id: token.sub } });
    },
  },
};
