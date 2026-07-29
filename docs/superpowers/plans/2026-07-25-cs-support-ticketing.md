# CS Support Ticketing + Live Chat + Local RAG Bot Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a unified support system for govista — one ticket = one live conversation thread — starting with a self-hosted RAG bot that answers from govista's own knowledge, escalating to a real Customer Service agent on request, with SSE near-real-time delivery, attachments, kanban/SLA/canned replies, and CSAT.

**Architecture:** Ticketing + SSE live chat (phases 1-6) are fully independent of the bot. The bot (phases 7-8) layers on: local embeddings via `@xenova/transformers` + vector search in Mongo + a local LLM via ollama behind a swappable adapter, gated by a kill-switch with concurrency/timeout/extractive-fallback so it never hangs govista. SSE is DB-poll-backed (robust across pm2 fork/cluster, no Redis). Depends on the `feat/role-management-commissions` branch (roles + `tickets.handle` permission).

**Tech Stack:** Next.js 15 Pages Router, TypeScript strict, Mongoose 8, NextAuth JWT, Tailwind (glass/clay), vitest, `@xenova/transformers` (local embeddings), ollama (local LLM), Server-Sent Events.

## Global Constraints

- Branch: `feat/cs-support-ticketing` (off `feat/role-management-commissions`). **No deploy, no merge** — stop at branch; deploy is the user's manual call.
- **SERVER-ONLY AI:** ollama + the transformers.js embedding model run on the deploy SERVER only, never on the local dev machine. Local dev keeps `support.bot.enabled=false`; embeddings/LLM are never invoked in local verification; bot E2E is a server-side manual test. No task installs ollama, downloads models, or calls `embed()`/LLM locally.
- Code has **no comments**. UI copy is Bahasa Indonesia; identifiers, commits, and doc code are English.
- Client pages/components import enums/types from `@/lib/db/types`, never `@/lib/db/models`.
- Class-based services (static methods). Glass/clay UI (`Card variant="glass"`, `Badge variant`, `Skeleton` while loading, `clay-navy` tabs, `Dialog` from `@/components/ui/dialog`, `useConfirm` from `@/components/ui/confirm-dialog`, `react-hot-toast`). Responsive, `tabular-nums` for numbers, `overflow-x-auto` for tables, empty states.
- SSE responses set `Content-Type: text/event-stream`, `Cache-Control: no-cache, no-transform`, `Connection: keep-alive`, `X-Accel-Buffering: no`; heartbeat comment every ~15s; no nginx change required.
- Config keys (seeded, idempotent): `support.bot.enabled`(false), `support.bot.min_score`(0.35), `support.bot.max_concurrency`(2), `support.bot.timeout_ms`(30000), `support.sla_first_response_minutes`(120), `support.sla_resolution_minutes`(1440). Env: `OLLAMA_BASE_URL`(http://127.0.0.1:11434), `OLLAMA_MODEL`(qwen2.5:3b-instruct).
- Clients may open tickets regardless of account status. Ticket status machine: `bot → open → pending → resolved → closed`.
- Commit trailer on every commit: `Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>`.
- Cheap verification: `npx tsc --noEmit` (exit 0), `npm run test` for unit-tested tasks, `npm run build` where a task says so.
- CWD `/Users/rahmatjulizar/Documents/Wisnu/govista`.

---

### Task 1: Support enums + core models (SupportTicket, SupportMessage, SupportCannedReply)

**Files:**
- Modify: lib/db/types.ts
- Create: lib/db/models/SupportTicket.ts
- Create: lib/db/models/SupportMessage.ts
- Create: lib/db/models/SupportCannedReply.ts
- Modify: lib/db/models/UserNotification.ts
- Modify: lib/db/models/AuditLog.ts
- Modify: lib/db/models/index.ts

**Interfaces:**
- Consumes: mongoose Schema/Model/HydratedDocument; enum constants from @/lib/db/types.
- Produces: `SUPPORT_TICKET_STATUSES`/`SupportTicketStatus`, `SUPPORT_TICKET_CATEGORIES`/`SupportTicketCategory`, `SUPPORT_TICKET_PRIORITIES`/`SupportTicketPriority`, `SUPPORT_MESSAGE_SENDER_ROLES`/`SupportMessageSenderRole`; models `SupportTicket` (coll `support_ticket`), `SupportMessage` (coll `support_message`), `SupportCannedReply` (coll `support_canned_reply`); extended `NOTIF_TYPES`, `AUDIT_ACTIONS`; re-exports from `@/lib/db/models`.

- [ ] **Step 1: Append the four support enum groups to lib/db/types.ts** (after the last export, line 109)
```ts
export const SUPPORT_TICKET_STATUSES = [
  "bot",
  "open",
  "pending",
  "resolved",
  "closed",
] as const;
export type SupportTicketStatus = (typeof SUPPORT_TICKET_STATUSES)[number];

export const SUPPORT_TICKET_CATEGORIES = [
  "akun_login",
  "pembayaran",
  "kyc",
  "langganan_produk",
  "lainnya",
] as const;
export type SupportTicketCategory = (typeof SUPPORT_TICKET_CATEGORIES)[number];

export const SUPPORT_TICKET_PRIORITIES = ["low", "normal", "high"] as const;
export type SupportTicketPriority = (typeof SUPPORT_TICKET_PRIORITIES)[number];

export const SUPPORT_MESSAGE_SENDER_ROLES = ["user", "bot", "staff"] as const;
export type SupportMessageSenderRole = (typeof SUPPORT_MESSAGE_SENDER_ROLES)[number];
```

- [ ] **Step 2: Create lib/db/models/SupportTicket.ts**
```ts
import mongoose, { Schema, type Model, type HydratedDocument } from "mongoose";
import {
  SUPPORT_TICKET_STATUSES,
  SUPPORT_TICKET_CATEGORIES,
  SUPPORT_TICKET_PRIORITIES,
  type SupportTicketStatus,
  type SupportTicketCategory,
  type SupportTicketPriority,
} from "@/lib/db/types";

export interface ISupportTicketCsat {
  rating: number;
  comment?: string;
  submittedAt: Date;
}

export interface ISupportTicket {
  ticketNo: string;
  userId: mongoose.Types.ObjectId;
  subject: string;
  category: SupportTicketCategory;
  priority: SupportTicketPriority;
  status: SupportTicketStatus;
  assignedTo?: mongoose.Types.ObjectId;
  firstResponseAt?: Date;
  resolvedAt?: Date;
  closedAt?: Date;
  lastMessageAt: Date;
  lastReadByClientAt?: Date;
  lastReadByStaffAt?: Date;
  csat?: ISupportTicketCsat;
  botEnded: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export type SupportTicketDoc = HydratedDocument<ISupportTicket>;

const CsatSchema = new Schema<ISupportTicketCsat>(
  {
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String },
    submittedAt: { type: Date, required: true },
  },
  { _id: false }
);

const SupportTicketSchema = new Schema<ISupportTicket>(
  {
    ticketNo: { type: String, required: true, unique: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    subject: { type: String, required: true },
    category: { type: String, enum: SUPPORT_TICKET_CATEGORIES, required: true },
    priority: { type: String, enum: SUPPORT_TICKET_PRIORITIES, default: "normal" },
    status: { type: String, enum: SUPPORT_TICKET_STATUSES, default: "bot", required: true },
    assignedTo: { type: Schema.Types.ObjectId, ref: "User" },
    firstResponseAt: { type: Date },
    resolvedAt: { type: Date },
    closedAt: { type: Date },
    lastMessageAt: { type: Date, required: true },
    lastReadByClientAt: { type: Date },
    lastReadByStaffAt: { type: Date },
    csat: { type: CsatSchema },
    botEnded: { type: Boolean, default: false },
  },
  { timestamps: true, collection: "support_ticket" }
);

SupportTicketSchema.index({ userId: 1, lastMessageAt: -1 });
SupportTicketSchema.index({ status: 1, lastMessageAt: -1 });
SupportTicketSchema.index({ assignedTo: 1, status: 1 });
SupportTicketSchema.index({ ticketNo: 1 }, { unique: true });

export const SupportTicket: Model<ISupportTicket> =
  (mongoose.models.SupportTicket as Model<ISupportTicket>) ??
  mongoose.model<ISupportTicket>("SupportTicket", SupportTicketSchema);
```

- [ ] **Step 3: Create lib/db/models/SupportMessage.ts**
```ts
import mongoose, { Schema, type Model, type HydratedDocument } from "mongoose";
import {
  SUPPORT_MESSAGE_SENDER_ROLES,
  type SupportMessageSenderRole,
} from "@/lib/db/types";

export interface ISupportMessageAttachment {
  fileKey: string;
  mime: string;
  name: string;
  size: number;
}

export interface ISupportMessage {
  ticketId: mongoose.Types.ObjectId;
  senderRole: SupportMessageSenderRole;
  senderId?: mongoose.Types.ObjectId;
  body: string;
  attachments: ISupportMessageAttachment[];
  pending: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export type SupportMessageDoc = HydratedDocument<ISupportMessage>;

const AttachmentSchema = new Schema<ISupportMessageAttachment>(
  {
    fileKey: { type: String, required: true },
    mime: { type: String, required: true },
    name: { type: String, required: true },
    size: { type: Number, required: true },
  },
  { _id: false }
);

const SupportMessageSchema = new Schema<ISupportMessage>(
  {
    ticketId: { type: Schema.Types.ObjectId, ref: "SupportTicket", required: true },
    senderRole: { type: String, enum: SUPPORT_MESSAGE_SENDER_ROLES, required: true },
    senderId: { type: Schema.Types.ObjectId, ref: "User" },
    body: { type: String, default: "" },
    attachments: { type: [AttachmentSchema], default: [] },
    pending: { type: Boolean, default: false },
  },
  { timestamps: true, collection: "support_message" }
);

SupportMessageSchema.index({ ticketId: 1, createdAt: 1 });

export const SupportMessage: Model<ISupportMessage> =
  (mongoose.models.SupportMessage as Model<ISupportMessage>) ??
  mongoose.model<ISupportMessage>("SupportMessage", SupportMessageSchema);
```

- [ ] **Step 4: Create lib/db/models/SupportCannedReply.ts**
```ts
import mongoose, { Schema, type Model, type HydratedDocument } from "mongoose";

export interface ISupportCannedReply {
  title: string;
  body: string;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export type SupportCannedReplyDoc = HydratedDocument<ISupportCannedReply>;

const SupportCannedReplySchema = new Schema<ISupportCannedReply>(
  {
    title: { type: String, required: true },
    body: { type: String, required: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true, collection: "support_canned_reply" }
);

export const SupportCannedReply: Model<ISupportCannedReply> =
  (mongoose.models.SupportCannedReply as Model<ISupportCannedReply>) ??
  mongoose.model<ISupportCannedReply>("SupportCannedReply", SupportCannedReplySchema);
```

- [ ] **Step 5: Extend NOTIF_TYPES in lib/db/models/UserNotification.ts** — replace the `"info",` closing entry of the array
```ts
  "package_content_published",
  "support_ticket_created",
  "support_reply",
  "support_resolved",
  "info",
] as const;
```

- [ ] **Step 6: Extend AUDIT_ACTIONS in lib/db/models/AuditLog.ts** — replace the `"commission.cancel",` closing entry of the array
```ts
  "commission.cancel",
  "support.assign",
  "support.status_change",
  "support.knowledge_edit",
] as const;
```

- [ ] **Step 7: Append support model re-exports to lib/db/models/index.ts** (after line 147)
```ts
export {
  SupportTicket,
  SUPPORT_TICKET_STATUSES,
  SUPPORT_TICKET_CATEGORIES,
  SUPPORT_TICKET_PRIORITIES,
} from "./SupportTicket";
export type {
  ISupportTicket,
  ISupportTicketCsat,
  SupportTicketDoc,
} from "./SupportTicket";
export type {
  SupportTicketStatus,
  SupportTicketCategory,
  SupportTicketPriority,
} from "@/lib/db/types";

export { SupportMessage, SUPPORT_MESSAGE_SENDER_ROLES } from "./SupportMessage";
export type {
  ISupportMessage,
  ISupportMessageAttachment,
  SupportMessageDoc,
} from "./SupportMessage";
export type { SupportMessageSenderRole } from "@/lib/db/types";

export { SupportCannedReply } from "./SupportCannedReply";
export type { ISupportCannedReply, SupportCannedReplyDoc } from "./SupportCannedReply";
```

- [ ] **Step 8: Verify types compile** — run `npx tsc --noEmit`. Expected: exit code 0 (no output).

- [ ] **Step 9: Commit**
```bash
git add lib/db/types.ts lib/db/models/SupportTicket.ts lib/db/models/SupportMessage.ts lib/db/models/SupportCannedReply.ts lib/db/models/UserNotification.ts lib/db/models/AuditLog.ts lib/db/models/index.ts
git commit -m "Add support enums and SupportTicket/SupportMessage/SupportCannedReply models" -m "Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 2: SupportTicketService

**Files:**
- Create: lib/services/SupportTicketService.ts
- Test: tests/support-ticket.test.ts

**Interfaces:**
- Consumes: `SupportTicket`, `SupportMessage`, `User`, `AuditLog` from @/lib/db/models; `SupportTicketCategory`/`SupportTicketStatus` types; `Db.connect`; `NotificationService.sendInApp`; `SystemConfigService.get`; `PermissionMatrix.can`; guarded dynamic import of `./SupportBotService` (Task 16, optional).
- Produces: `SupportTicketService` (static class) with `ticketNo`, `create`, `listForClient`, `listForStaff`, `getThreadForViewer`, `postMessage`, `messagesSince`, `escalateToCs`, `assign`, `changeStatus`, `submitCsat`, `computeSla`, `canViewTicket`; exported types `TicketDto`, `MessageDto`.

- [ ] **Step 1: Create lib/services/SupportTicketService.ts**
```ts
import crypto from "crypto";
import {
  SupportTicket,
  SupportMessage,
  User,
  AuditLog,
  type SupportTicketDoc,
  type SupportMessageDoc,
} from "@/lib/db/models";
import type {
  SupportTicketCategory,
  SupportTicketStatus,
} from "@/lib/db/types";
import type { UserRole } from "@/lib/db/types";
import { Db } from "@/lib/db/client";
import { NotificationService } from "./NotificationService";
import { SystemConfigService } from "./SystemConfigService";
import { PermissionMatrix } from "@/lib/auth/permissions";

const TICKET_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

export type MessageDto = {
  id: string;
  senderRole: string;
  senderId: string | null;
  body: string;
  attachments: { fileKey: string; mime: string; name: string; size: number }[];
  pending: boolean;
  createdAt: string;
};

export type TicketDto = {
  id: string;
  ticketNo: string;
  subject: string;
  category: string;
  status: string;
  priority: string;
  assignedTo: string | null;
  assignedToName: string | null;
  clientName: string;
  botEnded: boolean;
  csat: { rating: number; comment: string | null } | null;
  createdAt: string;
  lastMessageAt: string;
};

type Viewer = { id: string; role: UserRole };
type Actor = { id: string; email: string };

export class SupportTicketService {
  static ticketNo(): string {
    const d = new Date();
    const ymd =
      String(d.getUTCFullYear()).slice(2) +
      String(d.getUTCMonth() + 1).padStart(2, "0") +
      String(d.getUTCDate()).padStart(2, "0");
    const bytes = crypto.randomBytes(6);
    let suffix = "";
    for (let i = 0; i < 6; i++) suffix += TICKET_ALPHABET[bytes[i] % TICKET_ALPHABET.length];
    return `TKT-${ymd}-${suffix}`;
  }

  static canViewTicket(
    ticket: { userId: unknown },
    viewer: Viewer
  ): boolean {
    return (
      String(ticket.userId) === viewer.id ||
      PermissionMatrix.can(viewer.role, "tickets.handle")
    );
  }

  static computeSla(
    ticket: { createdAt: Date; firstResponseAt?: Date; resolvedAt?: Date },
    cfg: { firstMin: number; resolMin: number },
    now: Date
  ): { firstResponseOverdue: boolean; resolutionOverdue: boolean } {
    const created = ticket.createdAt.getTime();
    const nowMs = now.getTime();
    const firstResponseOverdue =
      !ticket.firstResponseAt && nowMs - created > cfg.firstMin * 60_000;
    const resolutionOverdue =
      !ticket.resolvedAt && nowMs - created > cfg.resolMin * 60_000;
    return { firstResponseOverdue, resolutionOverdue };
  }

  private static messageDto(m: SupportMessageDoc | ISupportMessageLean): MessageDto {
    return {
      id: String(m._id),
      senderRole: m.senderRole,
      senderId: m.senderId ? String(m.senderId) : null,
      body: m.body,
      attachments: (m.attachments ?? []).map((a) => ({
        fileKey: a.fileKey,
        mime: a.mime,
        name: a.name,
        size: a.size,
      })),
      pending: !!m.pending,
      createdAt: m.createdAt.toISOString(),
    };
  }

  private static ticketDto(
    t: ISupportTicketLean,
    clientName: string,
    assignedToName: string | null
  ): TicketDto {
    return {
      id: String(t._id),
      ticketNo: t.ticketNo,
      subject: t.subject,
      category: t.category,
      status: t.status,
      priority: t.priority,
      assignedTo: t.assignedTo ? String(t.assignedTo) : null,
      assignedToName,
      clientName,
      botEnded: !!t.botEnded,
      csat: t.csat
        ? { rating: t.csat.rating, comment: t.csat.comment ?? null }
        : null,
      createdAt: t.createdAt.toISOString(),
      lastMessageAt: t.lastMessageAt.toISOString(),
    };
  }

  private static async notifyStaff(
    type: "support_ticket_created",
    title: string,
    body: string,
    link: string
  ): Promise<void> {
    const staff = await User.find({
      role: { $in: ["customer_service", "super_admin"] },
    })
      .select("_id")
      .lean();
    await Promise.allSettled(
      staff.map((s) =>
        NotificationService.sendInApp({ userId: s._id, type, title, body, link })
      )
    );
  }

  static async create(
    userId: string,
    input: { subject: string; category: SupportTicketCategory; body: string }
  ): Promise<{ ticketId: string; ticketNo: string; status: SupportTicketStatus }> {
    await Db.connect();
    const botEnabled = !!(await SystemConfigService.get("support.bot.enabled"));
    const status: SupportTicketStatus = botEnabled ? "bot" : "open";
    const now = new Date();
    const ticket = await SupportTicket.create({
      ticketNo: this.ticketNo(),
      userId,
      subject: input.subject,
      category: input.category,
      status,
      lastMessageAt: now,
    });
    await SupportMessage.create({
      ticketId: ticket._id,
      senderRole: "user",
      senderId: userId,
      body: input.body,
    });
    if (status === "open") {
      await this.notifyStaff(
        "support_ticket_created",
        "Tiket baru",
        `${ticket.ticketNo}: ${input.subject}`,
        `/admin/support/${String(ticket._id)}`
      ).catch(() => {});
    }
    return { ticketId: String(ticket._id), ticketNo: ticket.ticketNo, status };
  }

  static async listForClient(userId: string): Promise<TicketDto[]> {
    await Db.connect();
    const tickets = await SupportTicket.find({ userId })
      .sort({ lastMessageAt: -1 })
      .limit(100)
      .lean<ISupportTicketLean[]>();
    const user = await User.findById(userId).select("fullName").lean();
    const clientName = user?.fullName ?? "";
    return tickets.map((t) => this.ticketDto(t, clientName, null));
  }

  static async listForStaff(filter: {
    status?: string;
    category?: string;
    assignedTo?: string;
    q?: string;
  }): Promise<TicketDto[]> {
    await Db.connect();
    const query: Record<string, unknown> = {};
    if (filter.status) query.status = filter.status;
    if (filter.category) query.category = filter.category;
    if (filter.assignedTo) query.assignedTo = filter.assignedTo;
    if (filter.q) query.$or = [
      { ticketNo: { $regex: filter.q, $options: "i" } },
      { subject: { $regex: filter.q, $options: "i" } },
    ];
    const tickets = await SupportTicket.find(query)
      .sort({ lastMessageAt: -1 })
      .limit(200)
      .populate<{ userId: { fullName?: string } }>("userId", "fullName")
      .populate<{ assignedTo: { fullName?: string } }>("assignedTo", "fullName")
      .lean();
    return tickets.map((t) => {
      const client = (t.userId as unknown as { fullName?: string }) ?? {};
      const assignee = t.assignedTo as unknown as { _id: unknown; fullName?: string } | null;
      const dto = this.ticketDto(
        { ...t, userId: (t.userId as unknown as { _id: unknown })._id, assignedTo: assignee?._id } as ISupportTicketLean,
        client.fullName ?? "",
        assignee?.fullName ?? null
      );
      return dto;
    });
  }

  static async getThreadForViewer(
    ticketId: string,
    viewer: Viewer
  ): Promise<{ ticket: TicketDto; messages: MessageDto[] } | null> {
    await Db.connect();
    const ticket = await SupportTicket.findById(ticketId);
    if (!ticket) return null;
    if (!this.canViewTicket(ticket, viewer)) return null;
    const now = new Date();
    if (viewer.role === "user") ticket.lastReadByClientAt = now;
    else ticket.lastReadByStaffAt = now;
    await ticket.save();
    const client = await User.findById(ticket.userId).select("fullName").lean();
    let assignedToName: string | null = null;
    if (ticket.assignedTo) {
      const a = await User.findById(ticket.assignedTo).select("fullName").lean();
      assignedToName = a?.fullName ?? null;
    }
    const messages = await SupportMessage.find({ ticketId: ticket._id })
      .sort({ createdAt: 1 })
      .lean<ISupportMessageLean[]>();
    return {
      ticket: this.ticketDto(
        ticket.toObject() as unknown as ISupportTicketLean,
        client?.fullName ?? "",
        assignedToName
      ),
      messages: messages.map((m) => this.messageDto(m)),
    };
  }

  static async postMessage(
    ticketId: string,
    sender: { id: string; role: "user" | "staff" },
    input: { body: string; attachments?: { fileKey: string; mime: string; name: string; size: number }[] }
  ): Promise<MessageDto> {
    await Db.connect();
    const ticket = await SupportTicket.findById(ticketId);
    if (!ticket) throw new Error("TICKET_NOT_FOUND");
    const viewerRole: UserRole = sender.role === "user" ? "user" : "customer_service";
    if (
      String(ticket.userId) !== sender.id &&
      !PermissionMatrix.can(viewerRole, "tickets.handle")
    ) {
      throw new Error("FORBIDDEN");
    }
    const now = new Date();
    const msg = await SupportMessage.create({
      ticketId: ticket._id,
      senderRole: sender.role,
      senderId: sender.id,
      body: input.body,
      attachments: input.attachments ?? [],
    });
    ticket.lastMessageAt = now;
    if (sender.role === "staff") {
      if (!ticket.firstResponseAt) ticket.firstResponseAt = now;
      ticket.lastReadByStaffAt = now;
    } else {
      ticket.lastReadByClientAt = now;
    }
    const wasBot = ticket.status;
    await ticket.save();

    if (sender.role === "staff") {
      await NotificationService.sendInApp({
        userId: ticket.userId,
        type: "support_reply",
        title: "Balasan tiket",
        body: `${ticket.ticketNo}: ada balasan baru dari tim support.`,
        link: `/dashboard/support/${String(ticket._id)}`,
      }).catch(() => {});
    } else {
      if (ticket.assignedTo) {
        await NotificationService.sendInApp({
          userId: ticket.assignedTo,
          type: "support_reply",
          title: "Balasan tiket",
          body: `${ticket.ticketNo}: pelanggan mengirim pesan baru.`,
          link: `/admin/support/${String(ticket._id)}`,
        }).catch(() => {});
      }
    }

    if (wasBot === "bot" && sender.role === "user") {
      const botEnabled = !!(await SystemConfigService.get("support.bot.enabled"));
      if (botEnabled) {
        try {
          const mod = await import("./SupportBotService");
          void mod.SupportBotService.reply(String(ticket._id), input.body).catch(() => {});
        } catch {
          // SupportBotService not yet available (Task 16); no-op.
        }
      }
    }

    return this.messageDto(msg);
  }

  static async messagesSince(
    ticketId: string,
    afterIso?: string
  ): Promise<MessageDto[]> {
    await Db.connect();
    const query: Record<string, unknown> = { ticketId };
    if (afterIso) {
      const after = new Date(afterIso);
      if (!Number.isNaN(after.getTime())) query.createdAt = { $gt: after };
    }
    const messages = await SupportMessage.find(query)
      .sort({ createdAt: 1 })
      .lean<ISupportMessageLean[]>();
    return messages.map((m) => this.messageDto(m));
  }

  static async escalateToCs(ticketId: string, userId: string): Promise<void> {
    await Db.connect();
    const ticket = await SupportTicket.findById(ticketId);
    if (!ticket) throw new Error("TICKET_NOT_FOUND");
    if (String(ticket.userId) !== userId) throw new Error("FORBIDDEN");
    if (ticket.status !== "bot") return;
    ticket.status = "open";
    ticket.botEnded = true;
    await ticket.save();
    await this.notifyStaff(
      "support_ticket_created",
      "Eskalasi ke CS",
      `${ticket.ticketNo}: pelanggan meminta bantuan CS.`,
      `/admin/support/${String(ticket._id)}`
    ).catch(() => {});
  }

  static async assign(actor: Actor, ticketId: string, staffId: string): Promise<void> {
    await Db.connect();
    const ticket = await SupportTicket.findById(ticketId);
    if (!ticket) throw new Error("TICKET_NOT_FOUND");
    ticket.assignedTo = staffId as unknown as SupportTicketDoc["assignedTo"];
    await ticket.save();
    await AuditLog.create({
      actorId: actor.id,
      actorEmail: actor.email,
      action: "support.assign",
      metadata: { ticketId: String(ticket._id), staffId },
    });
  }

  static async changeStatus(
    actor: Actor,
    ticketId: string,
    status: "open" | "pending" | "resolved" | "closed"
  ): Promise<void> {
    await Db.connect();
    const ticket = await SupportTicket.findById(ticketId);
    if (!ticket) throw new Error("TICKET_NOT_FOUND");
    const now = new Date();
    ticket.status = status;
    if (status === "resolved") ticket.resolvedAt = now;
    if (status === "closed") ticket.closedAt = now;
    await ticket.save();
    await AuditLog.create({
      actorId: actor.id,
      actorEmail: actor.email,
      action: "support.status_change",
      metadata: { ticketId: String(ticket._id), status },
    });
    if (status === "resolved") {
      await NotificationService.sendInApp({
        userId: ticket.userId,
        type: "support_resolved",
        title: "Tiket selesai",
        body: `${ticket.ticketNo}: tiket ditandai selesai. Beri penilaian Anda.`,
        link: `/dashboard/support/${String(ticket._id)}`,
      }).catch(() => {});
    }
  }

  static async submitCsat(
    ticketId: string,
    userId: string,
    rating: number,
    comment?: string
  ): Promise<void> {
    await Db.connect();
    const ticket = await SupportTicket.findById(ticketId);
    if (!ticket) throw new Error("TICKET_NOT_FOUND");
    if (String(ticket.userId) !== userId) throw new Error("FORBIDDEN");
    if (ticket.status !== "resolved" && ticket.status !== "closed") {
      throw new Error("NOT_RESOLVED");
    }
    ticket.csat = { rating, comment, submittedAt: new Date() };
    await ticket.save();
  }
}

type ISupportTicketLean = {
  _id: unknown;
  ticketNo: string;
  subject: string;
  category: string;
  status: string;
  priority: string;
  assignedTo?: unknown;
  botEnded?: boolean;
  csat?: { rating: number; comment?: string };
  createdAt: Date;
  lastMessageAt: Date;
  userId: unknown;
};

type ISupportMessageLean = {
  _id: unknown;
  senderRole: string;
  senderId?: unknown;
  body: string;
  attachments?: { fileKey: string; mime: string; name: string; size: number }[];
  pending?: boolean;
  createdAt: Date;
};
```

- [ ] **Step 2: Create tests/support-ticket.test.ts** (pure logic only)
```ts
import { describe, expect, it } from "vitest";
import { SupportTicketService } from "../lib/services/SupportTicketService";

describe("SupportTicketService.ticketNo", () => {
  it("matches TKT-YYMMDD-XXXXXX with the safe alphabet", () => {
    const no = SupportTicketService.ticketNo();
    expect(no).toMatch(/^TKT-\d{6}-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/);
  });

  it("never contains look-alike characters 0 O 1 I", () => {
    for (let i = 0; i < 50; i++) {
      const suffix = SupportTicketService.ticketNo().split("-")[2];
      expect(suffix).not.toMatch(/[01OI]/);
    }
  });
});

describe("SupportTicketService.computeSla", () => {
  const now = new Date("2026-07-25T12:00:00.000Z");

  it("flags first response overdue when no response and past the window", () => {
    const created = new Date("2026-07-25T09:00:00.000Z");
    const sla = SupportTicketService.computeSla(
      { createdAt: created },
      { firstMin: 120, resolMin: 1440 },
      now
    );
    expect(sla.firstResponseOverdue).toBe(true);
    expect(sla.resolutionOverdue).toBe(false);
  });

  it("does not flag first response overdue when a response exists", () => {
    const created = new Date("2026-07-25T09:00:00.000Z");
    const sla = SupportTicketService.computeSla(
      { createdAt: created, firstResponseAt: new Date("2026-07-25T09:30:00.000Z") },
      { firstMin: 120, resolMin: 1440 },
      now
    );
    expect(sla.firstResponseOverdue).toBe(false);
  });

  it("does not flag within the window", () => {
    const created = new Date("2026-07-25T11:30:00.000Z");
    const sla = SupportTicketService.computeSla(
      { createdAt: created },
      { firstMin: 120, resolMin: 1440 },
      now
    );
    expect(sla.firstResponseOverdue).toBe(false);
    expect(sla.resolutionOverdue).toBe(false);
  });

  it("flags resolution overdue when unresolved past the resolution window", () => {
    const created = new Date("2026-07-23T09:00:00.000Z");
    const sla = SupportTicketService.computeSla(
      { createdAt: created },
      { firstMin: 120, resolMin: 1440 },
      now
    );
    expect(sla.resolutionOverdue).toBe(true);
  });
});
```

- [ ] **Step 3: Verify types compile** — run `npx tsc --noEmit`. Expected: exit code 0 (no output).

- [ ] **Step 4: Run unit tests** — run `npm run test -- tests/support-ticket.test.ts`. Expected: all tests in the file pass (7 passed).

- [ ] **Step 5: Commit**
```bash
git add lib/services/SupportTicketService.ts tests/support-ticket.test.ts
git commit -m "Add SupportTicketService with ticket lifecycle, SLA, and DTO mappers" -m "Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 3: Client base thread API (JSON, no SSE)

**Files:**
- Create: pages/api/support/tickets/index.ts
- Create: pages/api/support/tickets/[id]/index.ts
- Create: pages/api/support/tickets/[id]/messages.ts
- Test: (none)

**Interfaces:**
- Consumes: `withMethod`; `AuthGuards.withAuth`; `ApiResponse`; `Db.connect`; `SupportTicketService` (`create`, `listForClient`, `getThreadForViewer`, `postMessage`, `messagesSince`, `canViewTicket`); `SupportTicket` model; `SUPPORT_TICKET_CATEGORIES` from @/lib/db/types; zod.
- Produces: REST endpoints `POST /api/support/tickets`, `GET /api/support/tickets`, `GET /api/support/tickets/[id]`, `POST /api/support/tickets/[id]/messages`, `GET /api/support/tickets/[id]/messages?after=`.

- [ ] **Step 1: Create pages/api/support/tickets/index.ts** (create + list own)
```ts
import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { SupportTicketService } from "@/lib/services/SupportTicketService";
import { SUPPORT_TICKET_CATEGORIES } from "@/lib/db/types";

const CreateBody = z.object({
  subject: z.string().min(3).max(160),
  category: z.enum(SUPPORT_TICKET_CATEGORIES),
  body: z.string().min(1).max(4000),
});

export default withMethod(
  ["GET", "POST"],
  AuthGuards.withAuth(async (req, res, session) => {
    if (session.user.role !== "user") {
      return ApiResponse.forbidden(res, "Hanya user reguler yang dapat membuka tiket");
    }
    await Db.connect();

    if (req.method === "GET") {
      const items = await SupportTicketService.listForClient(session.user.id);
      return ApiResponse.ok(res, { items });
    }

    const parsed = CreateBody.safeParse(req.body);
    if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

    const result = await SupportTicketService.create(session.user.id, {
      subject: parsed.data.subject,
      category: parsed.data.category,
      body: parsed.data.body,
    });
    return ApiResponse.ok(res, result, 201);
  })
);
```

- [ ] **Step 2: Create pages/api/support/tickets/[id]/index.ts** (thread, owner-or-staff)
```ts
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { SupportTicketService } from "@/lib/services/SupportTicketService";

export default withMethod(
  "GET",
  AuthGuards.withAuth(async (req, res, session) => {
    const id = req.query.id;
    if (typeof id !== "string") {
      return ApiResponse.error(res, "INVALID_PARAM", "id required", 400);
    }
    await Db.connect();
    const thread = await SupportTicketService.getThreadForViewer(id, {
      id: session.user.id,
      role: session.user.role,
    });
    if (!thread) return ApiResponse.notFound(res);
    return ApiResponse.ok(res, thread);
  })
);
```

- [ ] **Step 3: Create pages/api/support/tickets/[id]/messages.ts** (reply JSON + poll)
```ts
import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { SupportTicketService } from "@/lib/services/SupportTicketService";
import { SupportTicket } from "@/lib/db/models";

const ReplyBody = z.object({
  body: z.string().min(1).max(4000),
});

export default withMethod(
  ["GET", "POST"],
  AuthGuards.withAuth(async (req, res, session) => {
    const id = req.query.id;
    if (typeof id !== "string") {
      return ApiResponse.error(res, "INVALID_PARAM", "id required", 400);
    }
    await Db.connect();

    const ticket = await SupportTicket.findById(id).select("userId").lean();
    if (!ticket) return ApiResponse.notFound(res);
    const viewer = { id: session.user.id, role: session.user.role };
    if (!SupportTicketService.canViewTicket(ticket, viewer)) {
      return ApiResponse.notFound(res);
    }

    if (req.method === "GET") {
      const after = typeof req.query.after === "string" ? req.query.after : undefined;
      const items = await SupportTicketService.messagesSince(id, after);
      return ApiResponse.ok(res, { items });
    }

    const parsed = ReplyBody.safeParse(req.body);
    if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

    const senderRole = session.user.role === "user" ? "user" : "staff";
    const message = await SupportTicketService.postMessage(
      id,
      { id: session.user.id, role: senderRole },
      { body: parsed.data.body }
    );
    return ApiResponse.ok(res, { message }, 201);
  })
);
```

- [ ] **Step 4: Verify types compile** — run `npx tsc --noEmit`. Expected: exit code 0 (no output).

- [ ] **Step 5: Commit**
```bash
git add pages/api/support/tickets/index.ts "pages/api/support/tickets/[id]/index.ts" "pages/api/support/tickets/[id]/messages.ts"
git commit -m "Add client support ticket JSON API: create, list, thread, reply, poll" -m "Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 4: SSE helper (`lib/sse.ts`) + ticket stream endpoint

**Files:**
- Create: `/Users/rahmatjulizar/Documents/Wisnu/govista/lib/sse.ts`
- Create: `/Users/rahmatjulizar/Documents/Wisnu/govista/pages/api/support/tickets/[id]/stream.ts`
- Test: `/Users/rahmatjulizar/Documents/Wisnu/govista/tests/sse.test.ts`

**Interfaces:**
- Consumes: `NextApiRequest`/`NextApiResponse` (next); `Db.connect()` (`@/lib/db/client`); `withMethod` (`@/lib/api/withMethod`); `AuthGuards.withAuth` (`@/lib/auth/guards`); `ApiResponse.notFound` (`@/lib/api/response`); `SupportTicketService.getThreadForViewer` + `SupportTicketService.messagesSince` (`@/lib/services/SupportTicketService`, Task 2). `MessageDto.createdAt` is an ISO string.
- Produces: `initSse(req,res):{ send(event:object):void; comment(text:string):void; onClose(cb:()=>void):void }`; a `text/event-stream` endpoint emitting `{"type":"message","message":MessageDto}` frames + `:ping` heartbeats.

- [ ] **Step 1: create `lib/sse.ts`**
```ts
import type { NextApiRequest, NextApiResponse } from "next";

export type SseChannel = {
  send: (event: object) => void;
  comment: (text: string) => void;
  onClose: (cb: () => void) => void;
};

export function initSse(req: NextApiRequest, res: NextApiResponse): SseChannel {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });

  const flush = () => {
    const f = (res as unknown as { flush?: () => void }).flush;
    if (typeof f === "function") f.call(res);
  };

  const send = (event: object) => {
    res.write(`data: ${JSON.stringify(event)}\n\n`);
    flush();
  };

  const comment = (text: string) => {
    res.write(`:${text}\n\n`);
    flush();
  };

  const onClose = (cb: () => void) => {
    req.on("close", cb);
  };

  return { send, comment, onClose };
}
```

- [ ] **Step 2: create the stream endpoint `pages/api/support/tickets/[id]/stream.ts`**
```ts
import { Db } from "@/lib/db/client";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { ApiResponse } from "@/lib/api/response";
import { initSse } from "@/lib/sse";
import { SupportTicketService } from "@/lib/services/SupportTicketService";

export const config = { api: { responseLimit: false } };

export default withMethod(
  "GET",
  AuthGuards.withAuth(async (req, res, session) => {
    const id = String(req.query.id ?? "");
    if (!id) {
      return ApiResponse.notFound(res);
    }

    await Db.connect();

    const viewer = { id: session.user.id, role: session.user.role };
    const thread = await SupportTicketService.getThreadForViewer(id, viewer);
    if (!thread) {
      return ApiResponse.notFound(res);
    }

    const sse = initSse(req, res);

    let cursor =
      thread.messages.length > 0
        ? thread.messages[thread.messages.length - 1].createdAt
        : new Date(0).toISOString();
    let closed = false;

    const poll = setInterval(async () => {
      if (closed) return;
      try {
        const rows = await SupportTicketService.messagesSince(id, cursor);
        for (const message of rows) {
          sse.send({ type: "message", message });
          cursor = message.createdAt;
        }
      } catch {
        return;
      }
    }, 2000);

    const beat = setInterval(() => {
      if (!closed) sse.comment("ping");
    }, 15000);

    return await new Promise<void>((resolve) => {
      const stop = () => {
        if (closed) return;
        closed = true;
        clearInterval(poll);
        clearInterval(beat);
        clearTimeout(hard);
        res.end();
        resolve();
      };
      const hard = setTimeout(stop, 600000);
      sse.onClose(stop);
    });
  })
);
```

- [ ] **Step 3: create `tests/sse.test.ts`**
```ts
import { describe, it, expect } from "vitest";
import { initSse } from "@/lib/sse";

function fakeReqRes() {
  const writes: string[] = [];
  const closers: Array<() => void> = [];
  const req = {
    on: (ev: string, cb: () => void) => {
      if (ev === "close") closers.push(cb);
    },
  };
  const res = {
    writeHead: () => res,
    write: (s: string) => {
      writes.push(s);
      return true;
    },
    flush: () => {},
    end: () => {},
  };
  return { req, res, writes, closers };
}

describe("initSse", () => {
  it("send writes an SSE data frame with JSON + double newline", () => {
    const { req, res, writes } = fakeReqRes();
    const sse = initSse(req as never, res as never);
    sse.send({ a: 1 });
    expect(writes[writes.length - 1]).toBe('data: {"a":1}\n\n');
  });

  it("comment writes a colon-prefixed frame", () => {
    const { req, res, writes } = fakeReqRes();
    const sse = initSse(req as never, res as never);
    sse.comment("ping");
    expect(writes[writes.length - 1]).toBe(":ping\n\n");
  });

  it("onClose registers a close handler that fires on req close", () => {
    const { req, res, closers } = fakeReqRes();
    const sse = initSse(req as never, res as never);
    let hit = false;
    sse.onClose(() => {
      hit = true;
    });
    closers.forEach((c) => c());
    expect(hit).toBe(true);
  });
});
```

- [ ] **Step 4: typecheck** — run `npx tsc --noEmit`. Expected: exit code 0 (no errors under `lib/sse.ts`, `pages/api/support/tickets/[id]/stream.ts`, `tests/sse.test.ts`).
- [ ] **Step 5: unit test** — run `npm run test -- sse`. Expected: `tests/sse.test.ts` passes with 3 passing tests.
- [ ] **Step 6: commit**
```
git add lib/sse.ts pages/api/support/tickets/\[id\]/stream.ts tests/sse.test.ts && git commit -m "Add SSE helper and ticket message stream endpoint" -m "Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

### Task 5: Client support list + create ticket dialog (`pages/dashboard/support/index.tsx`)

**Files:**
- Create: `/Users/rahmatjulizar/Documents/Wisnu/govista/pages/dashboard/support/index.tsx`

**Interfaces:**
- Consumes: `AuthGuards.getSession` (`@/lib/auth/guards`); `PermissionMatrix.landingRoute` (`@/lib/auth/permissions`); `withDashboardLayout` (`@/lib/withDashboardLayout`); `SUPPORT_TICKET_CATEGORIES`, `SUPPORT_TICKET_STATUSES`, types `SupportTicketCategory`, `SupportTicketStatus` (`@/lib/db/types`, Task 1); `Card`, `Badge`, `Skeleton`, `Button`, `Input`, `Textarea`, `Dialog` set (`@/components/ui/*`); `react-hot-toast`; `next/router`. `GET /api/support/tickets` → `{ ok, data:{ tickets: TicketDto[] } }`; `POST /api/support/tickets` body `{subject,category,body}` → `{ ok, data:{ ticketId, ticketNo, status } }`.
- Produces: the `/dashboard/support` page (client-only role `user`).

- [ ] **Step 1: create `pages/dashboard/support/index.tsx`**
```tsx
import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import type { GetServerSideProps } from "next";
import { AuthGuards } from "@/lib/auth/guards";
import { PermissionMatrix } from "@/lib/auth/permissions";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Card } from "@/components/ui/card";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { LifeBuoy, Plus, MessageSquare } from "lucide-react";
import { cn } from "@/lib/utils";
import { SUPPORT_TICKET_CATEGORIES } from "@/lib/db/types";
import type { SupportTicketCategory, SupportTicketStatus } from "@/lib/db/types";
import toast from "react-hot-toast";

type Ticket = {
  id: string;
  ticketNo: string;
  subject: string;
  category: SupportTicketCategory;
  status: SupportTicketStatus;
  priority: string;
  lastMessageAt: string;
  createdAt: string;
};

type Props = { email: string; name: string };

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const session = await AuthGuards.getSession(ctx.req, ctx.res);
  if (!session?.user) {
    return { redirect: { destination: "/auth/signin", permanent: false } };
  }
  if (session.user.role !== "user") {
    return { redirect: { destination: PermissionMatrix.landingRoute(session.user.role), permanent: false } };
  }
  return { props: { email: session.user.email, name: session.user.name ?? "" } };
};

const CATEGORY_LABELS: Record<SupportTicketCategory, string> = {
  akun_login: "Akun & Login",
  pembayaran: "Pembayaran",
  kyc: "KYC & Verifikasi",
  langganan_produk: "Langganan & Produk",
  lainnya: "Lainnya",
};

const STATUS_BADGE: Record<SupportTicketStatus, { label: string; variant: BadgeProps["variant"] }> = {
  bot: { label: "Asisten", variant: "info" },
  open: { label: "Terbuka", variant: "warning" },
  pending: { label: "Menunggu Anda", variant: "violet" },
  resolved: { label: "Selesai", variant: "success" },
  closed: { label: "Ditutup", variant: "neutral" },
};

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function SupportListPage() {
  const router = useRouter();
  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const [open, setOpen] = useState(false);
  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState<SupportTicketCategory>("lainnya");
  const [body, setBody] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const load = async () => {
    setTickets(null);
    const r = await fetch("/api/support/tickets");
    const j = await r.json();
    setTickets(j.ok ? j.data.tickets : []);
  };

  useEffect(() => {
    void load();
  }, []);

  const submit = async () => {
    if (!subject.trim() || !body.trim()) {
      toast.error("Subjek dan pesan wajib diisi");
      return;
    }
    setSubmitting(true);
    try {
      const r = await fetch("/api/support/tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subject: subject.trim(), category, body: body.trim() }),
      });
      const j = await r.json();
      if (!j.ok) {
        toast.error(j.error?.message ?? "Gagal membuat tiket");
        return;
      }
      setOpen(false);
      setSubject("");
      setBody("");
      setCategory("lainnya");
      void router.push(`/dashboard/support/${j.data.ticketId}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-accent2-600">Bantuan</p>
          <h2 className="mt-1 text-display-sm text-navy-900">Tiket dukungan</h2>
          <p className="mt-2 text-sm text-slate-500">
            Ajukan pertanyaan atau kendala. Asisten menjawab lebih dulu, lalu bisa dialihkan ke Customer Service.
          </p>
        </div>
        <Button variant="clay" onClick={() => setOpen(true)}>
          <Plus className="mr-1.5 h-4 w-4" />
          Buat tiket
        </Button>
      </div>

      {tickets === null ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full" />
          ))}
        </div>
      ) : tickets.length === 0 ? (
        <Card variant="muted" className="p-12 text-center">
          <LifeBuoy className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 text-sm text-slate-500">Belum ada tiket. Buat tiket untuk memulai.</p>
          <Button variant="clay" className="mt-4" onClick={() => setOpen(true)}>
            <Plus className="mr-1.5 h-4 w-4" />
            Buat tiket
          </Button>
        </Card>
      ) : (
        <div className="space-y-3">
          {tickets.map((t) => {
            const badge = STATUS_BADGE[t.status];
            return (
              <Link key={t.id} href={`/dashboard/support/${t.id}`} className="block">
                <Card variant="glass" interactive className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-navy-900">{t.subject}</p>
                      <p className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono tabular-nums">{t.ticketNo}</span>
                        <span className="text-slate-300">·</span>
                        <span>{CATEGORY_LABELS[t.category]}</span>
                      </p>
                    </div>
                    <Badge variant={badge.variant} className="shrink-0">
                      {badge.label}
                    </Badge>
                  </div>
                  <div className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-400">
                    <MessageSquare className="h-3 w-3" />
                    <span>Pesan terakhir {formatDateTime(t.lastMessageAt)}</span>
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Buat tiket baru</DialogTitle>
            <DialogDescription>
              Jelaskan kendala Anda sejelas mungkin agar cepat kami bantu.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-600">Subjek</label>
              <Input
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Contoh: Tidak bisa masuk ke akun"
                maxLength={140}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-600">Kategori</label>
              <div className="flex flex-wrap gap-2">
                {SUPPORT_TICKET_CATEGORIES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCategory(c)}
                    className={cn(
                      "rounded-full px-3 py-1.5 text-xs font-medium ring-1 ring-inset transition-colors",
                      category === c
                        ? "bg-navy-900 text-white ring-navy-900"
                        : "bg-white text-slate-600 ring-zinc-200 hover:bg-zinc-50"
                    )}
                  >
                    {CATEGORY_LABELS[c]}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-600">Pesan</label>
              <Textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Tuliskan detail kendala Anda…"
                className="min-h-[120px]"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={submitting}>
              Batal
            </Button>
            <Button variant="clay" onClick={submit} disabled={submitting}>
              {submitting ? "Mengirim…" : "Kirim tiket"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

SupportListPage.getLayout = withDashboardLayout("Bantuan");
```

- [ ] **Step 2: typecheck** — run `npx tsc --noEmit`. Expected: exit code 0 (no new errors in `pages/dashboard/support/index.tsx`).
- [ ] **Step 3: commit**
```
git add pages/dashboard/support/index.tsx && git commit -m "Add client support ticket list and create-ticket dialog" -m "Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

### Task 6: Client live ticket thread (`pages/dashboard/support/[id].tsx`)

**Files:**
- Create: `/Users/rahmatjulizar/Documents/Wisnu/govista/pages/dashboard/support/[id].tsx`

**Interfaces:**
- Consumes: `AuthGuards.getSession` (`@/lib/auth/guards`); `PermissionMatrix.landingRoute` (`@/lib/auth/permissions`); `withDashboardLayout` (`@/lib/withDashboardLayout`); `Card`, `Badge`, `Skeleton`, `Button`, `Textarea` (`@/components/ui/*`); `react-hot-toast`; browser `EventSource`. Types `SupportTicketStatus`, `SupportMessageSenderRole` (`@/lib/db/types`, Task 1). `GET /api/support/tickets/[id]` → `{ ok, data:{ ticket: TicketDto, messages: MessageDto[] } }`; `POST /api/support/tickets/[id]/messages` body `{body}` → `{ ok, data:{ message: MessageDto } }`; `GET /api/support/tickets/[id]/messages?after=<iso>` → `{ ok, data:{ messages: MessageDto[] } }`; `GET /api/support/tickets/[id]/stream` SSE frames `{type:"message",message:MessageDto}`; `POST /api/support/tickets/[id]/escalate` → `{ ok }`; `POST /api/support/tickets/[id]/csat` body `{rating,comment}` → `{ ok }`.
- Produces: the `/dashboard/support/[id]` live thread page (client-only role `user`).

- [ ] **Step 1: create `pages/dashboard/support/[id].tsx`**
```tsx
import { useCallback, useEffect, useRef, useState } from "react";
import type { GetServerSideProps } from "next";
import Link from "next/link";
import { AuthGuards } from "@/lib/auth/guards";
import { PermissionMatrix } from "@/lib/auth/permissions";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Card } from "@/components/ui/card";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ArrowLeft, Bot, Headset, Send, Star, Paperclip } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SupportTicketStatus, SupportMessageSenderRole } from "@/lib/db/types";
import toast from "react-hot-toast";

type Attachment = { fileKey: string; mime: string; name: string; size: number };
type Message = {
  id: string;
  senderRole: SupportMessageSenderRole;
  senderId: string | null;
  body: string;
  attachments: Attachment[];
  pending: boolean;
  createdAt: string;
};
type Ticket = {
  id: string;
  ticketNo: string;
  subject: string;
  category: string;
  status: SupportTicketStatus;
  priority: string;
  botEnded: boolean;
  csat: { rating: number; comment: string | null } | null;
  createdAt: string;
  lastMessageAt: string;
};

type Props = { email: string; name: string; id: string };

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const session = await AuthGuards.getSession(ctx.req, ctx.res);
  if (!session?.user) {
    return { redirect: { destination: "/auth/signin", permanent: false } };
  }
  if (session.user.role !== "user") {
    return { redirect: { destination: PermissionMatrix.landingRoute(session.user.role), permanent: false } };
  }
  const id = String(ctx.params?.id ?? "");
  return { props: { email: session.user.email, name: session.user.name ?? "", id } };
};

const STATUS_BADGE: Record<SupportTicketStatus, { label: string; variant: BadgeProps["variant"] }> = {
  bot: { label: "Asisten", variant: "info" },
  open: { label: "Terbuka", variant: "warning" },
  pending: { label: "Menunggu Anda", variant: "violet" },
  resolved: { label: "Selesai", variant: "success" },
  closed: { label: "Ditutup", variant: "neutral" },
};

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
}

export default function SupportThreadPage({ id }: Props) {
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [escalating, setEscalating] = useState(false);
  const [rating, setRating] = useState(0);
  const [csatComment, setCsatComment] = useState("");
  const [csatSending, setCsatSending] = useState(false);

  const cursorRef = useRef<string>(new Date(0).toISOString());
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const esRef = useRef<EventSource | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const upsert = useCallback((incoming: Message[]) => {
    if (incoming.length === 0) return;
    setMessages((prev) => {
      const map = new Map((prev ?? []).map((m) => [m.id, m]));
      for (const m of incoming) {
        map.set(m.id, m);
        if (m.createdAt > cursorRef.current) cursorRef.current = m.createdAt;
      }
      return Array.from(map.values()).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    });
  }, []);

  const loadThread = useCallback(async () => {
    const r = await fetch(`/api/support/tickets/${id}`);
    const j = await r.json();
    if (!j.ok) {
      setMessages([]);
      return;
    }
    setTicket(j.data.ticket);
    const rows: Message[] = j.data.messages;
    cursorRef.current =
      rows.length > 0 ? rows[rows.length - 1].createdAt : new Date(0).toISOString();
    setMessages(rows);
  }, [id]);

  const refreshMeta = useCallback(async () => {
    const r = await fetch(`/api/support/tickets/${id}`);
    const j = await r.json();
    if (j.ok) {
      setTicket(j.data.ticket);
      upsert(j.data.messages);
    }
  }, [id, upsert]);

  const startPolling = useCallback(() => {
    if (pollRef.current) return;
    pollRef.current = setInterval(async () => {
      const r = await fetch(`/api/support/tickets/${id}/messages?after=${encodeURIComponent(cursorRef.current)}`);
      const j = await r.json();
      if (j.ok) upsert(j.data.messages);
    }, 4000);
  }, [id, upsert]);

  useEffect(() => {
    void loadThread();
  }, [loadThread]);

  useEffect(() => {
    if (typeof window === "undefined" || typeof EventSource === "undefined") {
      startPolling();
      return;
    }
    const es = new EventSource(`/api/support/tickets/${id}/stream`);
    esRef.current = es;
    es.onmessage = (ev) => {
      try {
        const parsed = JSON.parse(ev.data) as { type: string; message: Message };
        if (parsed.type === "message") upsert([parsed.message]);
      } catch {
        return;
      }
    };
    es.onerror = () => {
      es.close();
      esRef.current = null;
      startPolling();
    };
    return () => {
      es.close();
      esRef.current = null;
    };
  }, [id, upsert, startPolling]);

  useEffect(() => {
    const meta = setInterval(() => {
      void refreshMeta();
    }, 8000);
    return () => clearInterval(meta);
  }, [refreshMeta]);

  useEffect(() => {
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const send = async () => {
    const text = input.trim();
    if (!text) return;
    setSending(true);
    try {
      const r = await fetch(`/api/support/tickets/${id}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: text }),
      });
      const j = await r.json();
      if (!j.ok) {
        toast.error(j.error?.message ?? "Gagal mengirim pesan");
        return;
      }
      upsert([j.data.message]);
      setInput("");
    } finally {
      setSending(false);
    }
  };

  const escalate = async () => {
    setEscalating(true);
    try {
      const r = await fetch(`/api/support/tickets/${id}/escalate`, { method: "POST" });
      const j = await r.json();
      if (!j.ok) {
        toast.error(j.error?.message ?? "Gagal menghubungi CS");
        return;
      }
      toast.success("Tiket dialihkan ke Customer Service");
      await refreshMeta();
    } finally {
      setEscalating(false);
    }
  };

  const submitCsat = async () => {
    if (rating < 1) {
      toast.error("Pilih rating terlebih dahulu");
      return;
    }
    setCsatSending(true);
    try {
      const r = await fetch(`/api/support/tickets/${id}/csat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating, comment: csatComment.trim() || undefined }),
      });
      const j = await r.json();
      if (!j.ok) {
        toast.error(j.error?.message ?? "Gagal mengirim penilaian");
        return;
      }
      toast.success("Terima kasih atas penilaian Anda");
      await refreshMeta();
    } finally {
      setCsatSending(false);
    }
  };

  const badge = ticket ? STATUS_BADGE[ticket.status] : null;
  const canReply = ticket ? ticket.status !== "closed" : false;
  const showCsat = ticket ? ticket.status === "resolved" && !ticket.csat : false;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <div>
        <Link
          href="/dashboard/support"
          className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-navy-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Semua tiket
        </Link>
      </div>

      {ticket === null || messages === null ? (
        <Card variant="glass" className="p-6">
          <Skeleton className="h-6 w-2/3" />
          <div className="mt-4 space-y-3">
            <Skeleton className="h-16 w-3/4" />
            <Skeleton className="ml-auto h-16 w-3/4" />
          </div>
        </Card>
      ) : (
        <>
          <Card variant="glass" className="p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="truncate text-lg font-semibold text-navy-900">{ticket.subject}</h2>
                <p className="mt-0.5 font-mono text-xs tabular-nums text-slate-400">{ticket.ticketNo}</p>
              </div>
              {badge && <Badge variant={badge.variant}>{badge.label}</Badge>}
            </div>
          </Card>

          <Card variant="glass" className="flex max-h-[60vh] flex-col overflow-y-auto p-4">
            {messages.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-400">Belum ada pesan.</p>
            ) : (
              <div className="space-y-3">
                {messages.map((m) => {
                  const mine = m.senderRole === "user";
                  return (
                    <div key={m.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
                      <div
                        className={cn(
                          "max-w-[80%] rounded-2xl px-3.5 py-2.5 text-sm shadow-sm",
                          mine
                            ? "bg-accent2-600 text-white"
                            : "bg-white text-navy-900 ring-1 ring-zinc-200"
                        )}
                      >
                        {!mine && (
                          <div className="mb-1 flex items-center gap-1 text-[10px] font-medium uppercase tracking-wide text-slate-400">
                            {m.senderRole === "bot" ? (
                              <>
                                <Bot className="h-3 w-3" />
                                Asisten
                              </>
                            ) : (
                              <>
                                <Headset className="h-3 w-3" />
                                Customer Service
                              </>
                            )}
                          </div>
                        )}
                        {m.pending && !m.body ? (
                          <div className="flex items-center gap-1 py-1">
                            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-slate-300" />
                            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-slate-300 [animation-delay:150ms]" />
                            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-slate-300 [animation-delay:300ms]" />
                          </div>
                        ) : (
                          <p className="whitespace-pre-wrap break-words">{m.body}</p>
                        )}
                        {m.attachments.length > 0 && (
                          <div className="mt-2 space-y-1">
                            {m.attachments.map((a) => (
                              <a
                                key={a.fileKey}
                                href={`/api/files/${a.fileKey}`}
                                target="_blank"
                                rel="noreferrer"
                                className={cn(
                                  "flex items-center gap-1.5 text-xs underline-offset-2 hover:underline",
                                  mine ? "text-white/90" : "text-accent2-700"
                                )}
                              >
                                <Paperclip className="h-3 w-3" />
                                <span className="truncate">{a.name}</span>
                              </a>
                            ))}
                          </div>
                        )}
                        <p
                          className={cn(
                            "mt-1 text-[10px] tabular-nums",
                            mine ? "text-white/70" : "text-slate-400"
                          )}
                        >
                          {formatTime(m.createdAt)}
                        </p>
                      </div>
                    </div>
                  );
                })}
                <div ref={bottomRef} />
              </div>
            )}
          </Card>

          {ticket.status === "bot" && (
            <Card variant="muted" className="flex items-center justify-between gap-3 p-3">
              <p className="text-xs text-slate-500">Butuh bantuan dari petugas kami?</p>
              <Button variant="outline" size="sm" onClick={escalate} disabled={escalating}>
                <Headset className="mr-1.5 h-3.5 w-3.5" />
                {escalating ? "Menghubungkan…" : "Hubungi CS"}
              </Button>
            </Card>
          )}

          {showCsat && (
            <Card variant="glass" className="space-y-3 p-4">
              <p className="text-sm font-medium text-navy-900">Seberapa puas Anda dengan bantuan ini?</p>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} type="button" onClick={() => setRating(n)} aria-label={`${n} bintang`}>
                    <Star
                      className={cn(
                        "h-6 w-6 transition-colors",
                        n <= rating ? "fill-amber-400 text-amber-400" : "text-slate-300"
                      )}
                    />
                  </button>
                ))}
              </div>
              <Textarea
                value={csatComment}
                onChange={(e) => setCsatComment(e.target.value)}
                placeholder="Komentar (opsional)"
                className="min-h-[70px]"
              />
              <Button variant="clay" size="sm" onClick={submitCsat} disabled={csatSending}>
                {csatSending ? "Mengirim…" : "Kirim penilaian"}
              </Button>
            </Card>
          )}

          {canReply && (
            <Card variant="glass" className="p-3">
              <div className="flex items-end gap-2">
                <Textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void send();
                    }
                  }}
                  placeholder="Tulis pesan…"
                  className="min-h-[48px] flex-1 resize-none"
                />
                <Button variant="clay" size="icon" onClick={send} disabled={sending || !input.trim()}>
                  <Send className="h-4 w-4" />
                </Button>
              </div>
            </Card>
          )}
        </>
      )}
    </div>
  );
}

SupportThreadPage.getLayout = withDashboardLayout("Tiket dukungan");
```

- [ ] **Step 2: typecheck** — run `npx tsc --noEmit`. Expected: exit code 0 (no new errors in `pages/dashboard/support/[id].tsx`).
- [ ] **Step 3: production build (page-level SSR/CSR sanity)** — run `npm run build`. Expected: build completes; `/dashboard/support/[id]` and `/dashboard/support` appear in the route manifest with no type/lint failures.
- [ ] **Step 4: commit**
```
git add pages/dashboard/support/\[id\].tsx && git commit -m "Add client live ticket thread with SSE, polling fallback, escalate and CSAT" -m "Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 7: Attachments (multipart messages + support file bucket)

**Files:**
- Modify: pages/api/support/tickets/[id]/messages.ts
- Modify: pages/api/files/[...path].ts
- Modify: pages/dashboard/support/[id].tsx
- Test: (none — pure-logic tests already cover the service; multipart/storage verified via tsc + manual)

**Interfaces:**
- Consumes: `SupportTicketService.postMessage(ticketId, sender:{id,role:"user"|"staff"}, input:{body,attachments?})`, `SupportTicketService.messagesSince(ticketId, afterIso?)`, `SupportTicketService.canViewTicket(ticket,{id,role})`, `LocalStorage.save/stat/stream`, `PermissionMatrix.can`, `SupportTicket` model.
- Produces: multipart-capable `POST /api/support/tickets/[id]/messages` storing attachments under `support/<ticketId>/<file>`; `support` bucket in `/api/files/[...path]`; client composer file-picker.

- [ ] **Step 1: Rewrite the messages route to accept JSON or multipart and store attachments.**
Replace the entire contents of `pages/api/support/tickets/[id]/messages.ts`:
```ts
import type { NextApiRequest } from "next";
import { promises as fs } from "fs";
import path from "path";
import formidable, { type File as FormidableFile } from "formidable";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { PermissionMatrix } from "@/lib/auth/permissions";
import { LocalStorage } from "@/lib/storage/local";
import { SupportTicketService } from "@/lib/services/SupportTicketService";
import { SupportTicket } from "@/lib/db/models";

export const config = { api: { bodyParser: false, sizeLimit: false } };

const ALLOWED_MIME = new Set(["image/png", "image/jpeg", "application/pdf"]);
const MAX_FILE_BYTES = 5 * 1024 * 1024;

type ParsedInput = { body: string; files: FormidableFile[] };

async function readJson(req: NextApiRequest): Promise<ParsedInput> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return { body: "", files: [] };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("INVALID_JSON");
  }
  const body = parsed && typeof (parsed as { body?: unknown }).body === "string"
    ? (parsed as { body: string }).body
    : "";
  return { body, files: [] };
}

async function readMultipart(req: NextApiRequest): Promise<ParsedInput> {
  const form = formidable({
    multiples: true,
    maxFileSize: MAX_FILE_BYTES,
    maxTotalFileSize: MAX_FILE_BYTES * 3,
    keepExtensions: true,
  });
  const [fields, files] = await form.parse(req);
  const bodyField = Array.isArray(fields.body) ? fields.body[0] : fields.body;
  const raw = files.attachments;
  const list: FormidableFile[] = Array.isArray(raw)
    ? raw
    : raw
    ? [raw as FormidableFile]
    : [];
  return { body: typeof bodyField === "string" ? bodyField : "", files: list };
}

function sanitizeName(name: string): string {
  return name.replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 120) || "file";
}

export default withMethod(
  ["GET", "POST"],
  AuthGuards.withAuth(async (req, res, session) => {
    const id = req.query.id;
    if (typeof id !== "string") {
      return ApiResponse.error(res, "INVALID_PARAM", "id required", 400);
    }

    await Db.connect();

    if (req.method === "GET") {
      const ticket = await SupportTicket.findById(id).select("userId").lean();
      if (!ticket) return ApiResponse.notFound(res);
      if (
        !SupportTicketService.canViewTicket(ticket, {
          id: session.user.id,
          role: session.user.role,
        })
      ) {
        return ApiResponse.notFound(res);
      }
      const after = typeof req.query.after === "string" ? req.query.after : undefined;
      const messages = await SupportTicketService.messagesSince(id, after);
      return ApiResponse.ok(res, { messages });
    }

    const role = session.user.role;
    const senderRole: "user" | "staff" = role === "user" ? "user" : "staff";
    if (role !== "user" && !PermissionMatrix.can(role, "tickets.handle")) {
      return ApiResponse.forbidden(res);
    }

    const contentType = req.headers["content-type"] ?? "";
    let input: ParsedInput;
    try {
      input = contentType.includes("multipart/form-data")
        ? await readMultipart(req)
        : await readJson(req);
    } catch (err) {
      const code = (err as Error).message;
      if (code === "INVALID_JSON") {
        return ApiResponse.error(res, code, "Format permintaan tidak valid", 400);
      }
      if (code.includes("maxFileSize") || code.includes("maxTotalFileSize")) {
        return ApiResponse.error(res, "FILE_TOO_LARGE", "Ukuran file maksimal 5MB", 413);
      }
      return ApiResponse.error(res, "UPLOAD_FAILED", code, 400);
    }

    for (const file of input.files) {
      const mime = file.mimetype || "application/octet-stream";
      if (!ALLOWED_MIME.has(mime)) {
        return ApiResponse.error(
          res,
          "MIME_NOT_ALLOWED",
          "Hanya gambar (JPG/PNG) atau PDF",
          415
        );
      }
      if (file.size > MAX_FILE_BYTES) {
        return ApiResponse.error(res, "FILE_TOO_LARGE", "Ukuran file maksimal 5MB", 413);
      }
    }

    const body = input.body.trim();
    if (!body && input.files.length === 0) {
      return ApiResponse.error(res, "EMPTY_MESSAGE", "Pesan atau lampiran wajib diisi", 400);
    }

    const attachments: { fileKey: string; mime: string; name: string; size: number }[] = [];
    for (const file of input.files) {
      const buffer = await fs.readFile(file.filepath);
      const original = sanitizeName(file.originalFilename || "file");
      const fileKey = path.posix.join("support", id, `${Date.now()}-${original}`);
      await LocalStorage.save(fileKey, buffer);
      attachments.push({
        fileKey,
        mime: file.mimetype || "application/octet-stream",
        name: original,
        size: file.size,
      });
    }

    try {
      const message = await SupportTicketService.postMessage(
        id,
        { id: session.user.id, role: senderRole },
        { body, attachments }
      );
      return ApiResponse.ok(res, { message }, 201);
    } catch (err) {
      const code = (err as Error).message;
      const map: Record<string, [number, string]> = {
        TICKET_NOT_FOUND: [404, "Tiket tidak ditemukan"],
        FORBIDDEN: [403, "Bukan tiket Anda"],
      };
      const [status, message] = map[code] ?? [500, "Gagal mengirim pesan"];
      return ApiResponse.error(res, code, message, status);
    }
  })
);
```

- [ ] **Step 2: Add the `support` bucket to the files route.**
In `pages/api/files/[...path].ts`, change the models import on line 8 to include `SupportTicket`:
```ts
import { KycDocument, Purchase, SupportTicket } from "@/lib/db/models";
```
Then insert a new `else if` branch immediately before the final `} else {` default-deny block (after the `purchase_proof` branch):
```ts
    } else if (segments[0] === "support") {
      const ticketId = segments[1];
      const isStaff =
        session.user.role === "super_admin" || session.user.role === "customer_service";
      if (!isStaff) {
        const ticket = await SupportTicket.findOne({
          _id: ticketId,
          userId: session.user.id,
        })
          .select("_id")
          .lean();
        if (!ticket) return ApiResponse.notFound(res);
      }
```

- [ ] **Step 3: Add the file-picker to the client composer (`pages/dashboard/support/[id].tsx`, created in Task 6).**
Add `Paperclip` and `X` to the existing `lucide-react` import. Add composer state near the other composer state hooks:
```tsx
  const [attachment, setAttachment] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const ATTACH_ALLOWED = ["image/png", "image/jpeg", "application/pdf"];
```
(Ensure `useRef` is imported from `react`.)

- [ ] **Step 4: Replace the client send handler to use multipart when a file is attached.**
Replace the existing `sendMessage` handler body in `pages/dashboard/support/[id].tsx` with:
```tsx
  async function sendMessage() {
    const text = draft.trim();
    if (!text && !attachment) return;
    setSending(true);
    try {
      let res: Response;
      if (attachment) {
        const fd = new FormData();
        fd.append("body", text);
        fd.append("attachments", attachment);
        res = await fetch(`/api/support/tickets/${id}/messages`, {
          method: "POST",
          body: fd,
        });
      } else {
        res = await fetch(`/api/support/tickets/${id}/messages`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ body: text }),
        });
      }
      const json = await res.json();
      if (!json.ok) {
        toast.error(json.error?.message ?? "Gagal mengirim pesan");
        return;
      }
      setDraft("");
      setAttachment(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    } catch {
      toast.error("Gagal mengirim pesan");
    } finally {
      setSending(false);
    }
  }
```

- [ ] **Step 5: Add the file-picker UI to the composer JSX.**
Inside the composer container in `pages/dashboard/support/[id].tsx`, add the hidden input, trigger button, and selected-file chip alongside the textarea + send button:
```tsx
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,application/pdf"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0] ?? null;
            if (!f) return;
            if (!ATTACH_ALLOWED.includes(f.type)) {
              toast.error("Hanya gambar (JPG/PNG) atau PDF");
              return;
            }
            if (f.size > 5 * 1024 * 1024) {
              toast.error("Ukuran file maksimal 5MB");
              return;
            }
            setAttachment(f);
          }}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="shrink-0 rounded-xl border border-slate-200 bg-white p-2 text-slate-500 transition-colors hover:bg-slate-50"
          aria-label="Lampirkan file"
        >
          <Paperclip className="h-4 w-4" />
        </button>
        {attachment && (
          <span className="inline-flex max-w-[12rem] items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600">
            <span className="truncate">{attachment.name}</span>
            <button
              type="button"
              onClick={() => {
                setAttachment(null);
                if (fileInputRef.current) fileInputRef.current.value = "";
              }}
              aria-label="Hapus lampiran"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        )}
```

- [ ] **Step 6: Verify types compile.**
Run: `npx tsc --noEmit`
Expected: exit code 0 (no new errors in `pages/api/support/tickets/[id]/messages.ts`, `pages/api/files/[...path].ts`, or `pages/dashboard/support/[id].tsx`).

- [ ] **Step 7: Commit.**
Run:
```bash
git add pages/api/support/tickets/[id]/messages.ts pages/api/files/[...path].ts pages/dashboard/support/[id].tsx && git commit -m "Add support message attachments and support file bucket" -m "Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

### Task 8: Staff queue/kanban + assign + status

**Files:**
- Create: pages/api/admin/support/tickets/index.ts
- Create: pages/api/admin/support/tickets/[id]/assign.ts
- Create: pages/api/admin/support/tickets/[id]/status.ts
- Create: pages/admin/support/index.tsx
- Test: (none — SLA/unread logic unit-tested in the SupportTicketService cluster)

**Interfaces:**
- Consumes: `SupportTicketService.listForStaff(filter):Promise<TicketDto[]>`, `SupportTicketService.computeSla`, `SupportTicketService.assign`, `SupportTicketService.changeStatus`, `SystemConfigService.get`, `SupportTicket` model, `PageGuards.requirePermission`, `withDashboardLayout`.
- Produces: `GET /api/admin/support/tickets`, `POST /api/admin/support/tickets/[id]/assign`, `POST /api/admin/support/tickets/[id]/status`, staff queue page with kanban + table + filters + assign dialog.

- [ ] **Step 1: Create the staff queue API with SLA + unread enrichment.**
Create `pages/api/admin/support/tickets/index.ts`:
```ts
import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { SupportTicketService } from "@/lib/services/SupportTicketService";
import { SystemConfigService } from "@/lib/services/SystemConfigService";
import { SupportTicket } from "@/lib/db/models";
import { SUPPORT_TICKET_STATUSES, SUPPORT_TICKET_CATEGORIES } from "@/lib/db/types";

const Query = z.object({
  status: z.enum([...SUPPORT_TICKET_STATUSES] as [string, ...string[]]).optional(),
  category: z.enum([...SUPPORT_TICKET_CATEGORIES] as [string, ...string[]]).optional(),
  assignedTo: z.string().optional(),
  q: z.string().optional(),
});

export default withMethod(
  "GET",
  AuthGuards.withPermission("tickets.handle", async (req, res) => {
    const parsed = Query.safeParse({
      status: typeof req.query.status === "string" ? req.query.status : undefined,
      category: typeof req.query.category === "string" ? req.query.category : undefined,
      assignedTo: typeof req.query.assignedTo === "string" ? req.query.assignedTo : undefined,
      q: typeof req.query.q === "string" ? req.query.q : undefined,
    });
    if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

    await Db.connect();

    const rows = await SupportTicketService.listForStaff(parsed.data);
    const ids = rows.map((r) => r.id);
    const timing = await SupportTicket.find({ _id: { $in: ids } })
      .select("createdAt firstResponseAt resolvedAt lastMessageAt lastReadByStaffAt")
      .lean();
    const byId = new Map(timing.map((t) => [String(t._id), t]));

    const firstMin =
      Number(await SystemConfigService.get("support.sla_first_response_minutes")) || 120;
    const resolMin =
      Number(await SystemConfigService.get("support.sla_resolution_minutes")) || 1440;
    const now = new Date();

    const items = rows.map((r) => {
      const t = byId.get(r.id);
      const sla = t
        ? SupportTicketService.computeSla(
            { createdAt: t.createdAt, firstResponseAt: t.firstResponseAt, resolvedAt: t.resolvedAt },
            { firstMin, resolMin },
            now
          )
        : { firstResponseOverdue: false, resolutionOverdue: false };
      const unread = t
        ? !t.lastReadByStaffAt || new Date(t.lastMessageAt) > new Date(t.lastReadByStaffAt)
        : false;
      return {
        ...r,
        firstResponseOverdue: sla.firstResponseOverdue,
        resolutionOverdue: sla.resolutionOverdue,
        unread,
      };
    });

    ApiResponse.ok(res, { items });
  })
);
```

- [ ] **Step 2: Create the assign API.**
Create `pages/api/admin/support/tickets/[id]/assign.ts`:
```ts
import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { SupportTicketService } from "@/lib/services/SupportTicketService";

const Body = z.object({ staffId: z.string().min(1) });

export default withMethod(
  "POST",
  AuthGuards.withPermission("tickets.handle", async (req, res, session) => {
    const id = req.query.id;
    if (typeof id !== "string") {
      return ApiResponse.error(res, "INVALID_PARAM", "id required", 400);
    }
    const parsed = Body.safeParse(req.body);
    if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

    await Db.connect();

    try {
      await SupportTicketService.assign(
        { id: session.user.id, email: session.user.email ?? "" },
        id,
        parsed.data.staffId
      );
      ApiResponse.ok(res, { assignedTo: parsed.data.staffId });
    } catch (err) {
      const code = (err as Error).message;
      const map: Record<string, [number, string]> = {
        TICKET_NOT_FOUND: [404, "Tiket tidak ditemukan"],
        STAFF_NOT_FOUND: [404, "Staff tidak ditemukan"],
      };
      const [status, message] = map[code] ?? [500, "Gagal menugaskan tiket"];
      ApiResponse.error(res, code, message, status);
    }
  })
);
```

- [ ] **Step 3: Create the status API.**
Create `pages/api/admin/support/tickets/[id]/status.ts`:
```ts
import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { SupportTicketService } from "@/lib/services/SupportTicketService";

const Body = z.object({ status: z.enum(["open", "pending", "resolved", "closed"]) });

export default withMethod(
  "POST",
  AuthGuards.withPermission("tickets.handle", async (req, res, session) => {
    const id = req.query.id;
    if (typeof id !== "string") {
      return ApiResponse.error(res, "INVALID_PARAM", "id required", 400);
    }
    const parsed = Body.safeParse(req.body);
    if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

    await Db.connect();

    try {
      await SupportTicketService.changeStatus(
        { id: session.user.id, email: session.user.email ?? "" },
        id,
        parsed.data.status
      );
      ApiResponse.ok(res, { status: parsed.data.status });
    } catch (err) {
      const code = (err as Error).message;
      const map: Record<string, [number, string]> = {
        TICKET_NOT_FOUND: [404, "Tiket tidak ditemukan"],
      };
      const [status, message] = map[code] ?? [500, "Gagal mengubah status"];
      ApiResponse.error(res, code, message, status);
    }
  })
);
```

- [ ] **Step 4: Create the staff queue page — imports, types, SSR guard, helpers.**
Create `pages/admin/support/index.tsx` with this header block:
```tsx
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { GetServerSideProps } from "next";
import toast from "react-hot-toast";
import { PageGuards } from "@/lib/auth/pageGuards";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Reveal } from "@/components/ui/Reveal";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { SupportTicketCategory, SupportTicketStatus } from "@/lib/db/types";
import { SUPPORT_TICKET_CATEGORIES } from "@/lib/db/types";

type Ticket = {
  id: string;
  ticketNo: string;
  subject: string;
  category: SupportTicketCategory;
  status: SupportTicketStatus;
  priority: "low" | "normal" | "high";
  assignedTo: string | null;
  assignedToName: string | null;
  clientName: string;
  botEnded: boolean;
  createdAt: string;
  lastMessageAt: string;
  firstResponseOverdue: boolean;
  resolutionOverdue: boolean;
  unread: boolean;
};

type StaffOption = { id: string; fullName: string };

type Props = { viewerId: string; name: string };

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const result = await PageGuards.requirePermission(ctx, "tickets.handle");
  if (!result.allowed) return { redirect: result.redirect };
  return { props: { viewerId: result.viewer.id, name: result.viewer.fullName } };
};

const CATEGORY_LABEL: Record<SupportTicketCategory, string> = {
  akun_login: "Akun & Login",
  pembayaran: "Pembayaran",
  kyc: "KYC & Verifikasi",
  langganan_produk: "Langganan & Produk",
  lainnya: "Lainnya",
};

const KANBAN_COLUMNS: { key: SupportTicketStatus; label: string }[] = [
  { key: "open", label: "Open" },
  { key: "pending", label: "Pending" },
  { key: "resolved", label: "Resolved" },
];

function ageLabel(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}j`;
  return `${Math.floor(hours / 24)}h`;
}
```

- [ ] **Step 5: Add the page component with view toggle, filters, kanban, table, and assign dialog.**
Append to `pages/admin/support/index.tsx`:
```tsx
export default function AdminSupportPage({ viewerId }: Props) {
  const [view, setView] = useState<"kanban" | "table">("kanban");
  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [q, setQ] = useState("");
  const [assignTarget, setAssignTarget] = useState<Ticket | null>(null);
  const [staff, setStaff] = useState<StaffOption[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(() => {
    setTickets(null);
    const params = new URLSearchParams();
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (categoryFilter !== "all") params.set("category", categoryFilter);
    if (q.trim()) params.set("q", q.trim());
    let aborted = false;
    fetch(`/api/admin/support/tickets?${params.toString()}`)
      .then((r) => r.json())
      .then((j) => {
        if (aborted) return;
        setTickets(j.ok ? j.data.items : []);
      });
    return () => {
      aborted = true;
    };
  }, [statusFilter, categoryFilter, q]);

  useEffect(() => load(), [load]);

  useEffect(() => {
    Promise.all([
      fetch("/api/admin/users?role=customer_service").then((r) => r.json()),
      fetch("/api/admin/users?role=super_admin").then((r) => r.json()),
    ])
      .then(([a, b]) => {
        const rows = [
          ...(a.ok ? a.data.items : []),
          ...(b.ok ? b.data.items : []),
        ] as { id: string; fullName: string }[];
        setStaff(rows.map((u) => ({ id: u.id, fullName: u.fullName })));
      })
      .catch(() => setStaff([]));
  }, []);

  const columns = useMemo(() => {
    const map: Record<string, Ticket[]> = { open: [], pending: [], resolved: [] };
    (tickets ?? []).forEach((t) => {
      if (map[t.status]) map[t.status].push(t);
    });
    return map;
  }, [tickets]);

  async function changeStatus(ticket: Ticket, status: string) {
    setBusyId(ticket.id);
    const res = await fetch(`/api/admin/support/tickets/${ticket.id}/status`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    const json = await res.json();
    setBusyId(null);
    if (!json.ok) {
      toast.error(json.error?.message ?? "Gagal mengubah status");
      return;
    }
    toast.success("Status diperbarui");
    load();
  }

  async function assign(staffId: string) {
    if (!assignTarget) return;
    const res = await fetch(`/api/admin/support/tickets/${assignTarget.id}/assign`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ staffId }),
    });
    const json = await res.json();
    if (!json.ok) {
      toast.error(json.error?.message ?? "Gagal menugaskan");
      return;
    }
    toast.success("Tiket ditugaskan");
    setAssignTarget(null);
    load();
  }

  return (
    <>
      <div className="mx-auto max-w-6xl space-y-6">
        <Reveal>
          <p className="eyebrow">Admin · Support</p>
          <h2 className="mt-2 text-display-sm text-navy-900">Antrian Tiket</h2>
          <p className="mt-1.5 text-sm text-slate-500">
            Kelola tiket dukungan — tugaskan, ubah status, pantau SLA.
          </p>
        </Reveal>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="inline-flex rounded-xl bg-navy-900/5 p-1">
            {(["kanban", "table"] as const).map((v) => (
              <button
                key={v}
                onClick={() => setView(v)}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-sm transition-colors",
                  view === v ? "bg-navy-900 text-white" : "text-slate-600 hover:text-navy-900"
                )}
              >
                {v === "kanban" ? "Kanban" : "Tabel"}
              </button>
            ))}
          </div>
          <Input
            placeholder="Cari subjek/nomor/klien…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="sm:max-w-xs"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {[{ key: "all", label: "Semua kategori" }, ...SUPPORT_TICKET_CATEGORIES.map((c) => ({ key: c, label: CATEGORY_LABEL[c] }))].map((c) => (
            <button
              key={c.key}
              onClick={() => setCategoryFilter(c.key)}
              className={cn(
                "rounded-xl border px-3 py-1.5 text-sm transition-colors",
                categoryFilter === c.key
                  ? "border-ocean-600 bg-ocean-50 text-ocean-700"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              )}
            >
              {c.label}
            </button>
          ))}
        </div>

        {tickets === null ? (
          <div className="grid gap-4 md:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-40 w-full" />
            ))}
          </div>
        ) : view === "kanban" ? (
          <div className="grid gap-4 md:grid-cols-3">
            {KANBAN_COLUMNS.map((col) => (
              <div key={col.key} className="space-y-3">
                <div className="flex items-center justify-between px-1">
                  <h3 className="text-sm font-semibold text-navy-900">{col.label}</h3>
                  <Badge variant="neutral">{columns[col.key].length}</Badge>
                </div>
                {columns[col.key].length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-400">
                    Tidak ada tiket
                  </div>
                ) : (
                  columns[col.key].map((t) => (
                    <Card key={t.id} variant="glass" className="space-y-2 p-3">
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          href={`/admin/support/${t.id}`}
                          className="min-w-0 flex-1 text-sm font-medium text-navy-900 hover:underline"
                        >
                          <span className="line-clamp-2">{t.subject}</span>
                        </Link>
                        {t.unread && <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-ocean-500" />}
                      </div>
                      <p className="text-xs text-slate-500">
                        {t.clientName} · {CATEGORY_LABEL[t.category]} · {ageLabel(t.createdAt)}
                      </p>
                      <div className="flex flex-wrap gap-1">
                        {t.firstResponseOverdue && <Badge variant="danger">SLA respons</Badge>}
                        {t.resolutionOverdue && <Badge variant="warning">SLA selesai</Badge>}
                        {t.assignedToName && <Badge variant="info">{t.assignedToName}</Badge>}
                      </div>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <button
                          onClick={() => setAssignTarget(t)}
                          className="rounded-lg border border-slate-200 px-2 py-1 text-xs text-slate-600 hover:bg-slate-50"
                        >
                          Tugaskan
                        </button>
                        {col.key !== "pending" && (
                          <button
                            disabled={busyId === t.id}
                            onClick={() => changeStatus(t, "pending")}
                            className="rounded-lg border border-slate-200 px-2 py-1 text-xs text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                          >
                            Pending
                          </button>
                        )}
                        {col.key !== "open" && (
                          <button
                            disabled={busyId === t.id}
                            onClick={() => changeStatus(t, "open")}
                            className="rounded-lg border border-slate-200 px-2 py-1 text-xs text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                          >
                            Open
                          </button>
                        )}
                        {col.key !== "resolved" && (
                          <button
                            disabled={busyId === t.id}
                            onClick={() => changeStatus(t, "resolved")}
                            className="rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-xs text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                          >
                            Selesai
                          </button>
                        )}
                      </div>
                    </Card>
                  ))
                )}
              </div>
            ))}
          </div>
        ) : (
          <Card variant="glass" className="overflow-hidden p-0">
            {tickets.length === 0 ? (
              <div className="p-12 text-center text-sm text-slate-500">Tidak ada tiket.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm tabular-nums">
                  <thead>
                    <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                      <th className="px-4 py-2 font-medium">Tiket</th>
                      <th className="px-4 py-2 font-medium">Klien</th>
                      <th className="px-4 py-2 font-medium">Kategori</th>
                      <th className="px-4 py-2 font-medium">Status</th>
                      <th className="px-4 py-2 font-medium">Umur</th>
                      <th className="px-4 py-2 font-medium">Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tickets.map((t) => (
                      <tr key={t.id} className="border-b border-slate-50 hover:bg-slate-50/60">
                        <td className="px-4 py-2">
                          <Link href={`/admin/support/${t.id}`} className="font-medium text-navy-900 hover:underline">
                            {t.ticketNo}
                          </Link>
                          <p className="max-w-xs truncate text-xs text-slate-500">{t.subject}</p>
                        </td>
                        <td className="px-4 py-2 text-slate-600">{t.clientName}</td>
                        <td className="px-4 py-2 text-slate-600">{CATEGORY_LABEL[t.category]}</td>
                        <td className="px-4 py-2">
                          <Badge variant={t.firstResponseOverdue ? "danger" : "neutral"} dot={t.unread}>
                            {t.status}
                          </Badge>
                        </td>
                        <td className="px-4 py-2 text-slate-500">{ageLabel(t.createdAt)}</td>
                        <td className="px-4 py-2">
                          <button
                            onClick={() => setAssignTarget(t)}
                            className="rounded-lg border border-slate-200 px-2 py-1 text-xs text-slate-600 hover:bg-slate-50"
                          >
                            Tugaskan
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        )}
      </div>

      <Dialog open={assignTarget !== null} onOpenChange={(o) => !o && setAssignTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Tugaskan tiket</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <button
              onClick={() => assign(viewerId)}
              className="w-full rounded-xl border border-ocean-200 bg-ocean-50 px-3 py-2 text-left text-sm text-ocean-700 hover:bg-ocean-100"
            >
              Tugaskan ke saya
            </button>
            <div className="max-h-64 space-y-1 overflow-y-auto">
              {staff.map((s) => (
                <button
                  key={s.id}
                  onClick={() => assign(s.id)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50"
                >
                  {s.fullName}
                </button>
              ))}
              {staff.length === 0 && (
                <p className="px-1 py-2 text-xs text-slate-400">Daftar staff tidak tersedia.</p>
              )}
            </div>
          </div>
          <DialogFooter>
            <button
              onClick={() => setAssignTarget(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm text-slate-600 hover:bg-slate-50"
            >
              Batal
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

AdminSupportPage.getLayout = withDashboardLayout("Antrian Tiket");
```

- [ ] **Step 6: Verify types compile.**
Run: `npx tsc --noEmit`
Expected: exit code 0 (no errors in the four new files).

- [ ] **Step 7: Commit.**
Run:
```bash
git add pages/api/admin/support/tickets pages/admin/support/index.tsx && git commit -m "Add staff support queue with kanban, filters, assign, and status APIs" -m "Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

### Task 9: Staff ticket thread page

**Files:**
- Create: pages/admin/support/[id].tsx
- Test: (none — thread rendering verified via tsc + manual E2E)

**Interfaces:**
- Consumes: `GET /api/support/tickets/[id]` (thread), `GET /api/support/tickets/[id]/stream` (SSE), `GET /api/support/tickets/[id]/messages?after=` (polling), `POST /api/support/tickets/[id]/messages` (staff reply → server derives `senderRole:"staff"`), `POST /api/admin/support/tickets/[id]/assign`, `POST /api/admin/support/tickets/[id]/status`, `GET /api/admin/users?role=…`, `PageGuards.requirePermission`, `withDashboardLayout`.
- Produces: staff thread page with live message stream, assign select, status buttons (open/pending/resolved/closed), and a canned-insert dropdown placeholder (filled in Task 10).

- [ ] **Step 1: Create the staff thread page — imports, types, SSR guard, helpers.**
Create `pages/admin/support/[id].tsx`:
```tsx
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { GetServerSideProps } from "next";
import toast from "react-hot-toast";
import { PageGuards } from "@/lib/auth/pageGuards";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Reveal } from "@/components/ui/Reveal";
import { ArrowLeft, ChevronDown, Send } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SupportTicketCategory, SupportTicketStatus } from "@/lib/db/types";

type Attachment = { fileKey: string; mime: string; name: string; size: number };
type Message = {
  id: string;
  senderRole: "user" | "bot" | "staff";
  senderId: string | null;
  body: string;
  attachments: Attachment[];
  pending: boolean;
  createdAt: string;
};
type Ticket = {
  id: string;
  ticketNo: string;
  subject: string;
  category: SupportTicketCategory;
  status: SupportTicketStatus;
  priority: "low" | "normal" | "high";
  assignedTo: string | null;
  assignedToName: string | null;
  clientName: string;
  botEnded: boolean;
  csat: { rating: number; comment: string | null } | null;
  createdAt: string;
  lastMessageAt: string;
};
type StaffOption = { id: string; fullName: string };

type Props = { ticketId: string; viewerId: string };

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const result = await PageGuards.requirePermission(ctx, "tickets.handle");
  if (!result.allowed) return { redirect: result.redirect };
  const id = ctx.params?.id;
  if (typeof id !== "string") return { notFound: true };
  return { props: { ticketId: id, viewerId: result.viewer.id } };
};

const CATEGORY_LABEL: Record<SupportTicketCategory, string> = {
  akun_login: "Akun & Login",
  pembayaran: "Pembayaran",
  kyc: "KYC & Verifikasi",
  langganan_produk: "Langganan & Produk",
  lainnya: "Lainnya",
};

const STATUS_ACTIONS: { key: "open" | "pending" | "resolved" | "closed"; label: string }[] = [
  { key: "open", label: "Open" },
  { key: "pending", label: "Pending" },
  { key: "resolved", label: "Selesai" },
  { key: "closed", label: "Tutup" },
];

function formatTime(iso: string): string {
  return new Date(iso).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}
```

- [ ] **Step 2: Add the component with thread load, SSE + polling, staff reply, assign, status, and canned placeholder.**
Append to `pages/admin/support/[id].tsx`:
```tsx
export default function AdminSupportThreadPage({ ticketId, viewerId }: Props) {
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [staff, setStaff] = useState<StaffOption[]>([]);
  const [cannedOpen, setCannedOpen] = useState(false);
  const cursorRef = useRef<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const mergeMessages = useCallback((incoming: Message[]) => {
    setMessages((prev) => {
      const base = prev ?? [];
      const byId = new Map(base.map((m) => [m.id, m]));
      incoming.forEach((m) => byId.set(m.id, m));
      const merged = Array.from(byId.values()).sort(
        (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      );
      const last = merged[merged.length - 1];
      if (last) cursorRef.current = last.createdAt;
      return merged;
    });
  }, []);

  const loadThread = useCallback(async () => {
    const res = await fetch(`/api/support/tickets/${ticketId}`);
    const json = await res.json();
    if (!json.ok) {
      toast.error(json.error?.message ?? "Gagal memuat tiket");
      setMessages([]);
      return;
    }
    setTicket(json.data.ticket);
    const msgs = json.data.messages as Message[];
    setMessages(msgs);
    const last = msgs[msgs.length - 1];
    cursorRef.current = last ? last.createdAt : null;
  }, [ticketId]);

  useEffect(() => {
    loadThread();
  }, [loadThread]);

  useEffect(() => {
    fetch("/api/admin/users?role=customer_service")
      .then((r) => r.json())
      .then((j) => {
        const rows = (j.ok ? j.data.items : []) as { id: string; fullName: string }[];
        setStaff(rows.map((u) => ({ id: u.id, fullName: u.fullName })));
      })
      .catch(() => setStaff([]));
  }, []);

  useEffect(() => {
    if (messages === null) return;
    let source: EventSource | null = null;
    let poll: ReturnType<typeof setInterval> | null = null;
    const startPolling = () => {
      if (poll) return;
      poll = setInterval(async () => {
        const after = cursorRef.current ? `?after=${encodeURIComponent(cursorRef.current)}` : "";
        const res = await fetch(`/api/support/tickets/${ticketId}/messages${after}`);
        const json = await res.json();
        if (json.ok) mergeMessages(json.data.messages as Message[]);
      }, 4000);
    };
    try {
      source = new EventSource(`/api/support/tickets/${ticketId}/stream`);
      source.onmessage = (ev) => {
        try {
          const payload = JSON.parse(ev.data);
          if (payload.type === "message") mergeMessages([payload.message as Message]);
        } catch {
          /* ignore */
        }
      };
      source.onerror = () => {
        source?.close();
        source = null;
        startPolling();
      };
    } catch {
      startPolling();
    }
    return () => {
      source?.close();
      if (poll) clearInterval(poll);
    };
  }, [messages === null, ticketId, mergeMessages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function sendReply() {
    const text = draft.trim();
    if (!text) return;
    setSending(true);
    try {
      const res = await fetch(`/api/support/tickets/${ticketId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: text }),
      });
      const json = await res.json();
      if (!json.ok) {
        toast.error(json.error?.message ?? "Gagal mengirim balasan");
        return;
      }
      mergeMessages([json.data.message as Message]);
      setDraft("");
    } finally {
      setSending(false);
    }
  }

  async function assign(staffId: string) {
    const res = await fetch(`/api/admin/support/tickets/${ticketId}/assign`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ staffId }),
    });
    const json = await res.json();
    if (!json.ok) {
      toast.error(json.error?.message ?? "Gagal menugaskan");
      return;
    }
    toast.success("Tiket ditugaskan");
    loadThread();
  }

  async function changeStatus(status: string) {
    const res = await fetch(`/api/admin/support/tickets/${ticketId}/status`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    const json = await res.json();
    if (!json.ok) {
      toast.error(json.error?.message ?? "Gagal mengubah status");
      return;
    }
    toast.success("Status diperbarui");
    loadThread();
  }

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <Link
        href="/admin/support"
        className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-navy-900"
      >
        <ArrowLeft className="h-4 w-4" /> Antrian
      </Link>

      {ticket === null ? (
        <Skeleton className="h-24 w-full" />
      ) : (
        <Reveal>
          <Card variant="glass" className="space-y-3 p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-lg font-semibold text-navy-900">{ticket.subject}</h2>
                <p className="text-xs text-slate-500">
                  {ticket.ticketNo} · {ticket.clientName} · {CATEGORY_LABEL[ticket.category]}
                </p>
              </div>
              <Badge variant="navy">{ticket.status}</Badge>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={ticket.assignedTo ?? ""}
                onChange={(e) => e.target.value && assign(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-700"
              >
                <option value="">Belum ditugaskan</option>
                <option value={viewerId}>Tugaskan ke saya</option>
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName}
                  </option>
                ))}
              </select>
              {STATUS_ACTIONS.map((a) => (
                <button
                  key={a.key}
                  onClick={() => changeStatus(a.key)}
                  className={cn(
                    "rounded-xl border px-3 py-1.5 text-sm transition-colors",
                    ticket.status === a.key
                      ? "border-navy-900 bg-navy-900 text-white"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  )}
                >
                  {a.label}
                </button>
              ))}
            </div>
          </Card>
        </Reveal>
      )}

      <Card variant="glass" className="flex h-[60vh] flex-col p-0">
        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {messages === null ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-16 w-2/3" />
              ))}
            </div>
          ) : messages.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-400">Belum ada pesan.</div>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={cn("flex", m.senderRole === "staff" ? "justify-end" : "justify-start")}
              >
                <div
                  className={cn(
                    "max-w-[80%] rounded-2xl px-3 py-2 text-sm",
                    m.senderRole === "staff"
                      ? "bg-navy-900 text-white"
                      : m.senderRole === "bot"
                      ? "bg-violet-50 text-violet-900 ring-1 ring-violet-100"
                      : "bg-white text-slate-800 ring-1 ring-slate-100"
                  )}
                >
                  {m.body && <p className="whitespace-pre-wrap">{m.body}</p>}
                  {m.attachments.map((a) => (
                    <a
                      key={a.fileKey}
                      href={`/api/files/${a.fileKey}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1 block truncate text-xs underline"
                    >
                      {a.name}
                    </a>
                  ))}
                  <p
                    className={cn(
                      "mt-1 text-[10px]",
                      m.senderRole === "staff" ? "text-white/60" : "text-slate-400"
                    )}
                  >
                    {m.pending ? "mengetik…" : formatTime(m.createdAt)}
                  </p>
                </div>
              </div>
            ))
          )}
          <div ref={bottomRef} />
        </div>

        <div className="border-t border-slate-100 p-3">
          <div className="relative mb-2 inline-block">
            <button
              type="button"
              onClick={() => setCannedOpen((v) => !v)}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-50"
            >
              Balasan cepat <ChevronDown className="h-3 w-3" />
            </button>
            {cannedOpen && (
              <div className="absolute bottom-full z-10 mb-1 w-56 rounded-xl border border-slate-200 bg-white p-2 text-xs text-slate-400 shadow-lg">
                Balasan tersimpan akan tersedia di sini.
              </div>
            )}
          </div>
          <div className="flex items-end gap-2">
            <Textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Tulis balasan…"
              rows={2}
              className="flex-1 resize-none"
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  sendReply();
                }
              }}
            />
            <button
              onClick={sendReply}
              disabled={sending || !draft.trim()}
              className="shrink-0 rounded-xl bg-navy-900 px-3 py-2.5 text-white transition-colors hover:bg-navy-800 disabled:opacity-50"
              aria-label="Kirim"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </div>
      </Card>
    </div>
  );
}

AdminSupportThreadPage.getLayout = withDashboardLayout("Tiket Support");
```

- [ ] **Step 3: Verify types compile.**
Run: `npx tsc --noEmit`
Expected: exit code 0 (no errors in `pages/admin/support/[id].tsx`).

- [ ] **Step 4: Commit.**
Run:
```bash
git add pages/admin/support/[id].tsx && git commit -m "Add staff support ticket thread page with live chat and controls" -m "Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 10: Canned replies (CRUD + staff composer insert)

**Files:**
- Create: `lib/services/CannedReplyService.ts`
- Create: `pages/api/admin/support/canned/index.ts`
- Create: `pages/api/admin/support/canned/[id].ts`
- Create: `components/support/CannedReplyPicker.tsx`
- Create: `pages/admin/support/canned.tsx`
- Modify: `pages/admin/support/[id].tsx`

**Interfaces:**
- Consumes: `SupportCannedReply` from `@/lib/db/models` (Task 1); `Db.connect`, `ApiResponse`, `withMethod`, `AuthGuards.withPermission("tickets.handle")`, `PageGuards.requirePermission`; `withDashboardLayout`; UI: `Dialog*`, `useConfirm`, `Button`, `Input`, `Label`, `Textarea`, `Skeleton`, `react-hot-toast`. SLA overdue badges are already produced by `SupportTicketService.listForStaff` + `computeSla` (reads `support.sla_first_response_minutes` / `support.sla_resolution_minutes`) surfaced in the staff queue (Task 8) — no SLA code is added here.
- Produces: `CannedReplyService` (list/create/remove), `GET+POST /api/admin/support/canned`, `DELETE /api/admin/support/canned/[id]`, `CannedReplyPicker` component, `/admin/support/canned` page, and a canned-insert dropdown wired into the staff thread composer.

- [ ] **Step 1: Create the `CannedReplyService` class**
  Create `lib/services/CannedReplyService.ts`:
  ```ts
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
  ```

- [ ] **Step 2: Create the list + create API route**
  Create `pages/api/admin/support/canned/index.ts`:
  ```ts
  import type { NextApiRequest, NextApiResponse } from "next";
  import type { Session } from "next-auth";
  import { z } from "zod";
  import { Db } from "@/lib/db/client";
  import { ApiResponse } from "@/lib/api/response";
  import { withMethod } from "@/lib/api/withMethod";
  import { AuthGuards } from "@/lib/auth/guards";
  import { CannedReplyService } from "@/lib/services/CannedReplyService";

  const CreateBody = z.object({
    title: z.string().min(2).max(120),
    body: z.string().min(1).max(4000),
  });

  async function handler(req: NextApiRequest, res: NextApiResponse, session: Session) {
    await Db.connect();
    if (req.method === "GET") {
      const items = await CannedReplyService.list();
      return ApiResponse.ok(res, { items });
    }
    const parsed = CreateBody.safeParse(req.body);
    if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());
    const created = await CannedReplyService.create(session.user.id, parsed.data);
    return ApiResponse.ok(res, created, 201);
  }

  export default withMethod(["GET", "POST"], AuthGuards.withPermission("tickets.handle", handler));
  ```

- [ ] **Step 3: Create the delete API route**
  Create `pages/api/admin/support/canned/[id].ts`:
  ```ts
  import type { NextApiRequest, NextApiResponse } from "next";
  import { Db } from "@/lib/db/client";
  import { ApiResponse } from "@/lib/api/response";
  import { withMethod } from "@/lib/api/withMethod";
  import { AuthGuards } from "@/lib/auth/guards";
  import { CannedReplyService } from "@/lib/services/CannedReplyService";

  async function handler(req: NextApiRequest, res: NextApiResponse) {
    await Db.connect();
    const id = String(req.query.id ?? "");
    if (!id) return ApiResponse.validationError(res, { id: ["required"] });
    await CannedReplyService.remove(id);
    return ApiResponse.ok(res, { deleted: true });
  }

  export default withMethod("DELETE", AuthGuards.withPermission("tickets.handle", handler));
  ```

- [ ] **Step 4: Create the reusable `CannedReplyPicker` component**
  Create `components/support/CannedReplyPicker.tsx`:
  ```tsx
  import { useEffect, useState } from "react";

  type Canned = { id: string; title: string; body: string };

  export function CannedReplyPicker({ onInsert }: { onInsert: (body: string) => void }) {
    const [items, setItems] = useState<Canned[]>([]);

    useEffect(() => {
      let aborted = false;
      fetch("/api/admin/support/canned")
        .then((r) => r.json())
        .then((j) => {
          if (!aborted) setItems(j.ok ? j.data.items : []);
        })
        .catch(() => {});
      return () => {
        aborted = true;
      };
    }, []);

    if (items.length === 0) return null;

    return (
      <select
        value=""
        onChange={(e) => {
          const found = items.find((i) => i.id === e.target.value);
          if (found) onInsert(found.body);
          e.currentTarget.value = "";
        }}
        className="h-9 rounded-md border border-input bg-white px-3 text-sm text-slate-700"
        aria-label="Sisipkan balasan cepat"
      >
        <option value="">Balasan cepat…</option>
        {items.map((i) => (
          <option key={i.id} value={i.id}>
            {i.title}
          </option>
        ))}
      </select>
    );
  }
  ```

- [ ] **Step 5: Create the canned-replies management page**
  Create `pages/admin/support/canned.tsx`:
  ```tsx
  import { useEffect, useState } from "react";
  import Link from "next/link";
  import type { GetServerSideProps } from "next";
  import toast from "react-hot-toast";
  import { PageGuards } from "@/lib/auth/pageGuards";
  import { withDashboardLayout } from "@/lib/withDashboardLayout";
  import { Button } from "@/components/ui/button";
  import { Input } from "@/components/ui/input";
  import { Label } from "@/components/ui/label";
  import { Textarea } from "@/components/ui/textarea";
  import { Skeleton } from "@/components/ui/skeleton";
  import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogFooter,
    DialogTitle,
    DialogDescription,
  } from "@/components/ui/dialog";
  import { useConfirm } from "@/components/ui/confirm-dialog";
  import { ArrowLeft, Plus, Trash2, MessageSquareText } from "lucide-react";

  type Canned = { id: string; title: string; body: string; createdAt: string };
  type Props = { email: string; name: string };

  export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
    const r = await PageGuards.requirePermission(ctx, "tickets.handle");
    if (!r.allowed) return { redirect: r.redirect };
    return { props: { email: r.viewer.email, name: r.viewer.fullName } };
  };

  export default function CannedRepliesPage() {
    const confirm = useConfirm();
    const [items, setItems] = useState<Canned[] | null>(null);
    const [createOpen, setCreateOpen] = useState(false);
    const [form, setForm] = useState({ title: "", body: "" });
    const [busy, setBusy] = useState(false);

    const load = () => {
      setItems(null);
      fetch("/api/admin/support/canned")
        .then((r) => r.json())
        .then((j) => setItems(j.ok ? j.data.items : []))
        .catch(() => setItems([]));
    };

    useEffect(() => {
      load();
    }, []);

    const submit = async () => {
      if (form.title.trim().length < 2 || form.body.trim().length < 1) {
        toast.error("Judul dan isi wajib diisi");
        return;
      }
      setBusy(true);
      try {
        const r = await fetch("/api/admin/support/canned", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(form),
        });
        const j = await r.json();
        if (!j.ok) {
          toast.error(j.error?.message ?? "Gagal menyimpan");
          return;
        }
        toast.success("Balasan cepat disimpan");
        setForm({ title: "", body: "" });
        setCreateOpen(false);
        load();
      } finally {
        setBusy(false);
      }
    };

    const remove = async (c: Canned) => {
      const ok = await confirm({
        title: "Hapus balasan cepat?",
        description: c.title,
        confirmLabel: "Hapus",
      });
      if (!ok) return;
      const r = await fetch(`/api/admin/support/canned/${c.id}`, { method: "DELETE" });
      const j = await r.json();
      if (!j.ok) {
        toast.error(j.error?.message ?? "Gagal menghapus");
        return;
      }
      toast.success("Balasan cepat dihapus");
      load();
    };

    return (
      <>
        <div className="mx-auto max-w-3xl space-y-6">
          <Link href="/admin/support" className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900">
            <ArrowLeft className="h-4 w-4" /> Kembali
          </Link>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="eyebrow">Support · Balasan cepat</p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-navy-900">Balasan cepat</h2>
              <p className="mt-1 text-sm text-slate-500">Template balasan yang bisa disisipkan ke percakapan tiket.</p>
            </div>
            <Button variant="clay" onClick={() => setCreateOpen(true)} className="rounded-xl">
              <Plus className="mr-2 h-4 w-4" /> Tambah
            </Button>
          </div>

          <div className="clay-sm overflow-hidden">
            {items === null ? (
              <div className="space-y-2 p-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-16 w-full" />
                ))}
              </div>
            ) : items.length === 0 ? (
              <div className="flex flex-col items-center p-12 text-center text-sm text-slate-500">
                <MessageSquareText className="mb-2 h-8 w-8 text-slate-300" />
                Belum ada balasan cepat.
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {items.map((c) => (
                  <li key={c.id} className="flex items-start justify-between gap-3 p-4">
                    <div className="min-w-0">
                      <p className="font-medium text-navy-900">{c.title}</p>
                      <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-600">{c.body}</p>
                    </div>
                    <button
                      onClick={() => remove(c)}
                      className="shrink-0 rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      aria-label="Hapus"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Tambah balasan cepat</DialogTitle>
              <DialogDescription>Template ini muncul di pemilih balasan cepat pada percakapan tiket.</DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label>Judul</Label>
                <Input
                  value={form.title}
                  onChange={(e) => setForm((s) => ({ ...s, title: e.target.value }))}
                  placeholder="Sapaan pembuka"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Isi</Label>
                <Textarea
                  rows={5}
                  value={form.body}
                  onChange={(e) => setForm((s) => ({ ...s, body: e.target.value }))}
                  placeholder="Halo, terima kasih telah menghubungi dukungan govista…"
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="ghost" onClick={() => setCreateOpen(false)} disabled={busy}>
                Batal
              </Button>
              <Button variant="clay" onClick={submit} disabled={busy}>
                {busy ? "Menyimpan…" : "Simpan"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </>
    );
  }

  CannedRepliesPage.getLayout = withDashboardLayout("Balasan cepat");
  ```

- [ ] **Step 6: Import the picker into the staff thread page**
  In `pages/admin/support/[id].tsx` (created in Task 9), add the import alongside the other `@/components/...` imports at the top of the file:
  ```tsx
  import { CannedReplyPicker } from "@/components/support/CannedReplyPicker";
  ```

- [ ] **Step 7: Render the picker in the staff reply composer**
  In `pages/admin/support/[id].tsx`, the staff reply composer (Task 9) holds the draft text in the `draft` / `setDraft` state and renders it via the composer `<Textarea>`. Insert the picker as a toolbar row immediately above that `<Textarea>`, so the composer block reads:
  ```tsx
  <div className="mb-2 flex items-center justify-end">
    <CannedReplyPicker onInsert={(body) => setDraft((d) => (d ? d + "\n\n" + body : body))} />
  </div>
  ```
  The `onInsert` callback appends the selected canned body to the existing draft (separated by a blank line) rather than replacing it, so a staff member can combine a template with typed text before sending.

- [ ] **Step 8: Verify types compile**
  Run: `npx tsc --noEmit`
  Expected: exit code 0 with no new errors referencing `lib/services/CannedReplyService.ts`, `pages/api/admin/support/canned/*`, `components/support/CannedReplyPicker.tsx`, `pages/admin/support/canned.tsx`, or `pages/admin/support/[id].tsx`.

- [ ] **Step 9: Commit**
  Run:
  ```bash
  git add lib/services/CannedReplyService.ts pages/api/admin/support/canned/index.ts pages/api/admin/support/canned/[id].ts components/support/CannedReplyPicker.tsx pages/admin/support/canned.tsx pages/admin/support/[id].tsx && git commit -m "Add support canned replies CRUD and staff composer insert" -m "Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
  ```

---

### Task 11: Vector similarity utilities + support reports

**Files:**
- Create: `lib/ai/vector.ts`
- Create: `tests/vector.test.ts`
- Create: `lib/services/SupportReportsService.ts`
- Create: `pages/api/admin/support/reports.ts`
- Create: `pages/admin/support/reports.tsx`
- Test: `tests/vector.test.ts`

**Interfaces:**
- Consumes: `SupportTicket` from `@/lib/db/models` (Task 1); `SystemConfigService.get`; `SUPPORT_TICKET_STATUSES`, `SUPPORT_TICKET_CATEGORIES`, `SupportTicketStatus`, `SupportTicketCategory` from `@/lib/db/types`; `Db.connect`, `ApiResponse`, `withMethod`, `AuthGuards.withPermission("tickets.handle")`, `PageGuards.requirePermission`; `withDashboardLayout`; UI: `StatBlock`, `Skeleton`. `computeSla` config key `support.sla_first_response_minutes` is reused here for the first-response hit-rate.
- Produces: pure `cosine` / `topK` (consumed later by Task 12 knowledge search), `SupportReportsService.report()`, `GET /api/admin/support/reports`, `/admin/support/reports` page.

- [ ] **Step 1: Create the pure vector utilities**
  Create `lib/ai/vector.ts`:
  ```ts
  export function cosine(a: number[], b: number[]): number {
    const n = Math.min(a.length, b.length);
    let dot = 0;
    let na = 0;
    let nb = 0;
    for (let i = 0; i < n; i += 1) {
      dot += a[i] * b[i];
      na += a[i] * a[i];
      nb += b[i] * b[i];
    }
    if (na === 0 || nb === 0) return 0;
    return dot / (Math.sqrt(na) * Math.sqrt(nb));
  }

  export function topK<T extends { embedding: number[] }>(
    query: number[],
    items: T[],
    k: number
  ): Array<{ item: T; score: number }> {
    return items
      .map((item) => ({ item, score: cosine(query, item.embedding) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, Math.max(0, k));
  }
  ```

- [ ] **Step 2: Create the unit test for the vector utilities**
  Create `tests/vector.test.ts`:
  ```ts
  import { describe, it, expect } from "vitest";
  import { cosine, topK } from "@/lib/ai/vector";

  describe("cosine", () => {
    it("returns 1 for identical vectors", () => {
      expect(cosine([1, 2, 3], [1, 2, 3])).toBeCloseTo(1, 10);
    });
    it("returns 0 for orthogonal vectors", () => {
      expect(cosine([1, 0], [0, 1])).toBeCloseTo(0, 10);
    });
    it("returns 0 when either vector is all zeros", () => {
      expect(cosine([0, 0], [1, 1])).toBe(0);
    });
    it("is scale-invariant", () => {
      expect(cosine([2, 0], [5, 0])).toBeCloseTo(1, 10);
    });
  });

  describe("topK", () => {
    it("orders items by descending similarity and limits to k", () => {
      const items = [
        { id: "a", embedding: [1, 0] },
        { id: "b", embedding: [0.9, 0.1] },
        { id: "c", embedding: [0, 1] },
      ];
      const out = topK([1, 0], items, 2);
      expect(out).toHaveLength(2);
      expect(out[0].item.id).toBe("a");
      expect(out[1].item.id).toBe("b");
      expect(out[0].score).toBeGreaterThanOrEqual(out[1].score);
    });
    it("returns an empty array when k is zero", () => {
      const items = [{ id: "a", embedding: [1, 0] }];
      expect(topK([1, 0], items, 0)).toHaveLength(0);
    });
  });
  ```

- [ ] **Step 3: Create the `SupportReportsService` aggregation class**
  Create `lib/services/SupportReportsService.ts`:
  ```ts
  import { SupportTicket } from "@/lib/db/models";
  import { SystemConfigService } from "@/lib/services/SystemConfigService";
  import {
    SUPPORT_TICKET_STATUSES,
    SUPPORT_TICKET_CATEGORIES,
    type SupportTicketStatus,
    type SupportTicketCategory,
  } from "@/lib/db/types";

  export type SupportReport = {
    totalTickets: number;
    averageCsat: number | null;
    csatCount: number;
    byStatus: Record<SupportTicketStatus, number>;
    byCategory: Record<SupportTicketCategory, number>;
    firstResponse: { measured: number; withinSla: number; hitRate: number | null };
  };

  export class SupportReportsService {
    static async report(): Promise<SupportReport> {
      const firstMin =
        Number(await SystemConfigService.get("support.sla_first_response_minutes", 120)) || 120;

      const [totalTickets, statusRows, categoryRows, csatRows, responded] = await Promise.all([
        SupportTicket.countDocuments({}),
        SupportTicket.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
        SupportTicket.aggregate([{ $group: { _id: "$category", count: { $sum: 1 } } }]),
        SupportTicket.aggregate([
          { $match: { "csat.rating": { $gte: 1 } } },
          { $group: { _id: null, avg: { $avg: "$csat.rating" }, count: { $sum: 1 } } },
        ]),
        SupportTicket.find({ firstResponseAt: { $ne: null } })
          .select("createdAt firstResponseAt")
          .lean(),
      ]);

      const byStatus = Object.fromEntries(
        SUPPORT_TICKET_STATUSES.map((s) => [s, 0])
      ) as Record<SupportTicketStatus, number>;
      for (const r of statusRows) {
        if (r._id in byStatus) byStatus[r._id as SupportTicketStatus] = r.count;
      }

      const byCategory = Object.fromEntries(
        SUPPORT_TICKET_CATEGORIES.map((c) => [c, 0])
      ) as Record<SupportTicketCategory, number>;
      for (const r of categoryRows) {
        if (r._id in byCategory) byCategory[r._id as SupportTicketCategory] = r.count;
      }

      const slaMs = firstMin * 60_000;
      let withinSla = 0;
      for (const t of responded) {
        const created = new Date(t.createdAt as Date).getTime();
        const first = new Date(t.firstResponseAt as Date).getTime();
        if (first - created <= slaMs) withinSla += 1;
      }
      const measured = responded.length;

      const csat = csatRows.length > 0 ? csatRows[0] : null;

      return {
        totalTickets,
        averageCsat: csat ? Math.round(csat.avg * 100) / 100 : null,
        csatCount: csat ? csat.count : 0,
        byStatus,
        byCategory,
        firstResponse: {
          measured,
          withinSla,
          hitRate: measured > 0 ? Math.round((withinSla / measured) * 1000) / 10 : null,
        },
      };
    }
  }
  ```

- [ ] **Step 4: Create the reports API route**
  Create `pages/api/admin/support/reports.ts`:
  ```ts
  import type { NextApiRequest, NextApiResponse } from "next";
  import { Db } from "@/lib/db/client";
  import { ApiResponse } from "@/lib/api/response";
  import { withMethod } from "@/lib/api/withMethod";
  import { AuthGuards } from "@/lib/auth/guards";
  import { SupportReportsService } from "@/lib/services/SupportReportsService";

  async function handler(_req: NextApiRequest, res: NextApiResponse) {
    await Db.connect();
    const report = await SupportReportsService.report();
    return ApiResponse.ok(res, report);
  }

  export default withMethod("GET", AuthGuards.withPermission("tickets.handle", handler));
  ```

- [ ] **Step 5: Create the reports page**
  Create `pages/admin/support/reports.tsx`:
  ```tsx
  import { useEffect, useState } from "react";
  import Link from "next/link";
  import type { GetServerSideProps } from "next";
  import { PageGuards } from "@/lib/auth/pageGuards";
  import { withDashboardLayout } from "@/lib/withDashboardLayout";
  import { StatBlock } from "@/components/ui/stat";
  import { Skeleton } from "@/components/ui/skeleton";
  import { ArrowLeft, Star, Timer, Ticket } from "lucide-react";
  import {
    SUPPORT_TICKET_STATUSES,
    SUPPORT_TICKET_CATEGORIES,
    type SupportTicketStatus,
    type SupportTicketCategory,
  } from "@/lib/db/types";

  type Report = {
    totalTickets: number;
    averageCsat: number | null;
    csatCount: number;
    byStatus: Record<SupportTicketStatus, number>;
    byCategory: Record<SupportTicketCategory, number>;
    firstResponse: { measured: number; withinSla: number; hitRate: number | null };
  };

  type Props = { email: string; name: string };

  export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
    const r = await PageGuards.requirePermission(ctx, "tickets.handle");
    if (!r.allowed) return { redirect: r.redirect };
    return { props: { email: r.viewer.email, name: r.viewer.fullName } };
  };

  const STATUS_LABEL: Record<SupportTicketStatus, string> = {
    bot: "Bot",
    open: "Terbuka",
    pending: "Menunggu",
    resolved: "Selesai",
    closed: "Ditutup",
  };

  const CATEGORY_LABEL: Record<SupportTicketCategory, string> = {
    akun_login: "Akun & Login",
    pembayaran: "Pembayaran",
    kyc: "KYC & Verifikasi",
    langganan_produk: "Langganan & Produk",
    lainnya: "Lainnya",
  };

  export default function SupportReportsPage() {
    const [data, setData] = useState<Report | null>(null);

    useEffect(() => {
      let aborted = false;
      fetch("/api/admin/support/reports")
        .then((r) => r.json())
        .then((j) => {
          if (!aborted) setData(j.ok ? j.data : null);
        })
        .catch(() => {});
      return () => {
        aborted = true;
      };
    }, []);

    return (
      <>
        <div className="mx-auto max-w-5xl space-y-6">
          <Link href="/admin/support" className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900">
            <ArrowLeft className="h-4 w-4" /> Kembali
          </Link>

          <div>
            <p className="eyebrow">Support · Laporan</p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-navy-900">Laporan dukungan</h2>
            <p className="mt-1 text-sm text-slate-500">Ringkasan CSAT, SLA respons pertama, dan sebaran tiket.</p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <StatBlock
              label="Total tiket"
              icon={<Ticket className="h-4 w-4" />}
              value={data === null ? <Skeleton className="h-8 w-16" /> : data.totalTickets}
            />
            <StatBlock
              label="Rata-rata CSAT"
              tone="success"
              icon={<Star className="h-4 w-4" />}
              value={
                data === null ? (
                  <Skeleton className="h-8 w-16" />
                ) : data.averageCsat === null ? (
                  "—"
                ) : (
                  data.averageCsat.toFixed(2)
                )
              }
              hint={data ? `${data.csatCount} penilaian` : undefined}
            />
            <StatBlock
              label="SLA respons pertama"
              tone="info"
              icon={<Timer className="h-4 w-4" />}
              value={
                data === null ? (
                  <Skeleton className="h-8 w-16" />
                ) : data.firstResponse.hitRate === null ? (
                  "—"
                ) : (
                  `${data.firstResponse.hitRate}%`
                )
              }
              hint={data ? `${data.firstResponse.withinSla}/${data.firstResponse.measured} tepat waktu` : undefined}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="clay-sm overflow-hidden">
              <div className="border-b border-slate-100 p-4">
                <h3 className="text-base font-semibold text-navy-900">Tiket per status</h3>
              </div>
              {data === null ? (
                <div className="space-y-2 p-4">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Skeleton key={i} className="h-9 w-full" />
                  ))}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <tbody className="divide-y divide-slate-100">
                      {SUPPORT_TICKET_STATUSES.map((s) => (
                        <tr key={s} className="hover:bg-slate-50">
                          <td className="p-3 text-slate-700">{STATUS_LABEL[s]}</td>
                          <td className="p-3 text-right font-mono tabular-nums text-navy-900">{data.byStatus[s]}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="clay-sm overflow-hidden">
              <div className="border-b border-slate-100 p-4">
                <h3 className="text-base font-semibold text-navy-900">Tiket per kategori</h3>
              </div>
              {data === null ? (
                <div className="space-y-2 p-4">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Skeleton key={i} className="h-9 w-full" />
                  ))}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <tbody className="divide-y divide-slate-100">
                      {SUPPORT_TICKET_CATEGORIES.map((c) => (
                        <tr key={c} className="hover:bg-slate-50">
                          <td className="p-3 text-slate-700">{CATEGORY_LABEL[c]}</td>
                          <td className="p-3 text-right font-mono tabular-nums text-navy-900">{data.byCategory[c]}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      </>
    );
  }

  SupportReportsPage.getLayout = withDashboardLayout("Laporan dukungan");
  ```

- [ ] **Step 6: Verify types compile**
  Run: `npx tsc --noEmit`
  Expected: exit code 0 with no new errors referencing `lib/ai/vector.ts`, `lib/services/SupportReportsService.ts`, `pages/api/admin/support/reports.ts`, or `pages/admin/support/reports.tsx`.

- [ ] **Step 7: Run the vector unit test**
  Run: `npm run test -- tests/vector.test.ts`
  Expected: vitest reports `tests/vector.test.ts` passing with 6 passing tests (cosine: identical=1, orthogonal=0, zero-vector=0, scale-invariant; topK: ordering+limit, k=0 empty), exit code 0.

- [ ] **Step 8: Commit**
  Run:
  ```bash
  git add lib/ai/vector.ts tests/vector.test.ts lib/services/SupportReportsService.ts pages/api/admin/support/reports.ts pages/admin/support/reports.tsx && git commit -m "Add cosine/topK vector utilities and support CSAT/SLA reports" -m "Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
  ```

---

### Task 12: Local embeddings + SupportKnowledge model + SupportKnowledgeService

**Files:**
- Modify: `package.json` (add `@xenova/transformers` dependency)
- Create: `lib/ai/embeddings.ts`
- Create: `lib/db/models/SupportKnowledge.ts`
- Modify: `lib/db/models/index.ts` (re-export SupportKnowledge)
- Create: `lib/services/SupportKnowledgeService.ts`

**Interfaces:**
- Consumes: `topK` from `lib/ai/vector.ts` (Task 11), `Db.connect()` from `@/lib/db/client`, Mongoose.
- Produces: `EMBEDDING_MODEL`, `Embeddings.embed(text)`; model `SupportKnowledge`; `SupportKnowledgeService.upsert/list/remove/search`.

- [ ] **Step 1: Install the transformers.js dependency (npm package only; the ONNX model is downloaded lazily at runtime ON THE SERVER, never here).**
```bash
cd /Users/rahmatjulizar/Documents/Wisnu/govista && npm install @xenova/transformers@^2.17.2
```

- [ ] **Step 2: Create `lib/ai/embeddings.ts`.**
```ts
import { pipeline, type FeatureExtractionPipeline } from "@xenova/transformers";

export const EMBEDDING_MODEL = "Xenova/multilingual-e5-small";

export class Embeddings {
  private static pipe: Promise<FeatureExtractionPipeline> | null = null;

  private static getPipe(): Promise<FeatureExtractionPipeline> {
    if (!this.pipe) {
      this.pipe = pipeline(
        "feature-extraction",
        EMBEDDING_MODEL
      ) as Promise<FeatureExtractionPipeline>;
    }
    return this.pipe;
  }

  static async embed(text: string): Promise<number[]> {
    const pipe = await this.getPipe();
    const output = await pipe(text, { pooling: "mean", normalize: true });
    return Array.from(output.data as Float32Array);
  }
}
```

- [ ] **Step 3: Create `lib/db/models/SupportKnowledge.ts`.**
```ts
import mongoose, { Schema, type Model, type HydratedDocument } from "mongoose";

export interface ISupportKnowledge {
  title: string;
  content: string;
  category?: string;
  isActive: boolean;
  embedding: number[];
  embeddingModel?: string;
  embeddedAt?: Date;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export type SupportKnowledgeDoc = HydratedDocument<ISupportKnowledge>;

const SupportKnowledgeSchema = new Schema<ISupportKnowledge>(
  {
    title: { type: String, required: true },
    content: { type: String, required: true },
    category: { type: String },
    isActive: { type: Boolean, default: true },
    embedding: { type: [Number], default: [] },
    embeddingModel: { type: String },
    embeddedAt: { type: Date },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true, collection: "support_knowledge" }
);

SupportKnowledgeSchema.index({ isActive: 1 });

export const SupportKnowledge: Model<ISupportKnowledge> =
  (mongoose.models.SupportKnowledge as Model<ISupportKnowledge>) ??
  mongoose.model<ISupportKnowledge>("SupportKnowledge", SupportKnowledgeSchema);
```

- [ ] **Step 4: Add the SupportKnowledge re-export at the end of `lib/db/models/index.ts`.**
```ts
export { SupportKnowledge } from "./SupportKnowledge";
export type { ISupportKnowledge, SupportKnowledgeDoc } from "./SupportKnowledge";
```

- [ ] **Step 5: Create `lib/services/SupportKnowledgeService.ts`.**
```ts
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
```

- [ ] **Step 6: Typecheck.**
```bash
cd /Users/rahmatjulizar/Documents/Wisnu/govista && npx tsc --noEmit
```
Expected: exit 0 (no errors). The `@xenova/transformers` types resolve after Step 1; `topK` resolves from Task 11's `lib/ai/vector.ts`.

- [ ] **Step 7: Commit.**
```bash
cd /Users/rahmatjulizar/Documents/Wisnu/govista && git add package.json package-lock.json lib/ai/embeddings.ts lib/db/models/SupportKnowledge.ts lib/db/models/index.ts lib/services/SupportKnowledgeService.ts && git commit -m "Add local embeddings, SupportKnowledge model and knowledge service" -m "Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 13: Knowledge admin API + page

**Files:**
- Create: `pages/api/admin/support/knowledge/index.ts`
- Create: `pages/api/admin/support/knowledge/[id].ts`
- Create: `pages/api/admin/support/knowledge/reembed.ts`
- Create: `pages/admin/support/knowledge.tsx`

**Interfaces:**
- Consumes: `SupportKnowledgeService` (Task 12), `AuthGuards.withPermission("tickets.handle", handler)`, `withMethod`, `ApiResponse`, `Db.connect()`, `AuditLog`, `PageGuards.requirePermission`, `withDashboardLayout`.
- Produces: routes `GET+POST /api/admin/support/knowledge` (GET with `?q=` returns semantic search hits, else full list), `PATCH+DELETE /api/admin/support/knowledge/[id]`, `POST /api/admin/support/knowledge/reembed`; page `/admin/support/knowledge`.

- [ ] **Step 1: Create `pages/api/admin/support/knowledge/index.ts`.**
```ts
import { z } from "zod";
import type { NextApiRequest, NextApiResponse } from "next";
import type { Session } from "next-auth";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { AuditLog } from "@/lib/db/models";
import { SupportKnowledgeService } from "@/lib/services/SupportKnowledgeService";

const CreateBody = z.object({
  title: z.string().min(1).max(200),
  content: z.string().min(1).max(5000),
  category: z.string().max(60).optional(),
  isActive: z.boolean().optional(),
});

async function handler(req: NextApiRequest, res: NextApiResponse, session: Session) {
  await Db.connect();

  if (req.method === "GET") {
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    if (q) {
      const results = await SupportKnowledgeService.search(q, 5);
      return ApiResponse.ok(res, { results });
    }
    const items = await SupportKnowledgeService.list();
    return ApiResponse.ok(res, { items });
  }

  const parsed = CreateBody.safeParse(req.body);
  if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());
  const item = await SupportKnowledgeService.upsert({ id: session.user.id }, parsed.data);
  await AuditLog.create({
    actorId: session.user.id,
    actorEmail: session.user.email ?? "",
    action: "support.knowledge_edit",
    metadata: { knowledgeId: item.id, op: "create" },
  });
  ApiResponse.ok(res, { item }, 201);
}

export default withMethod(["GET", "POST"], AuthGuards.withPermission("tickets.handle", handler));
```

- [ ] **Step 2: Create `pages/api/admin/support/knowledge/[id].ts`.**
```ts
import { z } from "zod";
import type { NextApiRequest, NextApiResponse } from "next";
import type { Session } from "next-auth";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { AuditLog } from "@/lib/db/models";
import { SupportKnowledgeService } from "@/lib/services/SupportKnowledgeService";

const PatchBody = z.object({
  title: z.string().min(1).max(200),
  content: z.string().min(1).max(5000),
  category: z.string().max(60).optional(),
  isActive: z.boolean().optional(),
});

async function handler(req: NextApiRequest, res: NextApiResponse, session: Session) {
  await Db.connect();
  const id = typeof req.query.id === "string" ? req.query.id : "";
  if (!id) return ApiResponse.error(res, "BAD_REQUEST", "Missing id", 400);

  if (req.method === "PATCH") {
    const parsed = PatchBody.safeParse(req.body);
    if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());
    const item = await SupportKnowledgeService.upsert({ id: session.user.id }, { id, ...parsed.data });
    await AuditLog.create({
      actorId: session.user.id,
      actorEmail: session.user.email ?? "",
      action: "support.knowledge_edit",
      metadata: { knowledgeId: id, op: "update" },
    });
    return ApiResponse.ok(res, { item });
  }

  await SupportKnowledgeService.remove(id);
  await AuditLog.create({
    actorId: session.user.id,
    actorEmail: session.user.email ?? "",
    action: "support.knowledge_edit",
    metadata: { knowledgeId: id, op: "delete" },
  });
  ApiResponse.ok(res, { deleted: true });
}

export default withMethod(["PATCH", "DELETE"], AuthGuards.withPermission("tickets.handle", handler));
```

- [ ] **Step 3: Create `pages/api/admin/support/knowledge/reembed.ts`.**
```ts
import type { NextApiRequest, NextApiResponse } from "next";
import type { Session } from "next-auth";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { AuditLog, SupportKnowledge } from "@/lib/db/models";
import { SupportKnowledgeService } from "@/lib/services/SupportKnowledgeService";

interface Row {
  _id: unknown;
  title: string;
  content: string;
  category?: string | null;
  isActive: boolean;
}

async function handler(_req: NextApiRequest, res: NextApiResponse, session: Session) {
  await Db.connect();
  const rows = await SupportKnowledge.find({}).lean<Row[]>();
  let count = 0;
  for (const row of rows) {
    await SupportKnowledgeService.upsert(
      { id: session.user.id },
      {
        id: String(row._id),
        title: row.title,
        content: row.content,
        category: row.category ?? undefined,
        isActive: row.isActive,
      }
    );
    count += 1;
  }
  await AuditLog.create({
    actorId: session.user.id,
    actorEmail: session.user.email ?? "",
    action: "support.knowledge_edit",
    metadata: { op: "reembed", count },
  });
  ApiResponse.ok(res, { reembedded: count });
}

export default withMethod("POST", AuthGuards.withPermission("tickets.handle", handler));
```

- [ ] **Step 4: Create `pages/admin/support/knowledge.tsx`.**
```tsx
import { useEffect, useState } from "react";
import type { GetServerSideProps } from "next";
import toast from "react-hot-toast";
import { PageGuards } from "@/lib/auth/pageGuards";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { SUPPORT_TICKET_CATEGORIES, type SupportTicketCategory } from "@/lib/db/types";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { useConfirm } from "@/components/ui/confirm-dialog";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { Plus, Pencil, Trash2, RefreshCw, Search } from "lucide-react";

type KnowledgeItem = {
  id: string;
  title: string;
  content: string;
  category: string | null;
  isActive: boolean;
  embedded: boolean;
  embeddedAt: string | null;
  updatedAt: string;
};

type SearchHit = { id: string; title: string; content: string; score: number };
type Props = { email: string; name: string };

const CATEGORY_LABELS: Record<SupportTicketCategory, string> = {
  akun_login: "Akun & Login",
  pembayaran: "Pembayaran",
  kyc: "KYC & Verifikasi",
  langganan_produk: "Langganan & Produk",
  lainnya: "Lainnya",
};

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const result = await PageGuards.requirePermission(ctx, "tickets.handle");
  if (!result.allowed) return { redirect: result.redirect };
  return { props: { email: result.viewer.email, name: result.viewer.fullName } };
};

export default function AdminSupportKnowledgePage() {
  const confirm = useConfirm();
  const [items, setItems] = useState<KnowledgeItem[] | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<KnowledgeItem | null>(null);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [category, setCategory] = useState<string>("");
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [reembedding, setReembedding] = useState(false);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const [searching, setSearching] = useState(false);

  const load = async () => {
    setItems(null);
    const r = await fetch("/api/admin/support/knowledge");
    const j = await r.json();
    if (j.ok) setItems(j.data.items);
    else toast.error(j.error?.message ?? "Gagal memuat");
  };

  useEffect(() => {
    load();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setTitle("");
    setContent("");
    setCategory("");
    setIsActive(true);
    setDialogOpen(true);
  };

  const openEdit = (item: KnowledgeItem) => {
    setEditing(item);
    setTitle(item.title);
    setContent(item.content);
    setCategory(item.category ?? "");
    setIsActive(item.isActive);
    setDialogOpen(true);
  };

  const save = async () => {
    if (!title.trim() || !content.trim()) {
      toast.error("Judul dan konten wajib diisi");
      return;
    }
    setSaving(true);
    const body = {
      title: title.trim(),
      content: content.trim(),
      category: category || undefined,
      isActive,
    };
    const url = editing
      ? `/api/admin/support/knowledge/${editing.id}`
      : "/api/admin/support/knowledge";
    const method = editing ? "PATCH" : "POST";
    const r = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const j = await r.json();
    setSaving(false);
    if (j.ok) {
      toast.success(editing ? "Entri diperbarui" : "Entri ditambahkan");
      setDialogOpen(false);
      load();
    } else {
      toast.error(j.error?.message ?? "Gagal menyimpan");
    }
  };

  const remove = async (item: KnowledgeItem) => {
    const ok = await confirm({
      title: "Hapus entri",
      description: `Hapus "${item.title}" dari basis pengetahuan?`,
      confirmText: "Hapus",
      tone: "danger",
    });
    if (!ok) return;
    const r = await fetch(`/api/admin/support/knowledge/${item.id}`, { method: "DELETE" });
    const j = await r.json();
    if (j.ok) {
      toast.success("Entri dihapus");
      load();
    } else {
      toast.error(j.error?.message ?? "Gagal menghapus");
    }
  };

  const reembed = async () => {
    setReembedding(true);
    const r = await fetch("/api/admin/support/knowledge/reembed", { method: "POST" });
    const j = await r.json();
    setReembedding(false);
    if (j.ok) {
      toast.success(`Re-embed ${j.data.reembedded} entri`);
      load();
    } else {
      toast.error(j.error?.message ?? "Gagal re-embed");
    }
  };

  const runSearch = async () => {
    if (!query.trim()) return;
    setSearching(true);
    setHits(null);
    const r = await fetch(`/api/admin/support/knowledge?q=${encodeURIComponent(query.trim())}`);
    const j = await r.json();
    setSearching(false);
    if (j.ok) setHits(j.data.results);
    else toast.error(j.error?.message ?? "Gagal mencari");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-navy-900">Basis Pengetahuan</h1>
          <p className="text-sm text-zinc-500">
            Materi FAQ yang dipakai bot untuk menjawab tiket dukungan.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={reembed} disabled={reembedding}>
            <RefreshCw className={reembedding ? "mr-2 h-4 w-4 animate-spin" : "mr-2 h-4 w-4"} />
            Re-embed
          </Button>
          <Button onClick={openCreate}>
            <Plus className="mr-2 h-4 w-4" />
            Tambah entri
          </Button>
        </div>
      </div>

      <Card variant="glass" className="p-4">
        <Label htmlFor="kb-search" className="mb-2 block">
          Uji pencarian
        </Label>
        <div className="flex flex-wrap gap-2">
          <Input
            id="kb-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ketik pertanyaan pengguna, mis. cara daftar akun"
            onKeyDown={(e) => {
              if (e.key === "Enter") runSearch();
            }}
            className="flex-1 min-w-[220px]"
          />
          <Button variant="outline" onClick={runSearch} disabled={searching}>
            <Search className="mr-2 h-4 w-4" />
            Cari
          </Button>
        </div>
        {searching && <Skeleton className="mt-3 h-16 w-full" />}
        {hits && hits.length === 0 && (
          <p className="mt-3 text-sm text-zinc-500">
            Tidak ada hasil. Pastikan entri sudah di-embed di server (tombol Re-embed).
          </p>
        )}
        {hits && hits.length > 0 && (
          <ul className="mt-3 space-y-2">
            {hits.map((h) => (
              <li key={h.id} className="rounded-lg border border-zinc-200 bg-white/60 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-navy-900">{h.title}</span>
                  <Badge variant="info" className="tabular-nums">
                    {h.score.toFixed(3)}
                  </Badge>
                </div>
                <p className="mt-1 line-clamp-2 text-sm text-zinc-600">{h.content}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {items === null ? (
        <div className="space-y-2">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      ) : items.length === 0 ? (
        <Card variant="muted" className="p-8 text-center">
          <p className="text-sm text-zinc-500">Belum ada entri. Tambah materi FAQ pertama.</p>
        </Card>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b border-zinc-200 text-left text-xs uppercase tracking-wide text-zinc-500">
                <th className="py-2 pr-3">Judul</th>
                <th className="py-2 pr-3">Kategori</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 pr-3">Embed</th>
                <th className="py-2 pr-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id} className="border-b border-zinc-100 align-top">
                  <td className="py-3 pr-3">
                    <div className="font-medium text-navy-900">{item.title}</div>
                    <div className="mt-0.5 line-clamp-2 text-xs text-zinc-500">{item.content}</div>
                  </td>
                  <td className="py-3 pr-3">
                    {item.category
                      ? CATEGORY_LABELS[item.category as SupportTicketCategory] ?? item.category
                      : "—"}
                  </td>
                  <td className="py-3 pr-3">
                    <Badge variant={item.isActive ? "success" : "neutral"}>
                      {item.isActive ? "Aktif" : "Nonaktif"}
                    </Badge>
                  </td>
                  <td className="py-3 pr-3">
                    <Badge variant={item.embedded ? "info" : "warning"}>
                      {item.embedded ? "Ya" : "Belum"}
                    </Badge>
                  </td>
                  <td className="py-3 pr-3">
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" size="sm" onClick={() => openEdit(item)}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => remove(item)}>
                        <Trash2 className="h-4 w-4 text-rose-600" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? "Ubah entri" : "Tambah entri"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label htmlFor="kb-title" className="mb-1 block">
                Judul
              </Label>
              <Input
                id="kb-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="mis. Cara mendaftar akun"
              />
            </div>
            <div>
              <Label htmlFor="kb-content" className="mb-1 block">
                Konten jawaban
              </Label>
              <Textarea
                id="kb-content"
                value={content}
                onChange={(e) => setContent(e.target.value)}
                rows={6}
                placeholder="Tulis jawaban ringkas yang akurat untuk pengguna."
              />
            </div>
            <div>
              <Label htmlFor="kb-category" className="mb-1 block">
                Kategori
              </Label>
              <select
                id="kb-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">Tanpa kategori</option>
                {SUPPORT_TICKET_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_LABELS[c]}
                  </option>
                ))}
              </select>
            </div>
            <label className="flex items-center gap-2 text-sm text-zinc-700">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-4 w-4 rounded border-zinc-300"
              />
              Aktif (dipakai bot)
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Batal
            </Button>
            <Button onClick={save} disabled={saving}>
              {saving ? "Menyimpan…" : "Simpan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

AdminSupportKnowledgePage.getLayout = withDashboardLayout("Basis Pengetahuan");
```

- [ ] **Step 5: Typecheck.**
```bash
cd /Users/rahmatjulizar/Documents/Wisnu/govista && npx tsc --noEmit
```
Expected: exit 0. Confirm `useConfirm`, `Card`/`Badge`/`Dialog`/`Input`/`Textarea` prop shapes match; if a `size`/`tone`/`variant` prop is rejected, adjust to the value the component actually exposes (see `components/ui/*`).

- [ ] **Step 6: Commit.**
```bash
cd /Users/rahmatjulizar/Documents/Wisnu/govista && git add pages/api/admin/support/knowledge pages/admin/support/knowledge.tsx && git commit -m "Add knowledge base admin API and management page" -m "Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 14: Seed script for support knowledge base (no embeddings)

**Files:**
- Create: `scripts/seed-support-knowledge.mjs`

**Interfaces:**
- Consumes: `.env.local` (`MONGODB_URI`, `MONGODB_DB`), `mongoose`, `support_knowledge` + `user` collections.
- Produces: 6 curated govista FAQ rows with `embedding: []`, `embeddedAt: null` (embedding generated later on the server via `POST /api/admin/support/knowledge/reembed`). Idempotent by `title`.

- [ ] **Step 1: Create `scripts/seed-support-knowledge.mjs`.**
```js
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

const userColl = db.collection("user");
const owner =
  (await userColl.findOne({ email: "admin@govista.local" })) ??
  (await userColl.findOne({ role: "super_admin" }));
if (!owner) {
  console.error("No super_admin user found. Run scripts/seed.mjs first.");
  await mongoose.disconnect();
  process.exit(1);
}

const ENTRIES = [
  {
    title: "Cara mendaftar akun govista",
    category: "akun_login",
    content:
      "Untuk mendaftar, buka halaman registrasi govista dan isi nama, email, serta nomor WhatsApp aktif. Jika Anda diundang oleh agen atau koordinator, masukkan kode referral mereka pada kolom yang tersedia agar akun langsung terhubung. Setelah mengisi formulir, Anda akan menerima email aktivasi.",
  },
  {
    title: "Aktivasi akun lewat email",
    category: "akun_login",
    content:
      "Setelah mendaftar, cek kotak masuk email (termasuk folder Spam) untuk tautan aktivasi dari govista. Klik tautan tersebut untuk mengaktifkan akun. Tautan berlaku terbatas; jika kedaluwarsa, minta kirim ulang email aktivasi dari halaman login.",
  },
  {
    title: "Lupa password",
    category: "akun_login",
    content:
      "Jika lupa password, klik 'Lupa password' di halaman login, masukkan email terdaftar, lalu ikuti tautan reset yang dikirim ke email Anda. Buat password baru yang kuat. Tautan reset hanya berlaku sementara demi keamanan.",
  },
  {
    title: "Pembayaran via transfer manual BCA",
    category: "pembayaran",
    content:
      "Pembayaran dapat dilakukan lewat transfer manual ke rekening BCA a.n. Vistamaju Penasihat Berjangka. Transfer sesuai nominal yang tertera pada tagihan, lalu unggah bukti pembayaran melalui portal. Admin akan memverifikasi pembayaran dalam 1x24 jam kerja.",
  },
  {
    title: "Cek status verifikasi KYC",
    category: "kyc",
    content:
      "Status KYC dapat dilihat pada dashboard akun Anda. Setelah mengunggah dokumen (KTP dan data pendukung), status akan berubah menjadi 'Menunggu Verifikasi'. Tim akan meninjau dokumen; jika ada yang kurang jelas Anda akan diminta mengunggah ulang. Verifikasi biasanya selesai dalam beberapa hari kerja.",
  },
  {
    title: "Cara berlangganan paket layanan",
    category: "langganan_produk",
    content:
      "Untuk berlangganan, buka menu paket layanan, pilih paket yang sesuai kebutuhan Anda, lalu lanjutkan ke pembayaran. Setelah pembayaran terverifikasi, langganan aktif dan Anda memperoleh akses ke konten serta sinyal sesuai paket. Masa berlaku langganan tampil di dashboard.",
  },
];

const coll = db.collection("support_knowledge");
let inserted = 0;
for (const e of ENTRIES) {
  const existing = await coll.findOne({ title: e.title });
  if (existing) {
    console.log(`- Knowledge "${e.title}" exists, skipped`);
    continue;
  }
  await coll.insertOne({
    title: e.title,
    content: e.content,
    category: e.category,
    isActive: true,
    embedding: [],
    embeddedAt: null,
    createdBy: owner._id,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  inserted += 1;
  console.log(`✓ Seeded knowledge "${e.title}"`);
}

console.log(`Inserted ${inserted} new knowledge entries. Run the re-embed endpoint on the server to generate embeddings.`);
await mongoose.disconnect();
console.log("Done.");
```

- [ ] **Step 2: Syntax check (no DB, no embeddings — server-only AI is never invoked here).**
```bash
cd /Users/rahmatjulizar/Documents/Wisnu/govista && node --check scripts/seed-support-knowledge.mjs
```
Expected: exit 0, no output.

- [ ] **Step 3: Commit.**
```bash
cd /Users/rahmatjulizar/Documents/Wisnu/govista && git add scripts/seed-support-knowledge.mjs && git commit -m "Add idempotent support knowledge seed script without embeddings" -m "Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 15: Local LLM adapter (ollama) — `lib/ai/llm.ts` + env

**Files:**
- Create: `lib/ai/llm.ts`
- Modify: `lib/env.ts`
- Test: `tests/ollama-parse.test.ts`

**Interfaces:**
- Consumes: `env.OLLAMA_BASE_URL`, `env.OLLAMA_MODEL` from `@/lib/env`; Web `fetch` + `ReadableStream` (Node 18+ under `next start`).
- Produces: `LlmMessage`, `LlmClient`, `OllamaClient`, `getLlm()`, and pure `extractDelta(line)` for `@/lib/ai/llm`.

- [ ] **Step 1: Add ollama env vars to the schema.** Modify `lib/env.ts`.

Before:
```ts
  CRON_SECRET: z.string().optional().default(""),

  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
```
After:
```ts
  CRON_SECRET: z.string().optional().default(""),

  OLLAMA_BASE_URL: z.string().optional().default("http://127.0.0.1:11434"),
  OLLAMA_MODEL: z.string().optional().default("qwen2.5:3b-instruct"),

  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
```

- [ ] **Step 2: Create the adapter.** Write `lib/ai/llm.ts`.
```ts
import { env } from "@/lib/env";

export interface LlmMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface LlmGenerateOpts {
  maxTokens?: number;
  signal?: AbortSignal;
}

export interface LlmClient {
  generateStream(messages: LlmMessage[], opts?: LlmGenerateOpts): AsyncIterable<string>;
}

export function extractDelta(line: string): string {
  const trimmed = line.trim();
  if (!trimmed) return "";
  try {
    const obj = JSON.parse(trimmed) as { message?: { content?: unknown } };
    const content = obj?.message?.content;
    return typeof content === "string" ? content : "";
  } catch {
    return "";
  }
}

export class OllamaClient implements LlmClient {
  async *generateStream(messages: LlmMessage[], opts?: LlmGenerateOpts): AsyncIterable<string> {
    const body: Record<string, unknown> = {
      model: env.OLLAMA_MODEL,
      messages,
      stream: true,
    };
    if (opts?.maxTokens) body.options = { num_predict: opts.maxTokens };

    const res = await fetch(`${env.OLLAMA_BASE_URL}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: opts?.signal,
    });
    if (!res.ok || !res.body) throw new Error(`ollama http ${res.status}`);

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let idx = buffer.indexOf("\n");
      while (idx >= 0) {
        const line = buffer.slice(0, idx);
        buffer = buffer.slice(idx + 1);
        const delta = extractDelta(line);
        if (delta) yield delta;
        idx = buffer.indexOf("\n");
      }
    }
    const tail = extractDelta(buffer);
    if (tail) yield tail;
  }
}

let client: LlmClient | null = null;

export function getLlm(): LlmClient {
  if (!client) client = new OllamaClient();
  return client;
}
```

- [ ] **Step 3: Unit-test the pure parser.** Write `tests/ollama-parse.test.ts`.
```ts
import { describe, it, expect } from "vitest";
import { extractDelta } from "@/lib/ai/llm";

describe("extractDelta", () => {
  it("returns the message content of a streaming NDJSON line", () => {
    const line = JSON.stringify({ message: { role: "assistant", content: "Halo" }, done: false });
    expect(extractDelta(line)).toBe("Halo");
  });

  it("returns empty string for a done line without content", () => {
    const line = JSON.stringify({ message: { role: "assistant", content: "" }, done: true });
    expect(extractDelta(line)).toBe("");
  });

  it("returns empty string for a blank line", () => {
    expect(extractDelta("")).toBe("");
    expect(extractDelta("   ")).toBe("");
  });

  it("returns empty string for malformed JSON", () => {
    expect(extractDelta("{not json")).toBe("");
  });

  it("returns empty string when message.content is missing or not a string", () => {
    expect(extractDelta(JSON.stringify({ done: true }))).toBe("");
    expect(extractDelta(JSON.stringify({ message: { content: 5 } }))).toBe("");
  });
});
```

- [ ] **Step 4: Verify types.** Run:
```
npx tsc --noEmit
```
Expected: exit 0, no output.

- [ ] **Step 5: Verify the parser test.** Run:
```
npm run test -- tests/ollama-parse.test.ts
```
Expected: `Test Files  1 passed (1)` and `Tests  5 passed (5)`.

- [ ] **Step 6: Commit.** Run:
```
git add lib/ai/llm.ts lib/env.ts tests/ollama-parse.test.ts && git commit -m "Add ollama LLM streaming adapter and env vars" -m "Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 16: `SupportBotService` (local RAG orchestration) + wire into `postMessage`

**Files:**
- Create: `lib/services/SupportBotService.ts`
- Modify: `lib/services/SupportTicketService.ts`

**Interfaces:**
- Consumes: `SystemConfigService.get` (`support.bot.enabled`/`min_score`/`max_concurrency`/`timeout_ms`), `SupportKnowledgeService.search(queryText,k)` (Task 12), `getLlm()`/`LlmMessage` (Task 15), `SupportMessage`/`SupportTicket` models (Task 1), `Db.connect()`.
- Produces: `SupportBotService.reply(ticketId, userText): Promise<void>` (never throws); the real fire-and-forget bot call inside `SupportTicketService.postMessage`.

- [ ] **Step 1: Create the bot service.** Write `lib/services/SupportBotService.ts`.
```ts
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
```

- [ ] **Step 2: Wire the real fire-and-forget call into `postMessage`.** Modify `lib/services/SupportTicketService.ts`. Locate the guarded dynamic-import block Task 2 left at the end of `postMessage` (it awaits the import so it blocks the response) and make it non-blocking so the user's `MessageDto` returns immediately while the bot streams in the background.

Before:
```ts
    if (ticket.status === "bot" && sender.role === "user") {
      const botEnabled = await SystemConfigService.get("support.bot.enabled");
      if (botEnabled) {
        try {
          const mod = await import("@/lib/services/SupportBotService");
          await mod.SupportBotService.reply(ticketId, input.body);
        } catch {}
      }
    }
```
After:
```ts
    if (ticket.status === "bot" && sender.role === "user") {
      const botEnabled = await SystemConfigService.get("support.bot.enabled");
      if (botEnabled) {
        void import("@/lib/services/SupportBotService")
          .then((mod) => mod.SupportBotService.reply(ticketId, input.body))
          .catch(() => {});
      }
    }
  }
```
Note: the trailing `}` above is the existing `postMessage` closing brace — do not add a second one. If the block Task 2 wrote differs textually, keep its condition and only change the `await import(...).reply` into the fire-and-forget `void import(...).then(...).catch(...)` form; the invariant is that `postMessage` must not await `SupportBotService.reply`.

- [ ] **Step 3: Verify types.** Run:
```
npx tsc --noEmit
```
Expected: exit 0, no output. (No LLM/embeddings run — the bot code is only type-checked.)

- [ ] **Step 4: Commit.** Run:
```
git add lib/services/SupportBotService.ts lib/services/SupportTicketService.ts && git commit -m "Add SupportBotService RAG orchestration and wire non-blocking bot reply" -m "Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 17: Notification types, audit actions, templates, sidebar, config seed

**Files:**
- Modify: `lib/db/models/UserNotification.ts`
- Modify: `lib/db/models/AuditLog.ts`
- Modify: `lib/email/templates.ts`
- Modify: `components/dashboard/Sidebar.tsx`
- Create: `scripts/seed-support.mjs`

**Interfaces:**
- Consumes: existing `NOTIF_TYPES`/`AUDIT_ACTIONS` arrays; `EmailTemplates`/`WhatsAppTemplates` classes; `ROLE_GROUPS` in Sidebar; `.env.local` MONGODB vars.
- Produces: 3 notif types, 3 audit actions, 6 support email/WA template methods, "Bantuan"/"Support" nav entries, `scripts/seed-support.mjs`.

- [ ] **Step 1: Add the 3 support notification types.** Modify `lib/db/models/UserNotification.ts`. Coordinate note: Task 2/13 may already have appended some of these (they fire `support_ticket_created`/`support_reply`/`support_resolved`); the array below is the target union — do NOT duplicate any entry already present.

Before:
```ts
  "agent_registered",
  "package_content_published",
  "info",
] as const;
```
After:
```ts
  "agent_registered",
  "package_content_published",
  "support_ticket_created",
  "support_reply",
  "support_resolved",
  "info",
] as const;
```

- [ ] **Step 2: Add the 3 support audit actions.** Modify `lib/db/models/AuditLog.ts`. Coordinate note: idempotent — Task 2/13 may already have appended some of these; the array below is the target union, do NOT duplicate.

Before:
```ts
  "commission.approve",
  "commission.mark_paid",
  "commission.cancel",
] as const;
```
After:
```ts
  "commission.approve",
  "commission.mark_paid",
  "commission.cancel",
  "support.assign",
  "support.status_change",
  "support.knowledge_edit",
] as const;
```

- [ ] **Step 3: Add support email templates.** Modify `lib/email/templates.ts`. Insert the three methods into the `EmailTemplates` class, right before its closing `}` (after the `kycRejected` method).

Before:
```ts
  static kycRejected(vars: {
    fullName: string;
    rejectionReason: string;
    rejectedDocs: string;
    retryUrl: string;
  }) {
    return {
      subject: "KYC perlu diperbaiki",
      html: render(KYC_REJECTED_HTML, vars),
      text: render(KYC_REJECTED_TEXT, vars),
    };
  }
}
```
After:
```ts
  static kycRejected(vars: {
    fullName: string;
    rejectionReason: string;
    rejectedDocs: string;
    retryUrl: string;
  }) {
    return {
      subject: "KYC perlu diperbaiki",
      html: render(KYC_REJECTED_HTML, vars),
      text: render(KYC_REJECTED_TEXT, vars),
    };
  }

  static supportReply(vars: {
    fullName: string;
    ticketNo: string;
    subject: string;
    threadUrl: string;
  }) {
    const html = `<!doctype html>
<html><body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #0f172a;">
  <h1 style="color: #0369a1; font-size: 24px; margin-bottom: 8px;">Balasan baru pada tiket ${vars.ticketNo}</h1>
  <p>Halo <strong>${vars.fullName}</strong>,</p>
  <p>Ada balasan baru pada tiket dukungan Anda <strong>${vars.subject}</strong>.</p>
  <p style="margin: 24px 0;">
    <a href="${vars.threadUrl}" style="display: inline-block; background: #0ea5e9; color: white; padding: 12px 24px; border-radius: 6px; text-decoration: none; font-weight: 600;">Buka percakapan</a>
  </p>
</body></html>`;
    const text = `Halo ${vars.fullName},\n\nAda balasan baru pada tiket ${vars.ticketNo} (${vars.subject}).\nBuka: ${vars.threadUrl}`;
    return { subject: `Balasan tiket ${vars.ticketNo}`, html, text };
  }

  static supportTicketCreated(vars: {
    ticketNo: string;
    subject: string;
    category: string;
    clientName: string;
    queueUrl: string;
  }) {
    const html = `<!doctype html>
<html><body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #0f172a;">
  <h1 style="color: #0369a1; font-size: 24px; margin-bottom: 8px;">Tiket dukungan baru — ${vars.ticketNo}</h1>
  <p>Tiket baru dari <strong>${vars.clientName}</strong> perlu ditangani.</p>
  <table style="width:100%; border-collapse:collapse; margin: 16px 0; font-size: 14px;">
    <tr><td style="padding:6px 0; color:#64748b;">No. Tiket</td><td style="padding:6px 0; font-weight:600; text-align:right;">${vars.ticketNo}</td></tr>
    <tr><td style="padding:6px 0; color:#64748b;">Subjek</td><td style="padding:6px 0; font-weight:600; text-align:right;">${vars.subject}</td></tr>
    <tr><td style="padding:6px 0; color:#64748b;">Kategori</td><td style="padding:6px 0; font-weight:600; text-align:right;">${vars.category}</td></tr>
  </table>
  <p style="margin: 24px 0;">
    <a href="${vars.queueUrl}" style="display: inline-block; background: #0ea5e9; color: white; padding: 12px 24px; border-radius: 6px; text-decoration: none; font-weight: 600;">Buka antrean</a>
  </p>
</body></html>`;
    const text = `Tiket baru ${vars.ticketNo} dari ${vars.clientName}: ${vars.subject} [${vars.category}].\nAntrean: ${vars.queueUrl}`;
    return { subject: `Tiket baru ${vars.ticketNo} — ${vars.subject}`, html, text };
  }

  static supportResolved(vars: {
    fullName: string;
    ticketNo: string;
    subject: string;
    threadUrl: string;
  }) {
    const html = `<!doctype html>
<html><body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #0f172a;">
  <h1 style="color: #047857; font-size: 24px; margin-bottom: 8px;">Tiket ${vars.ticketNo} selesai</h1>
  <p>Halo <strong>${vars.fullName}</strong>,</p>
  <p>Tiket dukungan Anda <strong>${vars.subject}</strong> telah kami tandai selesai. Beri penilaian atas layanan kami:</p>
  <p style="margin: 24px 0;">
    <a href="${vars.threadUrl}" style="display: inline-block; background: #0ea5e9; color: white; padding: 12px 24px; border-radius: 6px; text-decoration: none; font-weight: 600;">Beri penilaian</a>
  </p>
</body></html>`;
    const text = `Halo ${vars.fullName},\n\nTiket ${vars.ticketNo} (${vars.subject}) telah selesai.\nBeri penilaian: ${vars.threadUrl}`;
    return { subject: `Tiket ${vars.ticketNo} selesai`, html, text };
  }
}
```

- [ ] **Step 4: Add support WhatsApp templates.** Modify `lib/email/templates.ts`. Insert the three methods into the `WhatsAppTemplates` class, before its closing `}` (after `purchaseManualRejected`).

Before:
```ts
  static purchaseManualRejected(
    fullName: string,
    purchaseNo: string,
    reason: string,
    retryUrl: string
  ): string {
    return `Halo ${fullName}, bukti transfer *${purchaseNo}* belum dapat kami verifikasi.\n\nCatatan: ${reason}\n\nLihat: ${retryUrl}`;
  }
}
```
After:
```ts
  static purchaseManualRejected(
    fullName: string,
    purchaseNo: string,
    reason: string,
    retryUrl: string
  ): string {
    return `Halo ${fullName}, bukti transfer *${purchaseNo}* belum dapat kami verifikasi.\n\nCatatan: ${reason}\n\nLihat: ${retryUrl}`;
  }

  static supportReply(fullName: string, ticketNo: string, subject: string, threadUrl: string): string {
    return `Halo ${fullName}, ada balasan baru pada tiket *${ticketNo}* (${subject}).\n\nBuka: ${threadUrl}`;
  }

  static supportTicketCreated(ticketNo: string, clientName: string, subject: string, queueUrl: string): string {
    return `Tiket dukungan baru *${ticketNo}* dari ${clientName}: ${subject}.\n\nAntrean: ${queueUrl}`;
  }

  static supportResolved(fullName: string, ticketNo: string, subject: string, threadUrl: string): string {
    return `Halo ${fullName}, tiket *${ticketNo}* (${subject}) telah *selesai*. Beri penilaian Anda: ${threadUrl}`;
  }
}
```

- [ ] **Step 5: Import the two new icons in the Sidebar.** Modify `components/dashboard/Sidebar.tsx`.

Before:
```ts
  CandlestickChart,
  HandCoins,
  UserCog,
  type LucideIcon,
} from "lucide-react";
```
After:
```ts
  CandlestickChart,
  HandCoins,
  UserCog,
  LifeBuoy,
  Headset,
  type LucideIcon,
} from "lucide-react";
```

- [ ] **Step 6: Add "Bantuan" to the client "Lainnya" group.** Modify `components/dashboard/Sidebar.tsx`.

Before:
```ts
  {
    label: "Lainnya",
    items: [
      { label: "Pialang", href: "/dashboard/brokers", icon: Building2 },
      { label: "Profil", href: "/dashboard/profile", icon: UserCircle },
    ],
  },
];
```
After:
```ts
  {
    label: "Lainnya",
    items: [
      { label: "Pialang", href: "/dashboard/brokers", icon: Building2 },
      { label: "Bantuan", href: "/dashboard/support", icon: LifeBuoy },
      { label: "Profil", href: "/dashboard/profile", icon: UserCircle },
    ],
  },
];
```

- [ ] **Step 7: Add "Support" to the CS group.** Modify `components/dashboard/Sidebar.tsx`.

Before:
```ts
const CS_GROUPS: NavGroup[] = [
  {
    label: "Operasional",
    items: [
      { label: "Review KYC", href: "/admin/kyc", icon: ShieldCheck },
      { label: "Pembelian", href: "/admin/purchases", icon: Receipt },
      { label: "Pengguna", href: "/admin/users", icon: Users },
    ],
  },
];
```
After:
```ts
const CS_GROUPS: NavGroup[] = [
  {
    label: "Operasional",
    items: [
      { label: "Support", href: "/admin/support", icon: Headset },
      { label: "Review KYC", href: "/admin/kyc", icon: ShieldCheck },
      { label: "Pembelian", href: "/admin/purchases", icon: Receipt },
      { label: "Pengguna", href: "/admin/users", icon: Users },
    ],
  },
];
```

- [ ] **Step 8: Add "Support" to the super_admin "Operasional" group.** Modify `components/dashboard/Sidebar.tsx`.

Before:
```ts
    label: "Operasional",
    items: [
      { label: "Review KYC", href: "/admin/kyc", icon: ShieldCheck },
      { label: "Pembelian", href: "/admin/purchases", icon: Receipt },
      { label: "Pengguna", href: "/admin/users", icon: Users },
      { label: "User WPA", href: "/admin/user-wpa", icon: IdCard },
      { label: "Voucher", href: "/admin/vouchers", icon: Ticket },
    ],
  },
```
After:
```ts
    label: "Operasional",
    items: [
      { label: "Support", href: "/admin/support", icon: Headset },
      { label: "Review KYC", href: "/admin/kyc", icon: ShieldCheck },
      { label: "Pembelian", href: "/admin/purchases", icon: Receipt },
      { label: "Pengguna", href: "/admin/users", icon: Users },
      { label: "User WPA", href: "/admin/user-wpa", icon: IdCard },
      { label: "Voucher", href: "/admin/vouchers", icon: Ticket },
    ],
  },
```

- [ ] **Step 9: Create the support config seed.** Write `scripts/seed-support.mjs` (mirrors `scripts/seed.mjs` env-load; idempotent per key).
```js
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
```

- [ ] **Step 10: Verify types.** Run:
```
npx tsc --noEmit
```
Expected: exit 0, no output.

- [ ] **Step 11: Commit.** Run:
```
git add lib/db/models/UserNotification.ts lib/db/models/AuditLog.ts lib/email/templates.ts components/dashboard/Sidebar.tsx scripts/seed-support.mjs && git commit -m "Add support notif types, audit actions, templates, sidebar entries, and config seed" -m "Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 18: Final verification, E2E checklist, and build-status docs

**Files:**
- Modify: `docs/context/build-status.md`

**Interfaces:**
- Consumes: the full support feature (Tasks 1–17) on `feat/cs-support-ticketing`.
- Produces: green `test`/`tsc`/`build`, a Bahasa Indonesia manual E2E checklist, and an updated build-status support section.

- [ ] **Step 1: Run the unit suite.** Run:
```
npm run test
```
Expected: all test files pass (includes `tests/ollama-parse.test.ts` plus the pure-logic support tests — cosine/top-k/ticketNo/SLA/unread/semaphore). Exit 0, no failing tests. No ollama/embeddings are invoked (pure logic only).

- [ ] **Step 2: Type-check the whole project.** Run:
```
npx tsc --noEmit
```
Expected: exit 0, no output.

- [ ] **Step 3: Production build.** Run:
```
npm run build
```
Expected: exit 0; build completes with the new routes listed (`/dashboard/support`, `/dashboard/support/[id]`, `/admin/support`, `/admin/support/[id]`, `/admin/support/canned`, `/admin/support/knowledge`, `/admin/support/reports`, and the `pages/api/support/*` + `pages/api/admin/support/*` endpoints). No type or lint errors. Do NOT start ollama or run embeddings during the build.

- [ ] **Step 4: Add the support section to build-status.** Modify `docs/context/build-status.md`. Insert a new dated section immediately after the intro block (after the "When resuming work" line), above the existing role-management section.

Before:
```md
When resuming work: read this file FIRST to know where to pick up.

## 2026-07-25 — Role management + commission engine (branch feat/role-management-commissions)
```
After:
```md
When resuming work: read this file FIRST to know where to pick up.

## 2026-07-25 — CS support ticketing + live chat + local RAG bot (branch feat/cs-support-ticketing)

- Ticketing: `support_ticket` + `support_message` + `support_canned_reply` + `support_knowledge` models; `SupportTicketService` (create/list/thread/postMessage/messagesSince/escalate/assign/changeStatus/csat/computeSla/canViewTicket); ticketNo `TKT-YYMMDD-<6char>`. Enums in `lib/db/types.ts` (statuses/categories/priorities/sender roles).
- Realtime: `lib/sse.ts` (`initSse`) + `GET /api/support/tickets/[id]/stream` (2s poll of `messagesSince` + 15s heartbeat + 10-min hard stop, `X-Accel-Buffering: no`); client thread uses `EventSource` with polling fallback.
- Client surfaces: `/dashboard/support` (list + Buat tiket) and `/dashboard/support/[id]` (live thread, attachment upload via `support/*` bucket, Hubungi CS, CSAT on resolved). Staff surfaces: `/admin/support` (kanban + table filter + assign), `/admin/support/[id]` (thread + assign/status + canned insert), `/admin/support/canned`, `/admin/support/knowledge`, `/admin/support/reports`.
- Local RAG bot (SERVER-ONLY, kill-switch off in dev): `lib/ai/vector.ts` (cosine/topK), `lib/ai/embeddings.ts` (`@xenova/transformers`, `Xenova/multilingual-e5-small`), `SupportKnowledgeService` (upsert/search re-embed), `lib/ai/llm.ts` (ollama `/api/chat` streaming adapter), `SupportBotService.reply` (grounded, concurrency semaphore + AbortController timeout + extractive fallback, never throws). Wired non-blocking into `postMessage`. `support.bot.enabled=false` by default — ticketing works fully without ollama.
- Notifications: `support_ticket_created`/`support_reply`/`support_resolved` (in-app + email + WA; bot messages in-thread only). Audit: `support.assign`/`support.status_change`/`support.knowledge_edit`. Sidebar: "Bantuan" (client) + "Support" (CS + super_admin).
- Config seed: `scripts/seed-support.mjs` (6 keys). Env: `OLLAMA_BASE_URL` (default `http://127.0.0.1:11434`), `OLLAMA_MODEL` (default `qwen2.5:3b-instruct`).
- Verified: `npm run test` (pure-logic units), `npx tsc --noEmit`, `npm run build` all green. Bot E2E is a server-side manual test (ollama + `support.bot.enabled=true` + seeded/re-embedded KB). NOT deployed.

## 2026-07-25 — Role management + commission engine (branch feat/role-management-commissions)
```

- [ ] **Step 5: Record the manual E2E checklist.** Add this checklist at the very end of `docs/context/build-status.md` (append after the last line).

Append:
```md

## CS support ticketing — manual E2E checklist (dev)

Jalur manusia (tanpa bot — `support.bot.enabled=false`):
- [ ] Klien buka `/dashboard/support` → "Buat tiket" (subjek + kategori + isi) → tiket dibuat, status `open` (kill-switch off → langsung ke CS).
- [ ] Notifikasi `support_ticket_created` masuk ke staf (in-app + email + WA best-effort).
- [ ] Staf buka `/admin/support` → tiket muncul di kolom Open dengan badge SLA + kategori; assign ke diri sendiri.
- [ ] Staf balas dari `/admin/support/[id]` → balasan streaming live ke tab klien via SSE; `firstResponseAt` terisi pada balasan staf pertama.
- [ ] Klien balas + unggah lampiran (jpg/png/pdf) → tersimpan di bucket `support/<ticketId>/…`, hanya owner/CS/super_admin bisa mengunduh; notifikasi `support_reply` ke pihak lawan.
- [ ] Staf ubah status → `pending` → `resolved`; klien menerima notifikasi `support_resolved`.
- [ ] Klien isi CSAT (1–5 + komentar) pada tiket resolved → tersimpan di `ticket.csat`.
- [ ] `/admin/support/reports` menampilkan rata-rata CSAT, jumlah tiket per status/kategori, dan hit-rate SLA first-response.
- [ ] Canned replies: buat di `/admin/support/canned`, sisipkan ke kotak balasan staf.
- [ ] Fallback polling: matikan EventSource (block SSE) → thread klien tetap ter-update via polling `messages?after=`.

Jalur bot (WAJIB di SERVER: ollama terpasang + `ollama pull qwen2.5:3b-instruct` + `support.bot.enabled=true` + KB ter-seed & ter-embed; JANGAN dijalankan di mesin dev lokal):
- [ ] Set `support.bot.enabled=true`; klien buat tiket → status `bot`; bot menjawab dari KB ter-seed (grounded, Bahasa Indonesia) dengan afordans "Hubungi CS".
- [ ] Skor rendah (< `support.bot.min_score`) → bot melewati LLM dan menawarkan handoff CS (ekstraktif chunk terbaik bila ada).
- [ ] Klien ketuk "Hubungi CS" → tiket eskalasi `bot` → `open`, `botEnded=true`, staf dinotifikasi.
- [ ] LLM mati / timeout / semaphore penuh → fallback ekstraktif, tidak pernah melempar error ke klien.
```

- [ ] **Step 6: Commit.** Run:
```
git add docs/context/build-status.md && git commit -m "Document support ticketing feature and manual E2E checklist in build-status" -m "Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

