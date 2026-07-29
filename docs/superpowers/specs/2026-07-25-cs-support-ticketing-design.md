# CS Support Ticketing + Live Chat + Local RAG Bot — Design

Date: 2026-07-25
Status: Approved pending user review
Branch: `feat/cs-support-ticketing` (off `feat/role-management-commissions`)
Scope: govista (Next.js 15 Pages Router, TypeScript strict, Mongoose, NextAuth JWT, VPS + pm2, glass/clay UI)

## 1. Overview

A unified customer-support system for govista: a client opens a ticket that is one threaded conversation. The conversation starts with a **local AI bot** (self-hosted, no external API token) that answers from govista's own knowledge base via RAG. When the client asks for a human — or the bot is not confident — the ticket escalates to a real **Customer Service** agent, carrying the full transcript. Near-real-time delivery uses **SSE**. Staff get a queue/kanban with assignment, status, SLA, canned replies; clients rate resolved tickets (CSAT).

The bot (RAG + local LLM) is an **enhancement layered on top of** a fully working ticketing+chat system — if the LLM is disabled or unavailable, everything else works and the client goes straight to the CS queue.

Depends on `feat/role-management-commissions`: the `customer_service` role and the reserved `tickets.handle` permission.

## 2. Locked decisions

| # | Decision |
|---|----------|
| 1 | One unified system: a ticket IS a conversation thread; "live" = near-real-time when both parties are active |
| 2 | Transport = **SSE** (server→client stream), sending via normal POST; auto-fallback to polling if SSE fails |
| 3 | v1 includes: core thread, file attachments, CSAT, kanban + SLA + canned replies |
| 4 | Pre-CS **bot** phase; explicit "Hubungi CS" (or bot offer) escalates to a real CS; bot transcript carried over |
| 5 | Bot = **self-hosted, no external AI API token**. RAG: local embeddings + local generative LLM |
| 6 | Embeddings run **in-process via `@xenova/transformers`** (ONNX, multilingual, understands Indonesian) |
| 7 | Generation = **local LLM via ollama** (`127.0.0.1:11434`), swappable behind an adapter |
| 8 | Bot is gated by a **kill-switch** (`support.bot.enabled`); with graceful timeout + extractive fallback so it never hangs govista or overloads the shared VPS |
| 9 | Vector store = Mongo (small KB, cosine similarity in JS), no separate vector DB |
| 10 | Clients may open tickets **regardless of account status** (help is most needed while stuck, e.g. pending KYC) |

Default ticket categories: `Akun & Login`, `Pembayaran`, `KYC & Verifikasi`, `Langganan & Produk`, `Lainnya`.

## 3. Data model (Mongoose, snake_case_singular collections)

### 3.1 `support_ticket`
- `ticketNo` (unique, e.g. `TKT-YYMMDD-XXXXXX`)
- `userId` (ref User — the client)
- `subject`, `category` (enum), `priority` (`low`|`normal`|`high`, default `normal`)
- `status`: `bot` → `open` → `pending` → `resolved` → `closed` (enum `SUPPORT_TICKET_STATUSES`)
- `assignedTo?` (ref User — CS/staff)
- `firstResponseAt?`, `resolvedAt?`, `closedAt?`, `lastMessageAt`
- `lastReadByClientAt?`, `lastReadByStaffAt?` (unread badges)
- `csat?`: `{ rating: 1..5, comment?: string, submittedAt: Date }`
- `botEnded?: boolean` (true once escalated — bot stops)
- timestamps
- Indexes: `{ userId: 1, lastMessageAt: -1 }`, `{ status: 1, lastMessageAt: -1 }`, `{ assignedTo: 1, status: 1 }`, unique `{ ticketNo: 1 }`

### 3.2 `support_message`
- `ticketId` (ref support_ticket, required)
- `senderRole`: `user` | `bot` | `staff`
- `senderId?` (ref User — absent for `bot`)
- `body` (string; may be empty if attachment-only)
- `attachments`: `[{ fileKey, mime, name, size }]`
- `pending?: boolean` (true while a bot reply is still streaming; cleared when complete)
- `createdAt`
- Indexes: `{ ticketId: 1, createdAt: 1 }`

### 3.3 `support_canned_reply`
- `title`, `body`, `createdBy` (ref User), timestamps. Index `{ title: 1 }`.

### 3.4 `support_knowledge`
- `title`, `content` (the answer/knowledge chunk), `category?`, `isActive` (default true)
- `embedding: number[]` (vector), `embeddingModel: string`, `embeddedAt: Date`
- `createdBy`, timestamps
- Index `{ isActive: 1 }`. (Cosine similarity computed in JS over active rows; KB is small.)

### 3.5 Enums (`lib/db/types.ts`)
`SUPPORT_TICKET_STATUSES`, `SUPPORT_TICKET_CATEGORIES`, `SUPPORT_MESSAGE_SENDER_ROLES`, `SUPPORT_TICKET_PRIORITIES`.

### 3.6 Notifications & audit
- `NOTIF_TYPES` += `support_ticket_created`, `support_reply`, `support_resolved`.
- `AUDIT_ACTIONS` += `support.assign`, `support.status_change`, `support.knowledge_edit` (staff actions).

## 4. Ticket lifecycle

```
create (client)  ──▶ bot ──(client: "Hubungi CS" | bot low-confidence offer accepted)──▶ open
                                                                                          │
                                          staff first reply → set firstResponseAt         │
                                          staff: open ⇄ pending (waiting on client)        │
                                          staff: → resolved (resolvedAt) ──▶ closed (closedAt)
                                          client on resolved → submit CSAT
```

- While `status === "bot"`: each client message triggers a bot reply (§7). No CS notification yet.
- Escalation sets `status="open"`, `botEnded=true`, notifies CS (`support_ticket_created`).
- If `support.bot.enabled=false`, `create` puts the ticket directly in `open` (skip bot).
- Reopen: a `resolved`/`closed` ticket where the client sends a new message → back to `open` (configurable; v1: allow reopen from `resolved`, `closed` stays closed and a new ticket is suggested).

## 5. Authorization

- **Staff** (CS + super_admin) via `tickets.handle`: list/kanban all tickets, open thread, reply, assign, change status, manage canned replies, manage knowledge base, view CSAT/SLA reports. (`AuthGuards.withPermission("tickets.handle")` for API, `PageGuards.requirePermission` for pages.)
- **Client** (`AuthGuards.withAuth` + ownership): create tickets; list/read/reply to **own** tickets; submit CSAT on own resolved tickets. No status requirement (may be pending_activation/KYC).
- **File access**: `/api/files/[...path]` gains a `support/*` bucket — readable by the ticket owner or staff (`tickets.handle`).
- Knowledge base + canned replies: `tickets.handle` (super_admin + CS) for read; **create/edit knowledge** restricted to super_admin? — v1: `tickets.handle` may manage both (CS curates FAQ). Documented; can tighten later.

## 6. Realtime transport (SSE)

### 6.1 Stream endpoint
`GET /api/support/tickets/[id]/stream` — authenticated (owner or staff). Response headers: `Content-Type: text/event-stream`, `Cache-Control: no-cache, no-transform`, `Connection: keep-alive`, `X-Accel-Buffering: no` (nginx won't buffer; no nginx edit required). Uses `res.write` + `res.flush?.()`.

Server loop (`lib/sse.ts` helper):
- Accept optional `?after=<messageId|iso>` cursor from the client (last message it already has).
- Every ~2s, query `support_message` for rows in this ticket newer than the cursor; emit each as `data: <json>\n\n`; advance cursor.
- Emit a heartbeat comment `: ping\n\n` every ~15s (keeps nginx `proxy_read_timeout` from dropping the idle connection).
- Stop on `req.on("close")` (client disconnect) and clear timers.
- Bounded lifetime: auto-close after ~10 min; client reconnects (EventSource auto-reconnects anyway).

This DB-poll-backed SSE is **robust across pm2 fork/cluster** (each connection reads Mongo independently) — no Redis/pub-sub needed.

### 6.2 Sending
`POST /api/support/tickets/[id]/messages` (multipart for attachments). Writes a `support_message`, updates `ticket.lastMessageAt`, sets `firstResponseAt` on the first staff reply, updates the sender's `lastReadBy…At`. Fires notifications to the other party (best-effort). If `status==="bot"` and sender is the client, triggers the bot pipeline (§7).

### 6.3 Client fallback
Client subscribes with `EventSource`. On `error`/unsupported, fall back to polling `GET .../messages?after=<cursor>` every ~4s. Same rendering path either way.

## 7. Bot / RAG (local, no external token)

### 7.1 Embeddings — `lib/ai/embeddings.ts`
- `@xenova/transformers` feature-extraction pipeline, model e.g. `Xenova/multilingual-e5-small` (or `Xenova/all-MiniLM-L6-v2`). Loaded lazily once per process, cached. `embed(text): Promise<number[]>` (mean-pooled, normalized).
- Model files download once to the transformers.js cache dir (offline afterwards). No network at query time beyond that first fetch. Configurable cache path; documented as a deploy prerequisite.

### 7.2 Vector store & retrieval — `lib/ai/knowledge.ts`
- `SupportKnowledgeService`: upsert entry → embed `content` → store vector + model tag. `search(queryEmbedding, k)` loads active rows, computes cosine similarity in JS, returns top-k with scores.
- Small KB → full scan is fine; if it ever grows, add a coarse pre-filter by category.

### 7.3 Generation — `lib/ai/llm.ts` (adapter)
- Interface `LlmClient { generateStream(messages, opts): AsyncIterable<string> }`. Default impl = **ollama** at `env.OLLAMA_BASE_URL` (default `http://127.0.0.1:11434`), model `env.OLLAMA_MODEL` (default `qwen2.5:3b-instruct` — small, quantized, decent Indonesian). Streams tokens.
- Prompt: system message = "Anda asisten dukungan govista. Jawab HANYA dari KONTEKS di bawah. Jika konteks tidak cukup untuk menjawab, katakan Anda belum yakin dan tawarkan menghubungkan ke Customer Service. Jawab ringkas, Bahasa Indonesia." + retrieved context chunks + recent conversation turns + latest user message.
- Grounded: the model is instructed not to invent; low-context → offer CS handoff.

### 7.4 Orchestration — `SupportBotService.reply(ticketId, userMessage)`
1. Embed the user message; retrieve top-k KB chunks.
2. If top score < `support.bot.min_score` (config) → **skip LLM**: post a bot message offering CS handoff (extractive: include the best chunk if any). 
3. Else call the LLM adapter (streaming) under a **concurrency semaphore** (`support.bot.max_concurrency`, default 2) and a **timeout** (`support.bot.timeout_ms`, default 30000).
4. Stream tokens: create a `support_message {senderRole:"bot", pending:true}` and append text as it streams (the SSE loop already relays message updates to the client). On completion, clear `pending`. Append a trailing "Butuh bantuan orang? Ketuk **Hubungi CS**." affordance.
5. On timeout / ollama error / semaphore-full → **fallback**: post the best KB chunk extractively, or a CS-handoff offer. Never throw to the client.

### 7.5 Kill-switch & resilience
- `support.bot.enabled` (SystemConfig, default `false` until ollama is provisioned): when false, `create` skips the bot and the ticket starts in `open`; the LLM is never called.
- All bot work is best-effort and time-boxed; the ticketing/SSE paths never depend on it.

### 7.6 Knowledge admin — `/admin/support/knowledge`
- CRUD knowledge entries (title, content, category, active). Save → re-embed. Seed script `scripts/seed-support-knowledge.mjs` loads a curated govista FAQ (accounts, payments/manual transfer, KYC, subscriptions, referral). Re-embed on model change via `scripts/reembed-support-knowledge.mjs`.

## 8. SLA, kanban, canned replies, CSAT

- **SLA**: config `support.sla_first_response_minutes` (default 120) + `support.sla_resolution_minutes` (default 1440). Compute per-ticket first-response due and overdue flags from `createdAt`/`firstResponseAt`; badge overdue in queue/kanban.
- **Kanban / queue** (`/admin/support`): board columns by status (Open / Pending / Resolved) with ticket cards (subject, client, category, age, SLA badge, unread dot); status changes via buttons/menu (no full drag-and-drop in v1 — more reliable). Plus a table view with filters (status/category/assignee/search) and assign action.
- **Canned replies** (`/admin/support/canned`): CRUD; insert into the staff reply box.
- **CSAT**: on `resolved`, the client thread shows a rating prompt (1–5 + optional comment) → stored on `ticket.csat`. Report: average CSAT, ticket counts by status/category, first-response SLA hit-rate.

## 9. Notifications
Reuse `NotificationService` (email + WA + in-app). Events: ticket escalated to CS (`support_ticket_created` → CS/assignee), new reply (`support_reply` → the other party), resolved (`support_resolved` → client). New `WhatsAppTemplates` + `EmailTemplates` entries. Bot messages do **not** trigger email/WA (in-thread only).

## 10. Surfaces & files

- **Client**: sidebar "Bantuan" → `/dashboard/support` (list + "Buat tiket") and `/dashboard/support/[id]` (live thread with bot/CS, attachment upload, "Hubungi CS", CSAT prompt).
- **Staff**: sidebar "Support" (CS_GROUPS + super_admin groups) → `/admin/support` (kanban/queue), `/admin/support/[id]` (thread + assign/status/canned), `/admin/support/canned`, `/admin/support/knowledge`, `/admin/support/reports`.
- **Services**: `SupportTicketService`, `SupportKnowledgeService`, `SupportBotService`, `CannedReplyService`. **Libs**: `lib/sse.ts`, `lib/ai/embeddings.ts`, `lib/ai/llm.ts`, `lib/ai/knowledge.ts`.
- **Sidebar**: add "Support" to `SUPPORT`-relevant role groups; add "Bantuan" to `USER_GROUPS`.

## 11. Config keys (seeded)
`support.bot.enabled`(false), `support.bot.min_score`(0.35), `support.bot.max_concurrency`(2), `support.bot.timeout_ms`(30000), `support.sla_first_response_minutes`(120), `support.sla_resolution_minutes`(1440). Env: `OLLAMA_BASE_URL`, `OLLAMA_MODEL`, optional `TRANSFORMERS_CACHE`.

## 12. Testing
- Unit (vitest): cosine similarity, top-k selection, ticketNo generator, SLA due/overdue calc, unread-badge logic, concurrency semaphore — pure logic, no DB/network. Embedding/LLM behind adapters so they're mockable; a tiny deterministic fake `LlmClient` for orchestration tests.
- Manual E2E (dev): create ticket → bot answers from seeded KB → "Hubungi CS" → CS reply streams live to the client tab → attachment → resolve → CSAT → reports. Kill-switch off → straight to CS. LLM-down → extractive fallback.

## 13. Deploy prerequisites (server; user-managed)
- `npm i @xenova/transformers` (bundled; model downloads once to cache).
- ollama installed + `ollama pull qwen2.5:3b-instruct`; verify server RAM headroom. Until then keep `support.bot.enabled=false` (ticketing fully works; retrieval-only bot optional).
- No nginx change required (SSE uses `X-Accel-Buffering: no` + heartbeats). A defensive `proxy_read_timeout 120s;` on the `/api/support/` location is optional.
- **No deploy performed by us** — stop at branch per standing rule.

## 14. Implementation phasing (bot is last & isolated)
1. Enums + models (ticket/message/canned) + `SupportTicketService` + authorization + base thread (POST/GET)
2. SSE (`lib/sse.ts`) + stream endpoint + client live thread + polling fallback
3. Attachments (`support/*` bucket)
4. Staff surfaces: queue/kanban + assign + status
5. Canned replies + SLA badges
6. CSAT + reports
7. Local embeddings (`@xenova/transformers`) + `support_knowledge` + retrieval + knowledge admin + seed
8. Local LLM (ollama adapter) + `SupportBotService` streaming + concurrency/timeout/fallback + kill-switch
9. Notifications + sidebar entries + build/test verification

Phases 1–6 deliver a complete human-only support system independent of the bot; 7–8 add the local RAG bot with graceful degradation.

## 15. Out of scope (later)
- Typing indicators / presence, full drag-and-drop kanban, WebSocket transport, multi-agent routing rules, RAG re-ranking, per-category SLA, self-service KB search for clients, external LLM providers.
