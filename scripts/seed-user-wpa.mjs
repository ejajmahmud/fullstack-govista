// Idempotent migration:
//   1. Ensure UserWpa "Admin Govista" exists
//   2. Backfill semua ServicePackage tanpa responsiblePersonId atau nomenclature
//      -> responsiblePersonId = Admin Govista id, nomenclature = "000"
//
// Aman dijalankan berkali-kali. Memodifikasi shared cluster (dev + prod).
// Usage: node scripts/seed-user-wpa.mjs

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

if (!env.MONGODB_URI || !env.MONGODB_DB) {
  console.error("Missing MONGODB_URI / MONGODB_DB di .env.local");
  process.exit(1);
}

await mongoose.connect(env.MONGODB_URI, { dbName: env.MONGODB_DB });
const db = mongoose.connection.db;

// 1) Find or create Admin Govista
const adminWpaName = "Admin Govista";
const adminLicenseDefault = "admin-001";
let adminWpa = await db.collection("user_wpa").findOne({ name: adminWpaName });
if (!adminWpa) {
  const now = new Date();
  const result = await db.collection("user_wpa").insertOne({
    name: adminWpaName,
    licenseNumber: adminLicenseDefault,
    createdAt: now,
    updatedAt: now,
  });
  adminWpa = { _id: result.insertedId, name: adminWpaName };
  console.log(`[create] UserWpa "${adminWpaName}" -> ${adminWpa._id}`);
} else {
  console.log(`[exists] UserWpa "${adminWpaName}" -> ${adminWpa._id}`);
}

// Backfill licenseNumber untuk WPA yang belum punya (termasuk Admin Govista
// hasil migrasi sebelumnya). Admin Govista -> "admin-001". WPA lain -> placeholder
// "PENDING" supaya schema required terpenuhi; admin akan edit manual.
const adminMissing = await db.collection("user_wpa").updateOne(
  { name: adminWpaName, $or: [{ licenseNumber: { $exists: false } }, { licenseNumber: "" }] },
  { $set: { licenseNumber: adminLicenseDefault } }
);
console.log(`[backfill] Admin Govista licenseNumber -> "${adminLicenseDefault}": modified=${adminMissing.modifiedCount}`);

const otherMissing = await db.collection("user_wpa").updateMany(
  { name: { $ne: adminWpaName }, $or: [{ licenseNumber: { $exists: false } }, { licenseNumber: "" }] },
  { $set: { licenseNumber: "PENDING" } }
);
console.log(`[backfill] non-admin WPA licenseNumber -> "PENDING": modified=${otherMissing.modifiedCount}`);

// Backfill address default Vistamaju Jakarta untuk WPA yang belum punya
const VISTAMAJU_HQ = "Jl. RS Fatmawati 15 A-18 RT/RW 002/06, Gandaria Selatan, Cilandak, Jakarta Selatan";
const addressMissing = await db.collection("user_wpa").updateMany(
  { $or: [{ address: { $exists: false } }, { address: "" }] },
  { $set: { address: VISTAMAJU_HQ } }
);
console.log(`[backfill] WPA address -> Vistamaju HQ: modified=${addressMissing.modifiedCount}`);

// 2) Backfill ServicePackage
const missingResp = await db.collection("service_package").updateMany(
  { responsiblePersonId: { $exists: false } },
  { $set: { responsiblePersonId: adminWpa._id } }
);
console.log(`[backfill] responsiblePersonId -> Admin Govista: matched=${missingResp.matchedCount} modified=${missingResp.modifiedCount}`);

const missingNom = await db.collection("service_package").updateMany(
  { nomenclature: { $exists: false } },
  { $set: { nomenclature: "000" } }
);
console.log(`[backfill] nomenclature -> "000": matched=${missingNom.matchedCount} modified=${missingNom.modifiedCount}`);

// 3) Sanity check
const total = await db.collection("service_package").countDocuments({});
const stillMissingResp = await db.collection("service_package").countDocuments({ responsiblePersonId: { $exists: false } });
const stillMissingNom = await db.collection("service_package").countDocuments({ nomenclature: { $exists: false } });
console.log(`[summary] total products=${total} missing_resp=${stillMissingResp} missing_nom=${stillMissingNom}`);

await mongoose.disconnect();
process.exit(0);
