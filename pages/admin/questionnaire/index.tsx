import { useEffect, useState } from "react";
import Link from "next/link";
import type { GetServerSideProps } from "next";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth/options";
import { PermissionMatrix } from "@/lib/auth/permissions";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Plus, Sliders, ArrowUp, ArrowDown, Edit2, Archive, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import type { QuestionCategory, InputType } from "@/lib/db/types";
import { useConfirm } from "@/components/ui/confirm-dialog";

type Item = {
  id: string;
  order: number;
  category: QuestionCategory;
  questionText: string;
  inputType: InputType;
  options: { label: string; value: string; score: number }[] | null;
  required: boolean;
  isActive: boolean;
};

type Props = { email: string; name: string; justSaved: boolean };

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const session = await getServerSession(ctx.req, ctx.res, authOptions);
  if (!session?.user) {
    return { redirect: { destination: "/login", permanent: false } };
  }
  if (!PermissionMatrix.can(session.user.role, "system.manage")) {
    return { redirect: { destination: PermissionMatrix.landingRoute(session.user.role), permanent: false } };
  }
  return {
    props: {
      email: session.user.email ?? "",
      name: session.user.name ?? "",
      justSaved: typeof ctx.query.saved === "string",
    },
  };
};

const CATEGORY_LABEL: Record<QuestionCategory, string> = {
  trading_experience: "Pengalaman trading",
  background_finance: "Latar belakang & finansial",
  risk_appetite: "Selera risiko",
  mandatory: "Mandatori (regulator)",
};

const INPUT_BADGE: Record<InputType, string> = {
  single_choice: "Pilihan tunggal",
  multi_choice: "Pilihan ganda",
  numeric: "Angka",
  text: "Teks",
};

export default function QuestionnaireListPage(props: Props) {
  const confirm = useConfirm();
  const [items, setItems] = useState<Item[] | null>(null);
  const [savingOrder, setSavingOrder] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    void load();
  }, []);

  const load = async () => {
    setItems(null);
    const r = await fetch("/api/admin/questionnaire");
    const j = await r.json();
    setItems(j.ok ? j.data.items : []);
    setDirty(false);
  };

  const move = (id: string, dir: -1 | 1) => {
    if (!items) return;
    const idx = items.findIndex((i) => i.id === id);
    if (idx < 0) return;
    const target = idx + dir;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    [next[idx], next[target]] = [next[target], next[idx]];
    setItems(next);
    setDirty(true);
  };

  const saveReorder = async () => {
    if (!items) return;
    setSavingOrder(true);
    try {
      await fetch("/api/admin/questionnaire/reorder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderedIds: items.map((i) => i.id) }),
      });
      await load();
    } finally {
      setSavingOrder(false);
    }
  };

  const toggleActive = async (q: Item) => {
    if (q.isActive) {
      const ok = await confirm({
        title: "Nonaktifkan soal ini?",
        description: `"${q.questionText.slice(0, 80)}${q.questionText.length > 80 ? "…" : ""}" — tidak akan tampil ke user baru.`,
        confirmLabel: "Nonaktifkan",
        danger: true,
      });
      if (!ok) return;
      await fetch(`/api/admin/questionnaire/${q.id}`, { method: "DELETE" });
    } else {
      await fetch(`/api/admin/questionnaire/${q.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: true }),
      });
    }
    await load();
  };

  return (
    <>
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">Kuesioner profil risiko</h2>
            <p className="mt-1 text-sm text-slate-500">
              Kelola pertanyaan yang harus diisi user setelah registrasi.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/admin/questionnaire/scoring">
              <Button variant="outline">
                <Sliders className="mr-1 h-4 w-4" /> Ambang skor
              </Button>
            </Link>
            <Link href="/admin/questionnaire/new">
              <Button variant="clay">
                <Plus className="mr-1 h-4 w-4" /> Pertanyaan baru
              </Button>
            </Link>
          </div>
        </div>

        {props.justSaved && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
            Pertanyaan tersimpan.
          </div>
        )}

        {dirty && (
          <div className="flex items-center justify-between rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
            <span>Urutan diubah — belum disimpan.</span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={load} disabled={savingOrder}>
                <RotateCcw className="mr-1 h-3 w-3" /> Batal
              </Button>
              <Button variant="clay" size="sm" onClick={saveReorder} disabled={savingOrder}>
                {savingOrder ? "Menyimpan…" : "Simpan urutan"}
              </Button>
            </div>
          </div>
        )}

        {items === null ? (
          <div className="space-y-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-16 w-full" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="clay-sm border border-dashed border-slate-200 p-12 text-center text-sm text-slate-500">
            Belum ada pertanyaan.
          </div>
        ) : (
          <CategoryGroupedList items={items} onMove={move} onToggle={toggleActive} />
        )}
      </div>
    </>
  );
}

QuestionnaireListPage.getLayout = withDashboardLayout("Kuesioner risiko");

function CategoryGroupedList({
  items,
  onMove,
  onToggle,
}: {
  items: Item[];
  onMove: (id: string, dir: -1 | 1) => void;
  onToggle: (q: Item) => void;
}) {
  // Render as one continuous list with category dividers, so reordering across
  // categories works as expected.
  return (
    <div className="clay-sm overflow-hidden">
      <ul className="divide-y divide-slate-100">
        {items.map((q, idx) => {
          const showCategoryDivider = idx === 0 || items[idx - 1].category !== q.category;
          return (
            <li key={q.id}>
              {showCategoryDivider && (
                <div className="bg-slate-50 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {CATEGORY_LABEL[q.category]}
                </div>
              )}
              <div className="flex items-start gap-3 px-4 py-3">
                <div className="flex flex-col gap-0.5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6"
                    disabled={idx === 0}
                    onClick={() => onMove(q.id, -1)}
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6"
                    disabled={idx === items.length - 1}
                    onClick={() => onMove(q.id, 1)}
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </Button>
                </div>
                <div className="w-8 shrink-0 pt-1 text-right text-xs text-slate-400">
                  #{q.order}
                </div>
                <div className="min-w-0 flex-1">
                  <p
                    className={cn(
                      "text-sm font-medium",
                      q.isActive ? "text-slate-900" : "text-slate-400 line-through"
                    )}
                  >
                    {q.questionText}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-medium">
                      {INPUT_BADGE[q.inputType]}
                    </span>
                    {q.options && (
                      <span>
                        {q.options.length} opsi · skor {Math.min(...q.options.map((o) => o.score))}–
                        {Math.max(...q.options.map((o) => o.score))}
                      </span>
                    )}
                    {q.required && <span className="text-red-500">wajib</span>}
                  </div>
                </div>
                <div className="flex shrink-0 gap-1">
                  <Link href={`/admin/questionnaire/${q.id}`}>
                    <Button type="button" variant="ghost" size="sm">
                      <Edit2 className="mr-1 h-3.5 w-3.5" /> Edit
                    </Button>
                  </Link>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => onToggle(q)}
                    className={q.isActive ? "" : "text-emerald-700"}
                  >
                    <Archive className="mr-1 h-3.5 w-3.5" />
                    {q.isActive ? "Arsipkan" : "Aktifkan"}
                  </Button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
