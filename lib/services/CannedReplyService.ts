import { SupportCannedReply } from "@/lib/db/models";

export type CannedReplyInput = { title: string; body: string };
export type CannedReplyDto = { id: string; title: string; body: string; createdAt: string };

export class CannedReplyService {
  static async list(): Promise<CannedReplyDto[]> {
    const rows = await SupportCannedReply.find({}).sort({ title: 1 }).lean();
    return rows.map((r) => ({
      id: String(r._id),
      title: r.title,
      body: r.body,
      createdAt: new Date(r.createdAt).toISOString(),
    }));
  }

  static async create(actorId: string, input: CannedReplyInput): Promise<CannedReplyDto> {
    const doc = await SupportCannedReply.create({
      title: input.title.trim(),
      body: input.body.trim(),
      createdBy: actorId,
    });
    return {
      id: String(doc._id),
      title: doc.title,
      body: doc.body,
      createdAt: new Date(doc.createdAt).toISOString(),
    };
  }

  static async remove(id: string): Promise<void> {
    await SupportCannedReply.deleteOne({ _id: id });
  }
}
