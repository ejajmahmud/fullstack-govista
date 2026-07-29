export class PpnCalculator {
  static backOut(
    grossAmount: number,
    ppnPct: number
  ): { ppnAmount: number; nettAmount: number } {
    const gross = Number.isFinite(grossAmount) ? grossAmount : 0;
    const pct = Number.isFinite(ppnPct) ? ppnPct : 0;
    const ppnAmount = Math.round((gross * pct) / (100 + pct));
    return { ppnAmount, nettAmount: gross - ppnAmount };
  }
}
