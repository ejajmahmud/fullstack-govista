import { env } from "@/lib/env";

/**
 * OpenWA — self-hosted WhatsApp gateway (NestJS + Baileys).
 * Repo: github.com/rmyndharis/OpenWA. Deployed same-box as govista.
 *
 * Endpoint: POST {OPENWA_BASE_URL}/sessions/{session}/messages/send-text
 * Auth: header "X-API-Key: {master key}".
 * Body: { chatId: "628xxxx@c.us", text } — chatId individu = E164 tanpa "+" + "@c.us".
 *
 * Tidak silent-skip (sama seperti Twilio): kalau provider OpenWA dipilih
 * tapi creds belum lengkap, kita throw supaya ketahuan di NotificationService log.
 */
export class OpenWA {
  static get isConfigured(): boolean {
    return (
      env.OPENWA_BASE_URL.length > 0 &&
      env.OPENWA_API_KEY.length > 0 &&
      env.OPENWA_SESSION.length > 0
    );
  }

  private static get endpoint(): string {
    const base = env.OPENWA_BASE_URL.replace(/\/+$/, "");
    return `${base}/sessions/${encodeURIComponent(env.OPENWA_SESSION)}/messages/send-text`;
  }

  /**
   * Send a WhatsApp text message via OpenWA. Phone bisa format:
   *   - "62812..." / "0812..." / "+62812..." — semua dinormalisasi.
   * Hasil chatId akhir: "62812...@c.us".
   */
  static async send(phone: string, message: string): Promise<{ messageId?: string }> {
    if (!this.isConfigured) {
      throw new Error("OPENWA_NOT_CONFIGURED");
    }

    const chatId = this.toChatId(phone);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10_000);

    let res: Response;
    try {
      res = await fetch(this.endpoint, {
        method: "POST",
        headers: {
          "X-API-Key": env.OPENWA_API_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ chatId, text: message.slice(0, 4096) }),
        signal: controller.signal,
      });
    } catch (err) {
      if ((err as Error).name === "AbortError") {
        throw new Error("OPENWA_TIMEOUT");
      }
      throw new Error(`OPENWA_NETWORK: ${(err as Error).message}`);
    } finally {
      clearTimeout(timeout);
    }

    const text = await res.text();
    let json: { id?: string; messageId?: string; message?: string; error?: string } = {};
    try {
      json = JSON.parse(text);
    } catch {
      // non-JSON body — pakai text raw di error message di bawah
    }

    if (!res.ok) {
      const reason = json.message ?? json.error ?? text.slice(0, 200);
      throw new Error(`OPENWA_HTTP_${res.status}: ${reason}`);
    }

    return { messageId: json.messageId ?? json.id };
  }

  /**
   * Normalize ke "<E164 tanpa +>@c.us". Idempotent terhadap suffix @c.us.
   * Konversi awalan lokal "0" → "62".
   */
  static toChatId(input: string): string {
    const trimmed = input.trim();
    if (trimmed.includes("@")) return trimmed;
    let digits = trimmed.replace(/[^\d]/g, "");
    if (digits.startsWith("0")) digits = `62${digits.slice(1)}`;
    return `${digits}@c.us`;
  }
}
