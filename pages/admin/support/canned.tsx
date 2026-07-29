import { useEffect, useState } from "react";
import Link from "next/link";
import type { GetServerSideProps } from "next";
import toast from "react-hot-toast";
import { PageGuards } from "@/lib/auth/pageGuards";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { ArrowLeft, Plus, Trash2, MessageSquareText } from "lucide-react";

type Canned = { id: string; title: string; body: string; createdAt: string };
type Props = { email: string; name: string };

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const r = await PageGuards.requirePermission(ctx, "tickets.handle");
  if (!r.allowed) return { redirect: r.redirect };
  return { props: { email: r.viewer.email, name: r.viewer.fullName } };
};

export default function CannedRepliesPage() {
  const confirm = useConfirm();
  const [items, setItems] = useState<Canned[] | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({ title: "", body: "" });
  const [busy, setBusy] = useState(false);

  const load = () => {
    setItems(null);
    fetch("/api/admin/support/canned")
      .then((r) => r.json())
      .then((j) => setItems(j.ok ? j.data.items : []))
      .catch(() => setItems([]));
  };

  useEffect(() => {
    load();
  }, []);

  const submit = async () => {
    if (form.title.trim().length < 2 || form.body.trim().length < 1) {
      toast.error("Judul dan isi wajib diisi");
      return;
    }
    setBusy(true);
    try {
      const r = await fetch("/api/admin/support/canned", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const j = await r.json();
      if (!j.ok) {
        toast.error(j.error?.message ?? "Gagal menyimpan");
        return;
      }
      toast.success("Balasan cepat disimpan");
      setForm({ title: "", body: "" });
      setCreateOpen(false);
      load();
    } finally {
      setBusy(false);
    }
  };

  const remove = async (c: Canned) => {
    const ok = await confirm({
      title: "Hapus balasan cepat?",
      description: c.title,
      confirmLabel: "Hapus",
    });
    if (!ok) return;
    const r = await fetch(`/api/admin/support/canned/${c.id}`, { method: "DELETE" });
    const j = await r.json();
    if (!j.ok) {
      toast.error(j.error?.message ?? "Gagal menghapus");
      return;
    }
    toast.success("Balasan cepat dihapus");
    load();
  };

  return (
    <>
      <div className="mx-auto max-w-3xl space-y-6">
        <Link href="/admin/support" className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900">
          <ArrowLeft className="h-4 w-4" /> Kembali
        </Link>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="eyebrow">Support · Balasan cepat</p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-navy-900">Balasan cepat</h2>
            <p className="mt-1 text-sm text-slate-500">Template balasan yang bisa disisipkan ke percakapan tiket.</p>
          </div>
          <Button variant="clay" onClick={() => setCreateOpen(true)} className="rounded-xl">
            <Plus className="mr-2 h-4 w-4" /> Tambah
          </Button>
        </div>

        <div className="clay-sm overflow-hidden">
          {items === null ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-16 w-full" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center p-12 text-center text-sm text-slate-500">
              <MessageSquareText className="mb-2 h-8 w-8 text-slate-300" />
              Belum ada balasan cepat.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {items.map((c) => (
                <li key={c.id} className="flex items-start justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <p className="font-medium text-navy-900">{c.title}</p>
                    <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-600">{c.body}</p>
                  </div>
                  <button
                    onClick={() => remove(c)}
                    className="shrink-0 rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    aria-label="Hapus"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Tambah balasan cepat</DialogTitle>
            <DialogDescription>Template ini muncul di pemilih balasan cepat pada percakapan tiket.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Judul</Label>
              <Input
                value={form.title}
                onChange={(e) => setForm((s) => ({ ...s, title: e.target.value }))}
                placeholder="Sapaan pembuka"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Isi</Label>
              <Textarea
                rows={5}
                value={form.body}
                onChange={(e) => setForm((s) => ({ ...s, body: e.target.value }))}
                placeholder="Halo, terima kasih telah menghubungi dukungan govista…"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setCreateOpen(false)} disabled={busy}>
              Batal
            </Button>
            <Button variant="clay" onClick={submit} disabled={busy}>
              {busy ? "Menyimpan…" : "Simpan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

CannedRepliesPage.getLayout = withDashboardLayout("Balasan cepat");
