import { Tabs } from "expo-router/js-tabs";
import { Icon, type IconName } from "@/components/Icon";
import { colors, fonts } from "@/lib/theme";

const TABS: Array<{ name: string; title: string; icon: IconName }> = [
  { name: "index", title: "Inspo", icon: "sparkle" },
  { name: "outfit", title: "Outfit", icon: "hanger" },
  { name: "lemari", title: "Lemari", icon: "wardrobe" },
  { name: "stylist", title: "Stylist", icon: "chat" },
  { name: "profil", title: "Profil", icon: "user" },
];

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.espresso,
        tabBarInactiveTintColor: colors.taupe,
        tabBarStyle: { backgroundColor: colors.ivory, borderTopColor: colors.linen, height: 64, paddingTop: 6 },
        tabBarLabelStyle: { fontFamily: fonts.textMedium, fontSize: 11, marginBottom: 6 },
        sceneStyle: { backgroundColor: colors.ivory },
      }}
    >
      {TABS.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{
            title: t.title,
            tabBarIcon: ({ color, focused }) => <Icon name={t.icon} color={String(color)} strokeWidth={focused ? 2.2 : 1.7} />,
          }}
        />
      ))}
    </Tabs>
  );
}
