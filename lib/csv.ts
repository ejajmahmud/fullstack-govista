/**
 * Minimal CSV builder. RFC 4180 quoting + UTF-8 BOM so Excel detects encoding.
 */
export class Csv {
  private rows: string[] = [];
  private columns = 0;

  constructor(headers: string[]) {
    this.columns = headers.length;
    this.rows.push(headers.map((h) => Csv.quote(h)).join(","));
  }

  add(row: Array<string | number | Date | null | undefined>): void {
    if (row.length !== this.columns) {
      throw new Error(`CSV row has ${row.length} columns, expected ${this.columns}`);
    }
    const cells = row.map((cell) => {
      if (cell == null) return "";
      if (cell instanceof Date) return cell.toISOString();
      return Csv.quote(String(cell));
    });
    this.rows.push(cells.join(","));
  }

  toString(): string {
    return "﻿" + this.rows.join("\r\n") + "\r\n";
  }

  private static quote(s: string): string {
    if (s.includes(",") || s.includes('"') || s.includes("\n") || s.includes("\r")) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  }
}
