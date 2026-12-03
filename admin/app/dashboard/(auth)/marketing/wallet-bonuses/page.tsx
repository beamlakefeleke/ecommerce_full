import { generateMeta } from "@/lib/utils";
import { WalletBonusesView } from "./wallet-bonuses-view";

export async function generateMetadata() {
  return generateMeta({ title: "Wallet Bonuses", description: "Wallet top-up bonuses.", canonical: "/marketing/wallet-bonuses" });
}
export default function WalletBonusesPage() { return <WalletBonusesView />; }
