export function formatRupiah(amount: number): string {
  const rounded = Math.round(amount);
  return `Rp ${rounded.toLocaleString('id-ID')}`;
}

export function formatRupiahCompact(amount: number): string {
  if (amount >= 1_000_000_000) {
    return `Rp ${(amount / 1_000_000_000).toFixed(1).replace('.', ',')} M`;
  }
  if (amount >= 1_000_000) {
    return `Rp ${(amount / 1_000_000).toFixed(1).replace('.', ',')} jt`;
  }
  if (amount >= 1_000) {
    return `Rp ${Math.round(amount / 1_000)} rb`;
  }
  return `Rp ${Math.round(amount)}`;
}

export function formatNumber(n: number): string {
  return Math.round(n).toLocaleString('id-ID');
}

export function formatPercent(n: number, decimals = 1): string {
  return `${n.toFixed(decimals).replace('.', ',')}%`;
}

export function formatClockNow(tickOffset = 0): string {
  const base = new Date(2026, 10, 26, 9, 50, 0);
  const d = new Date(base.getTime() + tickOffset * 4000);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export function slugifyLynk(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 36);
  return `lynk.id/kantorlynk/${slug || 'produk-digital'}`;
}
