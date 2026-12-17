import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import {
  OCCASIONS,
  OCCASION_LABEL,
  PLANNER_UNLOCK_ITEMS,
  dayLongLabel,
  dayShortLabel,
  jakartaDateKey,
  type Occasion,
  type PlannerDayDTO,
} from "@moodis/shared";
import { Header } from "@/components/Header";
import { Icon } from "@/components/Icon";
import { Body, Button, Card, Chip, ChipRow, ErrorBox, H2, Loading, Screen, Small, Thumb } from "@/components/ui";
import { qk, useMe } from "@/hooks/queries";
import { api, ApiError } from "@/lib/api";
import { colors, fonts, radius } from "@/lib/theme";

/** Tab Outfit: pintu masuk "Buat outfit" + planner mingguan (slide 9). */
export default function OutfitTab() {
  const me = useMe();
  const unlocked = me.data?.plannerUnlocked ?? false;
  const count = me.data?.quota.wardrobe.count ?? 0;

  return (
    <Screen>
      <Header title="Outfit" />
      <Card style={{ gap: 10 }}>
        <H2>Buat outfit</H2>
        <Body muted>Pilih acara dan gaya, Moodis menyusun 3 outfit dari lemarimu dan melengkapi yang kurang.</Body>
        <Button label="Buat outfit" icon="sparkle" onPress={() => router.push("/buat-outfit")} />
      </Card>

      {unlocked ? (
        <Planner isPlus={me.data?.plan === "plus"} />
      ) : (
        <Card style={{ gap: 8 }}>
          <H2>Planner mingguan</H2>
          <Body muted>
            Planner terbuka setelah lemarimu berisi {PLANNER_UNLOCK_ITEMS} item. Sekarang: {count} item.
          </Body>
          <View style={styles.progress}>
            <View style={[styles.progressFill, { width: `${Math.min(100, (count / PLANNER_UNLOCK_ITEMS) * 100)}%` }]} />
          </View>
          <Button variant="light" small label="Tambah item ke lemari" onPress={() => router.push("/lemari")} style={{ alignSelf: "flex-start" }} />
        </Card>
      )}
    </Screen>
  );
}

function Planner({ isPlus }: { isPlus: boolean }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: qk.planner, queryFn: api.planner, select: (d) => d.days });
  const today = jakartaDateKey(new Date());
  const [selected, setSelected] = useState(today);

  useEffect(() => {
    if (q.data && !q.data.some((d) => d.date === selected)) setSelected(q.data[0]?.date ?? today);
  }, [q.data, selected, today]);

  const setDays = (d: { days: PlannerDayDTO[] }) => qc.setQueryData(qk.planner, d);

  if (q.isPending) return <Loading />;
  if (q.error) return <ErrorBox message={q.error.message} onRetry={() => void q.refetch()} />;

  const day = q.data.find((d) => d.date === selected);

  return (
    <View style={{ gap: 12 }}>
      <H2>Minggu ini</H2>
      <View style={styles.strip}>
        {q.data.map((d) => {
          const active = d.date === selected;
          return (
            <Pressable
              key={d.date}
              onPress={() => setSelected(d.date)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={[styles.day, active && { backgroundColor: colors.espresso }]}
            >
              <Small style={active ? { color: colors.sand } : undefined}>{dayShortLabel(d.date)}</Small>
              <Body style={[{ fontFamily: fonts.textSemi }, active && { color: colors.ivory }]}>{Number(d.date.slice(8))}</Body>
              <View style={[styles.dot, { opacity: d.entry ? 1 : 0 }, active && { backgroundColor: colors.ivory }]} />
            </Pressable>
          );
        })}
      </View>

      {day ? <DayPanel key={day.date} day={day} isPlus={isPlus} onDays={setDays} /> : null}

      {q.data
        .filter((d) => d.entry && d.date !== selected)
        .map((d) => (
          <Pressable key={d.date} onPress={() => setSelected(d.date)}>
            <View style={styles.entryRow}>
              <View style={{ flex: 1 }}>
                <Small>{dayLongLabel(d.date)}</Small>
                <Body style={{ fontFamily: fonts.textSemi }}>{d.entry?.title}</Body>
              </View>
              {d.entry?.weather ? <Weather w={d.entry.weather} /> : null}
              <Icon name="chevron" color={colors.taupe} />
            </View>
          </Pressable>
        ))}
    </View>
  );
}

function Weather({ w }: { w: { tempC: number; summary: string; rainy: boolean } }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
      <Icon name={w.rainy ? "rain" : "sun"} size={18} color={colors.taupe} />
      <Small>{Math.round(w.tempC)}°</Small>
    </View>
  );
}

function DayPanel({ day, isPlus, onDays }: { day: PlannerDayDTO; isPlus: boolean; onDays: (d: { days: PlannerDayDTO[] }) => void }) {
  const qc = useQueryClient();
  const [title, setTitle] = useState(day.entry?.title ?? "");
  const [occasion, setOccasion] = useState<Occasion>(day.entry?.occasion ?? "ngantor");
  const [editing, setEditing] = useState(!day.entry);
  const [error, setError] = useState<string | null>(null);
  const label = dayLongLabel(day.date);

  const onError = (e: Error) => {
    if (e instanceof ApiError && e.code === "QUOTA_EXCEEDED") router.push("/moodis-plus");
    setError(e.message);
  };

  const save = useMutation({
    mutationFn: () => api.plannerUpsert({ date: day.date, title: title.trim(), occasion }),
    onSuccess: (d) => {
      setError(null);
      setEditing(false);
      onDays(d);
    },
    onError,
  });
  const suggest = useMutation({
    mutationFn: () => api.plannerSuggest(day.date),
    onSuccess: (d) => {
      setError(null);
      onDays(d);
      void qc.invalidateQueries({ queryKey: qk.me });
    },
    onError,
  });
  const remove = useMutation({
    mutationFn: () => api.plannerDelete(day.date),
    onSuccess: () => {
      setTitle("");
      setEditing(true);
      void qc.invalidateQueries({ queryKey: qk.planner });
    },
    onError,
  });

  const entry = day.entry;

  return (
    <Card style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <H2 style={{ flex: 1 }}>{label}</H2>
        {entry?.weather ? <Weather w={entry.weather} /> : null}
      </View>

      {editing ? (
        <>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="Mis. Meeting klien, kondangan sepupu"
            placeholderTextColor={colors.taupe}
            style={styles.input}
            maxLength={80}
            accessibilityLabel="Agenda"
          />
          <ChipRow>
            {OCCASIONS.map((o) => (
              <Chip key={o} label={OCCASION_LABEL[o]} active={o === occasion} onPress={() => setOccasion(o)} style={{ backgroundColor: o === occasion ? colors.espresso : colors.ivory }} />
            ))}
          </ChipRow>
          <Button label="Simpan agenda" disabled={!title.trim()} loading={save.isPending} onPress={() => save.mutate()} />
        </>
      ) : entry ? (
        <>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Body style={{ fontFamily: fonts.textSemi }}>{entry.title}</Body>
              <Small>{OCCASION_LABEL[entry.occasion]}{entry.weather ? ` · ${entry.weather.summary}` : ""}</Small>
            </View>
            <Pressable onPress={() => setEditing(true)} hitSlop={8}>
              <Small muted={false}>Ubah</Small>
            </Pressable>
          </View>
          {entry.items.length ? (
            <ScrollView horizontal contentContainerStyle={{ gap: 8 }}>
              {entry.items.map((it) => (
                <Pressable key={it.id} onPress={() => router.push(`/item/${it.id}`)}>
                  <Thumb uri={it.cutoutUrl ?? it.imageUrl} size={72} style={{ backgroundColor: colors.ivory }} />
                </Pressable>
              ))}
            </ScrollView>
          ) : (
            <Small>Belum ada outfit untuk hari ini.</Small>
          )}
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Button small icon="sparkle" label={entry.items.length ? "Buatkan ulang" : "Buatkan outfit"} loading={suggest.isPending} onPress={() => suggest.mutate()} style={{ flex: 1 }} />
            <Button small variant="light" icon="trash" label="Hapus" loading={remove.isPending} onPress={() => remove.mutate()} />
          </View>
        </>
      ) : null}

      {!isPlus ? <Small>Info cuaca dan saran sesuai cuaca tersedia di Moodis+.</Small> : null}
      {error ? <Small style={{ color: colors.danger }}>{error}</Small> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  progress: { height: 8, borderRadius: 4, backgroundColor: colors.linen, overflow: "hidden" },
  progressFill: { height: 8, backgroundColor: colors.espresso },
  strip: { flexDirection: "row", gap: 6 },
  day: { flex: 1, alignItems: "center", paddingVertical: 8, borderRadius: radius.md, backgroundColor: colors.mist, gap: 2 },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.espresso },
  entryRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.linen },
  input: { backgroundColor: colors.ivory, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 12, fontFamily: fonts.text, fontSize: 15, color: colors.espresso },
});
