// One-time setup: inject docxtemplater placeholders ke blank cells docx perjanjian.
//
// User docx asli punya 12 placeholder dasar tapi blank field untuk Pihak I/II
// identity + Pasal 2 dates. Script ini inject placeholder baru sehingga renderer
// bisa auto-fill semua.
//
// Idempotent: aman dijalankan berkali-kali (akan no-op kalau placeholder sudah ada).
//
// Run: node scripts/inject-perjanjian-placeholders.mjs

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import PizZip from "pizzip";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const templatePath = path.join(__dirname, "..", "lib/pdf/templates/perjanjian-jasa-vpb.docx");

const buf = fs.readFileSync(templatePath);
const zip = new PizZip(buf);
const docFile = zip.file("word/document.xml");
if (!docFile) {
  console.error("word/document.xml not found in template");
  process.exit(1);
}

let xml = docFile.asText();
let changed = 0;

// Helper: build XML for a text run with std formatting
function run(text) {
  return `<w:r><w:rPr><w:sz w:val="24"/><w:szCs w:val="24"/><w:rtl w:val="0"/></w:rPr><w:t xml:space="preserve">${text}</w:t></w:r>`;
}

// Helper: inject text run into a paragraph by paraId. Handles 3 cases:
//   <w:p paraId=".."/>           self-closing
//   <w:p paraId=".."></w:p>      explicit empty
//   <w:p paraId=".."><w:pPr>..</w:pPr></w:p>  with pPr but no text run
// If paragraph already has a <w:r> text run, skip (idempotent).
function injectIntoEmptyP(paraId, placeholder) {
  // Self-closing
  const selfClose = new RegExp(`<w:p w14:paraId="${paraId}"\\s*/>`, "g");
  if (selfClose.test(xml)) {
    xml = xml.replace(
      selfClose,
      `<w:p w14:paraId="${paraId}">${run(placeholder)}</w:p>`
    );
    console.log(`[inject] paraId ${paraId} (self-close) -> ${placeholder}`);
    changed++;
    return;
  }
  // Explicit empty
  const explicitEmpty = new RegExp(
    `<w:p w14:paraId="${paraId}"([^>]*)></w:p>`,
    "g"
  );
  if (explicitEmpty.test(xml)) {
    xml = xml.replace(
      explicitEmpty,
      `<w:p w14:paraId="${paraId}"$1>${run(placeholder)}</w:p>`
    );
    console.log(`[inject] paraId ${paraId} (explicit empty) -> ${placeholder}`);
    changed++;
    return;
  }
  // Has pPr but no <w:r> — inject just before </w:p>
  // Match: <w:p paraId="X">...inner without <w:r>...</w:p>
  const withPpr = new RegExp(
    `(<w:p w14:paraId="${paraId}">)([^]*?)(</w:p>)`
  );
  const m = xml.match(withPpr);
  if (m) {
    const inner = m[2];
    // Match <w:r> opening tag (with optional attrs), NOT <w:rPr> (run properties)
    if (/<w:r[\s>]/.test(inner)) {
      if (inner.includes(placeholder)) {
        console.log(`[skip  ] paraId ${paraId} (${placeholder} already present)`);
      } else {
        console.warn(
          `[warn  ] paraId ${paraId} already has text run — refuse to clobber`
        );
      }
      return;
    }
    // No text run — inject before </w:p>
    xml = xml.replace(withPpr, `$1$2${run(placeholder)}$3`);
    console.log(`[inject] paraId ${paraId} (pPr only) -> ${placeholder}`);
    changed++;
    return;
  }
  console.warn(`[warn  ] paraId ${paraId} not found at all`);
}

// === Pihak I (WPA): Nama + Alamat. Pekerjaan sudah filled "Wakil Penasihat Berjangka". ===
injectIntoEmptyP("00000091", "[namaPenanggungJawabPaket]");
injectIntoEmptyP("00000097", "[alamatPenanggungJawabPaket]");

// === Pihak II (Klien) ===
// Tabel Pihak II hanya 2 kolom (label + separator ":"). Tidak ada value cell ke-3.
// Strategi: append " [placeholder]" ke separator cell content (":"->": [value]").
function appendToSeparatorCell(paraId, placeholder) {
  // Find the cell paraId that contains `:` and append placeholder after it
  const labelRe = new RegExp(
    `(<w:p w14:paraId="${paraId}">[\\s\\S]*?<w:t[^>]*>):(</w:t>)`,
    "g"
  );
  const before = xml;
  xml = xml.replace(labelRe, `$1: ${placeholder}$2`);
  if (xml !== before) {
    console.log(`[append] paraId ${paraId} -> : ${placeholder}`);
    changed++;
  } else if (xml.includes(placeholder)) {
    console.log(`[skip  ] paraId ${paraId} (${placeholder} already present)`);
  } else {
    console.warn(`[warn  ] paraId ${paraId} not matched`);
  }
}

// Pihak II Nama separator (paraId 0000009C, contains ":")
appendToSeparatorCell("0000009C", "[namaUser]");
// Pihak II Pekerjaan separator (paraId 0000009E)
appendToSeparatorCell("0000009E", "[pekerjaanUser]");
// Pihak II Alamat separator (paraId 000000A0)
appendToSeparatorCell("000000A0", "[alamatUser]");

// === Pasal 2 jangka waktu ===
// paraId 000000B3 berisi text panjang dgn pattern dots
const pasalLine1Before =
  ".........................., terhitung mulai tanggal ditandatanganinya perjanjian ini yaitu pada tanggal ........, bulan ................., tahun........... dan berakhir pada tanggal ........., bulan";
const pasalLine1After =
  "[jangkaWaktu], terhitung mulai tanggal ditandatanganinya perjanjian ini yaitu pada tanggal [tanggalMulai], bulan [bulanMulai], tahun [tahunMulai] dan berakhir pada tanggal [tanggalBerakhir], bulan";
{
  const before = xml;
  xml = xml.split(pasalLine1Before).join(pasalLine1After);
  if (xml !== before) {
    console.log("[replace] Pasal 2 line 1 dots -> placeholders");
    changed++;
  } else if (xml.includes("[jangkaWaktu]")) {
    console.log("[skip    ] Pasal 2 line 1 (already replaced)");
  } else {
    console.warn("[warn    ] Pasal 2 line 1 pattern not found exactly");
  }
}

// paraId 000000B4: "....................., tahun ............"
const pasalLine2Before = "....................., tahun ............";
const pasalLine2After = "[bulanBerakhir], tahun [tahunBerakhir]";
{
  const before = xml;
  xml = xml.split(pasalLine2Before).join(pasalLine2After);
  if (xml !== before) {
    console.log("[replace] Pasal 2 line 2 dots -> placeholders");
    changed++;
  } else if (xml.includes("[bulanBerakhir]")) {
    console.log("[skip    ] Pasal 2 line 2 (already replaced)");
  } else {
    console.warn("[warn    ] Pasal 2 line 2 pattern not found");
  }
}

// === Widen Pihak II table separator column (462 -> 3700 twips) ===
// Pihak II table grid was 2 cols: label (2094) + separator (462). The 462 col
// is too narrow for value text injected via append-style — wraps 1-2 chars per
// line. Widen it. (462 twips is unique to this table, so global replace is safe.)
{
  const before = xml;
  xml = xml.split('w:w="462"').join('w:w="3700"');
  const replacements = (before.match(/w:w="462"/g) || []).length;
  if (replacements > 0) {
    console.log(`[widen   ] Pihak II cells 462 -> 3700 twips (${replacements} replacements)`);
    changed++;
  } else {
    console.log("[skip    ] Pihak II already widened (no 462 twips left)");
  }
}

console.log(`\n[summary] ${changed} modifications`);

if (changed > 0) {
  zip.file("word/document.xml", xml);
  const out = zip.generate({ type: "nodebuffer", compression: "DEFLATE" });
  fs.writeFileSync(templatePath, out);
  console.log(`[saved] ${templatePath} (${out.length} bytes)`);
} else {
  console.log("[no change] template already has all placeholders, nothing to save");
}
