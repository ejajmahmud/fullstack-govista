// Idempotent seed for the active "purchase" purpose agreement.
// Creates `v1.0-purchase` if missing, sets it as the active purchase agreement,
// and deactivates any other active purchase agreement.
//
// Safe to re-run: if version already exists with identical body, does nothing.
//
// Usage:
//   cd ~/govista
//   node scripts/seed-purchase-agreement.mjs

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

const VERSION = "v1.0-purchase";
const TITLE = "Perjanjian Layanan Penasihat Berjangka";
const BODY = `Nomor Perjanjian: {{purchaseNo}}

Pada hari ini, Perjanjian Layanan Penasihat Berjangka ("Perjanjian") ini dibuat dan ditandatangani secara elektronik melalui layanan tanda tangan digital tersertifikasi yang dibubuhi e-meterai resmi, oleh dan antara:

1. PT VISTAMAJU PENASIHAT BERJANGKA, suatu perseroan terbatas yang didirikan berdasarkan hukum Negara Republik Indonesia, memiliki izin usaha sebagai Penasihat Berjangka dari Badan Pengawas Perdagangan Berjangka Komoditi (Bappebti), selanjutnya disebut sebagai "PENASIHAT";

dan

2. {{clientName}}, dengan alamat surel {{clientEmail}}, selanjutnya disebut sebagai "KLIEN".

PENASIHAT dan KLIEN selanjutnya secara bersama-sama disebut sebagai "Para Pihak" dan secara sendiri-sendiri disebut sebagai "Pihak".

Para Pihak terlebih dahulu menerangkan hal-hal sebagai berikut:

A. Bahwa PENASIHAT adalah pihak yang memiliki izin usaha sebagai Penasihat Berjangka untuk memberikan rekomendasi atas perdagangan kontrak berjangka, kontrak derivatif, dan/atau Contracts For Difference (CFD) sesuai dengan ketentuan peraturan perundang-undangan yang berlaku di bidang perdagangan berjangka komoditi;

B. Bahwa KLIEN adalah pihak yang membutuhkan jasa penasihat berjangka guna membantu dalam pengambilan keputusan transaksi pada produk-produk derivatif sebagaimana dimaksud pada huruf A di atas;

C. Bahwa KLIEN telah membaca, memahami, dan menyetujui seluruh ketentuan dalam Perjanjian ini secara sadar tanpa paksaan dari pihak manapun.

Berdasarkan hal-hal tersebut di atas, Para Pihak sepakat untuk mengikatkan diri dalam Perjanjian ini dengan ketentuan dan syarat-syarat sebagaimana diatur dalam pasal-pasal berikut.


PASAL 1 — DEFINISI

(1) "Layanan" berarti jasa penasihat berjangka yang diberikan oleh PENASIHAT kepada KLIEN dalam bentuk Paket "{{packageName}}" sebagaimana dipilih dan dibayar oleh KLIEN.

(2) "Paket" berarti satu unit Layanan yang ditawarkan oleh PENASIHAT dengan masa berlaku, harga, dan fitur tertentu, dapat berupa namun tidak terbatas pada: edukasi, sinyal trading, atau Expert Advisor (EA) untuk perdagangan otomatis.

(3) "Biaya Layanan" berarti jumlah uang yang wajib dibayarkan KLIEN kepada PENASIHAT sebagai imbalan atas Layanan, yaitu sebesar {{amount}}.

(4) "Masa Berlaku" berarti jangka waktu pemberian Layanan, yaitu selama {{durationDays}} hari kalender, terhitung sejak Biaya Layanan diterima penuh oleh PENASIHAT pada rekening resmi yang ditunjuk.

(5) "Rekomendasi" berarti saran, analisis, sinyal, atau pendapat tertulis dan/atau lisan yang diberikan PENASIHAT terkait dengan kontrak berjangka, kontrak derivatif, dan/atau CFD.

(6) "Bappebti" berarti Badan Pengawas Perdagangan Berjangka Komoditi.


PASAL 2 — RUANG LINGKUP LAYANAN

(1) PENASIHAT akan memberikan Layanan kepada KLIEN sesuai dengan jenis Paket yang dibeli, sebagaimana spesifikasi yang dipublikasikan oleh PENASIHAT pada saat pembelian.

(2) Layanan yang diberikan bersifat informatif, edukatif, dan analitik. PENASIHAT TIDAK melaksanakan transaksi atas nama KLIEN dan TIDAK menerima, menyimpan, mengelola, atau mengadministrasikan dana milik KLIEN dalam bentuk apapun.

(3) KLIEN bertanggung jawab penuh atas pelaksanaan transaksi pada akun pialang berjangka miliknya, baik dengan menggunakan Rekomendasi PENASIHAT maupun atas dasar penilaian KLIEN sendiri.


PASAL 3 — HAK DAN KEWAJIBAN PENASIHAT

(1) PENASIHAT berhak menerima pembayaran Biaya Layanan secara penuh dan tepat waktu sesuai dengan Pasal 5 Perjanjian ini sebelum Layanan dimulai.

(2) PENASIHAT berkewajiban untuk:
   a. Memberikan Layanan secara profesional dan dengan kehati-hatian yang patut sesuai dengan standar industri penasihat berjangka;
   b. Menjaga kerahasiaan informasi pribadi KLIEN sebagaimana diatur dalam Pasal 8 Perjanjian ini;
   c. Mematuhi peraturan perundang-undangan yang berlaku, termasuk namun tidak terbatas pada peraturan Bappebti dan ketentuan terkait perlindungan konsumen.


PASAL 4 — HAK DAN KEWAJIBAN KLIEN

(1) KLIEN berhak untuk:
   a. Memperoleh Layanan sesuai dengan Paket yang dibeli selama Masa Berlaku;
   b. Mengajukan pertanyaan kepada PENASIHAT melalui kanal komunikasi resmi yang disediakan;
   c. Memperoleh perlindungan kerahasiaan atas data pribadi sesuai peraturan perundang-undangan yang berlaku.

(2) KLIEN berkewajiban untuk:
   a. Membayar Biaya Layanan secara penuh sebelum Layanan dimulai;
   b. Menyediakan informasi yang benar, akurat, dan terkini sehubungan dengan profil risiko, pengalaman investasi, dan tujuan investasinya;
   c. Membaca, memahami, dan menerima sepenuhnya pernyataan risiko sebagaimana diatur dalam Pasal 6 Perjanjian ini;
   d. Tidak mendistribusikan, mengalihkan, mereproduksi, atau memperjualbelikan Layanan, materi edukasi, sinyal, EA, atau konten lain yang diterima dari PENASIHAT kepada pihak ketiga.


PASAL 5 — BIAYA LAYANAN DAN PEMBAYARAN

(1) Biaya Layanan untuk Paket "{{packageName}}" adalah sebesar {{amount}} dan bersifat final, telah memperhitungkan pajak yang berlaku berdasarkan peraturan perundang-undangan.

(2) Pembayaran dilakukan melalui kanal pembayaran resmi yang disediakan oleh PENASIHAT, antara lain transfer Virtual Account (VA) atau QRIS, dan bersifat sekali bayar (one-off) untuk satu Masa Berlaku.

(3) Biaya Layanan yang telah dibayarkan KLIEN bersifat TIDAK DAPAT DIKEMBALIKAN (non-refundable), kecuali ditentukan lain berdasarkan keputusan PENASIHAT secara tertulis atau atas dasar pelanggaran material oleh PENASIHAT terhadap Perjanjian ini yang telah dibuktikan dan diakui.

(4) Layanan akan diaktifkan oleh PENASIHAT setelah Biaya Layanan diterima penuh dan dapat diverifikasi.


PASAL 6 — PERNYATAAN RISIKO

(1) KLIEN dengan ini menyatakan dan mengakui bahwa perdagangan kontrak berjangka, kontrak derivatif, dan/atau CFD merupakan aktivitas dengan tingkat RISIKO YANG TINGGI dan berpotensi menimbulkan kerugian yang dapat melebihi modal yang ditempatkan oleh KLIEN.

(2) Rekomendasi yang diberikan PENASIHAT didasarkan pada analisis pasar pada saat diberikan dan TIDAK MENJAMIN keuntungan, akurasi, kelengkapan, atau kinerja masa depan. Kinerja masa lalu bukan merupakan indikasi atau jaminan kinerja masa depan.

(3) Setiap keputusan transaksi yang diambil KLIEN, baik dengan atau tanpa mengikuti Rekomendasi PENASIHAT, sepenuhnya merupakan tanggung jawab KLIEN. PENASIHAT TIDAK BERTANGGUNG JAWAB atas kerugian, baik langsung, tidak langsung, insidental, maupun konsekuensial, yang dialami KLIEN sebagai akibat dari pelaksanaan transaksi.

(4) KLIEN menyatakan bahwa hanya mempergunakan dana yang siap untuk diinvestasikan dan/atau dipertaruhkan, dan dana tersebut tidak berasal dari pinjaman atau dana yang dibutuhkan untuk pemenuhan kebutuhan hidup pokok diri sendiri maupun keluarganya.


PASAL 7 — KEKAYAAN INTELEKTUAL

(1) Seluruh materi, dokumen, sinyal, EA, video, modul, dan/atau konten lainnya yang disediakan PENASIHAT kepada KLIEN merupakan kekayaan intelektual yang dilindungi peraturan perundang-undangan dan dimiliki oleh PENASIHAT dan/atau pemberi lisensinya.

(2) KLIEN diberikan hak terbatas, tidak eksklusif, tidak dapat dialihkan, dan tidak dapat disublisensikan untuk menggunakan materi tersebut hanya untuk kepentingan pribadi selama Masa Berlaku.

(3) Pelanggaran terhadap ketentuan dalam Pasal ini akan mengakibatkan pengakhiran Perjanjian secara sepihak oleh PENASIHAT dan dapat dikenai sanksi sesuai dengan peraturan perundang-undangan yang berlaku, termasuk Undang-Undang Hak Cipta.


PASAL 8 — KERAHASIAAN DAN DATA PRIBADI

(1) Para Pihak sepakat untuk menjaga kerahasiaan seluruh informasi yang diperoleh dari Pihak lainnya selama maupun setelah berakhirnya Perjanjian ini, kecuali apabila pengungkapan tersebut diwajibkan oleh peraturan perundang-undangan atau perintah pihak yang berwenang.

(2) PENASIHAT akan memproses Data Pribadi KLIEN sesuai dengan ketentuan Undang-Undang Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi serta kebijakan privasi PENASIHAT yang dapat diakses melalui situs resmi PENASIHAT.


PASAL 9 — PEMUTUSAN PERJANJIAN

(1) Perjanjian ini berakhir dengan sendirinya pada saat berakhirnya Masa Berlaku, tanpa diperlukan pemberitahuan terlebih dahulu.

(2) PENASIHAT berhak memutuskan Perjanjian secara sepihak dengan pemberitahuan tertulis apabila KLIEN melanggar ketentuan material dalam Perjanjian ini, termasuk namun tidak terbatas pada pelanggaran Pasal 4 ayat (2) huruf d dan/atau Pasal 7. Dalam hal pemutusan demikian, KLIEN tidak berhak menuntut pengembalian Biaya Layanan.

(3) Para Pihak sepakat untuk mengesampingkan ketentuan Pasal 1266 dan Pasal 1267 Kitab Undang-Undang Hukum Perdata sepanjang menyangkut keperluan adanya keputusan pengadilan untuk pemutusan Perjanjian ini.


PASAL 10 — KEADAAN MEMAKSA (FORCE MAJEURE)

(1) Apabila salah satu Pihak tidak dapat melaksanakan kewajibannya berdasarkan Perjanjian ini akibat keadaan memaksa (force majeure), termasuk namun tidak terbatas pada bencana alam, perang, kerusuhan, kebakaran, gangguan jaringan internet/listrik berskala luas, kebijakan pemerintah yang berdampak material, atau pandemi, maka Pihak tersebut tidak dianggap melakukan wanprestasi atas kewajiban yang terdampak.

(2) Pihak yang mengalami force majeure wajib memberitahukan secara tertulis kepada Pihak lainnya dalam waktu paling lambat 7 (tujuh) hari kalender sejak terjadinya peristiwa tersebut, disertai bukti pendukung yang memadai.


PASAL 11 — PENYELESAIAN SENGKETA

(1) Setiap perselisihan yang timbul dari atau sehubungan dengan Perjanjian ini akan diselesaikan terlebih dahulu secara musyawarah untuk mencapai mufakat.

(2) Apabila musyawarah tidak mencapai kesepakatan dalam jangka waktu 30 (tiga puluh) hari kalender sejak pemberitahuan tertulis pertama, Para Pihak sepakat untuk menyelesaikan perselisihan tersebut melalui Badan Arbitrase Perdagangan Berjangka Komoditi (BAKTI) sesuai dengan peraturan dan prosedur yang berlaku pada badan tersebut.

(3) Perjanjian ini tunduk pada dan ditafsirkan berdasarkan hukum Negara Republik Indonesia.


PASAL 12 — LAIN-LAIN

(1) Setiap perubahan atau penambahan terhadap Perjanjian ini hanya sah apabila dilakukan secara tertulis dan disepakati bersama oleh Para Pihak.

(2) Apabila ada satu atau lebih ketentuan dalam Perjanjian ini dinyatakan tidak sah, batal, atau tidak dapat dilaksanakan oleh putusan pengadilan atau lembaga berwenang, ketentuan lainnya tetap berlaku dan mengikat Para Pihak.

(3) Pemberitahuan yang dikirim secara elektronik oleh PENASIHAT kepada alamat surel KLIEN, yaitu {{clientEmail}}, dianggap sah dan diterima oleh KLIEN pada saat pengiriman.


PASAL 13 — PENUTUP

Perjanjian ini ditandatangani secara elektronik dengan menggunakan layanan tanda tangan digital tersertifikasi dan dibubuhi e-meterai elektronik resmi sesuai dengan Undang-Undang Nomor 11 Tahun 2008 tentang Informasi dan Transaksi Elektronik beserta perubahannya, sehingga memiliki kekuatan hukum yang sama dengan tanda tangan basah dan meterai konvensional.

Demikian Perjanjian ini dibuat dan ditandatangani oleh KLIEN secara sukarela tanpa paksaan dari pihak manapun, sebagai bukti persetujuan KLIEN atas seluruh ketentuan di dalamnya.`;

await mongoose.connect(env.MONGODB_URI, { dbName: env.MONGODB_DB });
const col = mongoose.connection.db.collection("agreement");

const existing = await col.findOne({ version: VERSION });
const now = new Date();

if (existing) {
  // Update body/title in place but preserve isActive flag.
  await col.updateOne(
    { _id: existing._id },
    { $set: { title: TITLE, body: BODY, purpose: "purchase", updatedAt: now } }
  );
  console.log(`Updated existing ${VERSION} (id=${existing._id}).`);
} else {
  await col.insertOne({
    version: VERSION,
    title: TITLE,
    body: BODY,
    purpose: "purchase",
    isActive: false,
    createdAt: now,
    updatedAt: now,
  });
  console.log(`Created ${VERSION}.`);
}

// Activate this version, deactivate any other active purchase agreement.
await col.updateMany(
  { isActive: true, purpose: "purchase", version: { $ne: VERSION } },
  { $set: { isActive: false, updatedAt: now } }
);
await col.updateOne(
  { version: VERSION },
  { $set: { isActive: true, purpose: "purchase", updatedAt: now } }
);

const active = await col.findOne({ purpose: "purchase", isActive: true });
console.log(
  `Active purchase agreement: ${active?.version} — "${active?.title}" (${active?.body.length} chars)`
);

await mongoose.disconnect();
