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
