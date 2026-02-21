import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";

const connectionString = process.env.DATABASE_URL!;

const pool = new pg.Pool({
  connectionString,
  max: 10,
  min: 0,
  maxUses: 1,
  idleTimeoutMillis: 5000,
  connectionTimeoutMillis: 15000,
  ssl: { rejectUnauthorized: false },
});

pool.on("error", () => {});

const adapter = new PrismaPg(pool);

export const prisma = new PrismaClient({ adapter });
