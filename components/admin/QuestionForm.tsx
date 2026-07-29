import { useState } from "react";
import { useRouter } from "next/router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Plus, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  QUESTION_CATEGORIES,
  INPUT_TYPES,
  type QuestionCategory,
  type InputType,
} from "@/lib/db/types";

const LETTERS = "abcdefghijklmnopqrstuvwxyz".split("");

function nextFreeLetter(options: { value: string }[]): string {
  const used = new Set(options.map((o) => o.value));
  return LETTERS.find((l) => !used.has(l)) ?? "";
}

const CATEGORY_LABEL: Record<QuestionCategory, string> = {
  trading_experience: "Pengalaman trading",
  background_finance: "Latar belakang & finansial",
  risk_appetite: "Selera risiko",
  mandatory: "Mandatori (regulator)",
};

const INPUT_LABEL: Record<InputType, string> = {
  single_choice: "Pilihan tunggal",
  multi_choice: "Pilihan ganda",
  numeric: "Angka",
  text: "Teks bebas",
};

export type QuestionFormValue = {
  id?: string;
  category: QuestionCategory;
  questionText: string;
  inputType: InputType;
  options: { label: string; value: string; score: number | "" }[];
  required: boolean;
  isActive: boolean;
};

const EMPTY: QuestionFormValue = {
  category: "trading_experience",
  questionText: "",
  inputType: "single_choice",
  options: [
    { label: "", value: "a", score: 1 },
    { label: "", value: "b", score: 2 },
  ],
  required: true,
  isActive: true,
};

export function QuestionForm({ initial }: { initial?: QuestionFormValue }) {
  const router = useRouter();
  const [form, setForm] = useState<QuestionFormValue>(initial ?? EMPTY);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isEdit = !!form.id;
  const isChoice = form.inputType === "single_choice" || form.inputType === "multi_choice";

  const setField = <K extends keyof QuestionFormValue>(k: K, v: QuestionFormValue[K]) =>
    setForm((s) => ({ ...s, [k]: v }));

  const setOption = (i: number, key: "label" | "value" | "score", v: string | number) =>
    setForm((s) => ({
      ...s,
      options: s.options.map((o, idx) => {
        if (idx !== i) return o;
        const next = { ...o };
        if (key === "label") {
          next.label = String(v);
        } else if (key === "value") {
          next.value = String(v);
        } else {
          next.score = v === "" ? "" : Number(v);
        }
        return next;
      }),
    }));

  const addOption = () =>
    setForm((s) => ({
      ...s,
      options: [
        ...s.options,
        { label: "", value: nextFreeLetter(s.options), score: s.options.length + 1 },
      ],
    }));

  const removeOption = (i: number) =>
    setForm((s) => ({ ...s, options: s.options.filter((_, idx) => idx !== i) }));

  const submit = async () => {
    setError(null);
    if (!form.questionText.trim() || form.questionText.length < 3) {
      setError("Pertanyaan minimal 3 karakter");
      return;
    }
    if (isChoice && form.options.length < 2) {
      setError("Minimal 2 pilihan jawaban");
      return;
    }
    if (isChoice) {
      const values = new Set<string>();
      for (const o of form.options) {
        if (!o.label.trim()) {
          setError("Semua label pilihan wajib diisi");
          return;
        }
        if (!o.value.trim()) {
          setError("Semua value pilihan wajib diisi");
          return;
        }
        if (values.has(o.value)) {
          setError(`Value pilihan duplikat: ${o.value}`);
          return;
        }
        values.add(o.value);
      }
    }

    setSubmitting(true);
    try {
      const body = {
        category: form.category,
        questionText: form.questionText.trim(),
        inputType: form.inputType,
        options: isChoice
          ? form.options.map((o) => ({
              label: o.label.trim(),
              value: o.value.trim(),
              score: Number(o.score) || 0,
            }))
          : undefined,
        required: form.required,
        isActive: form.isActive,
      };
      const url = isEdit ? `/api/admin/questionnaire/${form.id}` : "/api/admin/questionnaire";
      const method = isEdit ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!json.ok) {
        setError(json.error?.message ?? "Submit gagal");
        return;
      }
      router.replace("/admin/questionnaire?saved=1");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="clay-sm bg-white p-6">
        <h3 className="text-base font-semibold text-slate-900">Pertanyaan</h3>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="category">Kategori</Label>
            <select
              id="category"
              value={form.category}
              onChange={(e) => setField("category", e.target.value as QuestionCategory)}
              className="flex h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
            >
              {QUESTION_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_LABEL[c]}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="inputType">Tipe input</Label>
            <select
              id="inputType"
              value={form.inputType}
              onChange={(e) => setField("inputType", e.target.value as InputType)}
              className="flex h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
            >
              {INPUT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {INPUT_LABEL[t]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-4 space-y-1.5">
          <Label htmlFor="questionText">Teks pertanyaan</Label>
          <Textarea
            id="questionText"
            rows={2}
            value={form.questionText}
            onChange={(e) => setField("questionText", e.target.value)}
          />
        </div>

        <div className="mt-4 flex flex-wrap gap-4">
          <label className="inline-flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.required}
              onChange={(e) => setField("required", e.target.checked)}
            />
            <span>Wajib dijawab</span>
          </label>
          <label className="inline-flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setField("isActive", e.target.checked)}
            />
            <span>Aktif (tampil ke user)</span>
          </label>
        </div>
      </section>

      {isChoice && (
        <section className="clay-sm bg-white p-6">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Pilihan jawaban {form.inputType === "multi_choice" && "(boleh pilih lebih dari satu)"}
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Skor di-akumulasi untuk menentukan profil risiko user.
              </p>
            </div>
            <Button type="button" variant="outline" size="sm" className="rounded-xl" onClick={addOption}>
              <Plus className="mr-1 h-4 w-4" /> Tambah
            </Button>
          </div>

          <div className="mt-4 space-y-2">
            {form.options.map((o, i) => (
              <div key={i} className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 p-3">
                <div className="flex-1 min-w-[200px] space-y-1">
                  <Label htmlFor={`opt-label-${i}`} className="text-xs">
                    Label
                  </Label>
                  <Input
                    id={`opt-label-${i}`}
                    value={o.label}
                    onChange={(e) => setOption(i, "label", e.target.value)}
                    placeholder="Mis. Sangat berpengalaman"
                  />
                </div>
                <div className="w-24 space-y-1">
                  <Label htmlFor={`opt-value-${i}`} className="text-xs">
                    Kode
                  </Label>
                  <select
                    id={`opt-value-${i}`}
                    value={o.value}
                    onChange={(e) => setOption(i, "value", e.target.value)}
                    className="flex h-10 w-full rounded-xl border border-input bg-background px-3 py-2 font-mono text-xs uppercase"
                  >
                    {!LETTERS.includes(o.value) && o.value && (
                      <option value={o.value}>{o.value}</option>
                    )}
                    {LETTERS.map((l) => {
                      const usedByOther = form.options.some(
                        (opt, idx) => idx !== i && opt.value === l
                      );
                      return (
                        <option key={l} value={l} disabled={usedByOther}>
                          {l.toUpperCase()}
                          {usedByOther ? " (terpakai)" : ""}
                        </option>
                      );
                    })}
                  </select>
                </div>
                <div className="w-24 space-y-1">
                  <Label htmlFor={`opt-score-${i}`} className="text-xs">
                    Skor
                  </Label>
                  <Input
                    id={`opt-score-${i}`}
                    type="number"
                    inputMode="numeric"
                    value={o.score}
                    onChange={(e) =>
                      setOption(i, "score", e.target.value === "" ? "" : Number(e.target.value))
                    }
                  />
                </div>
                <div className="flex items-end">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => removeOption(i)}
                    disabled={form.options.length <= 2}
                    title={form.options.length <= 2 ? "Minimal 2 pilihan" : "Hapus"}
                  >
                    <Trash2 className={cn("h-4 w-4", form.options.length > 2 && "text-destructive")} />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {error && <div className="rounded-2xl bg-destructive/10 p-3 text-sm text-destructive">{error}</div>}

      <div className="flex items-center justify-end gap-2">
        <Button type="button" variant="outline" className="rounded-xl" onClick={() => router.push("/admin/questionnaire")} disabled={submitting}>
          Batal
        </Button>
        <Button type="button" variant="clay" onClick={submit} disabled={submitting}>
          {submitting ? "Menyimpan…" : isEdit ? "Simpan perubahan" : "Buat pertanyaan"}
        </Button>
      </div>
    </div>
  );
}

