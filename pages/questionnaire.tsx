import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import { signOut } from "next-auth/react";
import type { GetServerSideProps } from "next";
import { requireLiveStatus } from "@/lib/auth/requireLiveStatus";
import { Logo } from "@/components/brand/Logo";
import { MarketLine } from "@/components/brand/MarketLine";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Reveal } from "@/components/ui/Reveal";
import { PageTitle } from "@/components/PageTitle";
import { cn } from "@/lib/utils";

type ApiQuestion = {
  _id: string;
  order: number;
  category: "trading_experience" | "background_finance" | "risk_appetite" | "mandatory";
  questionText: string;
  inputType: "single_choice" | "multi_choice" | "numeric" | "text";
  required: boolean;
  options: { label: string; value: string }[];
};

const CATEGORY_LABEL: Record<ApiQuestion["category"], string> = {
  trading_experience: "Pengalaman Trading",
  background_finance: "Latar Belakang & Finansial",
  risk_appetite: "Profil Risiko",
  mandatory: "Pertanyaan Wajib",
};

export const getServerSideProps: GetServerSideProps = async (ctx) => {
  const result = await requireLiveStatus(ctx, "questionnaire");
  if ("redirect" in result) return result;
  return { props: {} };
};

export default function QuestionnairePage() {
  const router = useRouter();
  const [questions, setQuestions] = useState<ApiQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, string | string[]>>({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/questionnaire")
      .then((r) => r.json())
      .then((j) => {
        if (j.ok) setQuestions(j.data.questions);
      })
      .finally(() => setLoading(false));
  }, []);

  const setSingle = (qid: string, value: string) =>
    setAnswers((s) => ({ ...s, [qid]: value }));

  const toggleMulti = (qid: string, value: string) => {
    setAnswers((s) => {
      const cur = (s[qid] as string[] | undefined) ?? [];
      const next = cur.includes(value) ? cur.filter((v) => v !== value) : [...cur, value];
      return { ...s, [qid]: next };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    // validate required answered
    for (const q of questions) {
      if (!q.required) continue;
      const v = answers[q._id];
      if (v == null || (Array.isArray(v) && v.length === 0)) {
        setError(`Pertanyaan #${q.order} belum dijawab`);
        return;
      }
    }

    setSubmitting(true);
    try {
      const payload = Object.entries(answers).map(([questionId, value]) => ({ questionId, value }));
      const res = await fetch("/api/questionnaire/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers: payload }),
      });
      const json = await res.json();
      if (!json.ok) {
        setError(json.error?.message ?? "Submit gagal");
        return;
      }
      // sign out — user must click activation link before logging in again
      await signOut({ redirect: false });
      router.push("/login?check_email=1");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-navy-50 to-white">
        <header className="border-b border-navy-100/60 bg-white/80 backdrop-blur-md">
          <div className="container flex h-16 items-center">
            <Logo />
          </div>
        </header>
        <main className="container max-w-3xl py-10">
          <Skeleton className="h-9 w-1/2" />
          <Skeleton className="mt-3 h-5 w-3/4" />
          <Skeleton className="mt-1 h-5 w-2/3" />
          <div className="mt-8 space-y-6">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="clay-sm p-6">
                <Skeleton className="mb-4 h-6 w-1/3" />
                <div className="space-y-5">
                  {Array.from({ length: 3 }).map((__, j) => (
                    <div key={j}>
                      <Skeleton className="mb-3 h-4 w-3/4" />
                      <div className="space-y-2">
                        <Skeleton className="h-9 w-full" />
                        <Skeleton className="h-9 w-full" />
                        <Skeleton className="h-9 w-full" />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </main>
      </div>
    );
  }

  // Group questions by category preserving order
  const grouped = questions.reduce<Record<string, ApiQuestion[]>>((acc, q) => {
    (acc[q.category] ??= []).push(q);
    return acc;
  }, {});

  return (
    <>
      <PageTitle title="Kuesioner profil risiko" />
    <div className="min-h-screen bg-gradient-to-b from-navy-50 to-white">
      <header className="border-b border-navy-100/60 bg-white/80 backdrop-blur-md">
        <div className="container flex h-16 items-center justify-between">
          <Logo />
          <Button variant="ghost" size="sm" onClick={() => signOut({ callbackUrl: "/" })}>
            Keluar
          </Button>
        </div>
      </header>

      <main className="container max-w-3xl py-10">
        <Reveal>
          <div className="clay relative overflow-hidden p-7 sm:p-8">
            <MarketLine
              variant="light"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-20 w-full opacity-60"
            />
            <p className="eyebrow text-accent2-600">Profil Risiko</p>
            <h1 className="mt-2 text-display-sm text-navy-900">Profil Risiko Anda</h1>
            <p className="mt-2 max-w-xl text-slate-500">
              Jawab pertanyaan berikut untuk membantu kami menentukan profil risiko Anda. Setelah submit, Anda akan menerima email aktivasi.
            </p>
          </div>
        </Reveal>

        <form onSubmit={handleSubmit} className="mt-8 space-y-8">
          {Object.entries(grouped).map(([cat, qs], gi) => (
            <Reveal key={cat} index={gi} inView>
            <Card variant="glass" className="p-6">
              <h2 className="eyebrow mb-4 text-accent2-700">
                {CATEGORY_LABEL[cat as ApiQuestion["category"]] ?? cat}
              </h2>
              <ol className="space-y-6">
                {qs.map((q) => (
                  <li key={q._id}>
                    <p className="mb-3 font-medium text-navy-800">
                      <span className="font-mono tabular-nums text-accent2-600">{q.order}.</span> {q.questionText}
                      {q.required && <span className="ml-1 text-destructive">*</span>}
                    </p>
                    {q.inputType === "single_choice" && (
                      <div className="space-y-2">
                        {q.options.map((o) => (
                          <label
                            key={o.value}
                            className={cn(
                              "clay-press flex cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm transition-colors",
                              answers[q._id] === o.value
                                ? "border-accent2-400 bg-accent2-50/60 text-navy-900"
                                : "border-input bg-background hover:border-accent2-200 hover:bg-navy-50/60"
                            )}
                          >
                            <input
                              type="radio"
                              name={`q-${q._id}`}
                              value={o.value}
                              checked={answers[q._id] === o.value}
                              onChange={() => setSingle(q._id, o.value)}
                              className="accent-accent2-600"
                            />
                            <span>{o.label}</span>
                          </label>
                        ))}
                      </div>
                    )}
                    {q.inputType === "multi_choice" && (
                      <div className="space-y-2">
                        {q.options.map((o) => {
                          const arr = (answers[q._id] as string[] | undefined) ?? [];
                          const checked = arr.includes(o.value);
                          return (
                            <label
                              key={o.value}
                              className={cn(
                                "clay-press flex cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm transition-colors",
                                checked
                                  ? "border-accent2-400 bg-accent2-50/60 text-navy-900"
                                  : "border-input bg-background hover:border-accent2-200 hover:bg-navy-50/60"
                              )}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleMulti(q._id, o.value)}
                                className="accent-accent2-600"
                              />
                              <span>{o.label}</span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </li>
                ))}
              </ol>
            </Card>
            </Reveal>
          ))}

          {error && (
            <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</div>
          )}

          <div className="flex justify-end">
            <Button type="submit" variant="clay" size="lg" disabled={submitting}>
              {submitting ? "Mengirim…" : "Kirim & Kirim Email Aktivasi"}
            </Button>
          </div>
        </form>
      </main>
    </div>
    </>
  );
}
