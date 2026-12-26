"use client";

import { useState, type ReactNode } from "react";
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
          <Ligne label="Création · ancienneté">{[d.date_creation ? dateFr(d.date_creation) : "création non renseignée", d.debut_activite && !d.date_creation ? `activité depuis ${dateFr(d.debut_activite)}` : null, d.anciennete_mois != null ? `${d.anciennete_mois} mois` : null].filter(Boolean).join(" · ")}</Ligne>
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

// Mêmes couleurs que l'écran Finance du POS.
const MODES_ENCAISSEMENT: [string, string, string, string][] = [
  ["en_ligne", "Boutique en ligne (Mobile Money)", "Confirmé par l’opérateur", "bg-emerald-600"],
  ["comptoir_mobile_money", "Vente directe, Mobile Money", "Numéro de transaction saisi par la coopérative", "bg-sky-500"],
  ["comptoir_cash", "Vente directe, espèces", "Déclaré par la coopérative, sans preuve d’un opérateur", "bg-amber-500"],
];

export function Encaissements({ e }: { e: any }) {
  if (!e) return null;
  const pct = (v: number | null) => (v == null ? "—" : `${nombre(v, 1)} %`);
  return (
    <Bloc id="encaissements" titre="Encaissements par mode de paiement" sousTitre="Ventes payées des 12 derniers mois, en CDF. Le Mobile Money rapporte plus de points que les espèces dans le score.">
      {!e.total?.nombre ? <p className="text-[13px] text-slate-500">Aucune vente encaissée sur 12 mois.</p> : (
        <>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <Mini label="Total encaissé" valeur={montant(e.total.montant_cdf)} detail={`${nombre(e.total.nombre)} vente(s)`} />
            <Mini label="Part Mobile Money" valeur={pct(e.mobile_money.pct)} detail={montant(e.mobile_money.montant_cdf)} />
            <Mini label="Part espèces" valeur={pct(e.cash.pct)} detail={montant(e.cash.montant_cdf)} />
          </div>
          <div className="mt-3 flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-slate-100">
            {MODES_ENCAISSEMENT.map(([cle, , , couleur]) => e.detail[cle].montant_cdf > 0 ? <div key={cle} className={couleur} style={{ flex: e.detail[cle].montant_cdf }} /> : null)}
          </div>
          <ul className="mt-2 divide-y divide-slate-100">
            {MODES_ENCAISSEMENT.map(([cle, label, preuve, couleur]) => (
              <li key={cle} className="flex items-center gap-3 py-2 text-[13px]">
                <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${couleur}`} />
                <span className="min-w-0 flex-1"><span className="font-medium text-slate-800">{label}</span><span className="block text-[11.5px] text-slate-500">{preuve} · {nombre(e.detail[cle].nombre)} vente(s)</span></span>
                <span className="text-right tabular-nums notranslate"><b className="text-slate-900">{pct(e.detail[cle].pct)}</b><span className="block text-[11.5px] text-slate-500">{montant(e.detail[cle].montant_cdf)}</span></span>
              </li>
            ))}
          </ul>
        </>
      )}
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
        <Mini label="Ventes en ligne encaissées" valeur={montant(ventes?.montant_encaisse_cdf)} detail={`${nombre(ventes?.encaissees)} commande(s) payée(s) ou livrée(s)`} ton={ventes?.montant_encaisse_cdf ? "vert" : "ambre"} />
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
        <span className="font-semibold">DSCR retenu ({dscr.source === "reel" ? "montants réels" : dscr.source === "mixte" ? "réel et estimé" : "estimé"})</span>
        <PastilleDscr valeur={dscr.valeur} />
      </div>
      <p className="mt-1 text-[12px] text-slate-600">
        Cash flow net moyen <b className="notranslate">{montant(dscr.cash_flow_moyen_saison_cdf)}</b> par saison sur {dscr.fenetre?.join(", ") || "les dernières saisons"} (revenu {montant(dscr.revenu_moyen_saison_cdf)} moins les dépenses déclarées ; base : {dscr.base}),
        pour une échéance de <b className="notranslate">{montant(dscr.echeance_par_saison_cdf)}</b> par saison{dscr.service_dette_existante_saison_cdf ? <> plus <b className="notranslate">{montant(dscr.service_dette_existante_saison_cdf)}</b> de crédits en cours</> : null}.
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
    <Bloc id="score" titre="Détail du score (modèle indicatif)" sousTitre={`Critères pondérés : ${s.detail_score.map((c: any) => `${c.critere.toLowerCase().replace("kyc", "KYC")} ${c.max}`).join(", ")}.`}>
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

// ---------- Analyse par saison (revenus, dépenses, cash flow) ----------
const SOURCE: Record<string, { label: string; classe: string }> = {
  reel: { label: "réel", classe: "bg-emerald-50 text-emerald-700" },
  mixte: { label: "réel + estimé", classe: "bg-sky-50 text-sky-700" },
  indicatif: { label: "estimé", classe: "bg-amber-50 text-amber-700" },
  aucun: { label: "—", classe: "bg-slate-50 text-slate-500" },
};

export function AnalyseSaisons({ t, mois, cooperative }: { t: any; mois?: any[]; cooperative?: boolean }) {
  const [choix, setChoix] = useState<string | null>(null);
  const saisons: any[] = t?.saisons || [];
  if (!saisons.length) return <Bloc id="saisons" titre="Analyse par saison"><p className="text-[12.5px] text-slate-500">Aucune livraison ni dépense enregistrée.</p></Bloc>;
  const sel = saisons.find((x) => x.cle === choix) || null;
  const tf = t.totaux_fenetre || {};
  const maxCf = Math.max(1, ...saisons.map((x) => Math.abs(x.cash_flow_net_cdf)));
  const maxMois = Math.max(1, ...(mois || []).map((m) => m.valeur_cdf || 0));
  const puce = (actif: boolean) => `rounded-full px-3 py-1 text-[12px] font-medium ring-1 ring-inset ${actif ? "bg-[#14281d] text-white ring-[#14281d]" : "bg-white text-slate-600 ring-slate-200 hover:ring-primary-green"}`;
  const cel = "px-2.5 py-1.5 text-right tabular-nums";
  const livs: any[] = sel ? t.livraisons?.[sel.cle] || [] : [];
  return (
    <Bloc id="saisons" titre="Analyse par saison : revenus, dépenses et cash flow" sousTitre={`Décision calculée sur ${t.fenetre?.join(", ") || "—"} (environ 12 mois jusqu’à la dernière saison d’activité ; une saison sans livraison compte pour zéro). Revenu retenu : ${t.base_revenu}.`}>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Mini label="Revenu (fenêtre)" valeur={montant(tf.revenu_cdf)} />
        <Mini label="Dépenses déclarées" valeur={montant(tf.depenses_cdf)} ton={tf.depenses_cdf ? undefined : "ambre"} detail={tf.depenses_cdf ? undefined : "aucune déclarée"} />
        <Mini label="Cash flow net" valeur={montant(tf.cash_flow_net_cdf)} ton={tf.cash_flow_net_cdf < 0 ? "rouge" : "vert"} />
        <Mini label="Marge nette" valeur={tf.marge_pct != null ? `${nombre(tf.marge_pct, 1)} %` : "—"} detail={tf.marge_pct == null ? "dépenses manquantes" : undefined} />
        <Mini label="Cash flow moyen / saison" valeur={t.cash_flow_moyen_saison_cdf != null ? montant(t.cash_flow_moyen_saison_cdf) : "—"} />
        <Mini label="Échéance / saison" valeur={t.echeance_nouvelle_saison_cdf != null ? montant(t.echeance_nouvelle_saison_cdf) : "—"} detail="crédit demandé" />
        <Mini label="Crédits en cours / saison" valeur={montant(t.service_dette_existante_saison_cdf)} detail={`${t.credits_en_cours || 0} crédit(s) déduit(s)`} />
        <Mini label="DSCR" valeur={t.dscr != null ? `${nombre(t.dscr, 2)} ×` : "—"} ton={t.dscr == null ? undefined : t.dscr >= 1.5 ? "vert" : t.dscr >= 1.1 ? "ambre" : "rouge"} detail={t.dscr_source ? SOURCE[t.dscr_source]?.label : "non calculable"} />
      </div>
      {t.saisons_sans_depenses?.length ? (
        <p className="mt-3 flex gap-2 rounded-lg bg-amber-50 px-3 py-2 text-[12.5px] text-amber-800"><ExclamationTriangleIcon className="h-4 w-4 shrink-0" />Aucune dépense déclarée pour {t.saisons_sans_depenses.join(", ")} : le cash flow de ces saisons est surestimé.</p>
      ) : null}

      <div className="mt-4 flex flex-wrap gap-1.5" role="tablist" aria-label="Choisir une saison">
        <button role="tab" aria-selected={!sel} onClick={() => setChoix(null)} className={puce(!sel)}>Toutes les saisons</button>
        {saisons.map((x) => (
          <button key={x.cle} role="tab" aria-selected={sel?.cle === x.cle} onClick={() => setChoix(x.cle)} className={puce(sel?.cle === x.cle)}>
            {x.saison}{x.dans_fenetre ? <span className="ml-1 text-amber-500" title="Saison retenue pour la décision">•</span> : null}
          </button>
        ))}
      </div>

      {!sel ? (
        <>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[620px] text-[12.5px]">
              <thead><tr className="bg-[#14281d] text-white"><th className="px-2.5 py-1.5 text-left">Saison</th><th className="px-2.5 py-1.5 text-left">Période</th><th className="px-2.5 py-1.5 text-right">Livraisons</th><th className="px-2.5 py-1.5 text-right">Revenu</th><th className="px-2.5 py-1.5 text-right">Dépenses</th><th className="px-2.5 py-1.5 text-right">Cash flow net</th><th className="px-2.5 py-1.5 text-right">Marge</th></tr></thead>
              <tbody>
                {saisons.map((x) => (
                  <tr key={x.cle} onClick={() => setChoix(x.cle)} className={`cursor-pointer border-t border-slate-100 hover:bg-slate-50 ${x.dans_fenetre ? "" : "text-slate-400"}`}>
                    <td className="px-2.5 py-1.5 font-semibold">{x.saison}</td>
                    <td className="px-2.5 py-1.5">{x.periode}</td>
                    <td className={cel}>{nombre(x.livraisons)} · {nombre(x.quantite)} kg</td>
                    <td className={cel}>{montant(x.revenu_retenu_cdf)} <span className={`ml-1 rounded px-1 py-0.5 text-[10.5px] ${SOURCE[x.source]?.classe}`}>{SOURCE[x.source]?.label}</span></td>
                    <td className={cel}>{x.depenses_cdf ? montant(x.depenses_cdf) : <span className="text-amber-700">non déclarées</span>}</td>
                    <td className={`${cel} font-semibold ${x.cash_flow_net_cdf < 0 ? "text-rose-700" : ""}`}>{montant(x.cash_flow_net_cdf)}</td>
                    <td className={cel}>{x.marge_pct != null ? `${nombre(x.marge_pct, 1)} %` : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-1 text-[11.5px] text-slate-500">• saison retenue pour la décision. Cliquez sur une saison pour voir ses livraisons et ses dépenses par poste.</p>
          </div>
          <figure className="mt-4">
            <figcaption className="mb-2 text-[12px] font-semibold text-slate-600">Cash flow net par saison</figcaption>
            <div className="space-y-1.5">
              {saisons.map((x) => (
                <div key={x.cle} className="grid grid-cols-[110px_1fr_1fr_110px] items-center gap-2 text-[11.5px]" title={`${x.saison} : ${montant(x.cash_flow_net_cdf)}`}>
                  <span className="text-slate-600">{x.saison}</span>
                  <div className="flex justify-end">{x.cash_flow_net_cdf < 0 ? <div className="h-3 rounded-l bg-rose-500" style={{ width: `${(Math.abs(x.cash_flow_net_cdf) / maxCf) * 100}%` }} /> : null}</div>
                  <div className="border-l border-slate-300">{x.cash_flow_net_cdf > 0 ? <div className="h-3 rounded-r bg-emerald-700" style={{ width: `${(x.cash_flow_net_cdf / maxCf) * 100}%` }} /> : null}</div>
                  <span className="text-right tabular-nums text-slate-700">{montant(x.cash_flow_net_cdf)}</span>
                </div>
              ))}
            </div>
          </figure>
        </>
      ) : (
        <div className="mt-3 space-y-3 rounded-xl bg-slate-50 p-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-[14px] font-bold text-slate-900">{sel.saison} <span className="font-normal text-slate-500">· {sel.periode}</span></p>
            <p className="text-[12px] text-slate-500">{sel.dans_fenetre ? "Retenue pour la décision" : "Hors fenêtre de décision (plus ancienne)"}</p>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Mini label="Revenu" valeur={montant(sel.revenu_retenu_cdf)} detail={`${SOURCE[sel.source]?.label}${sel.revenu_reel_cdf && sel.revenu_indicatif_cdf ? ` (${montant(sel.revenu_reel_cdf)} réel)` : ""}`} />
            <Mini label="Dépenses" valeur={montant(sel.depenses_cdf)} ton={sel.depenses_cdf ? undefined : "ambre"} detail={sel.depenses_cdf ? `${sel.depenses_par_poste.length} poste(s)` : "non déclarées"} />
            <Mini label="Cash flow net" valeur={montant(sel.cash_flow_net_cdf)} ton={sel.cash_flow_net_cdf < 0 ? "rouge" : "vert"} />
            <Mini label="Marge" valeur={sel.marge_pct != null ? `${nombre(sel.marge_pct, 1)} %` : "—"} detail={`${nombre(sel.livraisons)} livraison(s) · ${nombre(sel.quantite)} kg${cooperative && sel.participants ? ` · ${sel.participants} membre(s)` : ""}`} />
          </div>
          <div>
            <p className="mb-1 text-[12px] font-semibold text-slate-600">Dépenses par poste</p>
            {sel.depenses_par_poste.length ? (
              <ul className="space-y-1">
                {sel.depenses_par_poste.map((p: any) => (
                  <li key={p.poste} className="grid grid-cols-[1fr_120px_110px] items-center gap-2 text-[12.5px]">
                    <span>{p.libelle}</span>
                    <div className="h-2 rounded-full bg-white"><div className="h-2 rounded-full bg-orange-500" style={{ width: `${(p.montant_cdf / Math.max(1, sel.depenses_cdf)) * 100}%` }} /></div>
                    <span className="text-right tabular-nums font-medium">{montant(p.montant_cdf)}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="text-[12.5px] text-amber-800">Aucune dépense déclarée pour cette saison : semences, engrais, main-d’œuvre, transport… sont à saisir par {cooperative ? "la coopérative" : "le membre ou sa coopérative"} pour un cash flow fiable.</p>}
          </div>
          <div>
            <p className="mb-1 text-[12px] font-semibold text-slate-600">Livraisons de la saison ({livs.length}{livs.length >= 40 ? "+" : ""})</p>
            {livs.length ? (
              <div className="max-h-64 overflow-y-auto rounded-lg bg-white ring-1 ring-inset ring-slate-200">
                <table className="w-full text-[12px]">
                  <thead className="sticky top-0 bg-white"><tr className="text-left text-slate-500"><th className="px-2.5 py-1.5">Date</th>{cooperative ? <th className="px-2.5">Membre</th> : null}<th className="px-2.5">Produit</th><th className="px-2.5 text-right">Quantité</th><th className="px-2.5 text-right">Montant</th></tr></thead>
                  <tbody>{livs.map((l, i) => <tr key={i} className="border-t border-slate-100"><td className="px-2.5 py-1">{dateFr(l.date)}</td>{cooperative ? <td className="px-2.5">{l.membre || "—"}</td> : null}<td className="px-2.5">{l.produit || "—"}</td><td className="px-2.5 text-right tabular-nums">{nombre(l.quantite)} {l.unite || ""}</td><td className="px-2.5 text-right tabular-nums">{l.montant_cdf != null ? montant(l.montant_cdf) : l.valeur_indicative_cdf != null ? <span className="text-slate-500">≈ {montant(l.valeur_indicative_cdf)}</span> : "—"}</td></tr>)}</tbody>
                </table>
              </div>
            ) : <p className="text-[12.5px] text-slate-500">Aucune livraison sur cette saison.</p>}
          </div>
        </div>
      )}

      {(mois || []).some((m) => m.valeur_cdf) ? (
        <figure className="mt-4">
          <figcaption className="mb-2 text-[12px] font-semibold text-slate-600">Saisonnalité : valeur livrée par mois (toutes années)</figcaption>
          <div className="flex h-28 items-end gap-1.5 border-b border-slate-200">
            {(mois || []).map((m) => (
              <div key={m.mois} className="group flex h-full flex-1 flex-col justify-end" title={`${m.libelle} : ${m.valeur_cdf ? montant(m.valeur_cdf) : "aucune livraison"}`}>
                <div className="rounded-t bg-emerald-700 group-hover:bg-emerald-600" style={{ height: `${((m.valeur_cdf || 0) / maxMois) * 100}%` }} />
              </div>
            ))}
          </div>
          <div className="mt-1 flex gap-1.5">{(mois || []).map((m) => <span key={m.mois} className="flex-1 text-center text-[10.5px] text-slate-500">{m.libelle}</span>)}</div>
        </figure>
      ) : null}
    </Bloc>
  );
}
