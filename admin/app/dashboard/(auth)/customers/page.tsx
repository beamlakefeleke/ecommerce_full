import { generateMeta } from "@/lib/utils";
import { CustomersView } from "./customers-view";

export async function generateMetadata() {
  return generateMeta({
    title: "Customers",
    description: "Customer accounts, wallet and loyalty.",
    canonical: "/customers"
  });
}

export default function CustomersPage() {
  return <CustomersView />;
}
