import { env } from "@/lib/env";
import { Fonnte } from "./fonnte";
import { Twilio } from "./twilio";
import { OpenWA } from "./openwa";

export type WhatsAppProvider = "openwa" | "fonnte" | "twilio";

export interface WhatsAppClient {
  readonly provider: WhatsAppProvider;
  readonly isConfigured: boolean;
  /**
   * Send a WhatsApp message. Phone E.164-ish — adapter handle format normalisasi.
   * Throws on transport/HTTP failure; caller harus tangkap kalau best-effort.
   */
  send(phone: string, message: string): Promise<void>;
}

class FonnteAdapter implements WhatsAppClient {
  readonly provider: WhatsAppProvider = "fonnte";
  get isConfigured() {
    return Fonnte.isConfigured;
  }
  async send(phone: string, message: string): Promise<void> {
    await Fonnte.send(phone, message);
  }
}

class TwilioAdapter implements WhatsAppClient {
  readonly provider: WhatsAppProvider = "twilio";
  get isConfigured() {
    return Twilio.isConfigured;
  }
  async send(phone: string, message: string): Promise<void> {
    await Twilio.send(phone, message);
  }
}

class OpenWAAdapter implements WhatsAppClient {
  readonly provider: WhatsAppProvider = "openwa";
  get isConfigured() {
    return OpenWA.isConfigured;
  }
  async send(phone: string, message: string): Promise<void> {
    await OpenWA.send(phone, message);
  }
}

/**
 * Factory untuk WhatsApp client berdasarkan env.WA_PROVIDER.
 * Singleton per process (provider tidak berubah setelah app start).
 */
export class WhatsApp {
  private static _instance: WhatsAppClient | null = null;

  static client(): WhatsAppClient {
    if (this._instance) return this._instance;
    switch (env.WA_PROVIDER) {
      case "twilio":
        this._instance = new TwilioAdapter();
        break;
      case "fonnte":
        this._instance = new FonnteAdapter();
        break;
      case "openwa":
      default:
        this._instance = new OpenWAAdapter();
        break;
    }
    return this._instance;
  }

  /** Reset (untuk test / hot-reload). */
  static reset(): void {
    this._instance = null;
  }
}
