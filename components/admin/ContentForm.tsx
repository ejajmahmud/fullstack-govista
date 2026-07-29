import { useState } from "react";
import { useRouter } from "next/router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { RichEditor } from "@/components/ui/RichEditor";
import { Plus, Trash2 } from "lucide-react";
import {
  PACKAGE_CONTENT_TYPES,
  SIGNAL_DIRECTIONS,
  type PackageContentType,
  type SignalDirection,
} from "@/lib/db/types";

export type ContentFormValue = {
  id?: string;
  type: PackageContentType;
  title: string;
  body: string;
  signal: {
    pair: string;
    direction: SignalDirection;
    entry: string;
    stopLoss: string;
    takeProfit: string[];
    timeframe: string;
    riskNote: string;
  };
  publish: boolean;
};

export const EMPTY_CONTENT: ContentFormValue = {
  type: "signal",
  title: "",
  body: "",
  signal: {
    pair: "",
    direction: "BUY",
    entry: "",
    stopLoss: "",
    takeProfit: [""],
    timeframe: "",
    riskNote: "",
  },
  publish: false,
};

const TYPE_LABEL: Record<PackageContentType, string> = {
  signal: "Signal Trading",
  post: "Pos / Analisa",
};

type Props = {
  packageId: string;
  initial?: ContentFormValue;
  /** When editing, hide the type toggle (immutable) and the publish toggle (separate action). */
  mode: "create" | "edit";
};

export function ContentForm({ packageId, initial, mode }: Props) {
  const router = useRouter();
  const [form, setForm] = useState<ContentFormValue>(initial ?? EMPTY_CONTENT);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const setField = <K extends keyof ContentFormValue>(k: K, v: ContentFormValue[K]) =>
    setForm((f) => ({ ...f, [k]: v }));
  const setSignal = <K extends keyof ContentFormValue["signal"]>(
    k: K,
    v: ContentFormValue["signal"][K]
  ) => setForm((f) => ({ ...f, signal: { ...f.signal, [k]: v } }));

  const addTp = () =>
    setSignal("takeProfit", [...form.signal.takeProfit, ""]);
  const removeTp = (idx: number) =>
    setSignal(
      "takeProfit",
      form.signal.takeProfit.filter((_, i) => i !== idx)
    );
  const updateTp = (idx: number, value: string) =>
    setSignal(
      "takeProfit",
      form.signal.takeProfit.map((t, i) => (i === idx ? value : t))
    );

  const buildPayload = () => {
    const payload: Record<string, unknown> = {
      type: form.type,
      title: form.title.trim(),
      body: form.body.trim() || undefined,
    };
    if (form.type === "signal") {
      const tps = form.signal.takeProfit
        .map((t) => Number(t))
        .filter((n) => Number.isFinite(n));
      payload.signal = {
        pair: form.signal.pair.trim(),
        direction: form.signal.direction,
        entry: Number(form.signal.entry),
        stopLoss: Number(form.signal.stopLoss),
        takeProfit: tps,
        timeframe: form.signal.timeframe.trim() || undefined,
        riskNote: form.signal.riskNote.trim() || undefined,
      };
    }
    if (mode === "create") payload.publish = form.publish;
    return payload;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === "create") {
        const res = await fetch(`/api/admin/products/${packageId}/content`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(buildPayload()),
        });
        const j = await res.json();
        if (!j.ok) {
          setError(j.error?.message ?? "Gagal menyimpan");
          return;
        }
        router.replace(`/admin/products/${packageId}/content?saved=1`);
      } else {
        // edit — title/body/signal only (type immutable)
        const editPayload: Record<string, unknown> = {
          title: form.title.trim(),
          body: form.body.trim() || undefined,
        };
        if (form.type === "signal") {
          const tps = form.signal.takeProfit
            .map((t) => Number(t))
            .filter((n) => Number.isFinite(n));
          editPayload.signal = {
            pair: form.signal.pair.trim(),
            direction: form.signal.direction,
            entry: Number(form.signal.entry),
            stopLoss: Number(form.signal.stopLoss),
            takeProfit: tps,
            timeframe: form.signal.timeframe.trim() || undefined,
            riskNote: form.signal.riskNote.trim() || undefined,
          };
        }
        const res = await fetch(`/api/admin/content/${form.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(editPayload),
        });
        const j = await res.json();
        if (!j.ok) {
          setError(j.error?.message ?? "Gagal menyimpan");
          return;
        }
        router.replace(`/admin/products/${packageId}/content/${form.id}?saved=1`);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {mode === "create" && (
        <div className="space-y-1.5">
          <Label>Tipe konten</Label>
          <div className="grid grid-cols-2 gap-2">
            {PACKAGE_CONTENT_TYPES.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setField("type", t)}
                className={
                  "clay-press rounded-2xl border p-3 text-left text-sm transition " +
                  (form.type === t
                    ? "border-ocean-500 bg-ocean-50 text-ocean-900"
                    : "border-slate-200 hover:border-slate-300")
                }
              >
                <p className="font-medium">{TYPE_LABEL[t]}</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {t === "signal"
                    ? "Form terstruktur: pair, entry, SL, TP."
                    : "Pos bebas: judul + isi markdown."}
                </p>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="title">Judul</Label>
        <Input
          id="title"
          required
          minLength={2}
          maxLength={200}
          value={form.title}
          onChange={(e) => setField("title", e.target.value)}
          placeholder={
            form.type === "signal" ? "Cth: XAU/USD long swing 18 Mei" : "Cth: Outlook mingguan"
          }
        />
      </div>

      {form.type === "signal" && (
        <div className="clay-sm space-y-4 bg-slate-50/50 p-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="pair">Pair / Instrumen</Label>
              <Input
                id="pair"
                required
                value={form.signal.pair}
                onChange={(e) => setSignal("pair", e.target.value)}
                placeholder="XAU/USD"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Arah</Label>
              <div className="flex gap-2">
                {SIGNAL_DIRECTIONS.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setSignal("direction", d)}
                    className={
                      "clay-press flex-1 rounded-xl border px-3 py-2 text-sm font-medium transition " +
                      (form.signal.direction === d
                        ? d === "BUY"
                          ? "border-emerald-500 bg-emerald-50 text-emerald-700"
                          : "border-rose-500 bg-rose-50 text-rose-700"
                        : "border-slate-200 text-slate-600 hover:border-slate-300")
                    }
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="timeframe">Timeframe</Label>
              <Input
                id="timeframe"
                value={form.signal.timeframe}
                onChange={(e) => setSignal("timeframe", e.target.value)}
                placeholder="H1, H4, D1"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="entry">Entry</Label>
              <Input
                id="entry"
                required
                type="number"
                step="any"
                value={form.signal.entry}
                onChange={(e) => setSignal("entry", e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sl">Stop Loss</Label>
              <Input
                id="sl"
                required
                type="number"
                step="any"
                value={form.signal.stopLoss}
                onChange={(e) => setSignal("stopLoss", e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Take Profit (1+ wajib)</Label>
            <div className="space-y-2">
              {form.signal.takeProfit.map((tp, i) => (
                <div key={i} className="flex gap-2">
                  <Input
                    required
                    type="number"
                    step="any"
                    value={tp}
                    onChange={(e) => updateTp(i, e.target.value)}
                    placeholder={`TP${i + 1}`}
                  />
                  {form.signal.takeProfit.length > 1 && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="rounded-xl"
                      onClick={() => removeTp(i)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              ))}
              <Button type="button" variant="outline" size="sm" className="rounded-xl" onClick={addTp}>
                <Plus className="mr-1 h-3 w-3" /> Tambah TP
              </Button>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="risk">Catatan risiko (opsional)</Label>
            <Textarea
              id="risk"
              rows={2}
              value={form.signal.riskNote}
              onChange={(e) => setSignal("riskNote", e.target.value)}
              placeholder="Cth: maksimal 1% modal per posisi"
            />
          </div>
        </div>
      )}

      <div className="space-y-1.5">
        <Label>
          Isi {form.type === "signal" ? "(opsional, untuk konteks/analisa pendukung)" : ""}
        </Label>
        <RichEditor
          value={form.body}
          onChange={(html) => setField("body", html)}
          placeholder={
            form.type === "signal"
              ? "Latar belakang teknikal/fundamental dari signal ini…"
              : "Tulis konten — gunakan toolbar untuk format heading, list, kutipan, link…"
          }
          minLines={form.type === "signal" ? 4 : 10}
        />
      </div>

      {mode === "create" && (
        <label className="clay-sm flex cursor-pointer items-start gap-2 bg-white p-3 text-sm">
          <input
            type="checkbox"
            checked={form.publish}
            onChange={(e) => setField("publish", e.target.checked)}
            className="mt-0.5"
          />
          <span>
            <span className="font-medium">Publikasikan langsung</span>
            <span className="block text-xs text-slate-500">
              Subscriber aktif akan langsung melihat ini dan mendapat notifikasi. Kalau di-uncheck,
              disimpan sebagai draft.
            </span>
          </span>
        </label>
      )}

      {error && (
        <div className="rounded-2xl bg-destructive/10 p-3 text-sm text-destructive">{error}</div>
      )}

      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          className="rounded-xl"
          onClick={() => router.push(`/admin/products/${packageId}/content`)}
        >
          Batal
        </Button>
        <Button type="submit" variant="clay" disabled={submitting}>
          {submitting ? "Menyimpan…" : mode === "create" ? "Simpan" : "Simpan perubahan"}
        </Button>
      </div>
    </form>
  );
}
