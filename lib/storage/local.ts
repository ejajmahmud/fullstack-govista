import { promises as fs } from "fs";
import { createReadStream, type ReadStream } from "fs";
import path from "path";
import { env } from "@/lib/env";

export class LocalStorage {
  private static root(): string {
    return path.resolve(process.cwd(), env.STORAGE_DIR);
  }

  static async save(key: string, data: Buffer): Promise<string> {
    const fullPath = this.resolveSafe(key);
    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, data);
    return key;
  }

  static async read(key: string): Promise<Buffer> {
    return fs.readFile(this.resolveSafe(key));
  }

  static stream(key: string): ReadStream {
    return createReadStream(this.resolveSafe(key));
  }

  static async exists(key: string): Promise<boolean> {
    try {
      await fs.access(this.resolveSafe(key));
      return true;
    } catch {
      return false;
    }
  }

  static async stat(key: string) {
    return fs.stat(this.resolveSafe(key));
  }

  static async delete(key: string): Promise<void> {
    try {
      await fs.unlink(this.resolveSafe(key));
    } catch {
      // ignore missing
    }
  }

  /**
   * Resolve key to absolute path under root, refusing path traversal.
   */
  private static resolveSafe(key: string): string {
    const root = this.root();
    const full = path.resolve(root, key);
    if (!full.startsWith(root + path.sep) && full !== root) {
      throw new Error(`Storage key escapes root: ${key}`);
    }
    return full;
  }
}
