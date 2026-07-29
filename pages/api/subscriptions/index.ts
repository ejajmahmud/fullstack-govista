import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { Subscription, ServicePackage, UserWpa } from "@/lib/db/models";

export default withMethod(
  "GET",
  AuthGuards.withAuth(async (req, res, session) => {
    await Db.connect();
    const subs = await Subscription.find({ userId: session.user.id })
      .sort({ createdAt: -1 })
      .lean();

    // Hydrate package info for each subscription
    const pkgIds = Array.from(new Set(subs.map((s) => String(s.packageId))));
    const pkgs = await ServicePackage.find({ _id: { $in: pkgIds } })
      .select("name type imageKey responsiblePersonId")
      .lean();
    const pkgMap = new Map(pkgs.map((p) => [String(p._id), p]));

    // Hydrate WPA info for all referenced packages
    const wpaIds = Array.from(
      new Set(pkgs.map((p) => p.responsiblePersonId).filter(Boolean).map(String))
    );
    const wpas = wpaIds.length
      ? await UserWpa.find({ _id: { $in: wpaIds } })
          .select("name licenseNumber")
          .lean()
      : [];
    const wpaMap = new Map(
      wpas.map((w) => [String(w._id), { name: w.name, licenseNumber: w.licenseNumber }])
    );

    ApiResponse.ok(res, {
      items: subs.map((s) => {
        const pkg = pkgMap.get(String(s.packageId));
        return {
          id: String(s._id),
          packageId: String(s.packageId),
          packageName: pkg?.name ?? "(paket dihapus)",
          packageType: pkg?.type ?? null,
          imageKey: pkg?.imageKey ?? null,
          responsiblePerson:
            pkg?.responsiblePersonId
              ? wpaMap.get(String(pkg.responsiblePersonId)) ?? null
              : null,
          status: s.status,
          startDate: s.startDate,
          endDate: s.endDate,
        };
      }),
    });
  })
);
