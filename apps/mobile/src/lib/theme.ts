/** Sistem desain Moodis (slide 10): palet neutral luxury, Nunito untuk judul, Figtree untuk teks. */
export const colors = {
  espresso: "#1D1914",
  ivory: "#F8F4ED",
  sand: "#D8CEBE",
  linen: "#DDD2C2",
  taupe: "#847666",
  mist: "#EFE8DD",
  white: "#FFFFFF",
  danger: "#A3423A",
  overlay: "rgba(29,25,20,0.45)",
} as const;

export const fonts = {
  title: "Nunito_800ExtraBold",
  titleBold: "Nunito_700Bold",
  text: "Figtree_400Regular",
  textMedium: "Figtree_500Medium",
  textSemi: "Figtree_600SemiBold",
} as const;

export const radius = { sm: 10, md: 16, lg: 22, pill: 999 } as const;
export const space = (n: number) => n * 4;
