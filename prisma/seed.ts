import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcrypt";
const db = new PrismaClient();
async function seed() {
  const hash = await bcrypt.hash(process.env.DEMO_PASSWORD!, 12),
    secret = await bcrypt.hash(process.env.LAB_PASSWORD!, 12);
  for (const [role, n] of Object.entries({
    Student: 50,
    Faculty: 5,
    Admin: 2,
    Lab: 9,
  })) {
    for (let i = 1; i <= n; i++) {
      const id = role.toLowerCase() + i,
        lab = role === "Lab";
      const name = lab
        ? "Simulation " + i
        : role === "Faculty"
          ? ["Mira Ray", "Kiran Malik", "Neha Jain", "Raj Kumar", "Meera Bose"][
              i - 1
            ]
          : role === "Admin"
            ? ["Aditi Rao", "Sam Roy"][i - 1]
            : [
                "Anya",
                "Rohan",
                "Sara",
                "Ishaan",
                "Leela",
                "Arjun",
                "Zoya",
                "Dev",
                "Asha",
                "Neil",
              ][(i - 1) % 10] +
              " " +
              ["Sen", "Rao", "Das", "Kapoor", "Shah"][Math.floor((i - 1) / 10)];
      await db.user.upsert({
        where: { id },
        update: { hash: lab ? secret : hash },
        create: {
          id,
          email: id + "@campus.test",
          name,
          lab,
          hash: lab ? secret : hash,
          role: lab ? "Student" : role,
        },
      });
    }
  }
  for (let i = 0; i < 10; i++) {
    const id = "exam" + i,
      subject = [
        "Cloud Computing",
        "Database Systems",
        "Operating Systems",
        "Computer Networks",
        "Software Engineering",
      ][i % 5];
    const hour = (h: number) => new Date(Date.now() + h * 3600000),
      h = [-1, 24, -48, 48, -5, 72, -72, 96, -96, 120][i];
    const data = {
      subject,
      code: "CS" + (301 + (i % 5)),
      facultyId: "faculty" + (1 + (i % 5)),
      start: hour(h),
      end: hour(h + 3),
      release: hour(h + 6),
    };
    await db.examination.upsert({
      where: { id },
      update: data,
      create: {
        id,
        ...data,
        students: {
          create: Array.from({ length: 50 }, (_, k) => ({
            userId: "student" + (k + 1),
          })).filter((_, k) => k === 0 || k % 5 !== i % 5),
        },
        resources: {
          create: ["paper", "key"].map((kind) => ({
            kind,
            content: Buffer.from(
              subject +
                " • Practice " +
                kind +
                "\n" +
                (kind === "paper"
                  ? "Explain role-based access control."
                  : "Permissions are assigned to roles and users receive roles."),
            ),
          })),
        },
      },
    });
  }
}
seed().finally(() => db.$disconnect());
