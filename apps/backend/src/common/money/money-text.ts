/** Minor units as plain text for explanations: "GHS 800.00", "-GHS 5.50". */
export function moneyText(minor: bigint, currency: string): string {
  const sign = minor < 0n ? '-' : '';
  const abs = minor < 0n ? -minor : minor;
  return `${sign}${currency} ${abs / 100n}.${String(abs % 100n).padStart(2, '0')}`;
}
