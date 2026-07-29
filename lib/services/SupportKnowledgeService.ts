import { Types } from "mongoose";
import { Db } from "@/lib/db/client";
import { SupportKnowledge } from "@/lib/db/models";
import { Embeddings, EMBEDDING_MODEL } from "@/lib/ai/embeddings";
import { topK } from "@/lib/ai/vector";

export interface KnowledgeInput {
  id?: string;
  title: string;
  content: string;
  category?: string;
  isActive?: boolean;
}

export interface KnowledgeDto {
  id: string;
  title: string;
  content: string;
  category: string | null;
  isActive: boolean;
  embedded: boolean;
  embeddedAt: string | null;
  updatedAt: string;
}

export interface KnowledgeSearchHit {
  id: string;
  title: string;
  content: string;
  score: number;
}

interface KnowledgeRow {
  _id: unknown;
  title: string;
  content: string;
  category?: string | null;
  isActive: boolean;
  embedding: number[];
  embeddedAt?: Date | null;
  updatedAt: Date;
}

export class SupportKnowledgeService {
  static async upsert(actor: { id: string }, input: KnowledgeInput): Promise<KnowledgeDto> {
    await Db.connect();
    const embedding = await Embeddings.embed(input.content);
    const fields = {
      title: input.title,
      content: input.content,
      category: input.category ?? undefined,
      isActive: input.isActive ?? true,
      embedding,
      embeddingModel: EMBEDDING_MODEL,
      embeddedAt: new Date(),
    };
    let doc: KnowledgeRow | null;
    if (input.id) {
      doc = await SupportKnowledge.findByIdAndUpdate(
        input.id,
        { $set: fields },
        { new: true }
      ).lean<KnowledgeRow>();
      if (!doc) throw new Error("KNOWLEDGE_NOT_FOUND");
    } else {
      const created = await SupportKnowledge.create({
        ...fields,
        createdBy: new Types.ObjectId(actor.id),
      });
      doc = created.toObject() as unknown as KnowledgeRow;
    }
    return this.toDto(doc);
  }

  static async list(): Promise<KnowledgeDto[]> {
    await Db.connect();
    const docs = await SupportKnowledge.find({}).sort({ updatedAt: -1 }).lean<KnowledgeRow[]>();
    return docs.map((d) => this.toDto(d));
  }

  static async remove(id: string): Promise<void> {
    await Db.connect();
    await SupportKnowledge.findByIdAndDelete(id);
  }

  static async search(queryText: string, k: number): Promise<KnowledgeSearchHit[]> {
    await Db.connect();
    const rows = await SupportKnowledge.find({ isActive: true }).lean<KnowledgeRow[]>();
    const items = rows.filter((r) => Array.isArray(r.embedding) && r.embedding.length > 0);
    if (items.length === 0) return [];
    const query = await Embeddings.embed(queryText);
    return topK(query, items, k).map((hit) => {
      const row = hit.item as unknown as KnowledgeRow;
      return { id: String(row._id), title: row.title, content: row.content, score: hit.score };
    });
  }

  private static toDto(doc: KnowledgeRow): KnowledgeDto {
    return {
      id: String(doc._id),
      title: doc.title,
      content: doc.content,
      category: doc.category ?? null,
      isActive: doc.isActive,
      embedded: Array.isArray(doc.embedding) && doc.embedding.length > 0,
      embeddedAt: doc.embeddedAt ? new Date(doc.embeddedAt).toISOString() : null,
      updatedAt: new Date(doc.updatedAt).toISOString(),
    };
  }
}
