import { useRef, useState } from "react";
import Link from "next/link";
import type { GetServerSideProps } from "next";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth/options";
import { PermissionMatrix } from "@/lib/auth/permissions";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Download, Upload, FileText, Eye, RefreshCw } from "lucide-react";
import toast from "react-hot-toast";

type Props = { email: string; name: string };

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const session = await getServerSession(ctx.req, ctx.res, authOptions);
  if (!session?.user) {
    return { redirect: { destination: "/login", permanent: false } };
  }
  if (!PermissionMatrix.can(session.user.role, "system.manage")) {
    return { redirect: { destination: PermissionMatrix.landingRoute(session.user.role), permanent: false } };
  }
  return { props: { email: session.user.email ?? "", name: session.user.name ?? "" } };
};

const PLACEHOLDERS = [
  ["Tanggal", "noSequence, bulanBerjalanRomawi, bulanBerjalan, tahunBerjalan, hariBerjalan, tanggalBerjalan, date, dateDMY"],
  ["Paket", "namaPaket, nomenklauturPaket"],
  ["Pihak I (WPA)", "namaPenanggungJawabPaket, alamatPenanggungJawabPaket"],
  ["Pihak II (Klien)", "namaUser, pekerjaanUser, alamatUser"],
  ["Pasal 2 (Jangka Waktu)", "jangkaWaktu, tanggalMulai, bulanMulai, tahunMulai, tanggalBerakhir, bulanBerakhir, tahunBerakhir"],
];

export default function PerjanjianTemplatePage() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [previewKey, setPreviewKey] = useState(0); // bump to force iframe reload
  const [uploading, setUploading] = useState(false);

  const reloadPreview = () => setPreviewKey((k) => k + 1);

  const onPickFile = async (file: File) => {
    if (!file.name.endsWith(".docx")) {
      toast.error("File harus .docx");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Maks 5 MB");
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("template", file);
      const res = await fetch("/api/admin/perjanjian-template/upload", {
        method: "POST",
        body: fd,
      });
      const json = await res.json();
      if (!json.ok) {
        toast.error(json.error?.message ?? "Upload gagal");
        return;
      }
      toast.success("Template berhasil di-replace. Reload preview untuk lihat hasilnya.");
      reloadPreview();
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <>
      <div className="mx-auto max-w-6xl space-y-6">
        <Link
          href="/admin"
          className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" /> Kembali ke admin
        </Link>

        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            Template Perjanjian Pembelian
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Template e-perjanjian yang ditandatangani user saat membeli paket. Menggantikan
            agreement text-based untuk purchase. Diisi otomatis dengan data user + paket +
            tanggal sebelum di-render sebagai PDF.
          </p>
        </div>

        <Card variant="glass" className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="clay-navy flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl text-white">
                <FileText className="h-5 w-5" />
              </span>
              <div>
                <p className="text-sm font-semibold text-slate-900">perjanjian-jasa-vpb.docx</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Tersimpan di server. Edit lewat workflow:{" "}
                  <strong>Unduh → edit di Word/LibreOffice → unggah balik</strong>.
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                className="rounded-xl"
                onClick={() => {
                  window.location.href = "/api/admin/perjanjian-template/source";
                }}
              >
                <Download className="mr-1 h-4 w-4" /> Unduh docx
              </Button>
              <input
                ref={fileRef}
                type="file"
                accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onPickFile(f);
                }}
              />
              <Button
                size="sm"
                variant="clay"
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
              >
                <Upload className="mr-1 h-4 w-4" />
                {uploading ? "Mengunggah…" : "Unggah docx baru"}
              </Button>
            </div>
          </div>

          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <p className="font-medium">⚠️ Saat edit docx, jaga placeholder agar tetap ada.</p>
            <p className="mt-1">
              Semua teks dalam <code className="rounded bg-white px-1">[bracket]</code> akan
              diganti otomatis dengan data nyata. Hapus brackets = field jadi blank di PDF.
            </p>
          </div>
        </Card>

        <Card variant="glass" className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
            <div className="flex items-center gap-2">
              <Eye className="h-4 w-4 text-slate-500" />
              <p className="text-sm font-semibold text-slate-900">Preview (dummy data)</p>
            </div>
            <Button variant="ghost" size="sm" className="rounded-xl" onClick={reloadPreview}>
              <RefreshCw className="mr-1 h-4 w-4" /> Reload
            </Button>
          </div>
          <div className="bg-slate-100" style={{ height: "80vh" }}>
            <iframe
              key={previewKey}
              src={`/api/admin/perjanjian-template/preview?t=${previewKey}`}
              title="Preview perjanjian"
              className="h-full w-full"
            />
          </div>
        </Card>

        <Card variant="glass" className="p-5">
          <p className="text-sm font-semibold text-slate-900">Placeholder yang didukung (22)</p>
          <p className="mt-1 text-xs text-slate-500">
            Pakai format <code className="rounded bg-slate-100 px-1">[namaPlaceholder]</code>{" "}
            di mana saja di dokumen. Otomatis diganti saat render.
          </p>
          <div className="mt-3 space-y-2">
            {PLACEHOLDERS.map(([group, list]) => (
              <div key={group} className="grid grid-cols-1 gap-1 sm:grid-cols-[140px_1fr]">
                <p className="text-xs font-medium text-slate-700">{group}</p>
                <p className="font-mono text-xs text-slate-500">{list}</p>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </>
  );
}

PerjanjianTemplatePage.getLayout = withDashboardLayout("Template Perjanjian");
