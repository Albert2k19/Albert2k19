/**
 * Ilustrasi SVG datar bergaya mockup proposal. Dipakai oleh:
 * - katalog contoh (seed) saat belum tersambung ke Shopee,
 * - adapter AI mode mock (avatar & hasil try-on),
 * sehingga aplikasi bisa dicoba penuh tanpa API key.
 */
import type { Category, Color, Pattern } from "@moodis/shared";

export const COLOR_HEX: Record<Color, string> = {
  hitam: "#1D1914",
  putih: "#F8F4ED",
  krem: "#D8CEBE",
  coklat: "#8A5A3C",
  abu: "#9A9590",
  navy: "#2F3E5C",
  biru: "#4A6A9A",
  hijau: "#4F6B4A",
  sage: "#9DB394",
  merah: "#B8413A",
  maroon: "#6E2A2E",
  pink: "#D9A3A8",
  ungu: "#7A5C8E",
  kuning: "#D8B04A",
  oranye: "#C9773E",
  multi: "#A07850",
};

const SKIN = "#C68A62";
const HAIR = "#2A1E18";
const BG = "#EFE8DD";

function hex(colors: readonly Color[] | undefined, fallback: string): string {
  const c = colors?.[0];
  return c ? COLOR_HEX[c] : fallback;
}

function accent(colors: readonly Color[] | undefined, base: string): string {
  const c = colors?.[1];
  return c ? COLOR_HEX[c] : shade(base, -0.25);
}

/** Gelapkan/terangkan warna hex. */
export function shade(color: string, amount: number): string {
  const n = Number.parseInt(color.slice(1), 16);
  const ch = (v: number) =>
    Math.max(0, Math.min(255, Math.round(amount < 0 ? v * (1 + amount) : v + (255 - v) * amount)));
  const r = ch((n >> 16) & 255);
  const g = ch((n >> 8) & 255);
  const b = ch(n & 255);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0")}`;
}

function patternDefs(id: string, pattern: Pattern, base: string, acc: string): string {
  switch (pattern) {
    case "batik":
    case "tenun":
    case "motif_lain":
      return `<pattern id="${id}" width="14" height="14" patternUnits="userSpaceOnUse"><rect width="14" height="14" fill="${base}"/><path d="M7 1 L13 7 L7 13 L1 7 Z" fill="none" stroke="${acc}" stroke-width="1.6"/><circle cx="7" cy="7" r="1.6" fill="${acc}"/></pattern>`;
    case "garis":
    case "lurik":
      return `<pattern id="${id}" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="${base}"/><rect width="8" height="2.5" fill="${acc}"/></pattern>`;
    case "kotak":
      return `<pattern id="${id}" width="12" height="12" patternUnits="userSpaceOnUse"><rect width="12" height="12" fill="${base}"/><rect width="6" height="12" fill="${acc}" opacity=".45"/><rect width="12" height="6" fill="${acc}" opacity=".45"/></pattern>`;
    case "bunga":
      return `<pattern id="${id}" width="16" height="16" patternUnits="userSpaceOnUse"><rect width="16" height="16" fill="${base}"/><circle cx="8" cy="8" r="3" fill="${acc}"/><circle cx="8" cy="8" r="1.2" fill="${base}"/></pattern>`;
    case "polkadot":
      return `<pattern id="${id}" width="10" height="10" patternUnits="userSpaceOnUse"><rect width="10" height="10" fill="${base}"/><circle cx="5" cy="5" r="1.8" fill="${acc}"/></pattern>`;
    default:
      return "";
  }
}

function fillFor(id: string, pattern: Pattern, base: string, acc: string): { defs: string; fill: string } {
  const defs = patternDefs(id, pattern, base, acc);
  return defs ? { defs, fill: `url(#${id})` } : { defs: "", fill: base };
}

const GARMENT_PATHS: Record<Category, (fill: string, stroke: string) => string> = {
  atasan: (f, s) =>
    `<path d="M70 40 L100 30 Q120 44 140 30 L170 40 L196 80 L172 94 L162 78 L162 190 L78 190 L78 78 L68 94 L44 80 Z" fill="${f}" stroke="${s}" stroke-width="3" stroke-linejoin="round"/><path d="M100 30 Q120 58 140 30" fill="none" stroke="${s}" stroke-width="3"/>`,
  bawahan: (f, s) =>
    `<path d="M82 30 L158 30 L170 200 L128 200 L120 84 L112 200 L70 200 Z" fill="${f}" stroke="${s}" stroke-width="3" stroke-linejoin="round"/><rect x="82" y="30" width="76" height="12" fill="${s}" opacity=".35"/>`,
  dress: (f, s) =>
    `<path d="M96 24 L144 24 L150 70 L134 92 L180 206 L60 206 L106 92 L90 70 Z" fill="${f}" stroke="${s}" stroke-width="3" stroke-linejoin="round"/><path d="M104 24 Q120 44 136 24" fill="none" stroke="${s}" stroke-width="3"/>`,
  outer: (f, s) =>
    `<path d="M70 36 L102 26 L120 60 L138 26 L170 36 L198 196 L170 200 L160 90 L160 206 L80 206 L80 90 L70 200 L42 196 Z" fill="${f}" stroke="${s}" stroke-width="3" stroke-linejoin="round"/><path d="M120 60 L120 206" stroke="${s}" stroke-width="3"/>`,
  sepatu: (f, s) =>
    `<path d="M40 150 Q44 118 74 116 L100 120 Q120 138 160 140 Q196 144 200 168 L200 178 L40 178 Z" fill="${f}" stroke="${s}" stroke-width="3" stroke-linejoin="round"/><rect x="40" y="172" width="160" height="10" rx="4" fill="${s}"/>`,
  tas: (f, s) =>
    `<path d="M92 84 Q92 44 120 44 Q148 44 148 84" fill="none" stroke="${s}" stroke-width="7"/><rect x="62" y="80" width="116" height="104" rx="14" fill="${f}" stroke="${s}" stroke-width="3"/><rect x="108" y="104" width="24" height="10" rx="3" fill="${s}" opacity=".5"/>`,
  hijab: (f, s) =>
    `<path d="M120 26 Q166 26 168 84 Q170 120 196 176 L44 176 Q70 120 72 84 Q74 26 120 26 Z" fill="${f}" stroke="${s}" stroke-width="3" stroke-linejoin="round"/><ellipse cx="120" cy="88" rx="30" ry="36" fill="${SKIN}"/><path d="M106 96 Q112 90 118 96 M122 96 Q128 90 134 96" stroke="${HAIR}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`,
  aksesoris: (f, s) =>
    `<circle cx="120" cy="116" r="58" fill="none" stroke="${f}" stroke-width="12"/><circle cx="120" cy="58" r="12" fill="${s}"/>`,
};

export interface GarmentSpec {
  category: Category;
  colors: readonly Color[];
  pattern: Pattern;
}

/** Ilustrasi satu item (kotak 240x240, latar transparan seperti cutout). */
export function garmentSvg(spec: GarmentSpec, opts: { background?: boolean } = {}): string {
  const base = hex(spec.colors, "#847666");
  const acc = accent(spec.colors, base);
  const { defs, fill } = fillFor("p", spec.pattern, base, acc);
  const stroke = shade(base, -0.35);
  const bg = opts.background ? `<rect width="240" height="240" rx="20" fill="${BG}"/>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="480" height="480"><defs>${defs}</defs>${bg}${GARMENT_PATHS[spec.category](fill, stroke)}</svg>`;
}

export interface FigureSpec {
  hijab?: GarmentSpec;
  top?: GarmentSpec;
  bottom?: GarmentSpec;
  dress?: GarmentSpec;
  outer?: GarmentSpec;
  shoes?: GarmentSpec;
  bag?: GarmentSpec;
  label?: string;
}

/** Figur seluruh badan (avatar / hasil try-on mode mock). Rasio potret 3:4. */
export function figureSvg(spec: FigureSpec): string {
  const parts: string[] = [];
  const defs: string[] = [];
  const paint = (id: string, g: GarmentSpec | undefined, fallback: string) => {
    if (!g) return { fill: fallback, stroke: shade(fallback, -0.3) };
    const base = hex(g.colors, fallback);
    const f = fillFor(id, g.pattern, base, accent(g.colors, base));
    if (f.defs) defs.push(f.defs);
    return { fill: f.fill, stroke: shade(base, -0.3) };
  };

  const top = paint("top", spec.dress ?? spec.top, "#B9AEA0");
  const bottom = paint("bot", spec.dress ?? spec.bottom, "#A99D8E");
  const shoes = paint("sho", spec.shoes, "#6B5446");

  // latar
  parts.push(`<rect width="300" height="400" fill="${BG}"/>`);
  parts.push(`<ellipse cx="150" cy="378" rx="70" ry="8" fill="#000" opacity=".08"/>`);

  // kaki & sepatu
  parts.push(`<rect x="124" y="300" width="18" height="66" fill="${SKIN}"/><rect x="158" y="300" width="18" height="66" fill="${SKIN}"/>`);
  parts.push(
    `<path d="M112 364 Q114 354 132 354 L144 356 L146 374 L112 374 Z" fill="${shoes.fill}" stroke="${shoes.stroke}" stroke-width="2"/><path d="M154 356 L168 354 Q186 354 188 364 L188 374 L154 374 Z" fill="${shoes.fill}" stroke="${shoes.stroke}" stroke-width="2"/>`,
  );

  // bawahan / rok dress
  if (spec.dress) {
    parts.push(
      `<path d="M116 150 L184 150 L206 340 L94 340 Z" fill="${bottom.fill}" stroke="${bottom.stroke}" stroke-width="2" stroke-linejoin="round"/>`,
    );
  } else {
    parts.push(
      `<path d="M114 196 L186 196 L192 360 L156 360 L150 236 L144 360 L108 360 Z" fill="${bottom.fill}" stroke="${bottom.stroke}" stroke-width="2" stroke-linejoin="round"/>`,
    );
  }

  // lengan
  parts.push(`<rect x="84" y="112" width="20" height="110" rx="10" fill="${top.fill}" stroke="${top.stroke}" stroke-width="2"/><rect x="196" y="112" width="20" height="110" rx="10" fill="${top.fill}" stroke="${top.stroke}" stroke-width="2"/>`);
  parts.push(`<circle cx="94" cy="226" r="8" fill="${SKIN}"/><circle cx="206" cy="226" r="8" fill="${SKIN}"/>`);

  // badan / atasan
  parts.push(
    `<path d="M104 104 Q150 92 196 104 L190 ${spec.dress ? 160 : 204} L110 ${spec.dress ? 160 : 204} Z" fill="${top.fill}" stroke="${top.stroke}" stroke-width="2" stroke-linejoin="round"/>`,
  );

  // outer
  if (spec.outer) {
    const o = paint("out", spec.outer, "#847666");
    parts.push(
      `<path d="M100 104 L136 98 L130 230 L96 228 Z" fill="${o.fill}" stroke="${o.stroke}" stroke-width="2"/><path d="M200 104 L164 98 L170 230 L204 228 Z" fill="${o.fill}" stroke="${o.stroke}" stroke-width="2"/>`,
    );
  }

  // leher & kepala
  parts.push(`<rect x="141" y="86" width="18" height="20" fill="${SKIN}"/>`);
  if (spec.hijab) {
    const h = paint("hij", spec.hijab, "#D8CEBE");
    parts.push(
      `<path d="M150 22 Q190 22 192 66 Q194 100 214 130 L86 130 Q106 100 108 66 Q110 22 150 22 Z" fill="${h.fill}" stroke="${h.stroke}" stroke-width="2"/>`,
    );
    parts.push(`<ellipse cx="150" cy="66" rx="24" ry="28" fill="${SKIN}"/>`);
  } else {
    parts.push(`<path d="M120 70 Q118 24 150 24 Q182 24 180 70 L184 112 L116 112 Z" fill="${HAIR}"/>`);
    parts.push(`<ellipse cx="150" cy="64" rx="25" ry="29" fill="${SKIN}"/>`);
    parts.push(`<path d="M125 52 Q150 30 176 52 L176 40 Q150 22 124 40 Z" fill="${HAIR}"/>`);
  }
  parts.push(
    `<path d="M138 68 Q143 62 148 68 M152 68 Q157 62 162 68" stroke="${HAIR}" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M144 80 Q150 85 156 80" stroke="#8C4A3A" stroke-width="2" fill="none" stroke-linecap="round"/>`,
  );

  // tas
  if (spec.bag) {
    const b = paint("bag", spec.bag, "#1D1914");
    parts.push(
      `<path d="M210 214 Q210 196 222 196 Q234 196 234 214" fill="none" stroke="${b.stroke}" stroke-width="3"/><rect x="204" y="212" width="36" height="32" rx="6" fill="${b.fill}" stroke="${b.stroke}" stroke-width="2"/>`,
    );
  }

  if (spec.label) {
    const safe = spec.label.replace(/[<>&"]/g, "");
    parts.push(
      `<rect x="12" y="12" width="${16 + safe.length * 6.4}" height="22" rx="11" fill="#F8F4ED"/><text x="20" y="27" font-family="sans-serif" font-size="11" fill="#1D1914">${safe}</text>`,
    );
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 400" width="600" height="800"><defs>${defs.join("")}</defs>${parts.join("")}</svg>`;
}

export function svgBytes(svg: string): Uint8Array {
  return new TextEncoder().encode(svg);
}
