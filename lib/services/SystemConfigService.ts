import { SystemConfig } from "@/lib/db/models";

export class SystemConfigService {
  static async get<T = unknown>(key: string, fallback?: T): Promise<T | undefined> {
    const doc = await SystemConfig.findOne({ key }).lean();
    if (!doc) return fallback;
    return doc.value as T;
  }

  static async set(key: string, value: unknown, updatedBy?: string, description?: string) {
    return SystemConfig.findOneAndUpdate(
      { key },
      {
        $set: {
          value,
          ...(description !== undefined ? { description } : {}),
          ...(updatedBy ? { updatedBy } : {}),
        },
      },
      { upsert: true, new: true }
    );
  }
}
