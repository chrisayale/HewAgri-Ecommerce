"use client";

import { useAppSelector } from "@/lib/hook";
import { useToast } from "@/context";
import { baseUrl } from "@/constants";
import axios from "axios";
import Link from "next/link";
import React, { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { espaceDuCompte } from "@/lib/espaceCompte";

const STATUTS_CREDIT: Record<number, { label: string; color: string }> = {
  0: { label: "En attente", color: "bg-amber-100 text-amber-700" },
  1: { label: "Validée", color: "bg-green-100 text-green-700" },
  2: { label: "En examen", color: "bg-blue-100 text-blue-700" },
  3: { label: "Rejetée", color: "bg-red-100 text-red-700" },
};

const Page = () => {
  const { idcooperative } = useParams<{ idcooperative: string }>();
  const { isAuthenticated, user } = useAppSelector((state) => state.auth);
  // Compte banque / coopérative / transporteur : retour à l'accueil de l'espace,
  // qui explique pourquoi (voir lib/espaceCompte.ts).
  const routeur = useRouter();
  const autreEspace = isAuthenticated && espaceDuCompte(user) !== "agriculteur";
  useEffect(() => { if (autreEspace) routeur.replace("/espace-agriculteur"); }, [autreEspace, routeur]);
  const notify = useToast();
  const userId = (user as any)?.id;

  const [profil, setProfil] = useState<any>(null);
  const [credits, setCredits] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Demande de crédit (voir controller.credits.ts add()) - ciblage bancaire
  // de l'alerte : "toutes" (défaut, banques_cibles=null) ou sélection
  // explicite d'une/plusieurs banques actives.
  const [banquesActives, setBanquesActives] = useState<{ id: number; bank: string }[]>([]);
  const [modeBanques, setModeBanques] = useState<"toutes" | "select">("toutes");
  const [banquesCiblees, setBanquesCiblees] = useState<number[]>([]);
  const [formCredit, setFormCredit] = useState({ montant: "", currency: "CDF", motif: "", periode_remboursement: "" });
  const [envoiEnCours, setEnvoiEnCours] = useState(false);

  const fetchCredits = React.useCallback(() => {
    if (!userId) return;
    axios
      .get(`${baseUrl}/api/credits/bymember/${userId}`)
      .then((creditsRes) => {
        const rows = (creditsRes.data?.data?.rows || []).filter(
          (c: any) => String(c.id_cooperative) === String(idcooperative)
        );
        setCredits(rows);
      })
      .catch(() => {});
  }, [userId, idcooperative]);

  useEffect(() => {
    if (!isAuthenticated || !userId || !idcooperative) {
      setLoading(false);
      return;
    }
    Promise.all([
      axios.get(`${baseUrl}/api/members/${userId}/profilcooperatif?id_cooperative=${idcooperative}`),
      axios.get(`${baseUrl}/api/credits/bymember/${userId}`),
      axios.get(`${baseUrl}/api/banks/list/actifs`),
    ])
      .then(([profilRes, creditsRes, banksRes]) => {
        setProfil(profilRes.data?.data);
        // Un membre peut être dans plusieurs coopératives (multi-appartenance) -
        // on ne garde ici que les demandes de crédit de LA coopérative consultée.
        const rows = (creditsRes.data?.data?.rows || []).filter(
          (c: any) => String(c.id_cooperative) === String(idcooperative)
        );
        setCredits(rows);
        setBanquesActives(banksRes.data?.data?.rows || []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [isAuthenticated, userId, idcooperative]);

  const handleSubmitCredit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formCredit.montant || !formCredit.motif || !formCredit.periode_remboursement) {
      notify("Veuillez renseigner le montant, le motif et la période de remboursement.", "error");
      return;
    }
    if (modeBanques === "select" && banquesCiblees.length === 0) {
      notify("Sélectionnez au moins une banque, ou choisissez \"Toutes les banques\".", "error");
      return;
    }
    setEnvoiEnCours(true);
    axios
      .post(`${baseUrl}/api/credits/credit/add`, {
        id_cooperative: idcooperative,
        id_member: userId,
        type_credit: "member",
        montant: parseFloat(formCredit.montant),
        currency: formCredit.currency,
        motif: formCredit.motif,
        periode_remboursement: parseInt(formCredit.periode_remboursement, 10),
        banques_cibles: modeBanques === "select" ? banquesCiblees : undefined,
      })
      .then(() => {
        notify("Demande de crédit envoyée avec succès.", "success");
        setFormCredit({ montant: "", currency: "CDF", motif: "", periode_remboursement: "" });
        setModeBanques("toutes");
        setBanquesCiblees([]);
        fetchCredits();
      })
      .catch((err) => {
        notify(err.response?.data?.message || "Erreur lors de l'envoi de la demande.", "error");
      })
      .finally(() => setEnvoiEnCours(false));
  };

  if (autreEspace) return null;
  if (!isAuthenticated) {
    return (
      <main className="section-container p-5 md:px-10 lg:px-20">
        <p>
          Veuillez vous{" "}
          <Link href="/login" className="text-primary-green font-semibold">
            connecter
          </Link>{" "}
          pour accéder à cette page.
        </p>
      </main>
    );
  }

  if (loading) return <main className="section-container p-5 md:px-10 lg:px-20">Chargement...</main>;

  return (
    <main className="section-container p-5 md:p-10 lg:px-20 space-y-8">
      <Link href="/espace-agriculteur" className="text-primary-green text-sm font-semibold">
        ← Mes coopératives
      </Link>

      <div>
        <h1 className="text-2xl font-bold">
          {profil?.cooperative_active?.cooperative || "Ma coopérative"}
        </h1>
        <div className="flex gap-2 mt-2 flex-wrap">
          <span className={`text-xs px-2 py-1 rounded-full ${profil?.est_principale ? "bg-green-100 text-green-700" : "bg-blue-100 text-blue-700"}`}>
            {profil?.est_principale ? "Coopérative principale" : "Coopérative secondaire"}
          </span>
          <span className="text-xs px-2 py-1 rounded-full bg-gray-100 text-gray-700">
            Adhésion : {profil?.statut_adhesion || "---"}
          </span>
          <span className="text-xs px-2 py-1 rounded-full bg-gray-100 text-gray-700">
            Carte : {profil?.carte_pvc?.statut === "active" ? "Active" : profil?.carte_pvc?.statut === "expiree" ? "Expirée" : "Non achetée"}
          </span>
        </div>
      </div>

      <Link
        href={`/espace-agriculteur/${idcooperative}/depenses`}
        className="inline-block bg-secondary-green text-white px-5 py-2.5 rounded-lg font-semibold hover:bg-primary-green transition-all"
      >
        Dépenses de production & cash flow
      </Link>

      <div className="border border-black/10 rounded-lg p-5 space-y-4">
        <h2 className="font-semibold text-lg">Nouvelle demande de crédit</h2>
        <form onSubmit={handleSubmitCredit} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-[13px] font-medium mb-1">Montant</label>
              <input
                type="number"
                min="1"
                value={formCredit.montant}
                onChange={(e) => setFormCredit({ ...formCredit, montant: e.target.value })}
                className="w-full border border-black/10 rounded-md px-3 py-1.5 text-[14px]"
              />
            </div>
            <div>
              <label className="block text-[13px] font-medium mb-1">Devise</label>
              <select
                value={formCredit.currency}
                onChange={(e) => setFormCredit({ ...formCredit, currency: e.target.value })}
                className="w-full border border-black/10 rounded-md px-3 py-1.5 text-[14px]"
              >
                <option value="CDF">CDF</option>
                <option value="USD">USD</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-[13px] font-medium mb-1">Motif</label>
            <input
              type="text"
              value={formCredit.motif}
              onChange={(e) => setFormCredit({ ...formCredit, motif: e.target.value })}
              placeholder="Ex: achat d'intrants"
              className="w-full border border-black/10 rounded-md px-3 py-1.5 text-[14px]"
            />
          </div>
          <div>
            <label className="block text-[13px] font-medium mb-1">Période de remboursement (mois)</label>
            <input
              type="number"
              min="1"
              value={formCredit.periode_remboursement}
              onChange={(e) => setFormCredit({ ...formCredit, periode_remboursement: e.target.value })}
              className="w-full border border-black/10 rounded-md px-3 py-1.5 text-[14px]"
            />
          </div>

          <div>
            <label className="block text-[13px] font-medium mb-2">Banques destinataires de l&apos;alerte</label>
            <div className="flex gap-2 mb-2">
              <button
                type="button"
                onClick={() => setModeBanques("toutes")}
                className={`flex-1 text-[13px] font-semibold py-1.5 rounded-md ${modeBanques === "toutes" ? "bg-primary-green text-white" : "border border-black/10"}`}
              >
                Toutes les banques (défaut)
              </button>
              <button
                type="button"
                onClick={() => setModeBanques("select")}
                className={`flex-1 text-[13px] font-semibold py-1.5 rounded-md ${modeBanques === "select" ? "bg-primary-green text-white" : "border border-black/10"}`}
              >
                Sélectionner
              </button>
            </div>
            {modeBanques === "select" && (
              <div className="flex flex-wrap gap-2">
                {banquesActives.map((b) => {
                  const selectionnee = banquesCiblees.includes(b.id);
                  return (
                    <button
                      type="button"
                      key={b.id}
                      onClick={() =>
                        setBanquesCiblees((prev) =>
                          selectionnee ? prev.filter((id) => id !== b.id) : [...prev, b.id]
                        )
                      }
                      className={`text-[13px] font-semibold px-3 py-1.5 rounded-full ${selectionnee ? "bg-primary-green text-white" : "border border-black/10"}`}
                    >
                      {b.bank}
                    </button>
                  );
                })}
                {banquesActives.length === 0 && (
                  <p className="text-[13px] text-black/50">Aucune banque partenaire active.</p>
                )}
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={envoiEnCours}
            className="bg-primary-green text-white font-semibold px-5 py-2.5 rounded-lg hover:bg-secondary-green disabled:opacity-50"
          >
            {envoiEnCours ? "Envoi en cours..." : "Envoyer la demande"}
          </button>
        </form>
      </div>

      <div>
        <h2 className="font-semibold text-lg mb-3">Mes demandes de crédit</h2>
        {credits.length === 0 ? (
          <p className="text-black/60">Aucune demande de crédit pour cette coopérative.</p>
        ) : (
          <div className="space-y-3">
            {credits.map((c) => {
              const statut = STATUTS_CREDIT[c.status] || STATUTS_CREDIT[0];
              return (
                <div key={c.id} className="border border-black/10 rounded-lg p-4 flex justify-between items-start">
                  <div>
                    <p className="font-semibold">
                      {c.montant} {c.currency}
                    </p>
                    <p className="text-sm text-black/60">{c.motif}</p>
                    {(c.campagne || c.annee) && (
                      <p className="text-xs text-black/40 mt-1">
                        {c.campagne ? `Saison ${c.campagne}` : ""} {c.annee || ""}
                      </p>
                    )}
                  </div>
                  <span className={`text-xs px-2 py-1 rounded-full whitespace-nowrap ${statut.color}`}>{statut.label}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
};

export default Page;
