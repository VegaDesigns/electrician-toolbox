import ConduitFillScreen from "../src/screens/conduitFill/ConduitFillScreen";
import { BetaProGate } from "../src/beta";

export default function ConduitFillRoute() {
  return <BetaProGate feature="Fill Guide" returnPath="/conduit-fill"><ConduitFillScreen /></BetaProGate>;
}
