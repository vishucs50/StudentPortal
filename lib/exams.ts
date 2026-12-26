import { z } from "zod";
import { db } from "./db";
import type { Examination, Enrollment } from "@prisma/client";
export const schedule = z
  .object({
    id: z.string().optional(),
    subject: z.string().trim().min(1).max(100),
    code: z.string().trim().min(1).max(20),
    facultyId: z.string(),
    students: z.array(z.string()).max(500),
    start: z.coerce.date(),
    end: z.coerce.date(),
    release: z.coerce.date(),
  })
  .refine((x) => x.start < x.end && x.end <= x.release);
export async function save(input: unknown) {
  const { id, students, ...data } = schedule.parse(input);
  if (
    !(await db.user.findFirst({
      where: { id: data.facultyId, role: "Faculty" },
    })) ||
    students.length !==
      (await db.user.count({
        where: { id: { in: students }, role: "Student", lab: false },
      }))
  )
    return false;
  const create = students.map((userId) => ({ userId }));
  if (id)
    await db.examination.update({
      where: { id },
      data: { ...data, students: { deleteMany: {}, create } },
    });
  else await db.examination.create({ data: { ...data, students: { create } } });
  return true;
}
export function policy(
  u: { role: string; id: string },
  e: Examination & { students: Enrollment[] },
  kind: string,
  now = new Date(),
) {
  if (u.role === "Admin") return "";
  if (u.role === "Faculty")
    return e.facultyId === u.id ? "" : "Cross-exam access";
  if (!e.students.some((s) => s.userId === u.id)) return "Cross-exam access";
  if (kind === "key") return now < e.release ? "Unpublished key" : "";
  return now < e.start ? "Early paper" : now >= e.end ? "Window closed" : "";
}
export const files = {
  async read(examId: string, kind: string) {
    return db.examinationResource.findUnique({
      where: { examId_kind: { examId, kind } },
    });
  },
  async write(examId: string, kind: string, text: string) {
    const content = Buffer.from(text);
    await db.examinationResource.upsert({
      where: { examId_kind: { examId, kind } },
      update: { content },
      create: { examId, kind, content },
    });
  },
};
