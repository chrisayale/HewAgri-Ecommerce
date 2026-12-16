"use client";

import type { ReactNode } from "react";
import { CheckCircleIcon, ExclamationTriangleIcon, InformationCircleIcon, ShieldCheckIcon } from "@heroicons/react/24/outline";
import { montant, nombre, dateFr, PastilleDscr } from "./ui";

// Sections d'analyse du dossier (données de GET /credits/banque/credit/:id,
// voir service.analysebanque.ts côté serveur).

export const Ligne = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex gap-3 py-1.5 text-[13px]">
    <dt className="w-40 shrink-0 text-slate-500">{label}</dt>
    <dd className="min-w-0 flex-1 break-words font-medium text-slate-800">{children === 0 ? "0" : children || "—"}</dd>
  </div>
);

export const Bloc = ({ titre, sousTitre, children, id }: { titre: string; sousTitre?: string; children: ReactNode; id?: string }) => (
  <section id={id} className="scroll-mt-4 rounded-xl border border-slate-200 bg-white p-4 break-inside-avoid">
    <h3 className="text-[12px] font-semibold uppercase tracking-wide text-slate-500">{titre}</h3>
    {sousTitre ? <p className="mt-0.5 text-[12px] text-slate-400">{sousTitre}</p> : null}
    <div className="mt-2">{children}</div>
  </section>
);

const Mini = ({ label, valeur, detail, ton }: { label: string; valeur: ReactNode; detail?: ReactNode; ton?: "vert" | "ambre" | "rouge" }) => (
  <div className="rounded-xl bg-slate-50 px-3 py-2">
    <p className="text-[11.5px] text-slate-500">{label}</p>
    <p className={`text-[15px] font-semibold tabular-nums notranslate ${ton === "vert" ? "text-emerald-700" : ton === "ambre" ? "text-amber-700" : ton === "rouge" ? "text-rose-700" : "text-slate-900"}`}>{valeur}</p>
    {detail ? <p className="text-[11px] text-slate-500">{detail}</p> : null}
  </div>
);

const RECO: Record<string, { label: string; classe: string; trait: string }> = {
  favorable: { label: "Favorable", classe: "bg-emerald-50 text-emerald-800 ring-emerald-200", trait: "stroke-emerald-500" },
  a_examiner: { label: "À examiner", classe: "bg-amber-50 text-amber-800 ring-amber-200", trait: "stroke-amber-500" },
  defavorable: { label: "Défavorable", classe: "bg-rose-50 text-rose-800 ring-rose-200", trait: "stroke-rose-500" },
};

export function SyntheseDecision({ detail }: { detail: any }) {
  const s = detail?.synthese;
  if (!s) return null;
  const r = RECO[s.recommandation] || RECO.a_examiner;
  const liste = (titre: string, items: string[], Icone: any, couleur: string) =>
    items?.length ? (
      <div>
        <p className="mb-1 text-[12px] font-semibold text-slate-600">{titre}</p>
        <ul className="space-y-1">
          {items.map((t) => <li key={t} className="flex gap-2 text-[12.5px] text-slate-700"><Icone className={`mt-0.5 h-4 w-4 shrink-0 ${couleur}`} /><span>{t}</span></li>)}
        </ul>
      </div>
    ) : null;
  return (
    <Bloc id="synthese" titre="Synthèse d’analyse" sousTitre="Aide à la décision calculée sur les données de la plateforme. La décision reste celle de la banque.">
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-3">
          <div className="relative h-16 w-16 shrink-0">
            <svg viewBox="0 0 36 36" className="h-16 w-16 -rotate-90"><circle cx="18" cy="18" r="15.5" fill="none" stroke="#e2e8f0" strokeWidth="3.5" /><circle cx="18" cy="18" r="15.5" fill="none" className={r.trait} strokeWidth="3.5" strokeLinecap="round" strokeDasharray={`${(s.score / 100) * 97.4} 97.4`} /></svg>
            <span className="absolute inset-0 flex items-center justify-center text-[16px] font-bold text-slate-900">{s.score}</span>
          </div>
          <div>
            <p className="text-[11.5px] text-slate-500">Score / 100</p>
            <span className={`mt-0.5 inline-flex rounded-full px-2.5 py-1 text-[12.5px] font-semibold ring-1 ring-inset ${r.classe}`}>{r.label}</span>
          </div>
        </div>
        <div className="grid flex-1 grid-cols-2 gap-2 sm:grid-cols-3">
          <Mini label={s.dscr_source === "indicatif" ? "DSCR (indicatif)" : "DSCR"} valeur={s.dscr_retenu != null ? nombre(s.dscr_retenu, 2) : "—"} ton={s.dscr_retenu == null ? undefined : s.dscr_retenu >= 1.5 ? "vert" : s.dscr_retenu >= 1.1 ? "ambre" : "rouge"} />
          <Mini label="Part du revenu annuel" valeur={s.ratio_montant_revenu_pct != null ? `${nombre(s.ratio_montant_revenu_pct, 1)} %` : "—"} detail="montant / revenu estimé" />
          <Mini label="Échéance mensuelle" valeur={s.echeance_mensuelle_cdf != null ? montant(s.echeance_mensuelle_cdf) : "—"} detail={detail.montant_cdf ? `sur ${montant(detail.montant_cdf)}` : undefined} />
        </div>
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {liste("Points forts", s.points_forts, CheckCircleIcon, "text-emerald-600")}
        {liste("Points d’attention", s.points_attention, ExclamationTriangleIcon, "text-amber-600")}
      </div>
      {s.donnees_manquantes?.length ? <div className="mt-3 rounded-lg bg-slate-50 p-3">{liste("Données manquantes", s.donnees_manquantes, InformationCircleIcon, "text-slate-400")}</div> : null}
    </Bloc>
  );
}

const oui = (v: boolean) => (v ? "✓" : "—");

export function ProfilMembre({ d, coopDossier }: { d: any; coopDossier?: string }) {
  const k = d.kyc || {};
  const docs = k.documents || {};
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Bloc id="demandeur" titre="Membre demandeur">
        <dl>
          <Ligne label="Nom">{d.nom}</Ligne>
          <Ligne label="Sexe · âge">{[d.sexe === "F" ? "Femme" : d.sexe === "M" ? "Homme" : d.sexe, d.age ? `${d.age} ans` : null].filter(Boolean).join(" · ")}</Ligne>
          <Ligne label="État civil · ménage">{[d.etat_civil, d.taille_menage ? `${d.taille_menage} personne(s)` : null].filter(Boolean).join(" · ")}</Ligne>
          <Ligne label="Localisation">{d.localisation}</Ligne>
          <Ligne label="Téléphone">{d.phone}</Ligne>
          <Ligne label="E-mail">{d.email}</Ligne>
          <Ligne label="Mobile money">{d.mobile_money}</Ligne>
          <Ligne label="Coopérative du dossier">{coopDossier}</Ligne>
          <Ligne label="Personne de contact">{d.proche ? `${d.proche.nom}${d.proche.lien ? ` (${d.proche.lien})` : ""}${d.proche.telephone ? ` · ${d.proche.telephone}` : ""}` : ""}</Ligne>
          <Ligne label="Compte créé le">{dateFr(d.compte_cree_le)}</Ligne>
        </dl>
      </Bloc>
      <div className="space-y-4">
        <Bloc titre="Identité vérifiée (KYC)">
          <div className="mb-2 flex items-center gap-2">
            <ShieldCheckIcon className={`h-5 w-5 ${k.verifie ? "text-emerald-600" : "text-slate-300"}`} />
            <span className={`text-[13px] font-semibold ${k.verifie ? "text-emerald-700" : "text-amber-700"}`}>{k.verifie ? "Identité vérifiée" : "Vérification non faite"}</span>
            {k.completion_pct != null ? <span className="ml-auto text-[12px] text-slate-500">Dossier KYC : {k.completion_pct} %</span> : null}
          </div>
          <dl>
            <Ligne label="Pièce d’identité">{k.piece}</Ligne>
            <Ligne label="Vérifié le">{k.date_verification ? dateFr(k.date_verification) : ""}</Ligne>
            <Ligne label="Consentement données">{k.consentement ? "Donné" : "Non recueilli"}</Ligne>
          </dl>
          <div className="mt-2 grid grid-cols-5 gap-1 text-center text-[11px]">
            {[["Photo", docs.photo], ["Recto", docs.piece_recto], ["Verso", docs.piece_verso], ["Selfie", docs.selfie], ["Domicile", docs.domicile]].map(([l, v]) => (
              <span key={l as string} className={`rounded-md px-1 py-1 ${v ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-400"}`}>{oui(!!v)} {l as string}</span>
            ))}
          </div>
        </Bloc>
        <Bloc titre="Exploitation">
          <dl>
            <Ligne label="Surface cultivée">{d.hectares_cultives ? `${nombre(d.hectares_cultives, 2)} ha` : ""}</Ligne>
            <Ligne label="Cultures">{Array.isArray(d.cultures) ? d.cultures.join(", ") : d.cultures}</Ligne>
            <Ligne label="Type d’agriculture">{d.type_agriculture}</Ligne>
          </dl>
        </Bloc>
      </div>
    </div>
  );
}

export function Adhesions({ adhesions }: { adhesions: any[] }) {
  if (!adhesions?.length) return null;
  return (
    <Bloc titre={`Adhésions (${adhesions.length})`} sousTitre="Seules les coopératives dont le membre fait partie.">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] text-[12.5px]">
          <thead className="text-left text-slate-500"><tr><th className="py-1.5 font-medium">Coopérative</th><th className="font-medium">Depuis</th><th className="font-medium">Statut</th><th className="font-medium">Cotisation</th><th className="font-medium">Carte</th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {adhesions.map((a) => (
              <tr key={a.id_cooperative}>
                <td className="py-2 font-medium text-slate-800">{a.cooperative}{a.principale ? <span className="ml-1.5 rounded bg-emerald-50 px-1.5 py-0.5 text-[10.5px] text-emerald-700">principale</span> : null}</td>
                <td className="text-slate-600">{dateFr(a.date_adhesion)}{a.anciennete_mois != null ? <span className="text-slate-400"> · {a.anciennete_mois} mois</span> : null}</td>
                <td className="capitalize text-slate-600">{String(a.statut || "").replace(/_/g, " ")}</td>
                <td className={a.cotisation_a_jour ? "text-emerald-700" : "text-amber-700"}>{a.cotisation_a_jour ? "À jour" : "En retard"}</td>
                <td className="text-slate-600">{a.carte}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Bloc>
  );
}

export function ProfilCooperative({ d }: { d: any }) {
  const m = d.membres || {};
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Bloc id="demandeur" titre="Coopérative demandeuse">
        <dl>
          <Ligne label="Nom">{d.nom}{d.sigle ? ` (${d.sigle})` : ""}</Ligne>
          <Ligne label="N° enregistrement">{d.num_enregistrement}</Ligne>
          <Ligne label="Statut juridique">{[d.formelle ? "Formelle" : "Informelle", d.forme_juridique].filter(Boolean).join(" · ")}</Ligne>
          <Ligne label="Statut plateforme">{d.statut}</Ligne>
          <Ligne label="Création · ancienneté">{[dateFr(d.date_creation), d.anciennete_mois != null ? `${d.anciennete_mois} mois` : null].filter(Boolean).join(" · ")}</Ligne>
          <Ligne label="Adresse">{[d.adresse, d.localisation].filter(Boolean).join(" · ")}</Ligne>
          <Ligne label="Responsable">{d.responsable ? `${d.responsable.nom}${d.responsable.phone ? ` · ${d.responsable.phone}` : ""}` : ""}</Ligne>
          <Ligne label="Contact">{[d.phone, d.email].filter(Boolean).join(" · ")}</Ligne>
          <Ligne label="Mobile money">{d.mobile_money}</Ligne>
          <Ligne label="Commission sur ventes">{d.taux_commission_vente != null ? `${nombre(d.taux_commission_vente, 2)} %` : ""}</Ligne>
        </dl>
      </Bloc>
      <Bloc titre="Membres">
        <div className="grid grid-cols-2 gap-2">
          <Mini label="Membres inscrits" valeur={nombre(m.total)} detail={m.declares ? `${nombre(m.declares)} déclarés` : undefined} />
          <Mini label="Actifs" valeur={nombre(m.actifs)} />
          <Mini label="Femmes · hommes" valeur={`${nombre(m.femmes)} · ${nombre(m.hommes)}`} detail={m.total ? `${Math.round((m.femmes / m.total) * 100)} % de femmes` : undefined} />
          <Mini label="Cotisations à jour" valeur={`${nombre(m.cotisations_a_jour)} / ${nombre(m.total)}`} ton={m.total && m.cotisations_a_jour / m.total >= 0.7 ? "vert" : "ambre"} />
          <Mini label="Identités vérifiées" valeur={`${nombre(m.kyc_verifies)} / ${nombre(m.total)}`} ton={m.kyc_verifies ? undefined : "ambre"} />
          <Mini label="Cartes attribuées" valeur={`${nombre(m.cartes_attribuees)} / ${nombre(m.total)}`} />
        </div>
      </Bloc>
    </div>
  );
}

export function Production({ p, cooperative }: { p: any; cooperative?: boolean }) {
  if (!p) return null;
  if (!p.nombre) return <Bloc id="production" titre="Production et livraisons"><p className="text-[12.5px] text-slate-500">Aucune livraison enregistrée à la coopérative.</p></Bloc>;
  const maxQ = Math.max(...(p.par_saison || []).map((s: any) => s.quantite), 1);
  const unite = p.par_produit?.[0]?.unite || "";
  return (
    <Bloc id="production" titre="Production et livraisons" sousTitre={cooperative ? "Livraisons reçues des membres de la coopérative." : "Livraisons du membre à sa ou ses coopératives."}>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Mini label="Livraisons" valeur={nombre(p.nombre)} detail={`du ${dateFr(p.premiere)} au ${dateFr(p.derniere)}`} />
        <Mini label="Quantité totale" valeur={`${nombre(p.quantite_totale)} ${unite}`} detail={`${p.saisons_actives} saison(s) active(s)`} />
        <Mini label="Dernière livraison" valeur={p.jours_depuis_derniere != null ? (p.jours_depuis_derniere > 60 ? `il y a ${Math.round(p.jours_depuis_derniere / 30)} mois` : `il y a ${p.jours_depuis_derniere} j`) : "—"} ton={p.jours_depuis_derniere > 365 ? "ambre" : undefined} />
        <Mini label="Tendance" valeur={p.tendance_pct != null ? `${p.tendance_pct > 0 ? "+" : ""}${nombre(p.tendance_pct, 1)} %` : "—"} detail="dernière saison vs précédente" ton={p.tendance_pct == null ? undefined : p.tendance_pct >= 0 ? "vert" : "ambre"} />
      </div>
      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <Mini label="Valeur réelle encaissée" valeur={montant(p.valeur_reelle_cdf)} detail={`${p.lignes_avec_prix} livraison(s) avec prix enregistré`} />
        <Mini label="Valeur indicative" valeur={p.valeur_indicative_cdf != null ? montant(p.valeur_indicative_cdf) : "—"} detail={p.lignes_valorisees_indicatif ? `${p.lignes_valorisees_indicatif} livraison(s) estimée(s) au prix de vente de la coopérative` : undefined} />
      </div>

      {p.par_saison?.length ? (
        <div className="mt-4">
          <p className="mb-2 text-[12px] font-semibold text-slate-600">Par saison</p>
          <div className="space-y-1.5">
            {p.par_saison.map((s: any) => (
              <div key={s.saison} className="grid grid-cols-[110px_1fr_auto] items-center gap-3 text-[12.5px]">
                <span className="text-slate-600">{s.saison}</span>
                <span className="h-2.5 overflow-hidden rounded-full bg-slate-100"><span className="block h-full rounded-full bg-primary-green" style={{ width: `${(s.quantite / maxQ) * 100}%` }} /></span>
                <span className="tabular-nums text-slate-800 notranslate">{nombre(s.quantite)} {unite} · {s.nombre} liv.{s.valeur_cdf != null ? ` · ${montant(s.valeur_cdf)}` : ""}</span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {p.par_produit?.length ? (
        <div className="mt-4 overflow-x-auto">
          <p className="mb-1 text-[12px] font-semibold text-slate-600">Par produit</p>
          <table className="w-full min-w-[460px] text-[12.5px]">
            <thead className="text-left text-slate-500"><tr><th className="py-1.5 font-medium">Produit</th><th className="text-right font-medium">Livraisons</th><th className="text-right font-medium">Quantité</th><th className="text-right font-medium">Valeur</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {p.par_produit.map((x: any) => (
                <tr key={x.produit}><td className="py-1.5 text-slate-800">{x.produit}</td><td className="text-right tabular-nums">{x.nombre}</td><td className="text-right tabular-nums notranslate">{nombre(x.quantite)} {x.unite || ""}</td><td className="text-right tabular-nums notranslate">{x.valeur_cdf != null ? montant(x.valeur_cdf) : "—"}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {p.dernieres?.length ? (
        <div className="mt-4 overflow-x-auto">
          <p className="mb-1 text-[12px] font-semibold text-slate-600">Dernières livraisons</p>
          <table className="w-full min-w-[460px] text-[12.5px]">
            <thead className="text-left text-slate-500"><tr><th className="py-1.5 font-medium">Date</th>{cooperative ? <th className="font-medium">Membre</th> : null}<th className="font-medium">Produit</th><th className="text-right font-medium">Quantité</th><th className="text-right font-medium">Montant</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {p.dernieres.map((l: any, i: number) => (
                <tr key={i}>
                  <td className="py-1.5 text-slate-600">{dateFr(l.date)}</td>
                  {cooperative ? <td className="text-slate-700">{l.membre || "—"}</td> : null}
                  <td className="text-slate-800">{l.produit || "—"}</td>
                  <td className="text-right tabular-nums notranslate">{nombre(l.quantite)} {l.unite || ""}</td>
                  <td className="text-right tabular-nums notranslate">{l.montant_cdf != null ? montant(l.montant_cdf) : l.valeur_indicative_cdf != null ? <span className="text-slate-500" title="Valeur indicative">≈ {montant(l.valeur_indicative_cdf)}</span> : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </Bloc>
  );
}

export function StockVentes({ stock, ventes }: { stock: any; ventes: any }) {
  if (!stock && !ventes) return null;
  return (
    <Bloc id="activite" titre="Stock et ventes de la coopérative">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Mini label="Produits en stock" valeur={nombre(stock?.produits)} detail={`${nombre(stock?.en_ligne)} en ligne sur le marché`} />
        <Mini label="Valeur du stock" valeur={montant(stock?.valeur_cdf)} detail="au prix de vente coopérative" />
        <Mini label="Commandes reçues" valeur={nombre(ventes?.commandes)} />
        <Mini label="Ventes encaissées" valeur={montant(ventes?.montant_encaisse_cdf)} detail={`${nombre(ventes?.encaissees)} commande(s) payée(s) ou livrée(s)`} ton={ventes?.montant_encaisse_cdf ? "vert" : "ambre"} />
      </div>
      {ventes?.par_etat?.length ? (
        <div className="mt-3 flex flex-wrap gap-2 text-[12px]">
          {ventes.par_etat.map((e: any) => <span key={e.etat} className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-600">{e.libelle} : <b className="text-slate-900">{e.nombre}</b> · <span className="notranslate">{montant(e.montant_cdf)}</span></span>)}
        </div>
      ) : null}
    </Bloc>
  );
}

export function Remboursement({ r, titre = "Comportement de remboursement" }: { r: any; titre?: string }) {
  if (!r) return null;
  return (
    <div>
      <p className="mb-1.5 text-[12px] font-semibold text-slate-600">{titre}</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Mini label="Crédits accordés" valeur={`${nombre(r.accordes)} / ${nombre(r.demandes)}`} detail={r.rejetes ? `${r.rejetes} rejeté(s)` : "demandes"} />
        <Mini label="Remboursés · défauts" valeur={`${nombre(r.soldes)} · ${nombre(r.defauts)}`} ton={r.defauts ? "rouge" : r.soldes ? "vert" : undefined} />
        <Mini label="Taux de remboursement" valeur={r.taux_remboursement_pct != null ? `${nombre(r.taux_remboursement_pct, 1)} %` : "—"} detail={r.taux_remboursement_pct == null ? "aucun crédit clôturé" : undefined} />
        <Mini label="Encours actuel" valeur={montant(r.encours_cdf)} detail={r.retard_max_jours ? `retard max ${r.retard_max_jours} j` : `${nombre(r.en_cours)} crédit(s) en cours`} ton={r.encours_cdf ? "ambre" : undefined} />
      </div>
    </div>
  );
}

export function DscrIndicatif({ dscr }: { dscr: any }) {
  if (!dscr) return null;
  return (
    <div className="mt-3 rounded-lg border border-dashed border-amber-300 bg-amber-50/50 p-3 text-[12.5px] text-slate-700">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">DSCR indicatif</span>
        <PastilleDscr valeur={dscr.valeur} />
      </div>
      <p className="mt-1 text-[12px] text-slate-600">
        Revenu moyen estimé : <b className="notranslate">{montant(dscr.revenu_moyen_saison_cdf)}</b> par saison ({dscr.base || "valeur des livraisons au prix de vente de la coopérative"}), pour une échéance de <b className="notranslate">{montant(dscr.echeance_par_saison_cdf)}</b> par saison. Estimation : les livraisons n’ont pas de prix réel enregistré et les dépenses ne sont pas déduites.
      </p>
    </div>
  );
}

// ---------- Score détaillé, classe et confiance ----------
const CLASSES = ["E", "D", "C", "B", "A"];
const COULEUR_CLASSE: Record<string, string> = { A: "bg-emerald-700", B: "bg-lime-500", C: "bg-amber-400", D: "bg-orange-500", E: "bg-rose-600" };

export function ScoreDetaille({ s, confiance }: { s: any; confiance?: { pct: number; manquants: string[] } }) {
  if (!s?.detail_score) return null;
  const tonBarre = (pct: number) => (pct >= 75 ? "bg-emerald-600" : pct >= 50 ? "bg-lime-500" : pct >= 30 ? "bg-amber-500" : "bg-rose-500");
  return (
    <Bloc id="score" titre="Détail du score (modèle indicatif)" sousTitre="Six critères pondérés : remboursement 30, ratios financiers 25, production 15, coopérative 10, garanties 10, KYC et documents 10.">
      <div className="flex flex-wrap items-center gap-5 rounded-xl bg-[#14281d] p-4 text-white">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-300">Score de crédit indicatif</p>
          <p className="text-[34px] font-bold leading-none tabular-nums">{s.score}<span className="text-[15px] font-normal text-white/60"> / 100</span></p>
        </div>
        <span className="rounded-lg bg-amber-500 px-4 py-1.5 text-[22px] font-bold" aria-label={`Classe ${s.classe}`}>{s.classe}</span>
        <div className="min-w-[180px] flex-1">
          <div className="flex gap-0.5">{CLASSES.map((c) => <div key={c} className={`h-2 flex-1 ${COULEUR_CLASSE[c]} ${c === s.classe ? "ring-2 ring-white" : "opacity-80"}`} />)}</div>
          <div className="mt-1 flex text-[10px] text-white/70">{CLASSES.map((c) => <span key={c} className="flex-1 text-center">{c}</span>)}</div>
          {confiance ? (
            <>
              <p className="mt-2 text-[11.5px] text-white/80">Confiance (complétude des données) <b className="text-white">{confiance.pct} %</b></p>
              <div className="mt-1 h-1.5 rounded-full bg-white/20"><div className="h-1.5 rounded-full bg-amber-400" style={{ width: `${confiance.pct}%` }} /></div>
            </>
          ) : null}
        </div>
      </div>
      <ul className="mt-4 space-y-3">
        {s.detail_score.map((c: any) => {
          const pct = (c.points / c.max) * 100;
          return (
            <li key={c.critere} className="grid grid-cols-[1fr_auto] items-center gap-x-4 sm:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_auto]">
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-slate-800">{c.critere}</p>
                <p className="text-[11.5px] text-slate-500">Poids {c.poids} % · {c.justification}</p>
              </div>
              <div className="order-3 col-span-2 mt-1 h-2 rounded-full bg-slate-100 sm:order-none sm:col-span-1 sm:mt-0"><div className={`h-2 rounded-full ${tonBarre(pct)}`} style={{ width: `${pct}%` }} /></div>
              <p className="text-right text-[13px] font-bold tabular-nums text-slate-900">{c.points} / {c.max}</p>
            </li>
          );
        })}
      </ul>
      <div className="mt-3 flex items-center justify-between border-t border-slate-200 pt-2 text-[14px] font-bold"><span>Score total</span><span className="text-amber-600">{s.score} / 100</span></div>
      {confiance?.manquants?.length ? (
        <div className="mt-3 rounded-lg border-l-4 border-amber-500 bg-amber-50 p-3">
          <p className="text-[12.5px] font-semibold text-amber-800">Données manquantes qui amélioreraient le score et la confiance</p>
          <ul className="mt-1 list-disc pl-5 text-[12.5px] text-slate-700">{confiance.manquants.map((m) => <li key={m}>{m}</li>)}</ul>
        </div>
      ) : null}
    </Bloc>
  );
}

// ---------- Formalisation de la coopérative ----------
export function Formalisation({ f }: { f: any }) {
  if (!f) return null;
  const ton = f.indice >= 75 ? "text-emerald-700" : f.indice >= 50 ? "text-lime-700" : f.indice >= 25 ? "text-amber-700" : "text-rose-700";
  return (
    <Bloc id="formalisation" titre="Formalisation de la coopérative" sousTitre="Statut légal, pièces obligatoires selon la forme juridique (droit OHADA) et indice de formalisation de la plateforme.">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className={`rounded-xl p-4 ring-1 ring-inset ${f.formelle ? "bg-emerald-50 ring-emerald-200" : "bg-amber-50 ring-amber-200"}`}>
          <p className="text-[11.5px] font-semibold uppercase tracking-wide text-slate-500">Statut juridique</p>
          <p className={`mt-1 text-[18px] font-bold ${f.formelle ? "text-emerald-800" : "text-amber-800"}`}>{f.formelle ? "Formelle" : "Informelle"}</p>
          <p className="text-[12px] text-slate-600">{f.forme_juridique_libelle || "Forme juridique non précisée"}</p>
        </div>
        <div className="rounded-xl bg-slate-50 p-4">
          <p className="text-[11.5px] font-semibold uppercase tracking-wide text-slate-500">N° d’enregistrement</p>
          <p className="mt-1 text-[18px] font-bold text-slate-900 notranslate">{f.num_enregistrement || "—"}</p>
          <p className="text-[12px] text-slate-600">Créée le {f.date_creation ? dateFr(f.date_creation) : "— (non renseigné)"} · inscrite le {dateFr(f.date_inscription_plateforme)}</p>
        </div>
        <div className="rounded-xl bg-slate-50 p-4">
          <p className="text-[11.5px] font-semibold uppercase tracking-wide text-slate-500">Indice de formalisation</p>
          <p className={`mt-1 text-[18px] font-bold tabular-nums ${ton}`}>{nombre(f.indice, 0)} / 100</p>
          <p className="text-[12px] text-slate-600">{f.palier} · {f.nb_documents} pièce(s) déposée(s)</p>
        </div>
      </div>
      <div className="mt-3 grid gap-2 text-[12.5px] sm:grid-cols-4">
        {[["Statut légal", f.composantes?.statut, 30], ["Pièces légales", f.composantes?.documents, 40], ["Import / export", f.composantes?.import_export, 15], ["Compte bancaire / MM", f.composantes?.compte, 15]].map(([l, v, m]: any) => (
          <div key={l} className="rounded-lg ring-1 ring-inset ring-slate-200 px-3 py-2"><p className="text-slate-500">{l}</p><p className="font-semibold tabular-nums">{nombre(v, 0)} / {m}</p></div>
        ))}
      </div>
      <p className="mb-1 mt-4 text-[12px] font-semibold text-slate-600">Pièces obligatoires</p>
      {f.documents_obligatoires?.length ? (
        <ul className="divide-y divide-slate-100 rounded-lg ring-1 ring-inset ring-slate-200">
          {f.documents_obligatoires.map((o: any) => (
            <li key={o.categorie} className="flex items-center gap-2 px-3 py-2 text-[12.5px]">
              {o.satisfait ? <CheckCircleIcon className="h-4 w-4 text-emerald-600" /> : <ExclamationTriangleIcon className="h-4 w-4 text-amber-600" />}
              <span className="flex-1 text-slate-800">{o.libelle}</span>
              <span className={o.satisfait ? "font-medium text-emerald-700" : "text-amber-700"}>{o.satisfait ? `Fournie${o.piece ? ` (${o.piece})` : ""}` : "Manquante"}</span>
            </li>
          ))}
        </ul>
      ) : <p className="text-[12.5px] text-slate-500">La forme juridique n’est pas précisée : la liste des pièces obligatoires ne peut pas être établie. Les pièces déposées figurent dans « Pièces jointes ».</p>}
      <p className="mt-3 text-[12.5px] text-slate-600">Compte bancaire : <b>{f.compte_bancaire ? "déclaré" : "aucun"}</b> · Mobile money business : <b>{f.mobile_money_business ? "oui" : "non"}</b></p>
      {f.recommandations?.length ? <ul className="mt-2 list-disc pl-5 text-[12px] text-slate-500">{f.recommandations.map((r: string) => <li key={r}>{r}</li>)}</ul> : null}
    </Bloc>
  );
}

// ---------- Performance par saison et saisonnalité ----------
export function PerformanceSaisons({ p, cooperative }: { p: any; cooperative?: boolean }) {
  const saisons: any[] = p?.par_saison || [];
  if (!saisons.length) return null;
  const mois: any[] = p.par_mois || [];
  const maxMois = Math.max(1, ...mois.map((m) => m.valeur_cdf || 0));
  const cellule = "px-3 py-2 text-right tabular-nums";
  const ligne = (label: string, f: (s: any) => ReactNode, total?: ReactNode) => (
    <tr className="border-t border-slate-100"><th className="px-3 py-2 text-left font-semibold text-slate-700">{label}</th>{saisons.map((s) => <td key={s.saison} className={cellule}>{f(s)}</td>)}<td className={`${cellule} font-semibold`}>{total ?? "—"}</td></tr>
  );
  return (
    <Bloc titre="Performance par saison culturale" sousTitre="Saison A : septembre à janvier · B : février à juin · C : juillet à août. Valeurs estimées au prix de vente de la coopérative quand le prix réel manque.">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-[12.5px]">
          <thead><tr className="bg-[#14281d] text-white"><th className="px-3 py-2 text-left">Indicateur</th>{saisons.map((s) => <th key={s.saison} className="px-3 py-2 text-right">{s.saison}</th>)}<th className="px-3 py-2 text-right">Total</th></tr></thead>
          <tbody>
            {ligne("Période", (s) => s.periode)}
            {ligne("Cultures", (s) => s.produits?.join(", ") || "—")}
            {cooperative ? ligne("Membres participants", (s) => nombre(s.participants)) : null}
            {ligne("Livraisons", (s) => nombre(s.nombre), nombre(p.nombre))}
            {ligne("Quantité livrée (kg)", (s) => nombre(s.quantite), nombre(p.quantite_totale))}
            {ligne("Prix moyen (CDF/kg)", (s) => (s.prix_moyen_cdf != null ? nombre(s.prix_moyen_cdf) : "—"))}
            {ligne("Valeur (CDF)", (s) => (s.valeur_cdf != null ? nombre(s.valeur_cdf) : "—"), p.valeur_indicative_cdf != null ? nombre(p.valeur_indicative_cdf) : "—")}
          </tbody>
        </table>
      </div>
      {mois.some((m) => m.valeur_cdf) ? (
        <figure className="mt-4">
          <figcaption className="mb-2 text-[12px] font-semibold text-slate-600">Saisonnalité : valeur livrée par mois (toutes années)</figcaption>
          <div className="flex h-36 items-end gap-1.5 border-b border-slate-200">
            {mois.map((m) => (
              <div key={m.mois} className="group relative flex h-full flex-1 flex-col justify-end" title={`${m.libelle} : ${m.valeur_cdf ? montant(m.valeur_cdf) : "aucune livraison"} · ${nombre(m.quantite)} kg`}>
                <div className="rounded-t bg-emerald-700 transition group-hover:bg-emerald-600" style={{ height: `${((m.valeur_cdf || 0) / maxMois) * 100}%` }} />
              </div>
            ))}
          </div>
          <div className="mt-1 flex gap-1.5">{mois.map((m) => <span key={m.mois} className="flex-1 text-center text-[10.5px] text-slate-500">{m.libelle}</span>)}</div>
          <p className="mt-2 text-[12px] text-slate-500">Les mois sans livraison correspondent aux périodes de trésorerie tendue : les échéances gagnent à être placées après les récoltes.</p>
        </figure>
      ) : null}
    </Bloc>
  );
}

// ---------- Parcelles ----------
export function Parcelles({ parcelles }: { parcelles: any }) {
  const l: any[] = parcelles?.liste || [];
  return (
    <Bloc titre="Exploitation : parcelles" sousTitre={l.length ? `${l.length} parcelle(s) · ${nombre(parcelles.total_ha, 2)} ha · GPS : ${parcelles.gps}/${l.length}` : undefined}>
      {l.length ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[480px] text-[12.5px]">
            <thead><tr className="text-left text-slate-500"><th className="py-1.5">Parcelle</th><th>Saison</th><th>Culture</th><th className="text-right">Superficie</th><th className="pl-3">Lieu</th><th>Foncier</th></tr></thead>
            <tbody>{l.map((x) => <tr key={x.code} className="border-t border-slate-100"><td className="py-1.5 font-semibold">{x.code}</td><td>{x.saison || "—"}</td><td>{x.culture || "—"}</td><td className="text-right tabular-nums">{x.superficie_ha != null ? `${nombre(x.superficie_ha, 2)} ha` : "—"}</td><td className="pl-3">{x.lieu || "—"}</td><td>{x.tenure || "—"}</td></tr>)}</tbody>
          </table>
        </div>
      ) : <p className="text-[12.5px] text-slate-500">Aucune parcelle enregistrée sur la plateforme.</p>}
    </Bloc>
  );
}

// ---------- Garanties ----------
export function Garanties({ g, montantCdf }: { g: any; montantCdf?: number | null }) {
  const l: any[] = g?.liste || [];
  return (
    <div>
      <p className="mb-1 text-[12px] font-semibold text-slate-600">Garanties proposées</p>
      {l.length ? (
        <table className="w-full text-[12.5px]">
          <thead><tr className="bg-[#14281d] text-white"><th className="px-3 py-1.5 text-left">Garantie</th><th className="px-3 py-1.5 text-right">Valeur déclarée</th></tr></thead>
          <tbody>
            {l.map((x, i) => <tr key={i} className="border-t border-slate-100"><td className="px-3 py-1.5">{x.libelle}</td><td className="px-3 py-1.5 text-right tabular-nums">{x.valeur_cdf ? montant(x.valeur_cdf) : "Non chiffrée"}</td></tr>)}
            <tr className="border-t border-slate-300 bg-emerald-50 font-semibold"><td className="px-3 py-1.5">Total des garanties chiffrées</td><td className="px-3 py-1.5 text-right tabular-nums">{montant(g.total_cdf)}{g.couverture_pct != null ? ` · ${nombre(g.couverture_pct, 0)} %${montantCdf ? " du montant" : ""}` : ""}</td></tr>
          </tbody>
        </table>
      ) : <p className="text-[12.5px] text-slate-500">Aucune garantie déclarée.</p>}
    </div>
  );
}

// ---------- Risques ----------
const NIVEAU: Record<string, string> = { Faible: "text-emerald-700", Moyen: "text-amber-700", "Élevé": "text-rose-700" };
export function Risques({ risques }: { risques: any[] }) {
  if (!risques?.length) return null;
  return (
    <Bloc id="risques" titre="Risques et mesures d’atténuation" sousTitre="Déduits automatiquement des données du dossier.">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[480px] text-[12.5px]">
          <thead><tr className="bg-[#14281d] text-white"><th className="px-3 py-1.5 text-left">Risque</th><th className="px-3 py-1.5 text-left">Niveau</th><th className="px-3 py-1.5 text-left">Mesure d’atténuation</th></tr></thead>
          <tbody>{risques.map((r) => <tr key={r.risque} className="border-t border-slate-100"><td className="px-3 py-1.5 font-semibold text-slate-800">{r.risque}</td><td className={`px-3 py-1.5 font-semibold ${NIVEAU[r.niveau] || ""}`}>{r.niveau}</td><td className="px-3 py-1.5 text-slate-600">{r.mesure}</td></tr>)}</tbody>
        </table>
      </div>
    </Bloc>
  );
}

// ---------- Échéancier ----------
export function Echeancier({ e, debut }: { e: any[]; debut?: string }) {
  if (!e?.length) return null;
  return (
    <div>
      <p className="mb-1 text-[12px] font-semibold text-slate-600">Échéancier indicatif du capital ({e.length} mensualités{debut ? `, à partir du ${dateFr(debut)}` : ""})</p>
      <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
        {e.map((x) => <div key={x.numero} className="rounded-lg bg-slate-50 px-2 py-1.5 text-[11.5px]"><p className="text-slate-500">Éch. {x.numero} · {dateFr(x.date)}</p><p className="font-semibold tabular-nums">{montant(x.montant)}</p></div>)}
      </div>
      <p className="mt-1 text-[11.5px] text-slate-500">Hors intérêts et frais : le taux est fixé par la banque.</p>
    </div>
  );
}
