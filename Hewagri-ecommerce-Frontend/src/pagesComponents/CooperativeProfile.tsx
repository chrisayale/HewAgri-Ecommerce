import { Page } from "@/components/CooperativeProfile";
import React from "react";

const CooperativeProfile = ({ data }: any) => {
  return (
    <main className="w-full mx-auto">
      <Page data={data} />
    </main>
  );
};

export default CooperativeProfile;
