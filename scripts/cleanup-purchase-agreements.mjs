// One-time cleanup: hapus Agreement records dgn purpose="purchase".
//
// Purchase agreement sekarang pakai docx template (lib/pdf/templates/perjanjian-jasa-vpb.docx),
// bukan Agreement collection. Records purpose="purchase" tidak terpakai lagi.
//
// Idempotent: aman dijalankan berkali-kali.
// Usage: node scripts/cleanup-purchase-agreements.mjs

import mongoose from "mongoose";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.join(__dirname, "..", ".env.local");
const env = fs
  .readFileSync(envPath, "utf-8")
  .split("\n")
  .reduce((a, l) => {
    const i = l.indexOf("=");
    if (i > 0 && !l.trim().startsWith("#")) {
      a[l.slice(0, i).trim()] = l.slice(i + 1).trim().replace(/^"|"$/g, "");
    }
    return a;
  }, {});

await mongoose.connect(env.MONGODB_URI, { dbName: env.MONGODB_DB });
const db = mongoose.connection.db;

const before = await db.collection("agreement").countDocuments({ purpose: "purchase" });
console.log(`[scan] ${before} agreement record(s) dgn purpose="purchase"`);

if (before > 0) {
  const items = await db
    .collection("agreement")
    .find({ purpose: "purchase" }, { projection: { _id: 1, version: 1, title: 1, isActive: 1 } })
    .toArray();
  items.forEach((a) =>
    console.log(`  - ${a._id} | ${a.version} | "${a.title}" | active=${a.isActive}`)
  );

  const r = await db.collection("agreement").deleteMany({ purpose: "purchase" });
  console.log(`[delete] removed ${r.deletedCount} record(s)`);
} else {
  console.log("[noop] tidak ada record untuk dihapus");
}

const after = await db.collection("agreement").countDocuments({});
console.log(`[summary] ${after} agreement record(s) tersisa (semua purpose="registration")`);

await mongoose.disconnect();
process.exit(0);
