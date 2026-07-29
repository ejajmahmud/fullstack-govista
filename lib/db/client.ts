import dns from "dns";
import mongoose, { type Mongoose } from "mongoose";
import { env } from "@/lib/env";

// MongoDB Atlas uses SRV+TXT DNS records via `mongodb+srv://`. On some networks
// the system resolver intermittently fails TXT lookups. Pin Node's resolver to
// public DNS so we don't depend on /etc/resolv.conf timing.
if (!global.__govistaMongoDnsSet__) {
  dns.setServers(["8.8.8.8", "1.1.1.1"]);
  global.__govistaMongoDnsSet__ = true;
}

interface CachedConnection {
  conn: Mongoose | null;
  promise: Promise<Mongoose> | null;
}

declare global {
  // eslint-disable-next-line no-var
  var __govistaMongoose__: CachedConnection | undefined;
  // eslint-disable-next-line no-var
  var __govistaMongoDnsSet__: boolean | undefined;
}

const cached: CachedConnection =
  global.__govistaMongoose__ ?? { conn: null, promise: null };

if (!global.__govistaMongoose__) {
  global.__govistaMongoose__ = cached;
}

export class Db {
  static async connect(): Promise<Mongoose> {
    if (cached.conn) return cached.conn;

    if (!cached.promise) {
      mongoose.set("strictQuery", true);
      cached.promise = mongoose.connect(env.MONGODB_URI, {
        dbName: env.MONGODB_DB,
        bufferCommands: false,
        serverSelectionTimeoutMS: 10_000,
      });
    }

    cached.conn = await cached.promise;
    return cached.conn;
  }

  static async disconnect(): Promise<void> {
    if (cached.conn) {
      await cached.conn.disconnect();
      cached.conn = null;
      cached.promise = null;
    }
  }

  static isConnected(): boolean {
    return mongoose.connection.readyState === 1;
  }
}
