import { useRef, useState } from "react";
import { Upload, X, FileText, Image as ImageIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Props = {
  accept: string;
  maxBytes: number;
  file: File | null;
  onChange: (file: File | null) => void;
  hint?: string;
};

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export function FileDropzone({ accept, maxBytes, file, onChange, hint }: Props) {
  const [error, setError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  const handleFile = (f: File | null) => {
    setError(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    if (!f) {
      onChange(null);
      return;
    }
    if (f.size > maxBytes) {
      setError(`Ukuran maksimum ${(maxBytes / 1024 / 1024).toFixed(0)} MB`);
      return;
    }
    if (f.type.startsWith("image/")) {
      setPreviewUrl(URL.createObjectURL(f));
    }
    onChange(f);
  };

  const isImage = file?.type.startsWith("image/");
  const isPdf = file?.type === "application/pdf";

  return (
    <div className="space-y-2">
      <div
        className={cn(
          "relative rounded-3xl border-2 border-dashed p-6 transition-all duration-300",
          dragOver
            ? "clay-accent border-transparent"
            : "clay-sm border-navy-200/70",
          file && "clay-sm border-solid border-accent2-200"
        )}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          const dropped = e.dataTransfer.files?.[0];
          if (dropped) handleFile(dropped);
        }}
      >
        {file ? (
          <div className="flex items-start gap-4">
            {isImage && previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={previewUrl}
                alt="Preview"
                className="h-24 w-24 rounded-2xl border border-slate-200 object-cover"
              />
            ) : (
              <div className="clay-navy flex h-24 w-24 items-center justify-center rounded-2xl">
                {isPdf ? (
                  <FileText className="h-10 w-10 text-white" />
                ) : (
                  <ImageIcon className="h-10 w-10 text-white" />
                )}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-navy-900">{file.name}</p>
              <p className="font-mono text-xs tabular-nums text-slate-500">
                {formatBytes(file.size)} · {file.type || "unknown"}
              </p>
              <button
                type="button"
                onClick={() => handleFile(null)}
                className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-destructive hover:underline"
              >
                <X className="h-3 w-3" /> Hapus
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center text-center">
            <div
              className={cn(
                "flex h-14 w-14 items-center justify-center rounded-2xl text-white transition-colors",
                dragOver ? "clay-navy" : "clay-accent"
              )}
            >
              <Upload className="h-6 w-6" />
            </div>
            <p
              className={cn(
                "mt-3 text-sm font-medium transition-colors",
                dragOver ? "text-white" : "text-navy-800"
              )}
            >
              Tarik file kemari atau klik untuk pilih
            </p>
            {hint && (
              <p className={cn("mt-1 text-xs", dragOver ? "text-white/80" : "text-slate-500")}>
                {hint}
              </p>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="mt-3 rounded-xl"
              onClick={() => inputRef.current?.click()}
            >
              Pilih file
            </Button>
          </div>
        )}
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          className="hidden"
          onChange={(e) => handleFile(e.target.files?.[0] ?? null)}
        />
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
