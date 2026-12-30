/**
 * Pure formatting helpers for currencies, counts, percentages, and timestamps.
 */

export function formatMoney(amount: number, currency: 'USD' | 'EUR' | 'GBP' = 'USD'): string {
  const symbol = currency === 'EUR' ? '€' : currency === 'GBP' ? '£' : '$';
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);
  return `${sign}${symbol}${abs.toLocaleString('en-US', {
    minimumFractionDigits: abs % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatPercent(probability: number): string {
  return `${(probability * 100).toFixed(probability * 100 % 1 === 0 ? 0 : 1)}%`;
}

export function formatHourTime(hours: number): string {
  const h = Math.floor(hours);
  const mins = Math.round((hours - h) * 60);
  return `h${h}:${String(mins).padStart(2, '0')}`;
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
