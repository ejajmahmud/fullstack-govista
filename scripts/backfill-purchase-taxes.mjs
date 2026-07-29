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
  if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
    value = value.slice(1, -1);
  }
  env[m[1]] = value;
}

if (!env.MONGODB_URI || !env.MONGODB_DB) {
  console.error("MONGODB_URI / MONGODB_DB missing in .env.local");
  process.exit(1);
}

mongoose.set("strictQuery", true);
await mongoose.connect(env.MONGODB_URI, { dbName: env.MONGODB_DB });
const db = mongoose.connection.db;
console.log(`Connected to ${env.MONGODB_DB}`);

const sysColl = db.collection("system_config");
const ppnCfg = await sysColl.findOne({ key: "tax.ppn_pct" });
const ppnPct = typeof ppnCfg?.value === "number" ? ppnCfg.value : 11;

const purchaseColl = db.collection("purchase");
const totalPaid = await purchaseColl.countDocuments({ status: "paid" });
const cursor = purchaseColl.find({ status: "paid", taxes: { $exists: false } });

let updated = 0;
for await (const doc of cursor) {
  const gross = typeof doc.amount === "number" ? doc.amount : 0;
  const ppnAmount = Math.round((gross * ppnPct) / (100 + ppnPct));
  const nettAmount = gross - ppnAmount;
  const result = await purchaseColl.updateOne(
    { _id: doc._id, taxes: { $exists: false } },
    { $set: { taxes: { ppnPct, ppnAmount, nettAmount } } }
  );
  if (result.modifiedCount === 1) updated += 1;
}

console.log(`✓ Backfilled taxes on ${updated} paid purchase(s) (ppnPct=${ppnPct})`);
console.log(`- ${totalPaid - updated} paid purchase(s) already had taxes, skipped`);

await mongoose.disconnect();
console.log("Done.");
