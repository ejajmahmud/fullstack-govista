const DAY_MS = 86_400_000;

/**
 * Renewal stacks the new period onto the LATER of the current end date or now.
 * - Renewing early (before expiry): remaining days are kept, the new duration is
 *   appended to the current end date.
 * - Renewing after expiry: the new period starts from today.
 */
export function computeRenewalEndDate(currentEndDate: Date, now: Date, durationDays: number): Date {
  const base = Math.max(currentEndDate.getTime(), now.getTime());
  return new Date(base + durationDays * DAY_MS);
}
