import { z } from "zod";

const EnvSchema = z.object({
  NEXTAUTH_URL: z.string().url(),
  NEXTAUTH_SECRET: z.string().min(32),

  MONGODB_URI: z.string().min(1),
  MONGODB_DB: z.string().min(1),

  // "smtp" (default) uses SMTP env vars below; "resend" uses Resend HTTP API.
  MAIL_PROVIDER: z.enum(["smtp", "resend"]).default("smtp"),
  SMTP_HOST: z.string().optional().default(""),
  SMTP_PORT: z.coerce.number().int().optional().default(465),
  SMTP_USER: z.string().optional().default(""),
  SMTP_PASS: z.string().optional().default(""),
  SMTP_FROM: z.string().min(1),
  RESEND_API_KEY: z.string().optional().default(""),

  // WhatsApp provider switch. Default "openwa" (self-hosted Baileys gateway).
  // "fonnte" / "twilio" tetap tersedia sebagai opsi.
  WA_PROVIDER: z.enum(["openwa", "fonnte", "twilio"]).default("openwa"),

  // OpenWA — self-hosted WhatsApp gateway (NestJS + Baileys).
  // Same-box default → localhost (skip nginx/SSL). Alternatif publik:
  // https://openwa.tanurtourv2.com/api
  OPENWA_BASE_URL: z.string().optional().default("http://127.0.0.1:2785/api"),
  OPENWA_API_KEY: z.string().optional().default(""),
  OPENWA_SESSION: z.string().optional().default(""),

  FONNTE_API_KEY: z.string().optional().default(""),
  FONNTE_DEVICE: z.string().optional().default(""),

  TWILIO_ACCOUNT_SID: z.string().optional().default(""),
  TWILIO_AUTH_TOKEN: z.string().optional().default(""),
  // Sender format: "whatsapp:+14155238886" (Twilio sandbox) atau registered
  // WhatsApp sender. Wajib di-isi kalau WA_PROVIDER=twilio.
  TWILIO_WHATSAPP_FROM: z
    .string()
    .optional()
    .default("whatsapp:+14155238886"),

  ACTIVATION_TOKEN_SECRET: z.string().min(32),
  ACTIVATION_TOKEN_TTL_HOURS: z.coerce.number().int().positive().default(24),

  STORAGE_DIR: z.string().default("./storage"),
  PUBLIC_FILE_BASE_URL: z.string().default("/api/files"),

  FLIP_MODE: z.enum(["simulator", "real"]).default("simulator"),
  FLIP_SIM_SECRET: z.string().optional().default(""),
  FLIP_BASE_URL: z.string().optional().default(""),
  FLIP_SECRET_KEY: z.string().optional().default(""),
  FLIP_VALIDATION_TOKEN: z.string().optional().default(""),

  PRIVY_MODE: z.enum(["simulator", "real"]).default("simulator"),
  PRIVY_BASE_URL: z.string().optional().default(""),
  PRIVY_API_KEY: z.string().optional().default(""),
  PRIVY_SIM_SECRET: z.string().optional().default(""),

  CRON_SECRET: z.string().optional().default(""),

  OLLAMA_BASE_URL: z.string().optional().default("http://127.0.0.1:11434"),
  OLLAMA_MODEL: z.string().optional().default("qwen2.5:3b-instruct"),

  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
});

class EnvLoader {
  private static _cached: z.infer<typeof EnvSchema> | null = null;

  static load(): z.infer<typeof EnvSchema> {
    if (this._cached) return this._cached;
    const parsed = EnvSchema.safeParse(process.env);
    if (!parsed.success) {
      console.error("Invalid environment variables:", parsed.error.flatten().fieldErrors);
      throw new Error("Environment validation failed. See server logs.");
    }
    this._cached = parsed.data;
    return this._cached;
  }
}

export const env = EnvLoader.load();
export type Env = typeof env;
