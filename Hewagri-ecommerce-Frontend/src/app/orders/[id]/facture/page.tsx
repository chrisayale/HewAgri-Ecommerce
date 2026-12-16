"use client";

import DocumentViewer from "@/components/Orders/DocumentViewer";
import { useParams } from "next/navigation";

const Page = () => {
  const { id } = useParams();
  return <DocumentViewer transaction={String(id)} type="facture" />;
};

export default Page;
