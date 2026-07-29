// Seed Syarat & Ketentuan (tos) + Kebijakan Privasi (privacy) v1.0
// dari konten docx yang Wisnu submit 2026-05-23. Idempotent: skip kalau
// dokumen dgn kombinasi (kind, version) sudah ada.
//
// Side effects:
//  - Insert 2 dokumen baru (kind=tos v1.0, kind=privacy v1.0)
//  - Activate keduanya (deactivate sibling versi same-kind, kalau ada)
//  - Tandai dokumen v1.0 lama (kind=legacy) sbg kind="legacy" + isActive=false
//
// Usage:
//   cd ~/Documents/Wisnu/govista
//   node scripts/seed-tos-privacy.mjs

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

const TOS_BODY = `**PENGGUNAAN LAYANAN PT. VISTAMAJU PENASIHAT BERJANGKA**

*Diperbarui pada 21 Mei 2026*

**Informasi Perusahaan**

PT Vistamaju Penasihat Berjangka (selanjutnya disebut sebagai "PT VPB" atau "GoVista" atau "Kami") adalah perusahaan penasihat berjangka. PT VPB didirikan pada tahun 2024 dan secara resmi memperoleh izin usaha sebagai Perusahaan Penasihat Berjangka pada tahun 2026 dengan Nomor Izin 03/BAPPEBTI/SI-PNB/03/2026.

Govista.co.id adalah situs resmi milik PT VPB yang digunakan sebagai "one-stop platform" untuk mengakses segala layanan yang disediakan PT VPB sebagai perusahaan penasihat berjangka, informasi dan edukasi di bidang Perdagangan Berjangka Komoditi serta Aset Digital termasuk Aset Kripto, derivatif keuangan seperti komoditi, efek, pasar uang dan valuta asing, kripto dan aset digital.

**Nama Perusahaan**

PT Vistamaju Penasihat Berjangka

**Alamat**

Jl. R.S.Fatmawati 15 A-18, Kel. Gandaria Selatan, Kec. Cilandak, Jakarta Selatan, DKI Jakarta - 12420

**Situs**

https://govista.co.id/

**Email / CS**

vistamentor@gmail.com

**Perizinan**

- 03/BAPPEBTI/SI-PNB/03/2026 (izin Penasihat Berjangka)

**Nomor Telepon**

021-5018333 / 082123452955

**Ketentuan Umum**

Syarat dan Ketentuan Penggunaan Layanan Govista.co.id ("Syarat dan Ketentuan") adalah perjanjian antara Anda ("Anda" atau "Pengguna") dengan PT.VPB yang mengatur tentang bagaimana Anda menggunakan produk, jasa, teknologi, dan layanan yang disediakan oleh PT.VPB termasuk, namun tidak terbatas pada layanan ketika Anda mendaftarkan akun melalui situs www.Govista.co.id, situs terkait yang merupakan situs resmi PT.VPB, layanan API, dan aplikasi seluler milik PT.VPB. Seluruh layanan, edukasi, dan informasi, yang disediakan oleh PT.VPB, khususnya dalam hal ini melalui situs Govista.co.id, dioperasikan dan disediakan sesuai dengan hukum Republik Indonesia. Dengan mengakses, melakukan pemesanan/pembelian, dan/atau menggunakannya, Anda dianggap telah membaca, memahami, dan menyetujui seluruh ketentuan dalam Syarat dan Ketentuan ini. Jika Anda tidak setuju, mohon untuk tidak menggunakan Layanan GoVista. Istilah "Anda" merujuk pada Anda sebagai individu maupun entitas yang Anda wakili. Jika Anda melanggar ketentuan ini, kami berhak membatalkan akun Anda atau memblokir akses ke akun Anda tanpa pemberitahuan. Syarat dan Ketentuan ini berlaku pula untuk seluruh situs web serta komunikasi email atau jenis komunikasi lainnya antara Anda dan GoVista.

GoVista tidak bertanggung jawab atas kerugian langsung, tidak langsung, khusus, insidental, atau konsekuensial, termasuk namun tidak terbatas pada, kehilangan data atau keuntungan yang timbul dari penggunaan, atau ketidakmampuan menggunakan materi yang tersedia pada situs ini. Jika penggunaan materi dari situs ini mengakibatkan perlunya perbaikan atau koreksi peralatan atau data, Anda menanggung seluruh biayanya.

GoVista tidak bertanggung jawab atas hasil apa pun yang mungkin terjadi selama penggunaan sumber daya Kami. Kami berhak mengubah harga dan merevisi kebijakan termasuk Syarat dan Ketentuan ini kapan saja tanpa persetujuan Anda terlebih dahulu.

**Definisi**

**1. Akun** adalah akun atau akses yang diberikan kepada Pengguna untuk menagkses layanan pada situs Govista.co.id.

**2. Aset Keuangan Digital** adalah aset keuangan yang disimpan atau direpresentasikan secara digital, termasuk di dalamnya aset kripto.

**3. Aset Kripto** adalah representasi digital dari nilai yang dapat disimpan dan ditransfer menggunakan teknologi yang memungkinkan penggunaan buku besar terdistribusi seperti blockchain untuk memverifikasi transaksinya dan memastikan keamanan dan validitas informasi yang tersimpan, tidak dijamin oleh otoritas pusat seperti bank sentral tetapi diterbitkan oleh pihak swasta, dapat ditransaksikan, disimpan, dan dipindahkan atau dialihkan secara elektronik, dan dapat berupa koin digital, token, atau representasi aset lainnya yang mencakup aset kripto terdukung (backed crypto asset) dan aset kripto tidak terdukung (unbacked crypto-asset).

**4. Calon Wakil Penasihat Berjangka ("CWPA")** adalah orang perseorangan yang sedang dalam proses untuk memperoleh izin sebagai WPA.

**5. Informasi** adalah keterangan yang dapat berupa analisis mengenai harga dan volume perdagangan, risiko harga dan likuiditas, faktor faktor yang mempengaruhi pergerakan harga, kegiatan, mekanisme dan institusi Perdagangan Berjangka dan/atau penyelenggaraan Pasar Fisik Komoditi di Bursa Berjangka.

**6. Informasi Rahasia** adalah setiap informasi dan/atau data yang diberikan oleh GoVista kepada Pengguna dan/atau data yang diperoleh oleh Pengguna sebagai pelaksanaan dari Syarat dan Ketentuan, baik yang diberikan atau disampaikan secara lisan, tertulis, grafis, atau disampaikan melalui media elektronik, atau informasi dan/atau data dalam bentuk lain selama berlangsungnya Layanan atau selama Pengguna mengakses Layanan dan situs GoVista yang sifatnya tidak diketahui umum, atau hanya diperoleh sebagai hasil penyediaan Layanan yang tidak diketahui publik.

**7. Klien** adalah pihak yang telah melakukan pembelian Layanan dan mempergunakan jasa Perusahaan sebagai Penasihat Berjangka untuk mendapatkan Nasihat.

**8. Komoditi** adalah semua barang, jasa, hak dan kepentingan lainnya, dan setiap derivatif dari Komoditi, yang dapat diperdagangkan dan menjadi subjek Kontrak Berjangka, Kontrak Derivatif Syariah, dan/atau Kontrak Derivatif lainnya.

**9. Kontrak Berjangka** adalah suatu bentuk kontrak standar untuk membeli atau menjual Komoditi dalam jumlah, mutu, jenis, tempat, dan waktu penyerahan di kemudian hari yang telah ditetapkan, dan termasuk dalam pengertian Kontrak Berjangka ini adalah Opsi atas Kontrak Berjangka.

**10. Kontrak Derivatif** adalah kontrak yang nilai dan harganya bergantung pada subjek Komoditi.

**11. Layanan** adalah layanan yang disediakan oleh Perusahaan sebagai Penasihat Berjangka sebagaimana dijelaskan dalam Syarat dan Ketentuan ini.

**12. Layanan Kepenasihatan** adalah Layanan GoVista yang diberikan kepada Klien berupa Nasihat dan Rekomendasi di bidang PBK dan Aset Digital.

**13. Layanan Pendampingan CWPA** yaitu Layanan GoVista yang memfasilitasi pihak-pihak yang memenuhi syarat dan ingin menjadi WPA.

**14. Layanan Pihak Ketiga** adalah pengiklan, sponsor kontes, mitra promosi/pemasaran, dan pihak lain yang bekerja sama dengan Perusahaan, yang menyediakan konten atau produk mungkin menarik bagi Anda.

**15. Pasar Fisik Komoditi di Bursa Berjangka** yang selanjutnya disebut Pasar Fisik adalah pasar fisik terorganisir yang dilaksanakan menggunakan sarana elektronik yang difasilitasi oleh Bursa Berjangka atau sarana elektronik yang dimiliki oleh Pedagang Fisik Komoditi.

**16. Penasihat Perdagangan Berjangka** adalah orang perseorangan atau Badan Usaha yang memberikan Nasihat kepada pihak lain mengenai jual beli Komoditi berdasarkan Kontrak Berjangka, Kontrak Derivatif Syariah, dan/atau Kontrak Derivatif lainnya dengan menerima imbalan.

**17. Pengguna** adalah perorangan maupun badan hukum yang mendaftar pada situs Govista.co.id namun belum melakukan pembelian Layanan.

**18. Perangkat** adalah Perangkat apa pun yang terhubung ke internet seperti ponsel, tablet, atau komputer yang digunakan untuk mengunjungi situs Govista.co.id.

**19. Perdagangan Berjangka Komoditi** yang selanjutnya disebut Perdagangan Berjangka adalah segala sesuatu yang berkaitan dengan jual beli Komoditi dengan penarikan Margin dan penyelesaian kemudian berdasarkan Kontrak Berjangka, Kontrak Derivatif Syariah, dan/atau Kontrak Derivatif lainnya.

**20. Rekomendasi** adalah masukan yang disampaikan oleh Penasihat Berjangka kepada Klien yang tidak bersifat memaksa dengan risiko pengambilan keputusan ada di pihak Klien yang dapat berupa masukan keputusan yang perlu dilakukan oleh Klien untuk dapat mengambil manfaat dari jual-beli Komoditi berdasarkan Kontrak Berjangka, Kontrak Derivatif Syariah, dan/atau Kontrak Derivatif lainnya berbasis risiko dengan mempertimbangkan risk profile, risk appetite, dan risk objective Klien dalam melakukan transaksi Perdagangan Berjangka.

**21. Situs** adalah Situs Perusahaan yang dapat diakses melalui URL: Govista.co.id.

**22. Wakil Penasihat Berjangka ("WPA")** adalah orang perseorangan yang berdasarkan kesepakatan dengan Penasihat Berjangka, melaksanakan sebagian fungsi Penasihat Berjangka.

**Pendaftaran Akun pada Situs**

**1. Untuk dapat menggunakan Layanan Kami, Anda wajib terdaftar sebagai Pengguna dengan memenuhi persyaratan sebagai berikut:**

- 1.1. Telah berusia 18 (delapan belas) tahun atau lebih;
- 1.2. Memiliki KTP;
- 1.3. Dalam menggunakan Layanan, Anda hanya akan menggunakan dana milik sendiri dan bukan dana yang bersumber atau milik dari orang lain, atau hasil tindak pidana, pencucian uang, pendanaan terorisme dan/atau senjata pemusnah massal;
- 1.4. Cakap secara jasmani dan rohani, serta memiliki akal serta memiliki akal sehat untuk melakukan tindakan hukum (persetujuan perjanjian);
- 1.5. Melakukan pendaftaran melalui situs Govista.co.id;
- 1.6. Apabila Anda mewakili entitas badan usaha, maka Anda juga perlu memiliki perizinan usaha yang sesuai berdasarkan ketentuan hukum yang berlaku; dan
- 1.7. Menyatakan persetujuan untuk tunduk pada Syarat dan Ketentuan dan Kebijakan Privasi GoVista.

**2. Setelah melakukan pendaftaran Akun, Anda wajib memberikan informasi Anda, termasuk namun tidak terbatas pada:**

- 2.1. Identitas Diri: Nama lengkap sesuai dengan Kartu Tanda Penduduk (KTP), Paspor, atau identitas resmi lainnya yang dikeluarkan oleh pemerintah;
- 2.2. Informasi Kontak: Alamat surat elektronik (e-mail) yang aktif dan/atau nomor telepon seluler;
- 2.3. Data Kependudukan: Alamat tempat tinggal saat ini dan/atau alamat sesuai identitas;
- 2.4. Verifikasi Identitas (KYC): Foto identitas resmi dan foto diri (selfie) untuk keperluan verifikasi identitas guna mematuhi peraturan perundang-undangan mengenai Anti Pencucian Uang dan Pencegahan Pendanaan Terorisme (APU-PPT); dan

3. GoVista berhak untuk meminta informasi atau dokumen lainnya sebagaimana disebutkan dalam Syarat dan Ketentuan ini yang diperlukan sehubungan dengan informasi Pengguna. Anda dengan ini menyatakan dan menjamin bahwa setiap data/penjelasan/dokumen/informasi/pernyataan yang diberikan sehubungan dengan diri Anda dan/atau entitas yang Anda wakili, termasuk namun tidak terbatas pada proses pendaftarannya sebagai Pengguna, adalah lengkap, asli, benar, dan sesuai dengan keadaan yang sebenarnya, serta bahwa setiap data/penjelasan/dokumen/informasi/pernyataan tersebut merupakan data terbaru yang belum diubah dan masih berlaku/tidak kedaluwarsa.

4. Pengguna dengan ini setuju bahwa setiap data, penjelasan, informasi, pernyataan, dokumen yang diperoleh GoVista mengenai Pengguna, akan menjadi milik GoVista dan GoVista memiliki hak untuk melakukan verifikasi, pencocokan, penilaian, menjaga kerahasiaannya atau menggunakannya untuk kepentingan GoVista sesuai dengan ketentuan hukum yang berlaku tanpa kewajiban untuk memberitahukan atau meminta persetujuan, memberikan jaminan atau ganti rugi dan untuk alasan apapun kepada Pengguna.

5. Pengguna dengan ini memberikan persetujuan kepada GoVista untuk dapat mengungkapkan informasi mengenai Pengguna kepada aparat penegak hukum atau instansi pemerintah yang berwenang, apabila diharuskan oleh peraturan perundang-undangan yang berlaku atau atas dasar perintah pengadilan yang sah.

**Perihal Akun**

1. Setiap Akun yang dibuka akan dikelola oleh GoVista. Pengguna dilarang keras menggunakan, mengakses, atau membantu pihak lain untuk memperoleh akses tanpa hak atas Akun milik orang lain. Seluruh penggunaan Akun merupakan tanggung jawab penuh dari masing-masing pemilik Akun yang terdaftar dalam sistem basis data GoVista.

2. Ketika melakukan login Pengguna wajib menggunakan kombinasi email/username dan kata sandi yang telah terverifikasi untuk mengakses Akun. Sistem GoVista akan menolak akses secara otomatis jika kredensial tersebut tidak sesuai.

3. Pengguna bertanggung jawab penuh atas kerahasiaan kata sandi, akses email, serta seluruh aktivitas transaksi dalam Akun. Segala penyalahgunaan Akun dan kata sandi, baik dengan atau tanpa sepengetahuan Pengguna, merupakan tanggung jawab Pengguna sepenuhnya dan GoVista dibebaskan dari segala kerugian yang timbul. Jika terjadi dugaan pelanggaran atau penggunaan tanpa izin, Pengguna wajib segera menghubungi GoVista melalui e-mail ke vistamentor@gmail.com dengan melampirkan informasi pendukung.

4. Pengguna dilarang menggunakan Layanan untuk segala jenis tindak pidana, termasuk namun tidak terbatas pada pencucian uang, perjudian, pembelian barang ilegal, aktivitas terorisme, atau peretasan. Setiap pelanggaran akan mengakibatkan pemberhentian akses, dan Pengguna wajib bertanggung jawab penuh atas kerugian yang diderita oleh GoVista maupun pengguna lain.

5. GoVista berhak menutup dan/atau membekukan Akun, membatasi dan/atau menarik akses, yang telah maupun yang akan diterima, untuk jangka waktu yang tidak ditentukan apabila ditemukan aktivitas mencurigakan atau pelanggaran terhadap Syarat dan Ketentuan ini.

6. Pengguna dapat mengubah Nama Pengguna (Username) dan email yang telah terdaftar lewat pengajuan yang dikirimkan melalui vistamentor@gmail.com. Untuk menjaga kemungkinan penyalahgunaan akun, GoVista memiliki kewenangan penuh untuk menyetujui ataupun menolak pengajuan tersebut.

**Ruang Lingkup Layanan**

Layanan-Layanan GoVista yang disediakan oleh GoVista adalah:

1. Layanan Kepenasihatan yang terbagi menjadi:

- 1.1. Layanan Webinar/Seminar, yaitu Layanan berbayar untuk mengikuti webinar/seminar perkenalan dasar-dasar PBK dan Aset Digital;
- 1.2. Layanan Workshop, yaitu Layanan berbayar untuk memperoleh Pelatihan dan/atau Simulasi Perdagangan yang mencakup:
  - Online Group Discussion;
  - Pemberian Signal, Entry-Exit Setup;
  - Materi terkait trading, seperti namun tidak terbatas pada psikologi, manajemen keuangan, manajemen risiko.
- 1.3. Layanan signal provider, yaitu Layanan berbayar untuk memperoleh rekomendasi Analisa perdagangan.

2. Layanan Pendampingan CWPA yaitu Layanan GoVista yang memfasilitasi pihak-pihak yang memenuhi syarat dan ingin menjadi WPA. GoVista menyediakan platform dibawah domain resmi GoVista untuk masing-masing CWPA yang menampilkan tahapan proses sertifikasi CWPA. Layanan Pendampingan CWPA yang diberikan GoVista adalah:

- a. Pendampingan dan pembekalan materi-materi khususnya terkait PBK dan Aset Digital;
- b. Pengurusan pendaftaran kelas-kelas sertifikasi;
- c. Pengajuan Izin WPA dibawah naungan PT.VPB; dan
- d. Penyelenggaraan acara (seminar, sosialisasi, webinar) mengenai namun tidak terbatas pada:
  - i. Seputar Izin WPA
  - ii. Seputar pentingnya memperoleh nasihat PBK dan Aset Digital dari pihak yang memiliki Izin, dan
  - iii. Kelas-kelas atau Layanan dari WPA

**Pembayaran**

1. Untuk paket pembayaran satu kali, Anda setuju untuk membayar semua biaya sesuai dengan ketentuan penagihan yang berlaku pada saat biaya tersebut jatuh tempo. Penggunaan kartu kredit Anda diatur oleh perjanjian Penyedia Pembayaran Anda, bukan Ketentuan ini. Dengan memberikan informasi kartu kredit, Anda mengizinkan GoVista untuk memverifikasi informasi dan menagih akun Anda tanpa memerlukan pemberitahuan tambahan. Anda wajib segera memberi tahu GoVista jika ada perubahan alamat penagihan atau kartu kredit. GoVista berhak mengubah harga dan metode penagihan kapan saja. Kontrak untuk Layanan baru dianggap ada setelah GoVista mengirimkan email konfirmasi, SMS/MMS, atau komunikasi resmi lainnya.

2. Dengan melakukan pemesanan di GoVista, Anda menyetujui persyaratan ini beserta Kebijakan Privasi GoVista. GoVista tidak mengakomodasi pengembalian atas Layanan yang telah dibeli oleh pengguna (refund). Jika Anda tidak puas dengan produk atau layanan kami, silakan hubungi kami untuk mendiskusikan masalah yang Anda alami.

**Hak Kekayaan Intelektual**

Situs web dan seluruh isinya (perangkat lunak, teks, gambar, video, dll.) dimiliki oleh GoVista atau pemberi lisensinya dan dilindungi oleh undang-undang hak cipta Indonesia serta internasional. Materi tidak boleh disalin, dimodifikasi, atau didistribusikan tanpa izin tertulis sebelumnya dari GoVista.

**Arbitrase dan Penyelesaian Sengketa**

Bagian ini berlaku untuk setiap sengketa KECUALI TIDAK TERMASUK SENGKETA YANG BERKAITAN DENGAN KLAIM UNTUK PEMULIHAN INJUNKTIF ATAU ADIL TERKAIT PENEGAKAN ATAU VALIDITAS HAK KEKAYAAN INTELEKTUAL ANDA ATAU GoVista. Istilah "sengketa" berarti sengketa, tindakan, atau kontroversi lainnya antara Anda dan GoVista mengenai Layanan atau perjanjian ini, baik dalam kontrak, jaminan, gugatan, undang-undang, peraturan, tata cara, atau dasar hukum atau keadilan lainnya. "Sengketa" akan diberikan arti seluas-luasnya yang diperbolehkan menurut hukum.

Dalam hal terjadi sengketa, Anda atau GoVista harus memberikan Pemberitahuan Sengketa kepada pihak lainnya, yang merupakan pernyataan tertulis yang mencantumkan nama, alamat, dan informasi kontak pihak yang memberikannya, fakta-fakta yang menimbulkan sengketa, dan bantuan yang diminta. Anda harus mengirimkan Pemberitahuan Sengketa melalui email ke: vistamentor@gmail.com. GoVista akan mengirimkan Pemberitahuan Sengketa kepada Anda melalui pos ke alamat Anda jika kami memilikinya, atau ke alamat email Anda. Anda dan GoVista akan mencoba menyelesaikan sengketa apa pun melalui negosiasi informal dalam waktu Sembilan puluh (90) hari sejak tanggal Pemberitahuan Sengketa dikirimkan. Setelah Sembilan puluh (90) hari, Anda atau GoVista dapat memulai arbitrase.

**Tanggapan, Pernyataan, dan Pengaduan Penyelesaian Masalah**

Keluhan diajukan melalui vistamentor@gmail.com dengan melampirkan identitas resmi. Petugas akan memberikan surat resolusi dalam jangka waktu 10 hingga 20 hari kerja setelah keluhan diterima.

**Pernyataan dan Jaminan**

1. GoVista tidak menjamin sistem selalu bebas dari gangguan teknis atau pemeliharaan berkala.

2. Pengguna setuju untuk tidak, dan tidak akan mengizinkan orang lain untuk:
- Melisensikan, menjual, menyewakan, mengalihkan, mendistribusikan, menghosting, atau mengeksploitasi situs web secara komersial kepada pihak ketiga.
- Memodifikasi, membuat karya turunan, membongkar (disassemble), mendekripsi, atau merekayasa balik (reverse engineer) bagian apa pun dari situs web.
- Menghapus atau mengaburkan pemberitahuan hak milik (termasuk hak cipta atau merek dagang) milik GoVista atau mitranya.

3. Pengguna dengan ini menyatakan dan menjamin bahwa Pengguna hanya akan menggunakan Layanan sesuai hukum Republik Indonesia dan dilarang memanfaatkannya untuk narkotika, perjudian, senjata, skema Ponzi, atau aktivitas ilegal lainnya.

4. Pengguna menjamin bahwa seluruh data yang diberikan kepada GoVista adalah asli dan benar, serta bersedia dituntut secara pidana maupun digugat secara perdata jika terbukti memberikan data palsu, tidak benar/tidak sepenuhnya benar. Pengguna bersedia untuk melakukan pembaharuan data/informasi (profile update) apabila sewaktu-waktu diminta pihak GoVista.

5. Pengguna memberikan persetujuan dan kuasa kepada GoVista untuk menggunakan seluruh data dan informasi Pengguna untuk tujuan apa pun yang diizinkan oleh peraturan perundang-undangan, termasuk untuk keperluan pemasaran GoVista maupun mitra pihak ketiganya. Dalam hal penggunaan data memerlukan persetujuan pihak lain, Pengguna menjamin bahwa persetujuan tertulis telah diperoleh dari pihak ketiga tersebut. Oleh karenanya, GoVista dibebaskan dari segala tanggung jawab, ganti rugi, klaim, atau gugatan hukum yang timbul di kemudian hari terkait penggunaan data dan informasi yang telah mendapatkan persetujuan tertulis tersebut.

6. Pengguna menyatakan dan menjamin bahwa risiko terhadap penggunaan layanan, produk dan promosi pihak ketiga dengan Pengguna (apabila ada), ditanggung oleh Pengguna, dan Pengguna menyatakan bahwa GoVista tidak bertanggung jawab atas layanan dan kinerja layanan pihak ketiga.

7. Pengguna dengan ini bertanggung jawab sepenuhnya dan setuju bahwa GoVista tidak akan memberikan ganti rugi dan atau pertanggungjawaban dalam bentuk apapun kepada Pengguna atau pihak manapun atas segala kerugian dan atau klaim dan atau tuntutan yang timbul atau mungkin dialami oleh Pengguna sebagai akibat dari kelalaian Pengguna.

8. Pengguna dengan ini memberikan jaminan kepada GoVista bahwa Pengguna beserta dengan seluruh karyawannya, afiliasinya, dan atau pihak lain yang bekerja sama dengan Pengguna tidak akan memperbanyak dan atau membuat, memberikan, menyewakan, menjual, memindahkan, mengalihkan, dan atau mengalih-fungsikan Layanan baik sebagian atau seluruhnya kepada pihak lain dengan alasan apapun, termasuk namun tidak terbatas pada penyalahgunaan Situs Govista.co.id untuk melakukan transaksi selain dari yang telah ditentukan dalam Syarat dan Ketentuan dengan maksud apapun, termasuk namun tidak terbatas untuk kejahatan/penipuan/kecurangan. Apabila Pengguna melanggar ketentuan tersebut, maka Pengguna wajib bertanggung jawab atas segala kerugian, tuntutan dan atau gugatan yang timbul akibat dari pelanggaran tersebut dan dengan ini setuju bahwa GoVista tidak akan memberikan ganti rugi dan atau pertanggungjawaban dalam bentuk apapun kepada Pengguna atau pihak manapun atas segala klaim dan atau tuntutan dan atau gugatan yang timbul akibat pelanggaran tersebut, termasuk gugatan dan/atau tuntutan dari pihak GoVista.

**Tanggung Jawab**

1. Pengguna setuju bahwa segala risiko akibat kebocoran kata sandi, kesalahan komunikasi, atau kelalaian operasional yang disebabkan oleh Pengguna adalah sepenuhnya menjadi beban Pengguna.

2. Perdagangan Berjangka Komoditi dan Aset Digital memiliki fluktuasi harga yang ekstrem dan tidak dijamin oleh pemerintah. GoVista tidak bertanggung jawab atas kerugian finansial akibat pergerakan pasar.

3. Layanan yang disediakan GoVista, khususnya terkait Layanan Kepenasihatan adalah berupa Nasihat dan informasi yang tidak bersifat mengikat. Pengguna wajib melakukan riset pribadi dan mengambil keputusan transaksi secara sadar tanpa paksaan.

**Batasan Tanggung Jawab**

1. GoVista adalah Penasihat Berjangka dan bukan pihak dalam transaksi bursa. GoVista tidak bertanggung jawab atas kerugian yang timbul dari kegagalan sistem bursa pihak ketiga atau kelalaian Pengguna dalam menjaga keamanan perangkatnya. GoVista tidak pula bertanggung jawab atas kerugian yang timbul dari trading yang Anda lakukan. Segala bentuk Nasihat dan Rekomendasi khususnya Trading Plan dari GoVista akan selalu menyertakan entry dan exit plan, apabila Anda melanggar Trading Plan, maka segala kerugian yang timbul adalah menjadi tanggung jawab Anda, dan dengan ini Anda membebaskan GoVista dari segala tanggung jawab, kewajiban, tuntutan, dan/atau gugatan apapun.

2. GoVista senantiasa berupaya untuk menjaga Layanan GoVista tetap aman, nyaman, dan berfungsi dengan baik, namun GoVista tidak menjamin operasional yang berkelanjutan atau akses yang selalu sempurna terhadap Layanan kami. Terdapat kemungkinan bahwa informasi dan data pada situs web dan aplikasi GoVista tidak tersedia secara real-time. GoVista menyarankan Pengguna untuk selalu melakukan riset mandiri dan berkelanjutan.

3. Pengguna memahami bahwa seluruh dana yang ditujukan untuk jual beli (trading) berada di dalam akun/exchange/akun broker masing-masing Pengguna pada Platform Bursa/Pasar, yang hanya dapat ditarik, disetor, dan dikendalikan oleh Pengguna serta tunduk pada syarat dan ketentuan Platform Bursa/Pasar terkait. Dengan demikian, GoVista tidak memiliki akses apapun terhadap dana Pengguna yang ditempatkan di Platform Bursa/Pasar. GoVista tidak bertanggung jawab dan tidak dapat dimintai pertanggungjawaban atas dana Pengguna yang disetorkan ke atau ditarik dari platform yang bukan milik GoVista.

4. Semua keputusan dalam penggunaan Aplikasi adalah keputusan yang bersifat sukarela atau independen yang dibuat oleh Pengguna tanpa paksaan dari GoVista dan Pengembangnya. Untuk hal ini, Pengguna membebaskan GoVista dan Pengembangnya dari segala bentuk klaim, ganti rugi, dan seluruh tanggung jawab dalam bentuk apa pun.

5. Pengguna menyatakan bahwa mereka memahami batasan keamanan dan privasi namun tidak terbatas pada:
  - i. Batasan pada ukuran dan fitur keamanan, privasi, dan autentikasi dalam layanan
  - ii. Seluruh data dan informasi dalam layanan dapat menyebabkan penyadapan, pemalsuan, spam, sabotase, pembajakan kata sandi, gangguan, penipuan, penyalahgunaan elektronik, peretasan, dan kontaminasi sistem, termasuk namun tidak terbatas pada, virus, worms, dan Trojan horses, yang menyebabkan ketidakabsahan, kerusakan, atau akses berbahaya, dan/atau pemulihan informasi atau data pada komputer Pengguna atau bahaya keamanan dan privasi lainnya. Jika Pengguna tidak ingin menanggung risiko-risiko tersebut, Pengguna disarankan untuk tidak menggunakan Aplikasi atau Layanan kami.

6. Sepanjang diizinkan oleh hukum yang berlaku, GoVista (termasuk Perusahaan Induk, direktur, dan karyawan) tidak bertanggung jawab, dan Pengguna setuju untuk tidak menuntut pertanggungjawaban GoVista, atas kerusakan atau kerugian apa pun (termasuk namun tidak terbatas pada hilangnya uang, reputasi, keuntungan, atau kerugian tak berwujud lainnya) yang secara langsung atau tidak langsung disebabkan oleh hal-hal berikut:

- Ketidakmampuan Pengguna dalam menggunakan layanan GoVista yang merupakan risiko pribadi.
- Kehilangan Penggunaan, Kehilangan Keuntungan, Kehilangan Pendapatan, Kehilangan Data, Kehilangan Goodwill, atau Kegagalan untuk merealisasikan simpanan yang diharapkan, untuk kasus apa pun secara langsung atau tidak langsung.
- Setiap kerugian tidak langsung, insidental, khusus, atau konsekuensial, yang timbul dari atau sehubungan dengan penggunaan atau ketidakmampuan untuk menggunakan situs web atau Layanan GoVista termasuk, namun tidak terbatas pada, kerugian apa pun yang disebabkan olehnya, bahkan jika GoVista telah diberitahu tentang kemungkinan kerugian tersebut.
- Setiap kerugian yang disebabkan oleh kelalaian Pengguna termasuk namun tidak terbatas pada kelalaian dalam masuk (login) melalui perangkat pihak ketiga dan/atau kegagalan untuk menjaga kerahasiaan perangkat yang digunakan untuk masuk.
- Kondisi dan kualitas produk atau Aset Kripto yang diperdagangkan di Platform Bursa/Pasar dan dipilih oleh Pengguna untuk dijalankan strateginya melalui GoVista.
- Pelanggaran Hak Kekayaan Intelektual.
- Perselisihan antar Pengguna.
- Pencemaran nama baik pihak lain.
- Kerugian akibat pembayaran tidak resmi kepada pihak lain selain ke Rekening Resmi GoVista yang, dengan cara apa pun, menggunakan nama GoVista atau kelalaian dalam penulisan rekening dan/atau informasi lainnya dan/atau kelalaian di pihak bank.
- Kesesuaian untuk tujuan tertentu, daya tahan, hak milik, dan non-pelanggaran.
- Virus atau perangkat lunak berbahaya lainnya (bot, script, automation tools) yang diperoleh dengan mengakses atau menghubungkan ke Layanan.
- Proses skimming atau peretasan, yang menyebabkan kerugian bagi Pengguna dalam Layanan GoVista.
- Setiap gangguan, bug, kesalahan, atau ketidakakuratan dalam Layanan.
- Kerusakan pada perangkat keras dan/atau perangkat lunak Anda dari penggunaan Layanan apa pun.
- Tindakan penegakan yang diambil sehubungan dengan akun Pengguna.
- Setiap peretasan yang dilakukan oleh pihak ketiga terhadap akun Pengguna.

Pengguna mengakui dan setuju bahwa satu-satunya hak yang dimiliki Pengguna sehubungan dengan masalah atau ketidakpuasan Layanan adalah berhenti menggunakan Layanan tersebut.

**Pernyataan Risiko**

Pemberian Nasihat Perdagangan Berjangka pada transaksi produk Perdagangan Berjangka yakni Kontrak Derivatif, Kontrak Derivatif Syariah, Kontrak Derivatif lainnya, Aset Digital dan/atau penyelenggaraan pasar fisik Komoditi di Bursa Berjangka adalah aktivitas berisiko tinggi dan selalu memiliki kemungkinan kerugian maupun keuntungan. Anda harus membaca dengan seksama dan memahami Dokumen Pemberitahuan Adanya Risiko. Dengan menyetujui Syarat dan Ketentuan ini, Anda dianggap telah pula menyetujui ketentuan yang terdapat dalam Dokumen Pernyataan Adanya Risiko.

**Informasi Rahasia**

1. Pengguna setuju dan berjanji kapan pun untuk menjaga kerahasiaan setiap Informasi Rahasia yang diperoleh sebagai pelaksanaan kerja sama dengan siapa pun, atau tidak akan menggunakannya untuk kepentingan Pengguna atau kepentingan pihak lain, tanpa terlebih dahulu mendapatkan persetujuan tertulis dari pejabat berwenang dari GoVista atau pihak berwenang lainnya sesuai dengan ketentuan hukum yang berlaku.

2. Kewajiban untuk menjaga kerahasiaan informasi sebagaimana dimaksud dalam angka 1 dan 2 mengenai kerahasiaan menjadi tidak berlaku apabila:
- a. Informasi rahasia tersebut telah tersedia untuk masyarakat umum.
- b. Informasi rahasia diperintahkan untuk dibuka guna memenuhi perintah pengadilan atau badan pemerintah berwenang lainnya.
- c. Informasi rahasia diberikan sesuai dengan ketentuan hukum yang berlaku.

3. Apabila Pengguna melanggar ketentuan mengenai kerahasiaan ini, maka seluruh kerugian, tuntutan, dan/atau gugatan yang dialami oleh GoVista sepenuhnya menjadi tanggung jawab Pengguna, dan atas permintaan dari GoVista, Pengguna wajib menyelesaikannya sesuai dengan ketentuan hukum dan perundang-undangan yang berlaku serta memberikan ganti rugi yang mungkin timbul akibat pelanggaran tersebut kepada GoVista. Pengguna dengan ini setuju bahwa GoVista tidak akan memberikan bentuk kompensasi dan/atau pertanggungjawaban apa pun kepada Pengguna atau pihak mana pun atas klaim dan/atau gugatan yang mungkin timbul di kemudian hari sehubungan dengan pelanggaran tersebut.

**Cidera Janji (Default)**

Pengguna dianggap telah melakukan Cidera Janji (Default) apabila terjadi satu atau lebih peristiwa berikut:

1. **Kelalaian:** Pengguna lalai, kurang hati-hati, atau gagal dalam melaksanakan kewajiban, janji, atau ketentuan apa pun yang diatur dalam Syarat dan Ketentuan ini
2. **Pelanggaran Aktif:** Pengguna melakukan tindakan yang dilarang atau melanggar batasan-batasan penggunaan layanan GoVista, atau
3. **Pernyataan Tidak Benar:** Ditemukannya ketidaksesuaian antara pernyataan atau jaminan yang diberikan Pengguna dengan fakta yang sebenarnya.

Dalam hal terjadi Cidera Janji oleh Pengguna, maka GoVista dapat memilih untuk melanjutkan atau menutup Akun Pengguna. Jika GoVista hendak menutup Akun Pengguna, maka GoVista dapat memberikan pemberitahuan terlebih dahulu kepada Pengguna dalam waktu yang wajar menurut GoVista. Pengguna dengan ini setuju bahwa GoVista tidak akan memberikan ganti rugi dan/atau pertanggungjawaban dalam bentuk apa pun kepada Pengguna atau pihak mana pun atas segala tuntutan, klaim, gugatan, dan/atau permintaan ganti rugi dari pihak-pihak yang mungkin timbul sehubungan dengan terjadinya kelalaian tersebut.

**Penangguhan, Pengakhiran, dan Pembatalan**

GoVista berhak menangguhkan atau menutup akses Akun baik dengan pemberitahuan terlebih dahulu ataupun secara sepihak jika:

1. Diperlukan oleh hukum/perintah pengadilan.
2. Terjadi pelanggaran Syarat dan Ketentuan, Kebijakan Privasi, atau Kode Etik.
3. Ditemukan aktivitas mencurigakan, penipuan, pencucian uang, pendanaan terorisme, dan/atau kejahatan lainnya.
4. Terjadi penyalahgunaan promosi atau pembuatan akun ganda. Keputusan pembatasan akses dapat didasarkan pada kriteria manajemen risiko rahasia GoVista.

**Hak Kekayaan Intelektual**

Pengguna menyatakan dan setuju bahwa GoVista adalah pemegang hak kepemilikan atas layanan, perangkat lunak, alat teknologi, konten, situs, dan bahan lain termasuk Hak Kekayaan Intelektual yang terkait dengan Layanan GoVista. Tidak ada satu pun ketentuan dalam Syarat dan Ketentuan ini yang dapat ditafsirkan sebagai pengalihan hak kepemilikan tersebut kepada Pengguna.

Pengguna hanya diperbolehkan untuk melihat, mencetak dan/atau mengunduh salinan material dari Situs GoVista untuk penggunaan pribadi dan non-komersial. Seluruh penggunaan komersial perlu mendapatkan izin dari GoVista. Setiap kegiatan komersial tanpa seizin GoVista diartikan sebagai pelanggaran atas Hak Kekayaan Intelektual GoVista dan dapat mengakibatkan pemberhentian Akun GoVista pada Pelanggan.

**Pernyataan Pajak**

Pajak atas segala aktivitas penggunaan Layanan yang disediakan oleh GoVista adalah pajak yang ditanggung oleh masing-masing Pihak, dalam hal ini GoVista dan Anda, sesuai bagiannya masing-masing, sesuai dengan hukum dan peraturan yang berlaku (terutama hukum dan peraturan yang berkaitan dengan perpajakan). GoVista tidak menanggung pajak Pelanggan kecuali ditentukan lain dalam Syarat dan Ketentuan ini.

**Keamanan**

GoVista telah menerapkan standar keamanan sistem sesuai peraturan perundang-undangan untuk mencegah akses tanpa hak. Segala risiko atas akses, penggunaan, atau perubahan akun oleh pihak ketiga yang timbul akibat kelalaian atau kesalahan Anda menjadi tanggung jawab penuh Anda. Oleh karenanya, GoVista dibebaskan dari segala tuntutan ganti rugi dan pertanggungjawaban hukum dalam bentuk apa pun atas risiko yang timbul dari kelalaian tersebut.

**Keadaan Kahar**

Yang dimaksud dengan Keadaan Kahar adalah kejadian-kejadian yang terjadi di luar kemampuan dan kekuasaan GoVista sehingga mempengaruhi pelaksanaan transaksi antara lain namun tidak terbatas pada bencana alam banjir, tanah longsor, kebakaran dan hal-hal lain yang berada di luar kuasa manusia, termasuk tetapi tidak terbatas pada kebijakan-kebijakan pemerintah di bidang moneter, aksi mogok kerja, peperangan, terorisme, pandemi, epidemi dan huru-hara. GoVista dibebaskan dari tanggung jawab atas kegagalan dan/atau tertundanya kewajiban dan/atau Layanan yang disebabkan oleh Keadaan Kahar dan terlepas dari tanggung gugat yang seharusnya mungkin dapat dibebankan atasnya.

**Lain-lain**

- 1. Syarat dan Ketentuan ini dioperasikan dan dikendalikan oleh GoVista dari kantornya di Indonesia. Jika ada ketentuan yang dianggap tidak dapat dilaksanakan oleh pengadilan, sisa ketentuan lainnya akan tetap berlaku sepenuhnya. Segala tindakan hukum yang timbul dari Layanan harus dimulai dalam waktu satu (1) tahun setelah penyebab tindakan tersebut muncul, jika tidak, maka hak tersebut dianggap gugur secara permanen.
- 2. Pengguna setuju untuk berkomunikasi dengan GoVista dalam format elektronik, dan setuju bahwa seluruh syarat, ketentuan, perjanjian, pemberitahuan, pengungkapan, atau bentuk komunikasi lainnya yang diberikan oleh GoVista kepada Pengguna secara elektronik dianggap sah secara hukum sebagai dokumen tertulis.
- 3. Pengguna setuju untuk menerima e-mail dari GoVista. E-mail yang dikirimkan dapat berisi informasi mengenai Akun, transaksi, sistem, promosi, dan lain sebagainya. Pengguna dapat berhenti berlangganan (unsubscribe) untuk email dari GoVista yang bersifat promosi.
- 4. Setiap konflik, perselisihan, atau perbedaan pendapat (selanjutnya disebut sebagai "Perselisihan") yang timbul sehubungan dengan Syarat dan Ketentuan, Kebijakan Privasi, dan Layanan, sejauh mungkin akan diselesaikan secara musyawarah mufakat.
- 5. Setiap Perselisihan yang tidak dapat diselesaikan melalui musyawarah dalam waktu 30 (tiga puluh) hari kerja setelah pemberitahuan masalah kepada seluruh pihak terkait, maka masing-masing Pihak dapat, melalui pemberitahuan tertulis kepada Pihak lainnya, mengajukan masalah tersebut untuk penyelesaian akhir melalui arbitrase di Indonesia sesuai dengan aturan Badan Arbitrase Nasional Indonesia ("BANI"). Tempat arbitrase adalah di Denpasar, Indonesia, kecuali para Pihak menyetujui secara tertulis mengenai tempat arbitrase lainnya. Jumlah arbiter adalah 1 (satu) orang (tunggal) yang disetujui oleh para Pihak, atau jika tidak tercapai kesepakatan, salah satu Pihak dapat meminta Ketua Pengadilan Negeri Denpasar untuk menunjuk arbiter tunggal atas permohonan tersebut. Sidang arbitrase akan dilakukan dalam Bahasa Indonesia. Hukum yang berlaku dalam perjanjian arbitrase ini adalah hukum negara Republik Indonesia. Seluruh biaya yang timbul akibat Perselisihan menjadi tanggungjawab masing-masing Pihak, GoVista tidak dapat dibebankan biaya perkara atau biaya-biaya lain yang timbul dari Perselisihan, baik yang dibayarkan atau ditagihkan kepada Pengguna.
- 6. Syarat dan Ketentuan ini tunduk pada dan diberlakukan berdasarkan **Undang-Undang Nomor 8 Tahun 2010 tentang Pencegahan dan Pemberantasan Tindak Pidana Pencucian Uang dan Undang-Undang Nomor 9 Tahun 2013 tentang Pencegahan dan Pemberantasan Tindak Pidana Pendanaan Terorisme.**
- 7. Untuk hal-hal yang belum diatur dalam Syarat dan Ketentuan ini, akan berlaku seluruh ketentuan dalam **Kitab Undang-Undang Hukum Perdata (KUHPerdata) serta ketentuan peraturan perundang-undangan lain yang relevan.**
- 8. Apabila GoVista mengubah isi Syarat dan Ketentuan ini, maka GoVista akan memberitahukan perubahan tersebut kepada Pengguna sesuai dengan peraturan perundang-undangan yang berlaku melalui media pemberitahuan yang dianggap baik oleh GoVista, dan selanjutnya Pengguna akan tunduk pada perubahan Syarat dan Ketentuan tersebut. Perubahan pada setiap lampiran dari Syarat dan Ketentuan akan disepakati dan selanjutnya merupakan satu kesatuan serta bagian yang tidak terpisahkan dari Syarat dan Ketentuan.
- 9. Apabila Pengguna melakukan tindakan di luar ketentuan Syarat dan Ketentuan ini, maka Pengguna bertanggung jawab sepenuhnya dan dengan ini setuju bahwa GoVista tidak akan memberikan ganti rugi dan/atau pertanggungjawaban dalam bentuk apa pun kepada Pengguna, atau pihak mana pun atas segala tuntutan dan/atau klaim dan/atau gugatan yang diajukan oleh pihak lain sehubungan dengan tindakan yang dilakukan oleh Pengguna tersebut.
- 10. Pengguna wajib mematuhi seluruh persyaratan yang tercantum dalam Syarat dan Ketentuan ini. Kelalaian Pengguna untuk mematuhi atau melaksanakan isi Syarat dan Ketentuan pada satu atau beberapa kesempatan tidak akan menghapuskan kewajiban Pengguna untuk memenuhi seluruh persyaratan yang terkandung dalam Syarat dan Ketentuan.

Setiap pertanyaan atau hal-hal lain mengenai Syarat dan Ketentuan ini harus disampaikan melalui vistamentor@gmail.com.`;

const PRIVACY_BODY = `**KEBIJAKAN PRIVASI**

PT. VISTAMAJU PENASIHAT BERJANGKA

PT. Vistamaju Penasihat Berjangka ("Kami" atau "GoVista") menghargai privasi Anda dan berkomitmen untuk melindungi data pribadi yang Anda berikan kepada kami. Kebijakan Privasi ini menjelaskan bagaimana kami mengumpulkan, menggunakan, mengungkapkan, dan melindungi informasi pribadi Anda saat mengakses dan menggunakan Portal Penasihat Berjangka Govista.co.id dan layanan terkait ("Layanan").

Dengan menggunakan Layanan kami, Anda menyetujui pengumpulan dan penggunaan informasi sesuai dengan kebijakan ini.

**1. Informasi yang Kami Kumpulkan**

- **Informasi Identitas Pribadi:** Nama lengkap, alamat email, nomor telepon (WhatsApp), alamat domisili, dan data verifikasi lainnya (KYC) seperti KTP/Paspor untuk kepatuhan regulasi.
- **Data Transaksi:** Riwayat pembelian layanan, bukti transfer, dan status keanggotaan.
- **Data Teknis:** Alamat IP, jenis browser, data log, dan informasi perangkat yang digunakan untuk mengakses layanan demi keamanan dan peningkatan sistem.

**2. Penggunaan Informasi**

Kami menggunakan informasi yang dikumpulkan untuk tujuan:

- Menyediakan, mengoperasikan, dan memelihara layanan kami.
- Memproses transaksi dan mengelola akun pengguna serta keanggotaan.
- Memenuhi kewajiban hukum dan regulasi yang berlaku di Indonesia (BAPPEBTI, OJK, dan instansi terkait).
- Mengirimkan notifikasi, pembaruan layanan, dan materi promosi yang relevan (Anda dapat berhenti berlangganan kapan saja).
- Mencegah penipuan dan aktivitas ilegal lainnya.

**3. Perlindungan & Keamanan Data**

Kami menerapkan langkah-langkah keamanan teknis dan organisasional yang sesuai untuk melindungi data pribadi Anda dari akses, penggunaan, perubahan, atau pengungkapan yang tidak sah. Data sensitif dilindungi menggunakan enkripsi standar industri.

Meskipun kami berusaha melindungi data Anda, tidak ada metode transmisi melalui internet atau penyimpanan elektronik yang 100% aman. Kami terus meningkatkan standar keamanan kami untuk meminimalkan risiko.

**4. Pengungkapan kepada Pihak Ketiga**

Kami tidak menjual, menyewakan, atau menukar data pribadi Anda kepada pihak ketiga. Kami hanya dapat mengungkapkan informasi Anda kepada:

- Otoritas hukum atau regulator (seperti BAPPEBTI) jika diwajibkan oleh undang-undang.
- Penyedia layanan pihak ketiga yang bekerja sama dengan kami (misalnya: gateway pembayaran) yang terikat oleh perjanjian kerahasiaan.

**5. Hak Anda**

Anda memiliki hak untuk mengakses, memperbarui, atau meminta penghapusan data pribadi Anda (sesuai ketentuan hukum). Anda dapat mengelola informasi dasar Anda melalui menu Profil di dashboard pengguna atau menghubungi layanan pelanggan kami untuk bantuan lebih lanjut.

**6. Perubahan Kebijakan Privasi**

Kami dapat memperbarui kebijakan ini dari waktu ke waktu. Setiap perubahan akan diberitahukan melalui halaman ini atau notifikasi email. Kami menyarankan Anda untuk meninjau halaman ini secara berkala.`;

mongoose.set("strictQuery", true);
await mongoose.connect(env.MONGODB_URI, { dbName: env.MONGODB_DB });
const db = mongoose.connection.db;
const coll = db.collection("agreement");
console.log(`Connected to ${env.MONGODB_DB}`);

// Step 0: drop legacy unique-on-version index (replaced by compound kind+version).
// Idempotent: ignore "index not found" error.
try {
  await coll.dropIndex("version_1");
  console.log("✓ Dropped legacy unique index version_1");
} catch (err) {
  if (err?.codeName !== "IndexNotFound" && err?.code !== 27) {
    throw err;
  }
  console.log("- Index version_1 already gone, skipped");
}

// Step 1: backfill kind=legacy untuk dokumen lama yang belum punya kind.
const legacyBackfill = await coll.updateMany(
  { kind: { $exists: false } },
  { $set: { kind: "legacy", isActive: false, updatedAt: new Date() } }
);
if (legacyBackfill.matchedCount) {
  console.log(`✓ Backfilled ${legacyBackfill.matchedCount} legacy docs (kind=legacy, isActive=false)`);
}

// Step 2: ensure tos:v1.0 exists.
const existingTos = await coll.findOne({ kind: "tos", version: "v1.0" });
if (!existingTos) {
  await coll.insertOne({
    version: "v1.0",
    title: "Syarat & Ketentuan GoVista",
    body: TOS_BODY,
    purpose: "registration",
    kind: "tos",
    isActive: false,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  console.log("✓ Inserted Syarat & Ketentuan tos:v1.0");
} else {
  console.log("- Syarat & Ketentuan tos:v1.0 already exists, skipped insert");
}

// Step 3: ensure privacy:v1.0 exists.
const existingPrivacy = await coll.findOne({ kind: "privacy", version: "v1.0" });
if (!existingPrivacy) {
  await coll.insertOne({
    version: "v1.0",
    title: "Kebijakan Privasi GoVista",
    body: PRIVACY_BODY,
    purpose: "registration",
    kind: "privacy",
    isActive: false,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  console.log("✓ Inserted Kebijakan Privasi privacy:v1.0");
} else {
  console.log("- Kebijakan Privasi privacy:v1.0 already exists, skipped insert");
}

// Step 4: activate keduanya (deactivate sibling versions same-kind).
for (const kind of ["tos", "privacy"]) {
  await coll.updateMany(
    { kind, version: { $ne: "v1.0" }, isActive: true },
    { $set: { isActive: false, updatedAt: new Date() } }
  );
  const r = await coll.updateOne(
    { kind, version: "v1.0" },
    { $set: { isActive: true, updatedAt: new Date() } }
  );
  if (r.modifiedCount) {
    console.log(`✓ Activated ${kind}:v1.0`);
  } else {
    console.log(`- ${kind}:v1.0 already active`);
  }
}

await mongoose.disconnect();
console.log("Done.");
