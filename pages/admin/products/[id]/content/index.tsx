import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import type { GetServerSideProps } from "next";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth/options";
import { PermissionMatrix } from "@/lib/auth/permissions";
import { Db } from "@/lib/db/client";
import { ServicePackage } from "@/lib/db/models";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowLeft, Plus, Eye, EyeOff, Archive, Pencil } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ContentDto } from "@/lib/api/contentSerializer";
import { useConfirm } from "@/components/ui/confirm-dialog";
import toast from "react-hot-toast";

type Props = {
  email: string;
  name: string;
  packageId: string;
  packageName: string;
};

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const session = await getServerSession(ctx.req, ctx.res, authOptions);
  if (!session?.user) {
    return { redirect: { destination: "/login", permanent: false } };
  }
  if (!PermissionMatrix.can(session.user.role, "packages.manage")) {
    return { redirect: { destination: PermissionMatrix.landingRoute(session.user.role), permanent: false } };
  }
  const id = ctx.params?.id;
  if (typeof id !== "string") return { notFound: true };
  await Db.connect();
  const pkg = await ServicePackage.findById(id).select("name").lean();
  if (!pkg) return { notFound: true };
  return {
    props: {
      email: session.user.email ?? "",
      name: session.user.name ?? "",
      packageId: id,
      packageName: pkg.name,
    },
  };
};

type StatusFilter = "all" | "draft" | "published" | "archived";
type TypeFilter = "all" | "post" | "signal";

const STATUS_LABEL: Record<StatusFilter, string> = {
  all: "Semua",
  draft: "Draft",
  published: "Tayang",
  archived: "Arsip",
};

export default function AdminPackageContentList(props: Props) {
  const router = useRouter();
  const confirm = useConfirm();
  const [items, setItems] = useState<ContentDto[] | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setItems(null);
    const params = new URLSearchParams();
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (typeFilter !== "all") params.set("type", typeFilter);
    const res = await fetch(
      `/api/admin/products/${props.packageId}/content?${params.toString()}`
    );
    const j = await res.json();
    setItems(j.ok ? j.data.items : []);
  }, [props.packageId, statusFilter, typeFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const togglePublish = async (item: ContentDto) => {
    setBusyId(item.id);
    try {
      const path = item.isPublished ? "unpublish" : "publish";
      const res = await fetch(`/api/admin/content/${item.id}/${path}`, { method: "POST" });
      const j = await res.json();
      if (!j.ok) {
        toast.error(j.error?.message ?? "Gagal");
        return;
      }
      toast.success(item.isPublished ? "Konten disembunyikan" : "Konten ditayangkan");
      await load();
    } finally {
      setBusyId(null);
    }
  };

  const archive = async (item: ContentDto) => {
    const ok = await confirm({
      title: `Arsipkan konten "${item.title}"?`,
      description: "Konten tidak akan tampil di feed subscriber.",
      confirmLabel: "Arsipkan",
      danger: true,
    });
    if (!ok) return;
    setBusyId(item.id);
    try {
      const res = await fetch(`/api/admin/content/${item.id}`, { method: "DELETE" });
      const j = await res.json();
      if (!j.ok) {
        toast.error(j.error?.message ?? "Gagal");
        return;
      }
      toast.success("Konten diarsipkan");
      await load();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <div className="mx-auto max-w-5xl space-y-6">
        <Link
          href={`/admin/products/${props.packageId}`}
          className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" /> Kembali ke paket
        </Link>

        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">
              Konten paket
            </h2>
            <p className="mt-1 text-sm text-slate-500">{props.packageName}</p>
          </div>
          <Button
            variant="clay"
            onClick={() => router.push(`/admin/products/${props.packageId}/content/new`)}
          >
            <Plus className="mr-1 h-4 w-4" /> Konten baru
          </Button>
        </div>

        {router.query.saved && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
            Tersimpan.
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-2xl border border-slate-200 bg-white p-0.5">
            {(["all", "draft", "published", "archived"] as StatusFilter[]).map((s) => (
              <button
                key={s}
                onClick={() => setStatusFilter(s)}
                className={cn(
                  "rounded px-3 py-1 text-xs font-medium",
                  statusFilter === s ? "bg-ocean-100 text-ocean-900" : "text-slate-600"
                )}
              >
                {STATUS_LABEL[s]}
              </button>
            ))}
          </div>
          <div className="inline-flex rounded-2xl border border-slate-200 bg-white p-0.5">
            {(["all", "signal", "post"] as TypeFilter[]).map((t) => (
              <button
                key={t}
                onClick={() => setTypeFilter(t)}
                className={cn(
                  "rounded px-3 py-1 text-xs font-medium capitalize",
                  typeFilter === t ? "bg-ocean-100 text-ocean-900" : "text-slate-600"
                )}
              >
                {t === "all" ? "Semua tipe" : t === "signal" ? "Signal" : "Pos"}
              </button>
            ))}
          </div>
        </div>

        {items === null ? (
          <div className="space-y-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-20 w-full" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="clay-sm border border-dashed border-slate-200 p-12 text-center">
            <p className="text-sm text-slate-500">Belum ada konten dengan filter ini.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {items.map((it) => (
              <ContentRow
                key={it.id}
                item={it}
                packageId={props.packageId}
                busy={busyId === it.id}
                onTogglePublish={() => togglePublish(it)}
                onArchive={() => archive(it)}
              />
            ))}
          </div>
        )}
      </div>
    </>
  );
}

AdminPackageContentList.getLayout = withDashboardLayout("Konten Paket");

function ContentRow({
  item,
  packageId,
  busy,
  onTogglePublish,
  onArchive,
}: {
  item: ContentDto;
  packageId: string;
  busy: boolean;
  onTogglePublish: () => void;
  onArchive: () => void;
}) {
  const isArchived = !!item.archivedAt;
  return (
    <div className="clay-sm p-4">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "rounded px-1.5 py-0.5 text-xs font-medium",
                item.type === "signal"
                  ? "bg-ocean-100 text-ocean-700"
                  : "bg-slate-100 text-slate-700"
              )}
            >
              {item.type === "signal" ? "Signal" : "Pos"}
            </span>
            {item.signal && (
              <span
                className={cn(
                  "rounded px-1.5 py-0.5 text-xs font-medium",
                  item.signal.direction === "BUY"
                    ? "bg-emerald-100 text-emerald-700"
                    : "bg-rose-100 text-rose-700"
                )}
              >
                {item.signal.direction} {item.signal.pair}
              </span>
            )}
            {isArchived ? (
              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-500">
                Diarsipkan
              </span>
            ) : item.isPublished ? (
              <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-xs text-emerald-700">
                Tayang
              </span>
            ) : (
              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-700">
                Draft
              </span>
            )}
            {item.signal?.status === "closed" && (
              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600">
                Closed{item.signal.result?.outcome ? ` · ${item.signal.result.outcome.toUpperCase()}` : ""}
              </span>
            )}
          </div>
          <p className="mt-1 truncate text-sm font-medium text-slate-900">{item.title}</p>
          <p className="mt-0.5 text-xs text-slate-500">
            Dibuat {new Date(item.createdAt).toLocaleString("id-ID")}
            {item.publishedAt && (
              <>
                {" · "}Tayang {new Date(item.publishedAt).toLocaleString("id-ID")}
              </>
            )}
          </p>
        </div>
        <div className="flex shrink-0 gap-1">
          {!isArchived && (
            <>
              <Link href={`/admin/products/${packageId}/content/${item.id}`}>
                <Button variant="outline" size="sm" disabled={busy}>
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
              </Link>
              <Button
                variant="outline"
                size="sm"
                onClick={onTogglePublish}
                disabled={busy}
                title={item.isPublished ? "Sembunyikan dari subscriber" : "Tayangkan"}
              >
                {item.isPublished ? (
                  <EyeOff className="h-3.5 w-3.5" />
                ) : (
                  <Eye className="h-3.5 w-3.5" />
                )}
              </Button>
              <Button variant="outline" size="sm" onClick={onArchive} disabled={busy}>
                <Archive className="h-3.5 w-3.5" />
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
