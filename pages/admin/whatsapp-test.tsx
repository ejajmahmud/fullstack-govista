import { useEffect, useState } from "react";
import type { GetServerSideProps } from "next";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth/options";
import { PermissionMatrix } from "@/lib/auth/permissions";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Send, CheckCircle2, XCircle, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";

type Diag = { provider: "openwa" | "fonnte" | "twilio"; configured: boolean };

type SendResult =
  | { ok: true; provider: string; logId: string }
  | { ok: false; code: string; message: string };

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

const PROVIDER_LABEL: Record<Diag["provider"], string> = {
  openwa: "OpenWA (Self-hosted)",
  fonnte: "Fonnte",
  twilio: "Twilio (WhatsApp)",
};

const SAMPLE_MESSAGE =
  "Halo dari GoVista — ini adalah pesan tes pengiriman WhatsApp. Jika kamu menerima ini, integrasi berjalan.";

export default function WhatsAppTestPage() {
  const [diag, setDiag] = useState<Diag | null>(null);
  const [to, setTo] = useState("");
  const [message, setMessage] = useState(SAMPLE_MESSAGE);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<SendResult | null>(null);

  useEffect(() => {
    fetch("/api/admin/whatsapp/test")
      .then((r) => r.json())
      .then((j) => {
        if (j.ok) setDiag(j.data as Diag);
      });
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setResult(null);
    try {
      const res = await fetch("/api/admin/whatsapp/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to: to.trim(), message }),
      });
      const json = await res.json();
      if (json.ok) {
        setResult({ ok: true, provider: json.data.provider, logId: json.data.logId });
      } else {
        setResult({
          ok: false,
          code: json.error?.code ?? "ERROR",
          message: json.error?.message ?? "Gagal kirim",
        });
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <div className="mx-auto max-w-2xl space-y-6">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">Test WhatsApp</h2>
          <p className="mt-1 text-sm text-slate-500">
            Kirim pesan WhatsApp via provider aktif. Berguna untuk verifikasi creds + delivery
            sebelum production flow (KYC notif, password reset, dll).
          </p>
        </div>

        {/* Provider state */}
        <Card variant="glass" className="p-5">
          <h3 className="text-sm font-semibold text-slate-900">Provider aktif</h3>
          {diag === null ? (
            <Skeleton className="mt-3 h-10 w-full" />
          ) : (
            <div className="mt-3 flex items-center justify-between gap-3">
              <div>
                <p className="font-medium text-slate-900">{PROVIDER_LABEL[diag.provider]}</p>
                <p className="text-xs text-slate-500">
                  Set via env <code>WA_PROVIDER</code>
                </p>
              </div>
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset",
                  diag.configured
                    ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                    : "bg-amber-50 text-amber-700 ring-amber-200"
                )}
              >
                {diag.configured ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5" /> Configured
                  </>
                ) : (
                  <>
                    <AlertTriangle className="h-3.5 w-3.5" /> Missing creds
                  </>
                )}
              </span>
            </div>
          )}
          {diag?.provider === "openwa" && !diag.configured && (
            <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              OpenWA belum configured. Set <code>OPENWA_API_KEY</code> (master key) dan{" "}
              <code>OPENWA_SESSION</code> (id session aktif) di <code>.env.local</code>.{" "}
              <code>OPENWA_BASE_URL</code> default ke <code>http://127.0.0.1:2785/api</code> (same-box).
              Pastikan session sudah connected (scan QR) di dashboard OpenWA.
            </p>
          )}
          {diag?.provider === "twilio" && !diag.configured && (
            <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              Twilio belum configured. Set <code>TWILIO_ACCOUNT_SID</code>,{" "}
              <code>TWILIO_AUTH_TOKEN</code>, dan <code>TWILIO_WHATSAPP_FROM</code> di{" "}
              <code>.env.local</code>. Untuk sandbox, kirim &quot;join &lt;code&gt;&quot; dari WA HP
              kamu ke nomor sandbox dulu (lihat Twilio Console &gt; Messaging &gt; Try WhatsApp).
            </p>
          )}
        </Card>

        {/* Send form */}
        <Card variant="glass" className="p-5">
          <h3 className="text-sm font-semibold text-slate-900">Kirim pesan tes</h3>
          <form onSubmit={submit} className="mt-4 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="to">Nomor tujuan</Label>
              <Input
                id="to"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                placeholder="62812xxxxxxxx atau +62812..."
                required
              />
              <p className="text-xs text-slate-500">
                Format Indonesia: <code>62812...</code> (tanpa +). Adapter normalisasi otomatis ke
                format provider.
              </p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="message">Pesan</Label>
              <Textarea
                id="message"
                rows={5}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                required
              />
              <p className="text-xs text-slate-500">{message.length} / 1500 karakter</p>
            </div>

            <div className="flex items-center justify-end gap-2">
              <Button
                type="submit"
                variant="clay"
                disabled={sending || !diag?.configured || to.length < 8 || message.length < 1}
              >
                <Send className="mr-1 h-4 w-4" />
                {sending ? "Mengirim…" : "Kirim"}
              </Button>
            </div>
          </form>

          {result && (
            <div
              className={cn(
                "mt-4 rounded-xl border p-3 text-sm",
                result.ok
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-red-200 bg-red-50 text-red-800"
              )}
            >
              {result.ok ? (
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0" />
                  <div>
                    <p className="font-medium">Terkirim via {result.provider}</p>
                    <p className="mt-1 text-xs">
                      Notification log id: <code className="font-mono">{result.logId}</code>
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-2">
                  <XCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
                  <div>
                    <p className="font-medium">{result.code}</p>
                    <p className="mt-1 text-xs">{result.message}</p>
                  </div>
                </div>
              )}
            </div>
          )}
        </Card>

        <Card variant="glass" className="border border-blue-200 bg-blue-50 p-4 text-xs text-blue-900">
          <p className="font-semibold">Catatan provider</p>
          <ul className="mt-2 list-disc space-y-1 pl-4">
            <li>
              <strong>OpenWA</strong> (default): gateway self-hosted (Baileys) di server yang sama.
              Tidak ada biaya per pesan & tanpa template approval. Pastikan session aktif (connected)
              di dashboard OpenWA — kalau disconnect, pesan gagal terkirim.
            </li>
            <li>
              <strong>Fonnte</strong>: free package, sering disconnect. Kalau pesan stuck di queue,
              cek device status di fonnte.com/devices.
            </li>
            <li>
              <strong>Twilio Sandbox</strong>: penerima harus join dulu (kirim{" "}
              <code>join &lt;code&gt;</code> ke sandbox number). Hanya untuk dev/testing — tidak
              cocok untuk production.
            </li>
            <li>
              <strong>Twilio Production</strong>: butuh WhatsApp sender approved + approved templates
              untuk pesan transaksional non-session.
            </li>
          </ul>
        </Card>
      </div>
    </>
  );
}

WhatsAppTestPage.getLayout = withDashboardLayout("Test WhatsApp");
