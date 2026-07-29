import { useMemo } from "react";
import { HtmlSanitizer } from "@/lib/html/sanitize";
import { cn } from "@/lib/utils";

type Props = {
  html: string | null | undefined;
  className?: string;
};

/**
 * Renders sanitized HTML produced by the RichEditor. Always sanitize before
 * setting innerHTML — never trust the upstream string. The `prose` classes
 * come from @tailwindcss/typography and give headings/lists/blockquotes the
 * right rhythm without per-tag CSS.
 */
export function RichContent({ html, className }: Props) {
  const safe = useMemo(() => HtmlSanitizer.clean(html), [html]);
  if (!safe) return null;
  return (
    <div
      className={cn(
        "prose prose-sm max-w-none prose-headings:text-slate-900 prose-a:text-ocean-600 prose-strong:text-slate-900 prose-blockquote:border-ocean-300 prose-blockquote:text-slate-600",
        className
      )}
      dangerouslySetInnerHTML={{ __html: safe }}
    />
  );
}
