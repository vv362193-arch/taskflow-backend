import { PrismaClient } from "@prisma/client";
import bcrypt from "bcrypt";
import crypto from "crypto";

const prisma = new PrismaClient();

const BCRYPT_ROUNDS = 12;

const DEFAULT_LABELS = [
  { name: "Bug", color: "red", bgClass: "bg-red-500/15", textClass: "text-red-400" },
  { name: "Feature", color: "indigo", bgClass: "bg-indigo-500/15", textClass: "text-indigo-400" },
  { name: "Design", color: "pink", bgClass: "bg-pink-500/15", textClass: "text-pink-400" },
  { name: "Backend", color: "emerald", bgClass: "bg-emerald-500/15", textClass: "text-emerald-400" },
  { name: "Frontend", color: "cyan", bgClass: "bg-cyan-500/15", textClass: "text-cyan-400" },
  { name: "Improvement", color: "amber", bgClass: "bg-amber-500/15", textClass: "text-amber-400" },
  { name: "Documentation", color: "slate", bgClass: "bg-slate-500/15", textClass: "text-slate-400" },
];

function deterministicUuid(seed: string): string {
  return crypto.createHash("md5").update(`label:${seed}`).digest("hex")
    .replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, "$1-$2-$3-$4-$5");
}

async function main() {
  console.log("Seeding database...");

  for (const label of DEFAULT_LABELS) {
    const id = deterministicUuid(label.name);
    await prisma.label.upsert({
      where: { id },
      update: {},
      create: { id, ...label, isCustom: false },
    });
  }
  console.log(`Seeded ${DEFAULT_LABELS.length} default labels`);

  if (process.env.NODE_ENV !== "production") {
    const hashedPassword = await bcrypt.hash("password123", BCRYPT_ROUNDS);
    await prisma.user.upsert({
      where: { email: "demo@taskflow.dev" },
      update: {},
      create: {
        name: "Demo User",
        email: "demo@taskflow.dev",
        password: hashedPassword,
      },
    });
    console.log("Demo user created: demo@taskflow.dev / password123");
  }

  console.log("Seeding complete.");
}

main()
  .catch((e) => {
    console.error("Seed error:", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
