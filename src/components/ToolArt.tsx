import { Image, View } from "react-native";
import type { ToolId } from "../toolbox";

const hardware = require("../../assets/images/tool-favorites.png");
const guides = require("../../assets/images/tool-guides.png");
// Two bundled 2×2 atlases. Native and web share the same crop and offline assets.
const artwork = {
  bending: [hardware, 0, 0], workpad: [hardware, 1, 0],
  "panel-colors": [hardware, 0, 1], "job-board": [hardware, 1, 1],
  "conduit-fill": [guides, 0, 0], "wire-guide": [guides, 1, 0],
  "trade-talk": [guides, 0, 1], "learn-practice": [guides, 1, 1],
} as const;
export function ToolArt({ id, size }: { id: ToolId; size: number }) {
  const [source, x, y] = artwork[id];
  return <View pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={{ width: size, height: size, overflow: "hidden" }}>
    <Image source={source} accessible={false} fadeDuration={0} resizeMode="stretch"
      style={{ position: "absolute", width: size * 2, height: size * 2, left: -x * size, top: -y * size }} />
  </View>;
}
