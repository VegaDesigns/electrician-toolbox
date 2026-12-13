import WireGuideScreen from "../src/screens/wireGuide/WireGuideScreen";
import { BetaProGate } from "../src/beta";

export default function WireGuideRoute() {
  return <BetaProGate feature="Wire Guide" returnPath="/wire-guide"><WireGuideScreen /></BetaProGate>;
}
