"use client";

import OrderDetail from "@/components/Orders/OrderDetail";
import { useParams } from "next/navigation";

/** Détail d'une commande (compte ou invité, accès par référence de transaction). */
const Page = () => {
  const { id } = useParams();
  return <OrderDetail transaction={String(id)} />;
};

export default Page;
