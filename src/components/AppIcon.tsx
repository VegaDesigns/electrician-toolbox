import Svg, { Path } from "react-native-svg";
import { Platform } from "react-native";
import { useAppTheme } from "../theme";

const paths = {
  back: "M15 4 7 12l8 8",
  up: "m5 15 7-7 7 7",
  check: "m4 12 5 5L20 6",
  close: "m6 6 12 12M6 18 18 6",
  history: "M3 11a9 9 0 1 1 2.6 7.4M3 4v7h7m2-4v5l3 2",
  settings: "M3 6h11m4 0h3M3 18h3m4 0h11M18 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM10 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z",
  preferences: "M10 3h4l.75 2.6 1.6.92 2.65-.58 2 3.46-1.85 1.98v1.4L21 14.7l-2 3.46-2.65-.57-1.6.91L14 21h-4l-.75-2.5-1.6-.91-2.65.57-2-3.46 1.85-1.92v-1.4L3 9.4l2-3.46 2.65.58 1.6-.92L10 3Zm5.2 9a3.2 3.2 0 1 1-6.4 0 3.2 3.2 0 0 1 6.4 0",
  right: "m9 5 7 7-7 7",
  more: "M5 12h.2M12 12h.2M19 12h.2",
  preview: "M4 4h16a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1M8 21h8M12 17v4",
  cloud: "M6.5 18a4.5 4.5 0 0 1-.7-8.95A6.5 6.5 0 0 1 18.5 9a4.5 4.5 0 0 1-.5 9h-1M9 15l2 2 4-5",
  down: "m5 9 7 7 7-7",
  grid: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
  list: "M4 6h1m4 0h11M4 12h1m4 0h11M4 18h1m4 0h11",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6",
  reset: "M4 4v6h6M4 10a8 8 0 1 1 2 8",
  menu: "M4 6h16M4 12h16M4 18h16",
  copy: "M9 9h11v11H9zM5 15H4V4h11v1",
  lock: "M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5zM12 14v3",
} as const;
export type IconName = keyof typeof paths;
export function AppIcon({ name, size = 22, color }: { name: IconName; size?: number; color?: string }) {
  const { theme } = useAppTheme();
  return <Svg width={size} height={size} viewBox="0 0 24 24" {...(Platform.OS === "web" ? { "aria-hidden": true } : { accessible: false })}>
    <Path d={paths[name]} fill="none" stroke={color ?? theme.colors.text} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>;
}
