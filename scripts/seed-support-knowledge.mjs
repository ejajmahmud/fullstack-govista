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

const userColl = db.collection("user");
const owner =
  (await userColl.findOne({ email: "admin@govista.local" })) ??
  (await userColl.findOne({ role: "super_admin" }));
if (!owner) {
  console.error("No super_admin user found. Run scripts/seed.mjs first.");
  await mongoose.disconnect();
  process.exit(1);
}

const ENTRIES = [
  {
    title: "Cara mendaftar akun govista",
    category: "akun_login",
    content:
      "Untuk mendaftar, buka halaman registrasi govista dan isi nama, email, serta nomor WhatsApp aktif. Jika Anda diundang oleh agen atau koordinator, masukkan kode referral mereka pada kolom yang tersedia agar akun langsung terhubung. Setelah mengisi formulir, Anda akan menerima email aktivasi.",
  },
  {
    title: "Aktivasi akun lewat email",
    category: "akun_login",
    content:
      "Setelah mendaftar, cek kotak masuk email (termasuk folder Spam) untuk tautan aktivasi dari govista. Klik tautan tersebut untuk mengaktifkan akun. Tautan berlaku terbatas; jika kedaluwarsa, minta kirim ulang email aktivasi dari halaman login.",
  },
  {
    title: "Lupa password",
    category: "akun_login",
    content:
      "Jika lupa password, klik 'Lupa password' di halaman login, masukkan email terdaftar, lalu ikuti tautan reset yang dikirim ke email Anda. Buat password baru yang kuat. Tautan reset hanya berlaku sementara demi keamanan.",
  },
  {
    title: "Pembayaran via transfer manual BCA",
    category: "pembayaran",
    content:
      "Pembayaran dapat dilakukan lewat transfer manual ke rekening BCA a.n. Vistamaju Penasihat Berjangka. Transfer sesuai nominal yang tertera pada tagihan, lalu unggah bukti pembayaran melalui portal. Admin akan memverifikasi pembayaran dalam 1x24 jam kerja.",
  },
  {
    title: "Cek status verifikasi KYC",
    category: "kyc",
    content:
      "Status KYC dapat dilihat pada dashboard akun Anda. Setelah mengunggah dokumen (KTP dan data pendukung), status akan berubah menjadi 'Menunggu Verifikasi'. Tim akan meninjau dokumen; jika ada yang kurang jelas Anda akan diminta mengunggah ulang. Verifikasi biasanya selesai dalam beberapa hari kerja.",
  },
  {
    title: "Cara berlangganan paket layanan",
    category: "langganan_produk",
    content:
      "Untuk berlangganan, buka menu paket layanan, pilih paket yang sesuai kebutuhan Anda, lalu lanjutkan ke pembayaran. Setelah pembayaran terverifikasi, langganan aktif dan Anda memperoleh akses ke konten serta sinyal sesuai paket. Masa berlaku langganan tampil di dashboard.",
  },
];

const coll = db.collection("support_knowledge");
let inserted = 0;
for (const e of ENTRIES) {
  const existing = await coll.findOne({ title: e.title });
  if (existing) {
    console.log(`- Knowledge "${e.title}" exists, skipped`);
    continue;
  }
  await coll.insertOne({
    title: e.title,
    content: e.content,
    category: e.category,
    isActive: true,
    embedding: [],
    embeddedAt: null,
    createdBy: owner._id,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  inserted += 1;
  console.log(`✓ Seeded knowledge "${e.title}"`);
}

console.log(`Inserted ${inserted} new knowledge entries. Run the re-embed endpoint on the server to generate embeddings.`);
await mongoose.disconnect();
console.log("Done.");
