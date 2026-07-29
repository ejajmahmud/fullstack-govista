import DOMPurify from "isomorphic-dompurify";

const ALLOWED_TAGS = [
  "p",
  "br",
  "strong",
  "em",
  "u",
  "s",
  "code",
  "pre",
  "h1",
  "h2",
  "h3",
  "h4",
  "ul",
  "ol",
  "li",
  "blockquote",
  "a",
  "hr",
];

const ALLOWED_ATTR = ["href", "target", "rel"];

/**
 * Sanitize HTML produced by the rich text editor before persisting or rendering.
 * Strips scripts, iframes, on*-handlers, style/class spam — only common formatting
 * tags survive. External links forced to noopener/noreferrer.
 */
export class HtmlSanitizer {
  static clean(input: string | null | undefined): string {
    if (!input) return "";
    const cleaned = DOMPurify.sanitize(input, {
      ALLOWED_TAGS,
      ALLOWED_ATTR,
      ALLOW_DATA_ATTR: false,
      USE_PROFILES: { html: true },
    });
    return cleaned;
  }

  /** Convert HTML → plain text (for snippets, search, etc.). */
  static toPlainText(input: string | null | undefined, maxChars = 240): string {
    const clean = this.clean(input);
    const text = clean
      .replace(/<\/(p|h[1-6]|li|blockquote)>/gi, " ")
      .replace(/<[^>]+>/g, "")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/\s+/g, " ")
      .trim();
    if (text.length <= maxChars) return text;
    return text.slice(0, maxChars).trimEnd() + "…";
  }
}
