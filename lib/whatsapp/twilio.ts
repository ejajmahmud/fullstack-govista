import { env } from "@/lib/env";

/**
 * Twilio Programmable Messaging — WhatsApp channel.
 * Docs: https://www.twilio.com/docs/whatsapp/api
 *
 * Auth: Basic auth dengan {AccountSid}:{AuthToken}.
 * Endpoint: POST https://api.twilio.com/2010-04-01/Accounts/{SID}/Messages.json
 *
 * From + To wajib pakai prefix "whatsapp:" + nomor E.164 dengan tanda "+".
 * Mis. dari Fonnte format "628123..." → Twilio format "whatsapp:+628123...".
 */
export class Twilio {
  private static get endpoint(): string {
    return `https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Messages.json`;
  }

  static get isConfigured(): boolean {
    return (
      env.TWILIO_ACCOUNT_SID.length > 0 &&
      env.TWILIO_AUTH_TOKEN.length > 0 &&
      env.TWILIO_WHATSAPP_FROM.length > 0
    );
  }

  /**
   * Send a WhatsApp message via Twilio. Phone bisa pakai format:
   *   - "62812..." (Fonnte-style, tanpa +)
   *   - "+62812..." (E.164 dengan +)
   *   - "whatsapp:+62812..." (sudah jadi Twilio format)
   * Normalisasi internal → "whatsapp:+62812...".
   *
   * Tidak silent skip — caller harus check isConfigured dulu. Ini beda dari
   * Fonnte yang silent-skip; alasan: kalau provider Twilio sudah dipilih
   * tapi creds salah, kita mau tau (bukan diam-diam ga kirim).
   */
  static async send(phone: string, message: string): Promise<{ sid: string; status: string }> {
    if (!this.isConfigured) {
      throw new Error("TWILIO_NOT_CONFIGURED");
    }

    const to = this.normalizeWhatsAppNumber(phone);
    const from = this.normalizeWhatsAppNumber(env.TWILIO_WHATSAPP_FROM);

    const body = new URLSearchParams({ From: from, To: to, Body: message });
    const auth = Buffer.from(
      `${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`
    ).toString("base64");

    const res = await fetch(this.endpoint, {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body,
    });

    const text = await res.text();
    let json: { sid?: string; status?: string; code?: number; message?: string } = {};
    try {
      json = JSON.parse(text);
    } catch {
      // ignore parse error — pakai text raw di error msg di bawah
    }

    if (!res.ok) {
      const reason = json.message ?? text.slice(0, 200);
      const code = json.code ?? res.status;
      throw new Error(`TWILIO_HTTP_${res.status} (code=${code}): ${reason}`);
    }

    if (!json.sid) {
      throw new Error(`TWILIO_UNEXPECTED_RESPONSE: ${text.slice(0, 200)}`);
    }

    return { sid: json.sid, status: json.status ?? "queued" };
  }

  /**
   * Normalize ke "whatsapp:+<digits>" format yang dibutuhin Twilio.
   * Idempotent — kalau sudah punya prefix, dibiarin.
   */
  static normalizeWhatsAppNumber(input: string): string {
    const trimmed = input.trim();
    if (trimmed.startsWith("whatsapp:")) return trimmed;
    const digitsOnly = trimmed.replace(/[^\d+]/g, "");
    const withPlus = digitsOnly.startsWith("+") ? digitsOnly : `+${digitsOnly}`;
    return `whatsapp:${withPlus}`;
  }
}
