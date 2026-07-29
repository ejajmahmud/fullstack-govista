import { useState } from "react";
import { useRouter } from "next/router";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Ban, RotateCcw, KeyRound, Mail, X } from "lucide-react";
import type { UserStatus } from "@/lib/db/models";

type Props = {
  userId: string;
  fullName: string;
  status: UserStatus;
  isAdminTarget: boolean;
};

type Modal = null | "suspend" | "reinstate" | "reset" | "resend";

export function UserActionMenu({ userId, fullName, status, isAdminTarget }: Props) {
  const router = useRouter();
  const [modal, setModal] = useState<Modal>(null);
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const close = () => {
    setModal(null);
    setReason("");
    setError(null);
  };

  const post = async (path: string, body?: unknown): Promise<boolean> => {
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch(`/api/admin/users/${userId}/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
      const json = await res.json();
      if (!json.ok) {
        setError(json.error?.message ?? "Aksi gagal");
        return false;
      }
      return true;
    } finally {
      setSubmitting(false);
    }
  };

  const onSuspend = async () => {
    const ok = await post("suspend", { reason: reason.trim() || undefined });
    if (ok) {
      setSuccessMessage("Akun telah ditangguhkan. Email & WhatsApp sudah dikirim.");
      close();
      router.replace(router.asPath);
    }
  };
  const onReinstate = async () => {
    const ok = await post("reinstate");
    if (ok) {
      setSuccessMessage("Akun diaktifkan kembali. Email & WhatsApp sudah dikirim.");
      close();
      router.replace(router.asPath);
    }
  };
  const onReset = async () => {
    const ok = await post("reset-password");
    if (ok) {
      setSuccessMessage(
        `Password ${fullName} telah direset. Password sementara dikirim via email & WhatsApp.`
      );
      close();
    }
  };
  const onResend = async () => {
    const ok = await post("resend-activation");
    if (ok) {
      setSuccessMessage("Email aktivasi dikirim ulang.");
      close();
    }
  };

  const canSuspend = !isAdminTarget && status !== "suspended";
  const canReinstate = status === "suspended";
  const canReset = !isAdminTarget;
  const canResend = status === "pending_activation";

  return (
    <>
      <div className="clay-sm bg-white p-4">
        <h3 className="mb-3 text-sm font-semibold text-slate-900">Aksi admin</h3>
        <div className="flex flex-wrap gap-2">
          {canSuspend && (
            <Button variant="destructive" size="sm" onClick={() => setModal("suspend")}>
              <Ban className="mr-1 h-4 w-4" /> Tangguhkan
            </Button>
          )}
          {canReinstate && (
            <Button
              size="sm"
              className="bg-emerald-600 hover:bg-emerald-700"
              onClick={() => setModal("reinstate")}
            >
              <RotateCcw className="mr-1 h-4 w-4" /> Aktifkan kembali
            </Button>
          )}
          {canReset && (
            <Button variant="outline" size="sm" className="rounded-xl" onClick={() => setModal("reset")}>
              <KeyRound className="mr-1 h-4 w-4" /> Reset password
            </Button>
          )}
          {canResend && (
            <Button variant="outline" size="sm" className="rounded-xl" onClick={() => setModal("resend")}>
              <Mail className="mr-1 h-4 w-4" /> Kirim ulang aktivasi
            </Button>
          )}
          {!canSuspend && !canReinstate && !canReset && !canResend && (
            <p className="text-sm text-slate-500">
              Tidak ada aksi yang tersedia untuk akun ini.
            </p>
          )}
        </div>
        {successMessage && (
          <div className="mt-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
            {successMessage}
          </div>
        )}
      </div>

      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="clay w-full max-w-md bg-white">
            <div className="flex items-center justify-between border-b p-4">
              <h2 className="font-semibold text-slate-900">
                {modal === "suspend" && "Tangguhkan akun"}
                {modal === "reinstate" && "Aktifkan kembali"}
                {modal === "reset" && "Reset password"}
                {modal === "resend" && "Kirim ulang aktivasi"}
              </h2>
              <button onClick={close} className="text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-4 p-4">
              {modal === "suspend" && (
                <>
                  <p className="text-sm text-slate-600">
                    Akun <strong>{fullName}</strong> akan ditangguhkan. User tidak dapat login sampai diaktifkan kembali. Email & WhatsApp pemberitahuan akan dikirim.
                  </p>
                  <div className="space-y-1.5">
                    <Label htmlFor="reason">Alasan (opsional)</Label>
                    <Textarea
                      id="reason"
                      rows={3}
                      placeholder="Contoh: pelanggaran terms of service…"
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                    />
                  </div>
                </>
              )}
              {modal === "reinstate" && (
                <p className="text-sm text-slate-600">
                  Akun <strong>{fullName}</strong> akan diaktifkan kembali ke status <code>active</code>. User dapat login lagi setelah ini. Email & WhatsApp akan dikirim.
                </p>
              )}
              {modal === "reset" && (
                <p className="text-sm text-slate-600">
                  Password <strong>{fullName}</strong> akan direset ke password acak baru. Password tersebut akan dikirim ke email & WhatsApp user. Anda tidak akan dapat melihatnya.
                </p>
              )}
              {modal === "resend" && (
                <p className="text-sm text-slate-600">
                  Token aktivasi baru akan diterbitkan dan dikirim ke email <strong>{fullName}</strong>. Token lama tetap berlaku sampai expired/consumed.
                </p>
              )}
              {error && (
                <div className="rounded-2xl bg-destructive/10 p-3 text-sm text-destructive">
                  {error}
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2 border-t p-4">
              <Button variant="outline" className="rounded-xl" onClick={close} disabled={submitting}>
                Batal
              </Button>
              {modal === "suspend" && (
                <Button variant="destructive" onClick={onSuspend} disabled={submitting}>
                  {submitting ? "Memproses…" : "Tangguhkan"}
                </Button>
              )}
              {modal === "reinstate" && (
                <Button
                  className="bg-emerald-600 hover:bg-emerald-700"
                  onClick={onReinstate}
                  disabled={submitting}
                >
                  {submitting ? "Memproses…" : "Aktifkan kembali"}
                </Button>
              )}
              {modal === "reset" && (
                <Button variant="clay" onClick={onReset} disabled={submitting}>
                  {submitting ? "Memproses…" : "Reset"}
                </Button>
              )}
              {modal === "resend" && (
                <Button variant="clay" onClick={onResend} disabled={submitting}>
                  {submitting ? "Memproses…" : "Kirim ulang"}
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
