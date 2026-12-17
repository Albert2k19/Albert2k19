import { Pressable, StyleSheet, Text, View } from "react-native";
import { formatRupiahShort, type ItemDTO } from "@moodis/shared";
import { colors, fonts, radius } from "@/lib/theme";
import { Badge, Thumb } from "./ui";

/** Kotak item seperti grid lemari di mockup. */
export function ItemTile({
  item,
  onPress,
  selected,
  showPrice,
  badge,
  size,
}: {
  item: ItemDTO;
  onPress?: () => void;
  selected?: boolean;
  showPrice?: boolean;
  badge?: string;
  size?: number;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={item.name}
      onPress={onPress}
      style={[styles.tile, size ? { width: size } : { flex: 1 }, selected && styles.selected]}
    >
      <View style={[styles.imgWrap, size ? { height: size } : null]}>
        <Thumb uri={item.cutoutUrl ?? item.imageUrl} size="100%" style={styles.thumb} />
        {item.status === "processing" ? (
          <View style={styles.badgePos}>
            <Badge label="Memproses" />
          </View>
        ) : item.status === "failed" ? (
          <View style={styles.badgePos}>
            <Badge label="Gagal" dark />
          </View>
        ) : badge ? (
          <View style={styles.badgePos}>
            <Badge label={badge} />
          </View>
        ) : null}
      </View>
      {showPrice ? (
        <Text style={styles.price} numberOfLines={1}>
          {item.priceIdr ? formatRupiahShort(item.priceIdr) : item.name}
        </Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: { borderRadius: radius.md },
  selected: { borderWidth: 2, borderColor: colors.espresso },
  imgWrap: { aspectRatio: 1, borderRadius: radius.md, overflow: "hidden" },
  thumb: { flex: 1, height: "100%", borderRadius: radius.md, backgroundColor: colors.mist },
  badgePos: { position: "absolute", top: 6, left: 6 },
  price: { fontFamily: fonts.text, fontSize: 12, color: colors.taupe, textAlign: "center", marginTop: 4 },
});
