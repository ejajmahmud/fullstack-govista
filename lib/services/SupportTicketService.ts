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
        void import("./SupportBotService")
          .then((mod) => mod.SupportBotService.reply(String(ticket._id), input.body))
          .catch(() => {});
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
