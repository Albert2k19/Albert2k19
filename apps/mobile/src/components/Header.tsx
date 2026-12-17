import { router } from "expo-router";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { IconButton, Title } from "./ui";

export function Header({ title, right, back }: { title: string; right?: ReactNode; back?: boolean }) {
  return (
    <View style={styles.row}>
      {back ? (
        <IconButton
          name="back"
          label="Kembali"
          onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
        />
      ) : null}
      <Title style={[{ flex: 1 }, back ? { fontSize: 22 } : null]}>{title}</Title>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: "row", alignItems: "center", gap: 10 } });
