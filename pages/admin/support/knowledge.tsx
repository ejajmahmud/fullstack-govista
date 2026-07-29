import { useEffect, useState } from "react";
import type { GetServerSideProps } from "next";
import toast from "react-hot-toast";
import { PageGuards } from "@/lib/auth/pageGuards";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { SUPPORT_TICKET_CATEGORIES, type SupportTicketCategory } from "@/lib/db/types";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { useConfirm } from "@/components/ui/confirm-dialog";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { Plus, Pencil, Trash2, RefreshCw, Search } from "lucide-react";

type KnowledgeItem = {
  id: string;
  title: string;
  content: string;
  category: string | null;
  isActive: boolean;
  embedded: boolean;
  embeddedAt: string | null;
  updatedAt: string;
};

type SearchHit = { id: string; title: string; content: string; score: number };
type Props = { email: string; name: string };

const CATEGORY_LABELS: Record<SupportTicketCategory, string> = {
  akun_login: "Akun & Login",
  pembayaran: "Pembayaran",
  kyc: "KYC & Verifikasi",
  langganan_produk: "Langganan & Produk",
  lainnya: "Lainnya",
};

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const result = await PageGuards.requirePermission(ctx, "tickets.handle");
  if (!result.allowed) return { redirect: result.redirect };
  return { props: { email: result.viewer.email, name: result.viewer.fullName } };
};

export default function AdminSupportKnowledgePage() {
  const confirm = useConfirm();
  const [items, setItems] = useState<KnowledgeItem[] | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<KnowledgeItem | null>(null);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [category, setCategory] = useState<string>("");
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [reembedding, setReembedding] = useState(false);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const [searching, setSearching] = useState(false);

  const load = async () => {
    setItems(null);
    const r = await fetch("/api/admin/support/knowledge");
    const j = await r.json();
    if (j.ok) setItems(j.data.items);
    else toast.error(j.error?.message ?? "Gagal memuat");
  };

  useEffect(() => {
    load();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setTitle("");
    setContent("");
    setCategory("");
    setIsActive(true);
    setDialogOpen(true);
  };

  const openEdit = (item: KnowledgeItem) => {
    setEditing(item);
    setTitle(item.title);
    setContent(item.content);
    setCategory(item.category ?? "");
    setIsActive(item.isActive);
    setDialogOpen(true);
  };

  const save = async () => {
    if (!title.trim() || !content.trim()) {
      toast.error("Judul dan konten wajib diisi");
      return;
    }
    setSaving(true);
    const body = {
      title: title.trim(),
      content: content.trim(),
      category: category || undefined,
      isActive,
    };
    const url = editing
      ? `/api/admin/support/knowledge/${editing.id}`
      : "/api/admin/support/knowledge";
    const method = editing ? "PATCH" : "POST";
    const r = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const j = await r.json();
    setSaving(false);
    if (j.ok) {
      toast.success(editing ? "Entri diperbarui" : "Entri ditambahkan");
      setDialogOpen(false);
      load();
    } else {
      toast.error(j.error?.message ?? "Gagal menyimpan");
    }
  };

  const remove = async (item: KnowledgeItem) => {
    const ok = await confirm({
      title: "Hapus entri",
      description: `Hapus "${item.title}" dari basis pengetahuan?`,
      confirmLabel: "Hapus",
    });
    if (!ok) return;
    const r = await fetch(`/api/admin/support/knowledge/${item.id}`, { method: "DELETE" });
    const j = await r.json();
    if (j.ok) {
      toast.success("Entri dihapus");
      load();
    } else {
      toast.error(j.error?.message ?? "Gagal menghapus");
    }
  };

  const reembed = async () => {
    setReembedding(true);
    const r = await fetch("/api/admin/support/knowledge/reembed", { method: "POST" });
    const j = await r.json();
    setReembedding(false);
    if (j.ok) {
      toast.success(`Re-embed ${j.data.reembedded} entri`);
      load();
    } else {
      toast.error(j.error?.message ?? "Gagal re-embed");
    }
  };

  const runSearch = async () => {
    if (!query.trim()) return;
    setSearching(true);
    setHits(null);
    const r = await fetch(`/api/admin/support/knowledge?q=${encodeURIComponent(query.trim())}`);
    const j = await r.json();
    setSearching(false);
    if (j.ok) setHits(j.data.results);
    else toast.error(j.error?.message ?? "Gagal mencari");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-navy-900">Basis Pengetahuan</h1>
          <p className="text-sm text-zinc-500">
            Materi FAQ yang dipakai bot untuk menjawab tiket dukungan.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={reembed} disabled={reembedding}>
            <RefreshCw className={reembedding ? "mr-2 h-4 w-4 animate-spin" : "mr-2 h-4 w-4"} />
            Re-embed
          </Button>
          <Button onClick={openCreate}>
            <Plus className="mr-2 h-4 w-4" />
            Tambah entri
          </Button>
        </div>
      </div>

      <Card variant="glass" className="p-4">
        <Label htmlFor="kb-search" className="mb-2 block">
          Uji pencarian
        </Label>
        <div className="flex flex-wrap gap-2">
          <Input
            id="kb-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ketik pertanyaan pengguna, mis. cara daftar akun"
            onKeyDown={(e) => {
              if (e.key === "Enter") runSearch();
            }}
            className="flex-1 min-w-[220px]"
          />
          <Button variant="outline" onClick={runSearch} disabled={searching}>
            <Search className="mr-2 h-4 w-4" />
            Cari
          </Button>
        </div>
        {searching && <Skeleton className="mt-3 h-16 w-full" />}
        {hits && hits.length === 0 && (
          <p className="mt-3 text-sm text-zinc-500">
            Tidak ada hasil. Pastikan entri sudah di-embed di server (tombol Re-embed).
          </p>
        )}
        {hits && hits.length > 0 && (
          <ul className="mt-3 space-y-2">
            {hits.map((h) => (
              <li key={h.id} className="rounded-lg border border-zinc-200 bg-white/60 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-navy-900">{h.title}</span>
                  <Badge variant="info" className="tabular-nums">
                    {h.score.toFixed(3)}
                  </Badge>
                </div>
                <p className="mt-1 line-clamp-2 text-sm text-zinc-600">{h.content}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {items === null ? (
        <div className="space-y-2">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      ) : items.length === 0 ? (
        <Card variant="muted" className="p-8 text-center">
          <p className="text-sm text-zinc-500">Belum ada entri. Tambah materi FAQ pertama.</p>
        </Card>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b border-zinc-200 text-left text-xs uppercase tracking-wide text-zinc-500">
                <th className="py-2 pr-3">Judul</th>
                <th className="py-2 pr-3">Kategori</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 pr-3">Embed</th>
                <th className="py-2 pr-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id} className="border-b border-zinc-100 align-top">
                  <td className="py-3 pr-3">
                    <div className="font-medium text-navy-900">{item.title}</div>
                    <div className="mt-0.5 line-clamp-2 text-xs text-zinc-500">{item.content}</div>
                  </td>
                  <td className="py-3 pr-3">
                    {item.category
                      ? CATEGORY_LABELS[item.category as SupportTicketCategory] ?? item.category
                      : "—"}
                  </td>
                  <td className="py-3 pr-3">
                    <Badge variant={item.isActive ? "success" : "neutral"}>
                      {item.isActive ? "Aktif" : "Nonaktif"}
                    </Badge>
                  </td>
                  <td className="py-3 pr-3">
                    <Badge variant={item.embedded ? "info" : "warning"}>
                      {item.embedded ? "Ya" : "Belum"}
                    </Badge>
                  </td>
                  <td className="py-3 pr-3">
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" size="sm" onClick={() => openEdit(item)}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => remove(item)}>
                        <Trash2 className="h-4 w-4 text-rose-600" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? "Ubah entri" : "Tambah entri"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label htmlFor="kb-title" className="mb-1 block">
                Judul
              </Label>
              <Input
                id="kb-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="mis. Cara mendaftar akun"
              />
            </div>
            <div>
              <Label htmlFor="kb-content" className="mb-1 block">
                Konten jawaban
              </Label>
              <Textarea
                id="kb-content"
                value={content}
                onChange={(e) => setContent(e.target.value)}
                rows={6}
                placeholder="Tulis jawaban ringkas yang akurat untuk pengguna."
              />
            </div>
            <div>
              <Label htmlFor="kb-category" className="mb-1 block">
                Kategori
              </Label>
              <select
                id="kb-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">Tanpa kategori</option>
                {SUPPORT_TICKET_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_LABELS[c]}
                  </option>
                ))}
              </select>
            </div>
            <label className="flex items-center gap-2 text-sm text-zinc-700">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-4 w-4 rounded border-zinc-300"
              />
              Aktif (dipakai bot)
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Batal
            </Button>
            <Button onClick={save} disabled={saving}>
              {saving ? "Menyimpan…" : "Simpan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

AdminSupportKnowledgePage.getLayout = withDashboardLayout("Basis Pengetahuan");
