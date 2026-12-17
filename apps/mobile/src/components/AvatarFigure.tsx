import Svg, { Circle, Ellipse, Path, Rect } from "react-native-svg";

/** Ilustrasi figur netral (placeholder avatar, seperti mockup). */
export function AvatarFigure({ height = 280 }: { height?: number }) {
  const w = (height * 3) / 4;
  return (
    <Svg width={w} height={height} viewBox="0 0 300 400">
      <Ellipse cx={150} cy={378} rx={70} ry={8} fill="#000" opacity={0.06} />
      <Rect x={124} y={300} width={18} height={66} fill="#C68A62" />
      <Rect x={158} y={300} width={18} height={66} fill="#C68A62" />
      <Path d="M112 364 Q114 354 132 354 L144 356 L146 374 L112 374 Z" fill="#847666" />
      <Path d="M154 356 L168 354 Q186 354 188 364 L188 374 L154 374 Z" fill="#847666" />
      <Path d="M114 196 L186 196 L192 360 L156 360 L150 236 L144 360 L108 360 Z" fill="#B5A897" />
      <Rect x={84} y={112} width={20} height={110} rx={10} fill="#C9BDAE" />
      <Rect x={196} y={112} width={20} height={110} rx={10} fill="#C9BDAE" />
      <Circle cx={94} cy={226} r={8} fill="#C68A62" />
      <Circle cx={206} cy={226} r={8} fill="#C68A62" />
      <Path d="M104 104 Q150 92 196 104 L190 204 L110 204 Z" fill="#C9BDAE" />
      <Rect x={141} y={86} width={18} height={20} fill="#C68A62" />
      <Path d="M120 70 Q118 24 150 24 Q182 24 180 70 L184 112 L116 112 Z" fill="#2A1E18" />
      <Ellipse cx={150} cy={64} rx={25} ry={29} fill="#C68A62" />
      <Path d="M125 52 Q150 30 176 52 L176 40 Q150 22 124 40 Z" fill="#2A1E18" />
      <Path d="M138 68 Q143 62 148 68 M152 68 Q157 62 162 68" stroke="#2A1E18" strokeWidth={2.4} fill="none" strokeLinecap="round" />
      <Path d="M144 80 Q150 85 156 80" stroke="#8C4A3A" strokeWidth={2} fill="none" strokeLinecap="round" />
    </Svg>
  );
}
