import BoxFillScreen from "../src/screens/boxFill/BoxFillScreen";
import { BetaProGate } from "../src/beta";

export default function BoxFillRoute() {
  return <BetaProGate feature="Box Fill" returnPath="/box-fill"><BoxFillScreen /></BetaProGate>;
}
