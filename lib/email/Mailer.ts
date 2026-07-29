import nodemailer, { type Transporter } from "nodemailer";
import { Resend } from "resend";
import { env } from "@/lib/env";

type SendOpts = {
  to: string;
  subject: string;
  html: string;
  text?: string;
};

interface MailProvider {
  send(opts: SendOpts): Promise<void>;
  verify(timeoutMs?: number): Promise<boolean>;
}

class SmtpProvider implements MailProvider {
  private _transporter: Transporter | null = null;

  private transporter(): Transporter {
    if (!this._transporter) {
      this._transporter = nodemailer.createTransport({
        host: env.SMTP_HOST,
        port: env.SMTP_PORT,
        secure: env.SMTP_PORT === 465,
        auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
        connectionTimeout: 8_000,
        greetingTimeout: 8_000,
        socketTimeout: 15_000,
      });
    }
    return this._transporter;
  }

  async send(opts: SendOpts): Promise<void> {
    await this.transporter().sendMail({
      from: env.SMTP_FROM,
      to: opts.to,
      subject: opts.subject,
      html: opts.html,
      text: opts.text,
    });
  }

  async verify(timeoutMs = 5_000): Promise<boolean> {
    try {
      const verifyP = this.transporter().verify();
      const timeoutP = new Promise<boolean>((_, reject) =>
        setTimeout(() => reject(new Error("verify_timeout")), timeoutMs)
      );
      await Promise.race([verifyP, timeoutP]);
      return true;
    } catch {
      return false;
    }
  }
}

class ResendProvider implements MailProvider {
  private _client: Resend | null = null;

  private client(): Resend {
    if (!this._client) {
      if (!env.RESEND_API_KEY) throw new Error("RESEND_API_KEY not configured");
      this._client = new Resend(env.RESEND_API_KEY);
    }
    return this._client;
  }

  async send(opts: SendOpts): Promise<void> {
    const result = await this.client().emails.send({
      from: env.SMTP_FROM,
      to: [opts.to],
      subject: opts.subject,
      html: opts.html,
      text: opts.text,
    });
    if (result.error) {
      throw new Error(`Resend: ${result.error.name}: ${result.error.message}`);
    }
  }

  async verify(): Promise<boolean> {
    return env.RESEND_API_KEY.length > 0;
  }
}

export class Mailer {
  private static _provider: MailProvider | null = null;

  private static provider(): MailProvider {
    if (this._provider) return this._provider;
    this._provider = env.MAIL_PROVIDER === "resend" ? new ResendProvider() : new SmtpProvider();
    return this._provider;
  }

  static async send(opts: SendOpts): Promise<void> {
    return this.provider().send(opts);
  }

  static async verify(timeoutMs = 5_000): Promise<boolean> {
    return this.provider().verify(timeoutMs);
  }
}
