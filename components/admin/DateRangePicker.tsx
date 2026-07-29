import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

type Props = {
  from: string;
  to: string;
  onChange: (range: { from: string; to: string }) => void;
};

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function defaultRange(): { from: string; to: string } {
  const now = new Date();
  const first = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const last = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0));
  return { from: isoDate(first), to: isoDate(last) };
}

export function DateRangePicker({ from, to, onChange }: Props) {
  const setQuick = (period: "month" | "30d" | "ytd" | "lastMonth") => {
    const now = new Date();
    if (period === "month") {
      onChange(defaultRange());
    } else if (period === "30d") {
      const start = new Date(Date.now() - 29 * 86400_000);
      onChange({ from: isoDate(start), to: isoDate(now) });
    } else if (period === "ytd") {
      const start = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
      onChange({ from: isoDate(start), to: isoDate(now) });
    } else {
      const first = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
      const last = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0));
      onChange({ from: isoDate(first), to: isoDate(last) });
    }
  };

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
      <div className="grid grid-cols-2 gap-3 sm:flex sm:gap-3">
        <div className="space-y-1">
          <Label htmlFor="from">Dari</Label>
          <Input
            id="from"
            type="date"
            value={from}
            onChange={(e) => onChange({ from: e.target.value, to })}
            className="w-full sm:w-40"
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="to">Sampai</Label>
          <Input
            id="to"
            type="date"
            value={to}
            onChange={(e) => onChange({ from, to: e.target.value })}
            className="w-full sm:w-40"
          />
        </div>
      </div>
      <div className="flex flex-wrap gap-1">
        <Button type="button" variant="outline" size="sm" className="rounded-xl" onClick={() => setQuick("month")}>
          Bulan ini
        </Button>
        <Button type="button" variant="outline" size="sm" className="rounded-xl" onClick={() => setQuick("lastMonth")}>
          Bulan lalu
        </Button>
        <Button type="button" variant="outline" size="sm" className="rounded-xl" onClick={() => setQuick("30d")}>
          30 hari
        </Button>
        <Button type="button" variant="outline" size="sm" className="rounded-xl" onClick={() => setQuick("ytd")}>
          YTD
        </Button>
      </div>
    </div>
  );
}
