import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";
import {
  CATEGORIES,
  CATEGORY_LABEL,
  COLORS,
  OCCASIONS,
  OCCASION_LABEL,
  PATTERNS,
  STYLES,
  STYLE_LABEL,
  formatRupiah,
  type Category,
  type Color,
  type Occasion,
  type Pattern,
  type Style,
} from "@moodis/shared";
import { Header } from "@/components/Header";
import { Badge, Body, Button, Chip, ErrorBox, H2, Loading, Screen, Small, Thumb } from "@/components/ui";
import { qk, useMe, useRefreshAll } from "@/hooks/queries";
import { api, buyLink } from "@/lib/api";
import { confirm } from "@/lib/confirm";
import { colors, fonts, radius } from "@/lib/theme";

const label = (s: string) => s.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());

function toggle<T>(list: T[], v: T, max: number): T[] {
  if (list.includes(v)) return list.filter((x) => x !== v);
  return list.length >= max ? list : [...list, v];
}

/** Detail item: lemari bisa dikoreksi tag-nya (koreksi dipakai ulang AI) atau dihapus; katalog bisa dibeli. */
export default function ItemDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const refresh = useRefreshAll();
  const me = useMe();
  const q = useQuery({
    queryKey: qk.item(id),
    queryFn: () => api.item(id),
    select: (d) => d.item,
    refetchInterval: (s) => (s.state.data?.item.status === "processing" ? 2000 : false),
  });

  const [name, setName] = useState("");
  const [category, setCategory] = useState<Category>("atasan");
  const [cols, setCols] = useState<Color[]>([]);
  const [pattern, setPattern] = useState<Pattern>("polos");
  const [occ, setOcc] = useState<Occasion[]>([]);
  const [sty, setSty] = useState<Style[]>([]);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (!q.data || dirty) return;
    setName(q.data.name);
    setCategory(q.data.category);
    setCols(q.data.colors);
    setPattern(q.data.pattern);
    setOcc(q.data.occasions);
    setSty(q.data.styles);
  }, [q.data, dirty]);

  const save = useMutation({
    mutationFn: () => api.updateItem(id, { name: name.trim(), category, colors: cols, pattern, occasions: occ, styles: sty }),
    onSuccess: (d) => {
      setDirty(false);
      qc.setQueryData(qk.item(id), d);
      refresh();
    },
  });
  const del = useMutation({
    mutationFn: () => api.deleteItem(id),
    onSuccess: () => {
      refresh();
      router.back();
    },
  });

  if (q.isPending) return <Loading />;
  if (q.error) {
    return (
      <Screen>
        <Header title="Item" back />
        <ErrorBox message={q.error.message} onRetry={() => void q.refetch()} />
      </Screen>
    );
  }
  const item = q.data;
  const own = item.source === "wardrobe";
  const edit = <T,>(fn: (v: T) => void) => (v: T) => {
    setDirty(true);
    fn(v);
  };

  return (
    <Screen edges={["top", "bottom"]}>
      <Header title={own ? "Item lemari" : "Item katalog"} back />
      <View style={styles.hero}>
        <Thumb uri={item.cutoutUrl ?? item.imageUrl} size="100%" style={{ flex: 1, height: "100%", backgroundColor: colors.mist }} />
      </View>
      {item.status === "processing" ? <Badge label="Memproses: memisahkan latar dan memberi tag…" /> : null}
      {item.status === "failed" ? <Badge dark label="Gagal diproses. Coba foto ulang." /> : null}

      {own ? (
        <>
          <View style={{ gap: 6 }}>
            <Small>Nama</Small>
            <TextInput value={name} onChangeText={edit(setName)} style={styles.input} maxLength={80} accessibilityLabel="Nama item" />
          </View>
          <Group title="Kategori">
            {CATEGORIES.map((c) => (
              <Chip key={c} label={CATEGORY_LABEL[c]} active={c === category} onPress={() => edit(setCategory)(c)} />
            ))}
          </Group>
          <Group title="Warna (maks 4)">
            {COLORS.map((c) => (
              <Chip key={c} label={label(c)} active={cols.includes(c)} onPress={() => edit(setCols)(toggle(cols, c, 4))} />
            ))}
          </Group>
          <Group title="Motif">
            {PATTERNS.map((p) => (
              <Chip key={p} label={label(p)} active={p === pattern} onPress={() => edit(setPattern)(p)} />
            ))}
          </Group>
          <Group title="Acara">
            {OCCASIONS.map((o) => (
              <Chip key={o} label={OCCASION_LABEL[o]} active={occ.includes(o)} onPress={() => edit(setOcc)(toggle(occ, o, 7))} />
            ))}
          </Group>
          <Group title="Gaya">
            {STYLES.map((s) => (
              <Chip key={s} label={STYLE_LABEL[s]} active={sty.includes(s)} onPress={() => edit(setSty)(toggle(sty, s, 7))} />
            ))}
          </Group>
          <Button label="Simpan koreksi" disabled={!dirty || !name.trim() || cols.length === 0} loading={save.isPending} onPress={() => save.mutate()} />
          {save.error ? <Small style={{ color: colors.danger }}>{save.error.message}</Small> : null}
          <Button
            variant="secondary"
            label="Buat outfit dari item ini"
            onPress={() => router.push({ pathname: "/buat-outfit", params: { anchor: item.id } })}
          />
          <Button
            variant="ghost"
            icon="trash"
            label="Hapus dari lemari"
            loading={del.isPending}
            onPress={() => void confirm("Hapus item?", "Foto item ini akan dihapus permanen.", "Hapus").then((ok) => ok && del.mutate())}
          />
        </>
      ) : (
        <>
          <H2>{item.name}</H2>
          <Body muted>
            {item.priceIdr ? formatRupiah(item.priceIdr) : ""}
            {item.shopName ? ` · ${item.shopName}` : ""}
          </Body>
          {item.isLocalBrand ? <Badge label="Brand lokal" /> : null}
          {item.buyUrl ? (
            <Button
              label="Lihat di Shopee"
              onPress={() => {
                const link = buyLink(item, "item", me.data?.referralCode);
                if (link) void WebBrowser.openBrowserAsync(link);
              }}
            />
          ) : null}
          <Button
            variant="secondary"
            label="Padukan dengan lemariku"
            onPress={() => router.push({ pathname: "/buat-outfit", params: { anchor: item.id } })}
          />
          <Small>Moodis mungkin menerima komisi afiliasi dari pembelian, tanpa biaya tambahan untukmu.</Small>
        </>
      )}
    </Screen>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 6 }}>
      <Small>{title}</Small>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { height: 300, borderRadius: radius.lg, overflow: "hidden" },
  input: { backgroundColor: colors.white, borderRadius: radius.md, borderWidth: 1, borderColor: colors.linen, paddingHorizontal: 14, paddingVertical: 12, fontFamily: fonts.text, fontSize: 15, color: colors.espresso },
});
