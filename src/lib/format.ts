/**
 * Formatação para exibição. Fica separada do cálculo de propósito: o motor
 * trabalha com números, e a formatação só acontece na borda (tela e PDF).
 */
const currencyFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

export function formatCurrency(value: number): string {
  return currencyFormatter.format(Number.isFinite(value) ? value : 0);
}

/** Busca sem ligar para acento nem maiúscula; texto vazio acha tudo. */
export function matchesSearch(query: string, ...fields: (string | null)[]): boolean {
  const plain = (text: string) => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return plain(fields.filter(Boolean).join(' ')).includes(plain(query.trim()));
}

export function formatArea(value: number): string {
  return `${(Number.isFinite(value) ? value : 0).toFixed(2)} m²`;
}

/** Medidas em mm sempre inteiras: é assim que a serra corta. */
export function formatMm(value: number): string {
  return `${Math.round(Number.isFinite(value) ? value : 0)}mm`;
}

export function formatDimensions(widthMm: number, heightMm: number, depthMm?: number): string {
  const base = `${Math.round(widthMm)} × ${Math.round(heightMm)}`;
  return depthMm === undefined ? `${base}mm` : `${base} × ${Math.round(depthMm)}mm`;
}

export function formatMeters(valueMm: number): string {
  return `${((Number.isFinite(valueMm) ? valueMm : 0) / 1000).toFixed(2)} m`;
}

const dateFormatter = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

export function formatDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '—';
  return dateFormatter.format(date);
}

/** Soma dias a uma data ISO e devolve outra data ISO. */
export function addDays(isoDate: string, days: number): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  date.setDate(date.getDate() + days);
  return date.toISOString();
}
