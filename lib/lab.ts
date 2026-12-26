import { db } from "./db";
import { scenarios, repetitions } from "./scenarios";
import { limits } from "./rules";
const origin = new URL(process.env.NEXTAUTH_URL!).origin;
async function request(
  path: string,
  cookies: Map<string, string>,
  body?: URLSearchParams | string,
) {
  const response = await fetch(
    "http://127.0.0.1:" + Number(process.env.PORT || 3000) + "/api/" + path,
    {
      method: body ? "POST" : "GET",
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
      headers: {
        origin,
        cookie: Array.from(cookies, ([k, v]) => k + "=" + v).join("; "),
        ...(body
          ? {
              "content-type":
                typeof body === "string"
                  ? "application/json"
                  : "application/x-www-form-urlencoded",
            }
          : {}),
      },
      body,
    },
  );
  for (const cookie of response.headers.getSetCookie()) {
    const value = cookie.split(";")[0],
      i = value.indexOf("=");
    cookies.set(value.slice(0, i), value.slice(i + 1));
  }
  return response;
}
export async function simulate(n: number) {
  if (!Number.isInteger(n) || !scenarios[n - 1]) return null;
  try {
    const check = await request("auth/csrf", new Map());
    if (!(await check.json()).csrfToken) return false;
  } catch {
    return false;
  }
  const userId = "lab" + n,
    id = "fixture" + n;
  const user = await db.user.findFirstOrThrow({
    where: { id: userId, lab: true, role: "Student" },
  });
  const now = Date.now(),
    until = new Date(
      now + (n === 2 ? limits.lockMinutes * 60000 + 5000 : 70000),
    );
  const acquired = await db.$transaction(async (tx) => {
    if (
      await tx.labLease.findFirst({
        where: { scenario: userId, until: { gt: new Date() } },
      })
    )
      return false;
    await tx.labLease.upsert({
      where: { scenario: userId },
      create: { scenario: userId, until },
      update: { until },
    });
    return true;
  });
  if (!acquired) return null;
  const data = {
    start: new Date(now + (n === 3 ? 600000 : -600000)),
    end: new Date(now + 1200000),
    release: new Date(now + 1800000),
  };
  await db.examination.upsert({
    where: { id },
    update: data,
    create: {
      id,
      ...data,
      subject: "Controlled fixture",
      code: "LAB",
      facultyId: "faculty1",
      students: { create: n === 8 ? [] : [{ userId }] },
      resources: {
        create: ["key", "paper"].map((kind) => ({
          kind,
          content: Buffer.from("Test document"),
        })),
      },
    },
  });
  const [scenario, expected, wanted] = scenarios[n - 1],
    cookies = new Map<string, string>();
  const begin = Date.now();
  async function authenticate(device: string) {
    cookies.clear();
    const { csrfToken } = await (await request("auth/csrf", cookies)).json();
    const res = await request(
      "auth/callback/credentials",
      cookies,
      new URLSearchParams({
        csrfToken,
        email: user.email,
        device,
        password: n === 2 ? "invalid-lab-input" : process.env.LAB_PASSWORD!,
        json: "true",
        callbackUrl: origin,
      }),
    );
    await res.text();
    return res.status;
  }
  let actual = 0,
    valid = true;
  try {
    const count = repetitions(n);
    if (n === 2) {
      for (let i = 0; i < count; i++) {
        actual = await authenticate("lab-a");
        valid &&= actual === 401;
      }
    } else {
      actual = await authenticate("lab-a");
      valid = actual === 200;
      if (valid && n === 6) actual = await authenticate("lab-b");
      else if (valid)
        for (let i = 0; i < count; i++) {
          const res = await request(
            "portal",
            cookies,
            JSON.stringify({
              action: n === 4 ? "Dashboard" : n === 9 ? "Account" : "Download",
              id,
              kind: n === 5 ? "key" : "paper",
            }),
          );
          actual = res.status;
          await res.text();
          if (i < count - 1 && actual !== 200) {
            valid = false;
            break;
          }
        }
    }
  } catch {
    actual = 0;
    valid = false;
  } finally {
    await db.session.deleteMany({ where: { userId } });
  }
  const events = await db.securityIncident.findMany({
    where: { userId, time: { gte: new Date(begin) } },
  });
  const observed = events.map((x) => x.type).join(", ") || "None";
  return db.securityTestRun.create({
    data: {
      scenario,
      expected,
      observed,
      wanted,
      actual,
      passed: valid && actual === wanted && observed === expected,
      duration: Date.now() - begin,
    },
  });
}
