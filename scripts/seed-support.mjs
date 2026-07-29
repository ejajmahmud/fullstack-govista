import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

const envPath = path.join(repoRoot, ".env.local");
if (!existsSync(envPath)) {
  console.error(`Missing ${envPath}. Aborting.`);
  process.exit(1);
}
const env = {};
for (const raw of readFileSync(envPath, "utf8").split("\n")) {
  const line = raw.trim();
  if (!line || line.startsWith("#")) continue;
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (!m) continue;
  let value = m[2];
  if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
    value = value.slice(1, -1);
  }
  env[m[1]] = value;
}

if (!env.MONGODB_URI || !env.MONGODB_DB) {
  console.error("MONGODB_URI / MONGODB_DB missing in .env.local");
  process.exit(1);
}

mongoose.set("strictQuery", true);
await mongoose.connect(env.MONGODB_URI, { dbName: env.MONGODB_DB });
const db = mongoose.connection.db;
console.log(`Connected to ${env.MONGODB_DB}`);

const sysColl = db.collection("system_config");

const CONFIGS = [
  { key: "support.bot.enabled", value: false, description: "Master kill-switch for the RAG bot; keep false until ollama is provisioned" },
  { key: "support.bot.min_score", value: 0.35, description: "Minimum top cosine score to invoke the LLM; below this the bot offers CS handoff" },
  { key: "support.bot.max_concurrency", value: 2, description: "Max concurrent LLM generations" },
  { key: "support.bot.timeout_ms", value: 30000, description: "Per-generation timeout in milliseconds" },
  { key: "support.sla_first_response_minutes", value: 120, description: "First-response SLA target in minutes" },
  { key: "support.sla_resolution_minutes", value: 1440, description: "Resolution SLA target in minutes" },
];

for (const cfg of CONFIGS) {
  const existing = await sysColl.findOne({ key: cfg.key });
  if (!existing) {
    await sysColl.insertOne({
      key: cfg.key,
      value: cfg.value,
      description: cfg.description,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    console.log("✓ Seeded system_config:", cfg.key);
  } else {
    console.log(`- system_config ${cfg.key} exists, skipped`);
  }
}

await mongoose.disconnect();
console.log("Done.");
