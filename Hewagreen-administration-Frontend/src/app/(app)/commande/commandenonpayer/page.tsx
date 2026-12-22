"use client";
import PageCommandesEtat from "@/components/commandes/PageCommandesEtat";

// État 0 (voir ETATS dans components/commandes/ListeCommandes).
const CommandesNonPayees = () => <PageCommandesEtat etat={0} />;
export default CommandesNonPayees;
