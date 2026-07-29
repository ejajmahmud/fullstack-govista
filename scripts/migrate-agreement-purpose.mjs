// Idempotent backfill: set purpose="registration" on legacy agreements that
// don't have the field yet (created before the registration/purchase split).
//
// Usage:
//   cd ~/govista
//   node scripts/migrate-agreement-purpose.mjs

import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

const envPath = path.join(repoRoot, ".env.local");
if (!existsSync(envPath)) {
  console.error(`Missing ${envPath}. Aborting.`);
  process.exit(1);
}
const env = {};
for (const raw of readFileSync(envPath, "utf8").split("\n")) {
  const line = raw.trim();
  if (!line || line.startsWith("#")) continue;
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (!m) continue;
  let value = m[2];
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1);
  }
  env[m[1]] = value;
}

if (!env.MONGODB_URI || !env.MONGODB_DB) {
  console.error("MONGODB_URI / MONGODB_DB missing in .env.local");
  process.exit(1);
}

await mongoose.connect(env.MONGODB_URI, { dbName: env.MONGODB_DB });
const result = await mongoose.connection.db
  .collection("agreement")
  .updateMany({ purpose: { $exists: false } }, { $set: { purpose: "registration" } });
console.log(`Backfilled purpose on ${result.modifiedCount} agreement(s).`);
await mongoose.disconnect();
