"use client";

import { useAppSelector } from "@/lib/hook";
import { baseUrl } from "@/constants";
import axios from "axios";
import Link from "next/link";
import React, { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { espaceDuCompte } from "@/lib/espaceCompte";

const SAISONS = ["A", "B", "C"];
const ANNEE_COURANTE = new Date().getFullYear();
const ANNEES = [0, 1, 2, 3, 4].map((o) => ANNEE_COURANTE - o);

// Mêmes 8 postes que helper.cashflowsaison.ts (LIBELLES_POSTES_DEPENSE).
const POSTES = [
  { id: "semences_plants", label: "Semences / plants" },
  { id: "preparation_sol", label: "Préparation du sol / labour" },
  { id: "engrais_amendements", label: "Engrais / amendements" },
  { id: "protection_phytosanitaire", label: "Protection phytosanitaire" },
  { id: "main_oeuvre", label: "Main-d'œuvre" },
  { id: "irrigation_eau", label: "Irrigation / eau" },
  { id: "recolte_transport_conditionnement", label: "Récolte / transport / conditionnement" },
  { id: "autres_charges", label: "Autres charges" },
];

const Page = () => {
  const { idcooperative } = useParams<{ idcooperative: string }>();
  const { isAuthenticated, user } = useAppSelector((state) => state.auth);
  // Compte banque / coopérative / transporteur : retour à l'accueil de l'espace,
  // qui explique pourquoi (voir lib/espaceCompte.ts).
  const routeur = useRouter();
  const autreEspace = isAuthenticated && espaceDuCompte(user) !== "agriculteur";
  useEffect(() => { if (autreEspace) routeur.replace("/espace-agriculteur"); }, [autreEspace, routeur]);
  const userId = (user as any)?.id;

  const [campagne, setCampagne] = useState("A");
  const [annee, setAnnee] = useState(ANNEE_COURANTE);
  const [poste, setPoste] = useState("");
  const [montant, setMontant] = useState("");
  const [description, setDescription] = useState("");
  const [depenses, setDepenses] = useState<any[]>([]);
  const [cashflow, setCashflow] = useState<any>(null);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");

  const charger = useCallback(() => {
    if (!userId || !idcooperative) return;
    const qs = `campagne=${campagne}&annee=${annee}&id_cooperative=${idcooperative}`;
    axios.get(`${baseUrl}/api/depensesproduction/liste/${userId}?${qs}`).then((r) => setDepenses(r.data?.data?.rows || [])).catch(() => setDepenses([]));
    axios.get(`${baseUrl}/api/depensesproduction/cashflow/${userId}?${qs}`).then((r) => setCashflow(r.data?.data)).catch(() => setCashflow(null));
  }, [userId, idcooperative, campagne, annee]);

  useEffect(() => { if (isAuthenticated) charger(); }, [isAuthenticated, charger]);

  const soumettre = async () => {
    if (!poste || !montant || parseFloat(montant) <= 0) {
      setMessage("Choisissez un poste et un montant valide.");
      return;
    }
    setSubmitting(true);
    setMessage("");
    try {
      await axios.post(`${baseUrl}/api/depensesproduction/depense/add`, {
        id_user: userId, id_cooperative: idcooperative, poste, montant: parseFloat(montant), campagne, annee, description: description || undefined,
      });
      setPoste(""); setMontant(""); setDescription("");
      charger();
    } catch (e: any) {
      setMessage(e?.response?.data?.message || "Erreur lors de l'enregistrement.");
    } finally {
      setSubmitting(false);
    }
  };

  if (autreEspace) return null;
  if (!isAuthenticated) {
    return (
      <main className="section-container p-5 md:px-10 lg:px-20">
        <p>Veuillez vous <Link href="/login" className="text-primary-green font-semibold">connecter</Link>.</p>
      </main>
    );
  }

  return (
    <main className="section-container p-5 md:p-10 lg:px-20 space-y-6">
      <Link href={`/espace-agriculteur/${idcooperative}`} className="text-primary-green text-sm font-semibold">
        ← Retour à ma coopérative
      </Link>
      <h1 className="text-2xl font-bold">Dépenses de production & cash flow</h1>

      <div className="flex gap-2 flex-wrap">
        {SAISONS.map((s) => (
          <button key={s} onClick={() => setCampagne(s)} className={`px-4 py-2 rounded-lg text-sm font-semibold ${campagne === s ? "bg-secondary-green text-white" : "bg-gray-100"}`}>
            Saison {s}
          </button>
        ))}
        {ANNEES.map((a) => (
          <button key={a} onClick={() => setAnnee(a)} className={`px-4 py-2 rounded-lg text-sm font-semibold ${annee === a ? "bg-secondary-green text-white" : "bg-gray-100"}`}>
            {a}
          </button>
        ))}
      </div>

      {cashflow && (
        <div className={`rounded-lg p-5 ${cashflow.cash_flow_net >= 0 ? "bg-green-50" : "bg-red-50"}`}>
          <p className="font-bold text-lg">Cash flow de la saison : {cashflow.cash_flow_net} CDF</p>
          <p className="text-sm mt-1">Revenus nets (approvisionnements) : {cashflow.total_revenus_net} CDF</p>
          <p className="text-sm">Dépenses de production : {cashflow.total_depenses} CDF</p>
          <p className="text-sm">Crédits membre pris cette saison : {cashflow.total_credits_saison} CDF</p>
        </div>
      )}

      <div className="border border-black/10 rounded-lg p-5 space-y-3">
        <h2 className="font-semibold">Nouvelle dépense</h2>
        <div className="flex gap-2 flex-wrap">
          {POSTES.map((p) => (
            <button key={p.id} onClick={() => setPoste(p.id)} className={`px-3 py-1.5 rounded-full text-xs font-semibold ${poste === p.id ? "bg-primary-green text-white" : "bg-gray-100"}`}>
              {p.label}
            </button>
          ))}
        </div>
        <input type="number" placeholder="Montant (CDF)" value={montant} onChange={(e) => setMontant(e.target.value)} className="w-full border border-gray-300 rounded-md px-4 py-2" />
        <input type="text" placeholder="Description (optionnel)" value={description} onChange={(e) => setDescription(e.target.value)} className="w-full border border-gray-300 rounded-md px-4 py-2" />
        {message && <p className="text-red-600 text-sm">{message}</p>}
        <button onClick={soumettre} disabled={submitting} className="bg-primary-green text-white px-5 py-2.5 rounded-lg font-semibold disabled:opacity-50">
          {submitting ? "Enregistrement..." : "Enregistrer la dépense"}
        </button>
      </div>

      <div>
        <h2 className="font-semibold mb-2">Historique de la saison</h2>
        {depenses.length === 0 ? (
          <p className="text-black/60">Aucune dépense enregistrée pour cette saison.</p>
        ) : (
          <div className="space-y-2">
            {depenses.map((d) => (
              <div key={d.id} className="flex justify-between border-b border-black/10 py-2">
                <span>{POSTES.find((p) => p.id === d.poste)?.label || d.poste}</span>
                <span className="font-semibold">{d.montant} {d.currency}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  );
};

export default Page;
