import { env } from "@/lib/env";

export class Fonnte {
  private static endpoint = "https://api.fonnte.com/send";

  static get isConfigured(): boolean {
    return env.FONNTE_API_KEY.length > 0;
  }

  /**
   * Send a WhatsApp message via Fonnte. Phone must be E.164 (62...).
   * Returns silently if FONNTE_API_KEY is empty (so callers don't need to guard).
   */
  static async send(phone: string, message: string): Promise<void> {
    if (!this.isConfigured) {
      return;
    }

    const body = new URLSearchParams({ target: phone, message });

    const res = await fetch(this.endpoint, {
      method: "POST",
      headers: {
        Authorization: env.FONNTE_API_KEY,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body,
    });

    const text = await res.text();
    if (!res.ok) {
      throw new Error(`FONNTE_HTTP_${res.status}: ${text.slice(0, 200)}`);
    }

    // Fonnte returns JSON-ish text; treat status:false as failure
    try {
      const json = JSON.parse(text) as { status?: boolean; reason?: string };
      if (json.status === false) {
        throw new Error(`FONNTE_REJECTED: ${json.reason ?? text.slice(0, 200)}`);
      }
    } catch (e) {
      if ((e as Error).message.startsWith("FONNTE_")) throw e;
      // Non-JSON success → accept
    }
  }
}
