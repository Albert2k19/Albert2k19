import Svg, { Circle, Path, Rect } from "react-native-svg";
import { colors } from "@/lib/theme";

export type IconName =
  | "sparkle"
  | "hanger"
  | "wardrobe"
  | "chat"
  | "user"
  | "camera"
  | "plus"
  | "bookmark"
  | "bookmarkFilled"
  | "search"
  | "back"
  | "check"
  | "close"
  | "send"
  | "image"
  | "sun"
  | "rain"
  | "trash"
  | "gift"
  | "chevron";

export function Icon({ name, size = 22, color = colors.espresso, strokeWidth = 1.8 }: { name: IconName; size?: number; color?: string; strokeWidth?: number }) {
  const p = { stroke: color, strokeWidth, fill: "none", strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {name === "sparkle" && <Path {...p} d="M12 3c.6 4.2 2.4 6.2 7 7-4.6.8-6.4 2.8-7 7-.6-4.2-2.4-6.2-7-7 4.6-.8 6.4-2.8 7-7Z" />}
      {name === "hanger" && (
        <>
          <Path {...p} d="M12 7.5V7a2 2 0 1 0-2-2" />
          <Path {...p} d="M12 7.5 3.5 14a1.5 1.5 0 0 0 .9 2.7h15.2a1.5 1.5 0 0 0 .9-2.7L12 7.5Z" />
        </>
      )}
      {name === "wardrobe" && (
        <>
          <Rect {...p} x={4.5} y={3.5} width={15} height={17} rx={1.5} />
          <Path {...p} d="M12 3.5v17M10 11v2M14 11v2" />
        </>
      )}
      {name === "chat" && <Path {...p} d="M4.5 6.5a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H10l-4 3.5v-3.5h0a2 2 0 0 1-1.5-2v-8Z" />}
      {name === "user" && (
        <>
          <Circle {...p} cx={12} cy={8} r={3.5} />
          <Path {...p} d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5" />
        </>
      )}
      {name === "camera" && (
        <>
          <Path {...p} d="M4 8.5a2 2 0 0 1 2-2h2l1.5-2h5l1.5 2h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-9Z" />
          <Circle {...p} cx={12} cy={13} r={3.5} />
        </>
      )}
      {name === "plus" && <Path {...p} d="M12 5v14M5 12h14" />}
      {name === "bookmark" && <Path {...p} d="M7 4h10v16l-5-3.5L7 20V4Z" />}
      {name === "bookmarkFilled" && <Path {...p} fill={color} d="M7 4h10v16l-5-3.5L7 20V4Z" />}
      {name === "search" && (
        <>
          <Circle {...p} cx={11} cy={11} r={6} />
          <Path {...p} d="m20 20-4.5-4.5" />
        </>
      )}
      {name === "back" && <Path {...p} d="M15 5 8 12l7 7" />}
      {name === "chevron" && <Path {...p} d="m9 5 7 7-7 7" />}
      {name === "check" && <Path {...p} d="m5 12.5 4.5 4.5L19 7.5" />}
      {name === "close" && <Path {...p} d="M6 6l12 12M18 6 6 18" />}
      {name === "send" && <Path {...p} d="M4 12 20 4l-6 16-2.5-6.5L4 12Z" />}
      {name === "image" && (
        <>
          <Rect {...p} x={3.5} y={4.5} width={17} height={15} rx={2} />
          <Circle {...p} cx={9} cy={10} r={1.6} />
          <Path {...p} d="m4 17 5-4.5 4 3.5 3-2.5 4 3.5" />
        </>
      )}
      {name === "sun" && (
        <>
          <Circle {...p} cx={12} cy={12} r={3.5} />
          <Path {...p} d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" />
        </>
      )}
      {name === "rain" && (
        <>
          <Path {...p} d="M7 14a4 4 0 0 1 .5-8 5 5 0 0 1 9.5 1.5A3.3 3.3 0 0 1 17 14H7Z" />
          <Path {...p} d="m9 17-1 2.5M13 17l-1 2.5M17 17l-1 2.5" />
        </>
      )}
      {name === "trash" && <Path {...p} d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12" />}
      {name === "gift" && (
        <>
          <Rect {...p} x={4} y={9} width={16} height={11} rx={1.5} />
          <Path {...p} d="M3.5 9h17M12 9v11M12 9c-1.5-3.5-5-4-5-1.5S10 9 12 9Zm0 0c1.5-3.5 5-4 5-1.5S14 9 12 9Z" />
        </>
      )}
    </Svg>
  );
}
