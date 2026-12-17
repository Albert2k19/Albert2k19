/** Rp129.000 */
export function formatRupiah(amount: number): string {
  const rounded = Math.round(amount);
  const sign = rounded < 0 ? "-" : "";
  const digits = Math.abs(rounded)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${sign}Rp${digits}`;
}

/** Rp129 rb (untuk kartu sempit) */
export function formatRupiahShort(amount: number): string {
  if (Math.abs(amount) >= 1_000_000) {
    const jt = amount / 1_000_000;
    return `Rp${jt.toFixed(1).replace(".", ",").replace(",0", "")} jt`;
  }
  if (Math.abs(amount) >= 1_000) {
    return `Rp${Math.round(amount / 1_000)} rb`;
  }
  return formatRupiah(amount);
}

const JAKARTA_OFFSET_MS = 7 * 60 * 60 * 1000;

/** Kunci tanggal di zona WIB (UTC+7), mis. "2026-09-28". Kuota harian direset tengah malam WIB. */
export function jakartaDateKey(date: Date = new Date()): string {
  return new Date(date.getTime() + JAKARTA_OFFSET_MS).toISOString().slice(0, 10);
}

/** Kunci bulan WIB, mis. "2026-09". */
export function jakartaMonthKey(date: Date = new Date()): string {
  return jakartaDateKey(date).slice(0, 7);
}

const DAY_SHORT = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"] as const;
const DAY_LONG = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"] as const;
const MONTH_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des",
] as const;

/** Bagian tanggal dari kunci "YYYY-MM-DD" (dihitung di UTC agar tidak bergeser zona). */
function parseKey(key: string): Date {
  return new Date(`${key}T00:00:00Z`);
}

export function dayShortLabel(key: string): string {
  return DAY_SHORT[parseKey(key).getUTCDay()] ?? "";
}

/** "Senin, 28 Sep" */
export function dayLongLabel(key: string): string {
  const d = parseKey(key);
  return `${DAY_LONG[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTH_SHORT[d.getUTCMonth()]}`;
}

/** Tujuh kunci tanggal mulai Senin minggu ini (WIB). */
export function weekKeys(today: Date = new Date()): string[] {
  const start = parseKey(jakartaDateKey(today));
  const dow = start.getUTCDay(); // 0 = Minggu
  const diffToMonday = (dow + 6) % 7;
  start.setUTCDate(start.getUTCDate() - diffToMonday);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start);
    d.setUTCDate(start.getUTCDate() + i);
    return d.toISOString().slice(0, 10);
  });
}
