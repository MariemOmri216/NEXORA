// Formatting helpers shared by client components.

export function formatMoney(cents: number, currency = 'EUR'): string {
  return new Intl.NumberFormat('en-IE', {
    style: 'currency',
    currency,
    maximumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100);
}

export function formatEventDate(iso: string): { date: string; time: string; weekday: string; month: string; day: string; year: string } {
  const d = new Date(iso);
  const date = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).format(d);
  const time = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
  const weekday = new Intl.DateTimeFormat('en-GB', { weekday: 'short' }).format(d).toUpperCase();
  const month = new Intl.DateTimeFormat('en-GB', { month: 'short' }).format(d).toUpperCase();
  const day = new Intl.DateTimeFormat('en-GB', { day: '2-digit' }).format(d);
  const year = new Intl.DateTimeFormat('en-GB', { year: 'numeric' }).format(d);
  return { date, time, weekday, month, day, year };
}

export function formatDateTime(iso: string): string {
  const { date, time } = formatEventDate(iso);
  return `${date} · ${time}`;
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}
