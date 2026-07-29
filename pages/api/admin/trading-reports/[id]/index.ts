import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { TradingReport, User } from "@/lib/db/models";

export default withMethod(
  "GET",
  AuthGuards.withPermission("system.manage", async (req, res) => {
    const id = req.query.id;
    if (typeof id !== "string") return ApiResponse.error(res, "INVALID_PARAM", "id required", 400);
    await Db.connect();
    const r = await TradingReport.findById(id).lean();
    if (!r) return ApiResponse.notFound(res);

    const matchedIds = r.rows.filter((row) => row.userId).map((row) => row.userId);
    const users = await User.find({ _id: { $in: matchedIds } })
      .select("email fullName")
      .lean();
    const uMap = new Map(users.map((u) => [String(u._id), u]));

    ApiResponse.ok(res, {
      id: String(r._id),
      originalFilename: r.originalFilename,
      periodStart: r.periodStart,
      periodEnd: r.periodEnd,
      status: r.status,
      rowCount: r.rowCount,
      rows: r.rows.map((row) => ({
        accountName: row.accountName,
        accountNumber: row.accountNumber,
        balance: row.balance,
        highWatermark: row.highWatermark,
        profit: row.profit,
        userId: row.userId ? String(row.userId) : null,
        userEmail: row.userId ? uMap.get(String(row.userId))?.email ?? null : null,
        userFullName: row.userId ? uMap.get(String(row.userId))?.fullName ?? null : null,
      })),
      createdAt: r.createdAt,
    });
  })
);
