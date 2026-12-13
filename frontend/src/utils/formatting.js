export function formatCurrency(amount) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(amount) || 0);
}

export function formatShortDate(iso) {
  if (!iso) return '—';
  const normalized = iso.length === 10 ? `${iso}T00:00:00Z` : iso;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Generates deterministic bar widths for rendering crisp inline SVG barcodes on Rx labels and receipts.
 */
export function buildBarcodeBars(code) {
  const bars = [];
  let x = 2;
  const chars = (code || '000000000000').split('');
  bars.push({ x, width: 2 });
  x += 4;
  bars.push({ x, width: 1 });
  x += 3;

  for (let i = 0; i < chars.length; i++) {
    const val = chars[i].charCodeAt(0);
    const w1 = (val % 3) + 1;
    const g1 = ((val >> 2) % 2) + 1;
    const w2 = ((val >> 3) % 2) + 1;
    bars.push({ x, width: w1 });
    x += w1 + g1;
    bars.push({ x, width: w2 });
    x += w2 + 2;
  }

  bars.push({ x, width: 2 });
  return bars;
}

export function downloadCsv(filename, headers, rows) {
  const escape = (val) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent = [
    headers.map(escape).join(','),
    ...rows.map((r) => r.map(escape).join(',')),
  ].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
