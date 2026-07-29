import { SupportMessage } from "@/lib/db/models";
import { Db } from "@/lib/db/client";
import { SystemConfigService } from "@/lib/services/SystemConfigService";
import { SupportKnowledgeService } from "@/lib/services/SupportKnowledgeService";
import { getLlm, type LlmMessage } from "@/lib/ai/llm";

const SYSTEM_PROMPT =
  "Anda asisten dukungan govista. Jawab HANYA dari KONTEKS di bawah. Jika konteks tidak cukup untuk menjawab, katakan Anda belum yakin dan tawarkan menghubungkan ke Customer Service. Jawab ringkas, Bahasa Indonesia.";
const CS_AFFORDANCE = "\n\nButuh bantuan orang? Ketuk **Hubungi CS**.";

type Chunk = { id: string; title: string; content: string; score: number };

class Semaphore {
  private readonly max: number;
  private active = 0;
  private readonly waiters: Array<() => void> = [];

  constructor(max: number) {
    this.max = Math.max(1, Math.floor(max));
  }

  async acquire(): Promise<() => void> {
    if (this.active < this.max) {
      this.active++;
      return () => this.release();
    }
    await new Promise<void>((resolve) => this.waiters.push(resolve));
    this.active++;
    return () => this.release();
  }

  private release(): void {
    this.active--;
    const next = this.waiters.shift();
    if (next) next();
  }
}

let semaphore: Semaphore | null = null;

function getSemaphore(max: number): Semaphore {
  if (!semaphore) semaphore = new Semaphore(max);
  return semaphore;
}

export class SupportBotService {
  static async reply(ticketId: string, userText: string): Promise<void> {
    try {
      await Db.connect();

      const enabled = await SystemConfigService.get("support.bot.enabled");
      if (!enabled) return;

      const minScore = (await SystemConfigService.get<number>("support.bot.min_score")) ?? 0.35;

      let results: Chunk[] = [];
      try {
        results = await SupportKnowledgeService.search(userText, 4);
      } catch {
        results = [];
      }
      const top = results[0];
      const topScore = top?.score ?? 0;

      if (topScore < minScore) {
        await this.postBotMessage(ticketId, this.handoffText(top));
        return;
      }

      const maxConc = (await SystemConfigService.get<number>("support.bot.max_concurrency")) ?? 2;
      const timeoutMs = (await SystemConfigService.get<number>("support.bot.timeout_ms")) ?? 30000;

      const release = await getSemaphore(maxConc).acquire();
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      const msg = await SupportMessage.create({
        ticketId,
        senderRole: "bot",
        body: "",
        pending: true,
      });
      const msgId = String(msg._id);

      try {
        const context = results
          .map((r, i) => `[${i + 1}] ${r.title}\n${r.content}`)
          .join("\n\n");
        const history = await this.recentHistory(ticketId, msgId);
        const messages: LlmMessage[] = [
          { role: "system", content: `${SYSTEM_PROMPT}\n\nKONTEKS:\n${context}` },
          ...history,
          { role: "user", content: userText },
        ];

        let acc = "";
        let lastFlush = 0;
        for await (const delta of getLlm().generateStream(messages, { signal: controller.signal })) {
          acc += delta;
          const now = Date.now();
          if (now - lastFlush > 500) {
            lastFlush = now;
            await SupportMessage.updateOne({ _id: msgId }, { $set: { body: acc } });
          }
        }

        const finalBody = (acc.trim() || this.extractive(top)) + CS_AFFORDANCE;
        await SupportMessage.updateOne({ _id: msgId }, { $set: { body: finalBody, pending: false } });
      } catch {
        const fallback = this.extractive(top) + CS_AFFORDANCE;
        await SupportMessage.updateOne({ _id: msgId }, { $set: { body: fallback, pending: false } });
      } finally {
        clearTimeout(timer);
        release();
      }
    } catch {
      return;
    }
  }

  private static async postBotMessage(ticketId: string, body: string): Promise<void> {
    await SupportMessage.create({ ticketId, senderRole: "bot", body, pending: false });
  }

  private static handoffText(top?: Chunk): string {
    if (top) {
      return `Saya belum sepenuhnya yakin, tetapi ini mungkin membantu:\n\n${top.content}${CS_AFFORDANCE}`;
    }
    return `Maaf, saya belum yakin bisa menjawab pertanyaan ini.${CS_AFFORDANCE}`;
  }

  private static extractive(top?: Chunk): string {
    return top ? top.content : "Maaf, saya belum menemukan jawaban yang pas untuk pertanyaan ini.";
  }

  private static async recentHistory(ticketId: string, excludeId: string): Promise<LlmMessage[]> {
    const rows = await SupportMessage.find({
      ticketId,
      _id: { $ne: excludeId },
      pending: { $ne: true },
    })
      .sort({ createdAt: -1 })
      .limit(6)
      .lean();

    return rows
      .reverse()
      .map((r): LlmMessage => ({
        role: r.senderRole === "user" ? "user" : "assistant",
        content: String(r.body ?? ""),
      }));
  }
}
