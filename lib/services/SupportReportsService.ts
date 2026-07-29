import { Types } from "mongoose";
import { SupportTicket, User } from "@/lib/db/models";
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

export type CsPerformanceRow = {
  csId: string;
  name: string;
  email: string;
  assigned: number;
  resolved: number;
  resolutionRate: number | null;
  avgFirstResponseMin: number | null;
  avgResolutionHours: number | null;
  slaHitRate: number | null;
  csatAvg: number | null;
  csatCount: number;
  openBacklog: number;
};

const OPEN_STATUSES = new Set(["bot", "open", "pending"]);

export class SupportReportsService {
  /**
   * Per-CS performance KPIs (tickets assigned to each staff member): volume,
   * resolution rate, avg first-response & resolution time, SLA hit rate, CSAT.
   */
  static async csPerformance(csId?: string): Promise<CsPerformanceRow[]> {
    const firstMin =
      Number(await SystemConfigService.get("support.sla_first_response_minutes", 120)) || 120;
    const slaMs = firstMin * 60_000;

    const match: Record<string, unknown> = { assignedTo: { $ne: null } };
    if (csId) match.assignedTo = new Types.ObjectId(csId);

    const tickets = await SupportTicket.find(match)
      .select("assignedTo status firstResponseAt resolvedAt createdAt csat")
      .lean();

    type Acc = {
      assigned: number; resolved: number; open: number;
      frSum: number; frCount: number; slaHit: number;
      resSum: number; resCount: number;
      csatSum: number; csatCount: number;
    };
    const map = new Map<string, Acc>();
    for (const t of tickets) {
      const key = String(t.assignedTo);
      let a = map.get(key);
      if (!a) {
        a = { assigned: 0, resolved: 0, open: 0, frSum: 0, frCount: 0, slaHit: 0, resSum: 0, resCount: 0, csatSum: 0, csatCount: 0 };
        map.set(key, a);
      }
      a.assigned += 1;
      const created = new Date(t.createdAt as Date).getTime();
      if (OPEN_STATUSES.has(t.status as string)) a.open += 1;
      if (t.resolvedAt) {
        a.resolved += 1;
        a.resSum += new Date(t.resolvedAt as Date).getTime() - created;
        a.resCount += 1;
      }
      if (t.firstResponseAt) {
        const fr = new Date(t.firstResponseAt as Date).getTime() - created;
        a.frSum += fr;
        a.frCount += 1;
        if (fr <= slaMs) a.slaHit += 1;
      }
      const rating = (t.csat as { rating?: number } | undefined)?.rating;
      if (rating && rating >= 1) {
        a.csatSum += rating;
        a.csatCount += 1;
      }
    }

    const ids = [...map.keys()];
    const users = await User.find({ _id: { $in: ids } }).select("fullName email").lean();
    const nameMap = new Map(users.map((u) => [String(u._id), { name: u.fullName, email: u.email }]));

    const rows: CsPerformanceRow[] = [...map.entries()].map(([id, a]) => ({
      csId: id,
      name: nameMap.get(id)?.name ?? "—",
      email: nameMap.get(id)?.email ?? "",
      assigned: a.assigned,
      resolved: a.resolved,
      resolutionRate: a.assigned ? Math.round((a.resolved / a.assigned) * 1000) / 10 : null,
      avgFirstResponseMin: a.frCount ? Math.round(a.frSum / a.frCount / 60_000) : null,
      avgResolutionHours: a.resCount ? Math.round((a.resSum / a.resCount / 3_600_000) * 10) / 10 : null,
      slaHitRate: a.frCount ? Math.round((a.slaHit / a.frCount) * 1000) / 10 : null,
      csatAvg: a.csatCount ? Math.round((a.csatSum / a.csatCount) * 100) / 100 : null,
      csatCount: a.csatCount,
      openBacklog: a.open,
    }));
    rows.sort((x, y) => y.assigned - x.assigned);
    return rows;
  }

  static async report(filter?: { assignedTo?: string }): Promise<SupportReport> {
    const firstMin =
      Number(await SystemConfigService.get("support.sla_first_response_minutes", 120)) || 120;

    const base: Record<string, unknown> = {};
    if (filter?.assignedTo) base.assignedTo = new Types.ObjectId(filter.assignedTo);

    const [totalTickets, statusRows, categoryRows, csatRows, responded] = await Promise.all([
      SupportTicket.countDocuments(base),
      SupportTicket.aggregate([{ $match: base }, { $group: { _id: "$status", count: { $sum: 1 } } }]),
      SupportTicket.aggregate([{ $match: base }, { $group: { _id: "$category", count: { $sum: 1 } } }]),
      SupportTicket.aggregate([
        { $match: { ...base, "csat.rating": { $gte: 1 } } },
        { $group: { _id: null, avg: { $avg: "$csat.rating" }, count: { $sum: 1 } } },
      ]),
      SupportTicket.find({ ...base, firstResponseAt: { $ne: null } })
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
