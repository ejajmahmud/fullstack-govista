// Idempotent seed script: agreement, questionnaire questions, system config, admin user.
// Usage:
//   cd ~/Documents/Wisnu/govista
//   node scripts/seed.mjs
//
// Reads MONGODB_URI + MONGODB_DB from .env.local. Skips items that already exist.
// Generates an admin password (printed once) only when admin user is being created.

import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

// --- Load .env.local ---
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

// --- Connect ---
mongoose.set("strictQuery", true);
await mongoose.connect(env.MONGODB_URI, { dbName: env.MONGODB_DB });
const db = mongoose.connection.db;
console.log(`Connected to ${env.MONGODB_DB}`);

// --- Agreement ---
const agreementColl = db.collection("agreement");
const existingAgreement = await agreementColl.findOne({ isActive: true });
if (!existingAgreement) {
  await agreementColl.insertOne({
    version: "v1.0",
    title: "Perjanjian Layanan govista",
    body:
      `Selamat datang di govista — portal layanan klien PT Vistamaju Penasihat Berjangka.\n\n` +
      `1. Layanan ini diperuntukkan bagi calon dan klien terdaftar Vistamaju.\n` +
      `2. Anda menyetujui untuk memberikan informasi yang benar dan akurat selama proses registrasi dan KYC.\n` +
      `3. Layanan trading dan advisory yang ditawarkan tunduk pada peraturan Bappebti / OJK serta peraturan internal Vistamaju.\n` +
      `4. Risiko trading instrumen derivatif (CFD, futures, forex) sepenuhnya menjadi tanggung jawab klien.\n` +
      `5. Vistamaju tidak menjamin keuntungan dan tidak bertanggung jawab atas kerugian akibat keputusan trading klien.\n\n` +
      `(Versi placeholder — admin akan mengganti dengan teks final dari tim legal.)`,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  console.log("✓ Seeded agreement v1.0");
} else {
  console.log(`- Agreement exists (${existingAgreement.version}), skipped`);
}

// --- System config: risk_score thresholds ---
const sysColl = db.collection("system_config");
const thresholdsKey = "risk_score.thresholds";
const existingCfg = await sysColl.findOne({ key: thresholdsKey });
if (!existingCfg) {
  await sysColl.insertOne({
    key: thresholdsKey,
    value: { moderate: 30, aggressive: 60 },
    description: "score < moderate → conservative; ≥ aggressive → aggressive; else moderate",
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  console.log("✓ Seeded system_config:", thresholdsKey);
} else {
  console.log(`- system_config ${thresholdsKey} exists, skipped`);
}

// --- System config: payment default method ---
const defaultMethodKey = "payment.default_method";
const existingDefaultMethod = await sysColl.findOne({ key: defaultMethodKey });
if (!existingDefaultMethod) {
  await sysColl.insertOne({
    key: defaultMethodKey,
    value: "manual_transfer",
    description: "Default payment method for new purchases ('flip' | 'manual_transfer')",
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  console.log("✓ Seeded system_config:", defaultMethodKey);
} else {
  console.log(`- system_config ${defaultMethodKey} exists, skipped`);
}

// --- System config: manual transfer bank details ---
const manualTransferKey = "payment.manual_transfer";
const existingManualTransfer = await sysColl.findOne({ key: manualTransferKey });
if (!existingManualTransfer) {
  await sysColl.insertOne({
    key: manualTransferKey,
    value: {
      bank: "BCA",
      accountNumber: "4978330353",
      accountName: "Vistamaju Penasihat Berjangka",
      instructions:
        "Transfer sesuai nominal tercantum. Setelah transfer, upload bukti pembayaran untuk diverifikasi admin (1×24 jam kerja).",
    },
    description: "Bank account info shown on manual transfer payment page",
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  console.log("✓ Seeded system_config:", manualTransferKey);
} else {
  console.log(`- system_config ${manualTransferKey} exists, skipped`);
}

// --- Questionnaire questions (16 questions, all single_choice, 4 categories × 4) ---
const qColl = db.collection("questionnaire_question");
const existingCount = await qColl.countDocuments({});
if (existingCount === 0) {
  const QUESTIONS = [
    // trading_experience
    {
      category: "trading_experience",
      questionText: "Berapa lama pengalaman Anda dalam trading derivatif (CFD, futures, forex)?",
      options: [
        ["Belum pernah", "never", 1],
        ["< 1 tahun", "lt1", 2],
        ["1-3 tahun", "1to3", 3],
        ["> 3 tahun", "gt3", 4],
      ],
    },
    {
      category: "trading_experience",
      questionText: "Seberapa sering Anda melakukan transaksi trading?",
      options: [
        ["Tidak pernah", "never", 1],
        ["Beberapa kali per tahun", "yearly", 2],
        ["Beberapa kali per bulan", "monthly", 3],
        ["Hampir setiap hari", "daily", 4],
      ],
    },
    {
      category: "trading_experience",
      questionText: "Instrumen apa yang pernah Anda perdagangkan?",
      options: [
        ["Hanya saham/reksadana", "stocks_only", 1],
        ["Saham + obligasi", "stocks_bonds", 2],
        ["Forex / komoditas", "forex_comm", 3],
        ["Derivatif kompleks (opsi, futures, CFD)", "derivatives", 4],
      ],
    },
    {
      category: "trading_experience",
      questionText: "Apakah Anda pernah menggunakan strategi leverage / margin?",
      options: [
        ["Tidak pernah", "never", 1],
        ["Pernah, tapi tidak rutin", "rare", 2],
        ["Cukup sering", "often", 3],
        ["Selalu menggunakan leverage", "always", 4],
      ],
    },
    // background_finance
    {
      category: "background_finance",
      questionText: "Latar belakang pekerjaan Anda paling sesuai dengan:",
      options: [
        ["Mahasiswa / pelajar", "student", 1],
        ["Karyawan non-finansial", "employee_other", 2],
        ["Karyawan industri keuangan", "employee_finance", 3],
        ["Profesional pasar modal / trader profesional", "pro_trader", 4],
      ],
    },
    {
      category: "background_finance",
      questionText: "Estimasi penghasilan tahunan Anda:",
      options: [
        ["< Rp 50 juta", "lt50", 1],
        ["Rp 50 - 200 juta", "50to200", 2],
        ["Rp 200 - 500 juta", "200to500", 3],
        ["> Rp 500 juta", "gt500", 4],
      ],
    },
    {
      category: "background_finance",
      questionText: "Estimasi total aset finansial likuid Anda (di luar properti utama):",
      options: [
        ["< Rp 100 juta", "lt100", 1],
        ["Rp 100 - 500 juta", "100to500", 2],
        ["Rp 500 juta - 2 miliar", "500to2b", 3],
        ["> Rp 2 miliar", "gt2b", 4],
      ],
    },
    {
      category: "background_finance",
      questionText: "Berapa persen dari aset Anda yang ingin dialokasikan untuk trading derivatif?",
      options: [
        ["≤ 5%", "le5", 1],
        ["5 - 15%", "5to15", 2],
        ["15 - 30%", "15to30", 3],
        ["> 30%", "gt30", 4],
      ],
    },
    // risk_appetite
    {
      category: "risk_appetite",
      questionText: "Apa tujuan utama Anda berinvestasi/trading?",
      options: [
        ["Menjaga nilai modal", "preserve", 1],
        ["Tumbuh perlahan dan stabil", "slow_growth", 2],
        ["Tumbuh cukup agresif dengan risiko terukur", "moderate_growth", 3],
        ["Maksimalkan return walau risiko tinggi", "aggressive", 4],
      ],
    },
    {
      category: "risk_appetite",
      questionText: "Jika nilai portofolio Anda turun 20% dalam sebulan, reaksi Anda:",
      options: [
        ["Langsung tarik semua dana", "withdraw_all", 1],
        ["Kurangi sebagian posisi", "reduce", 2],
        ["Tahan posisi dan tunggu pulih", "hold", 3],
        ["Tambah posisi karena harga lebih murah", "buy_more", 4],
      ],
    },
    {
      category: "risk_appetite",
      questionText: "Tingkat fluktuasi yang dapat Anda terima per tahun:",
      options: [
        ["≤ 5%", "le5", 1],
        ["5 - 15%", "5to15", 2],
        ["15 - 30%", "15to30", 3],
        ["> 30%", "gt30", 4],
      ],
    },
    {
      category: "risk_appetite",
      questionText: "Jangka waktu investasi yang Anda harapkan:",
      options: [
        ["< 6 bulan", "lt6m", 1],
        ["6 bulan - 2 tahun", "6mto2y", 2],
        ["2 - 5 tahun", "2to5y", 3],
        ["> 5 tahun", "gt5y", 4],
      ],
    },
    // mandatory
    {
      category: "mandatory",
      questionText: "Apakah Anda memahami bahwa trading derivatif memiliki risiko kehilangan modal hingga 100%?",
      options: [
        ["Tidak paham", "no", 1],
        ["Sedikit paham", "some", 2],
        ["Paham", "yes", 3],
        ["Sangat paham dan menerima", "fully", 4],
      ],
    },
    {
      category: "mandatory",
      questionText: "Apakah Anda menyadari bahwa rekomendasi/advisory dari Vistamaju bukan jaminan keuntungan?",
      options: [
        ["Tidak", "no", 1],
        ["Tidak yakin", "unsure", 2],
        ["Ya, saya menyadari", "yes", 3],
        ["Ya, dan saya bertanggung jawab atas keputusan saya", "fully", 4],
      ],
    },
    {
      category: "mandatory",
      questionText: "Sumber dana yang Anda gunakan untuk trading:",
      options: [
        ["Pinjaman / hutang", "loan", 1],
        ["Dana darurat", "emergency", 2],
        ["Tabungan reguler", "savings", 3],
        ["Dana investasi yang dialokasikan khusus", "allocated", 4],
      ],
    },
    {
      category: "mandatory",
      questionText: "Apakah Anda siap menerima kemungkinan tidak ada trading signal yang berhasil dalam periode tertentu?",
      options: [
        ["Tidak", "no", 1],
        ["Ragu", "unsure", 2],
        ["Siap", "yes", 3],
        ["Siap, dan paham bahwa hasil bersifat probabilistik", "fully", 4],
      ],
    },
  ];

  let order = 1;
  const docs = QUESTIONS.map((q) => ({
    order: order++,
    category: q.category,
    questionText: q.questionText,
    inputType: "single_choice",
    required: true,
    isActive: true,
    options: q.options.map(([label, value, score]) => ({ label, value, score })),
    createdAt: new Date(),
    updatedAt: new Date(),
  }));
  await qColl.insertMany(docs);
  console.log(`✓ Seeded ${docs.length} questionnaire questions`);
} else {
  console.log(`- ${existingCount} questionnaire questions already exist, skipped`);
}

// --- Admin user ---
const userColl = db.collection("user");
const ADMIN_EMAIL = "admin@govista.local";
const existingAdmin = await userColl.findOne({ email: ADMIN_EMAIL });
if (!existingAdmin) {
  const password = crypto.randomBytes(9).toString("base64").replace(/[+/=]/g, "").slice(0, 14);
  const passwordHash = await bcrypt.hash(password, 12);
  await userColl.insertOne({
    email: ADMIN_EMAIL,
    passwordHash,
    fullName: "Admin govista",
    phone: "628000000000",
    role: "super_admin",
    status: "active",
    agreementAcceptedAt: new Date(),
    agreementVersion: "v1.0",
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  console.log("✓ Seeded admin user");
  console.log(`  email:    ${ADMIN_EMAIL}`);
  console.log(`  password: ${password}`);
  console.log(`  >>> Save this password now. It will not be shown again. Rotate after first login. <<<`);
} else {
  console.log(`- Admin user exists, skipped`);
}

await mongoose.disconnect();
console.log("Done.");
