"use client";

import React, { useMemo, useState } from "react";
import { Input, Modal, Pagination, Popconfirm } from "antd";
import {
  AlarmClock, ArrowRight, Building, CalendarClock, CalendarDays, CheckCheck, CircleCheck, CircleX, ClipboardCheck, Clock3,
  ListCollapse, Package, PackageCheck, Phone, Receipt, Route, Search, Truck, UserRound,
} from "lucide-react";
import {
  Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger,
} from "@/components/ui/sheet";
import { BadgeEtat, ImageProduit, Ligne, Section, dateHeure, ilYa, montant, nombre } from "@/components/commandes/ListeCommandes";

/**
 * Suivi de la préparation des commandes, toutes coopératives confondues
 * (GET /preparationscommande/admin/list) et validation des créneaux.
 */
const PHASES: Record<string, { libelle: string; Icone: any; classe: string; aide: string }> = {
  nouvelle: { libelle: "Nouvelle", Icone: Package, classe: "bg-sky-50 text-sky-700 ring-sky-200", aide: "à accepter par la coopérative" },
  preparation: { libelle: "En préparation", Icone: ClipboardCheck, classe: "bg-violet-50 text-violet-700 ring-violet-200", aide: "créneau à proposer, valider ou confirmer" },
  transfert: { libelle: "Transfert", Icone: Route, classe: "bg-indigo-50 text-indigo-700 ring-indigo-200", aide: "prête, transfert saisi ou en route" },
  a_livrer: { libelle: "Payée sans expédition", Icone: PackageCheck, classe: "bg-amber-50 text-amber-800 ring-amber-200", aide: "payée, aucune fiche de préparation" },
  livraison: { libelle: "En livraison", Icone: Truck, classe: "bg-orange-50 text-orange-700 ring-orange-200", aide: "remise au livreur" },
  livree: { libelle: "Livrée", Icone: CheckCheck, classe: "bg-emerald-50 text-emerald-700 ring-emerald-200", aide: "terminée" },
  refusee: { libelle: "Refusée", Icone: CircleX, classe: "bg-rose-50 text-rose-700 ring-rose-200", aide: "refusée par la coopérative" },
  annulee: { libelle: "Annulée", Icone: CircleX, classe: "bg-slate-100 text-slate-600 ring-slate-200", aide: "commande annulée" },
  non_payee: { libelle: "Non payée", Icone: Clock3, classe: "bg-slate-100 text-slate-600 ring-slate-200", aide: "en attente de paiement" },
};
const ORDRE = ["nouvelle", "preparation", "transfert", "a_livrer", "livraison", "livree", "refusee", "annulee", "non_payee"];

const BadgePhase = ({ phase }: { phase: string }) => {
  const x = PHASES[phase];
  if (!x) return null;
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11.5px] font-semibold ring-1 ${x.classe}`}><x.Icone size={12} />{x.libelle}</span>;
};

// Étapes du circuit d'expédition, dans l'ordre.
const ETAPES = ["Commande reçue", "Acceptée", "Créneau proposé", "Créneau validé", "Prête au transfert", "Transfert préparé", "En route"];
function etapeAtteinte(r: any): number {
  if (!r?.id) return -1;
  const e = r.etape;
  if (e === "en_route") return 6;
  if (e === "transfert_prepare") return 5;
  if (e === "prete_transfert") return 4;
  if (e === "acceptee") return r.statut_validation_preparation === "validee" ? 3 : r.date_fin_preparation_proposee ? 2 : 1;
  return 0;
}

function etatCreneau(r: any): { texte: string; classe: string } | null {
  if (!r?.date_fin_preparation_proposee) return r?.etape === "acceptee" ? { texte: "Créneau pas encore proposé", classe: "text-slate-500" } : null;
  const s = r.statut_validation_preparation;
  if (s === "en_attente") return { texte: "À valider par HewAgri", classe: "text-amber-700" };
  if (s === "refusee") return { texte: "Refusé, à reproposer", classe: "text-rose-700" };
  if (r.risque_penalite) return { texte: "Validé, mais dépassé", classe: "text-rose-700" };
  return { texte: "Validé", classe: "text-emerald-700" };
}

function echeance(d?: string) {
  if (!d) return "";
  const ms = new Date(d).getTime() - Date.now();
  const h = Math.round(Math.abs(ms) / 3.6e6);
  const t = h >= 48 ? `${Math.round(h / 24)} j` : `${h} h`;
  return ms >= 0 ? `dans ${t}` : `dépassé de ${t}`;
}

const nomClient = (c: any) => [c?.nom, c?.postnom].filter(Boolean).join(" ");
const nomCoop = (r: any) => r?.cooperative?.cooperative || (r?.id_cooperative ? `Coopérative n° ${r.id_cooperative}` : "—");
const produitsDe = (r: any) => (r?.lignes || []).map((l: any) => l?.__tbl_ecom_produit?.produit).filter(Boolean).join(", ");

function Frise({ r }: { r: any }) {
  const n = etapeAtteinte(r);
  if (n < 0) return <p className="text-[12.5px] text-slate-500">Aucune fiche de préparation : la commande a été payée avant le circuit d’expédition, ou la fiche n’a pas été créée.</p>;
  const refus = r.etape === "refusee";
  return (
    <ol className="space-y-0">
      {ETAPES.map((e, i) => {
        const fait = !refus && i <= n;
        const courant = !refus && i === n;
        return (
          <li key={e} className="relative flex gap-3 pb-3 last:pb-0">
            {i < ETAPES.length - 1 && <span className={`absolute left-[9px] top-5 h-full w-0.5 ${fait && i < n ? "bg-emerald-500" : "bg-slate-200"}`} />}
            <span className={`relative z-10 mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ring-2 ${fait ? "bg-emerald-600 ring-emerald-600 text-white" : "bg-white ring-slate-200"}`}>{fait && <CircleCheck size={12} />}</span>
            <div className="min-w-0">
              <p className={`text-[13px] ${courant ? "font-bold text-slate-900" : fait ? "font-medium text-slate-700" : "text-slate-400"}`}>{e}{courant && <span className="ml-1.5 rounded bg-emerald-50 px-1 text-[11px] font-semibold text-emerald-700">étape actuelle</span>}</p>
              {i === 2 && r.date_fin_preparation_proposee && <p className="text-[11.5px] text-slate-500">Fin de préparation prévue le {dateHeure(r.date_fin_preparation_proposee)}</p>}
              {i === 6 && r.date_depart && <p className="text-[11.5px] text-slate-500">Départ le {dateHeure(r.date_depart)}</p>}
            </div>
          </li>
        );
      })}
      {refus && <li className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-[12.5px] text-rose-800 ring-1 ring-rose-200">Refusée par la coopérative{r.motif_refus ? ` : « ${r.motif_refus} »` : ""}{r.penalite_appliquee ? ` · pénalité ${montant(r.penalite_appliquee)}` : ""}</li>}
    </ol>
  );
}

function FicheExpedition({ r }: { r: any }) {
  const c = etatCreneau(r);
  return (
    <div className="flex min-h-full flex-col bg-slate-50">
      <div className="bg-gradient-to-br from-emerald-700 to-emerald-900 px-6 pb-16 pt-7">
        <p className="text-[12px] font-medium uppercase tracking-wider text-emerald-200">{r.id ? `Expédition n° ${r.id}` : "Commande sans expédition"} · {nomCoop(r)}</p>
        <p className="mt-1 break-all font-mono text-[17px] font-bold text-white">{r.transaction}</p>
      </div>
      <div className="-mt-12 px-6">
        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/80">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-[12px] text-slate-500">Montant de la commande</p>
              <p className="text-[26px] font-extrabold text-slate-900">{montant(r.montant_total, r.currency)}</p>
              <p className="text-[12.5px] text-slate-500">{nombre(r.nb_produits)} produit(s) · commandé {ilYa(r.date_commande)}</p>
            </div>
            <div className="flex flex-col items-end gap-1"><BadgePhase phase={r.phase} />{r.risque_penalite && <span className="rounded-md bg-rose-50 px-1.5 py-0.5 text-[11px] font-semibold text-rose-700 ring-1 ring-rose-200">En retard</span>}</div>
          </div>
        </div>
      </div>
      <div className="space-y-4 px-6 py-5">
        <section className="rounded-2xl border border-slate-200/80 bg-white p-4">
          <h3 className="mb-3 flex items-center gap-2 text-[14px] font-bold text-slate-900"><Route size={16} className="text-emerald-700" />Circuit d’expédition</h3>
          <Frise r={r} />
        </section>
        {r.id && (
          <Section titre="Créneau de préparation" Icone={CalendarClock}>
            <Ligne label="Fin de préparation proposée" valeur={r.date_fin_preparation_proposee ? `${dateHeure(r.date_fin_preparation_proposee)} (${echeance(r.date_fin_preparation_proposee)})` : "Pas encore proposé"} />
            <Ligne label="Statut" valeur={c && <span className={`font-semibold ${c.classe}`}>{c.texte}</span>} />
            <Ligne label="Motif du refus" valeur={r.motif_refus_preparation} />
            <Ligne label="Dernier rappel envoyé" valeur={r.dernier_rappel_le && dateHeure(r.dernier_rappel_le)} />
          </Section>
        )}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-4">
          <h3 className="mb-2 flex items-center gap-2 text-[14px] font-bold text-slate-900"><Receipt size={16} className="text-emerald-700" />Produits à préparer</h3>
          <ul className="divide-y divide-slate-100">
            {(r.lignes || []).map((l: any) => (
              <li key={l.id} className="flex items-center gap-3 py-2.5">
                <ImageProduit c={l} taille={38} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] font-semibold text-slate-900">{l?.__tbl_ecom_produit?.produit || `Produit n° ${l?.id_produit}`}</p>
                  <p className="text-[12px] text-slate-500">{nombre(l?.qte)} {l?.__tbl_ecom_unitesmesure?.unity} × {montant(l?.prix_unit, l?.currency)}</p>
                </div>
                <div className="text-right"><p className="text-[13.5px] font-bold text-slate-900">{montant(l?.prix_total, l?.currency)}</p><div className="mt-0.5"><BadgeEtat state={l?.state} /></div></div>
              </li>
            ))}
          </ul>
        </section>
        <Section titre="Coopérative" Icone={Building}>
          <Ligne label="Nom" valeur={nomCoop(r)} />
          <Ligne label="Téléphone" valeur={r.cooperative?.phone && <a className="text-emerald-700 hover:underline" href={`tel:${r.cooperative.phone}`}>{r.cooperative.phone}</a>} />
          <Ligne label="Adresse" valeur={r.cooperative?.adresse} />
        </Section>
        <Section titre="Transport" Icone={Truck}>
          <Ligne label="Mode de livraison" valeur={r.type_livraison?.type} />
          <Ligne label="Transporteur" valeur={r.transporteur ? `${r.transporteur.nom}${r.transporteur.phone ? ` · ${r.transporteur.phone}` : ""}` : null} />
          <Ligne label="Chauffeur" valeur={r.chauffeur_nom} />
          <Ligne label="Plaque du véhicule" valeur={r.vehicule_plaque} />
        </Section>
        <Section titre="Client" Icone={UserRound}>
          <Ligne label="Nom" valeur={nomClient(r.client) || "Client inconnu"} />
          <Ligne label="Téléphone" valeur={r.client?.phone} />
        </Section>
        <Section titre="Historique" Icone={CalendarDays}>
          <Ligne label="Commande passée le" valeur={dateHeure(r.date_commande)} />
          <Ligne label="Fiche créée le" valeur={r.createdAt && dateHeure(r.createdAt)} />
          <Ligne label="Dernière mise à jour" valeur={r.updatedAt && `${dateHeure(r.updatedAt)} (${ilYa(r.updatedAt)})`} />
        </Section>
      </div>
    </div>
  );
}

const MOTIFS = ["Délai trop long pour le client", "Délai trop court, risque de retard", "Date en dehors des jours ouvrables", "Stock à vérifier avant de s’engager"];

interface Props { rows: any[]; onValider: (id: number) => Promise<any>; onRefuser: (id: number, motif: string) => Promise<any> }

export default function SuiviPreparations({ rows, onValider, onRefuser }: Props) {
  const [phase, setPhase] = useState("actives");
  const [coop, setCoop] = useState("toutes");
  const [recherche, setRecherche] = useState("");
  const [page, setPage] = useState(1);
  const [refus, setRefus] = useState<any>(null);
  const [motif, setMotif] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const parPage = 12;

  const stats = useMemo(() => {
    const parPhase: Record<string, number> = {};
    rows.forEach((r) => { parPhase[r.phase] = (parPhase[r.phase] || 0) + 1; });
    const actives = rows.filter((r) => r.a_traiter);
    return {
      parPhase,
      aValider: rows.filter((r) => r.statut_validation_preparation === "en_attente"),
      actives: actives.length,
      montantActif: actives.reduce((s, r) => s + Number(r.montant_total || 0), 0),
      retard: rows.filter((r) => r.risque_penalite).length,
      sansFiche: rows.filter((r) => !r.id && r.a_traiter).length,
      avecFiche: rows.filter((r) => r.id).length,
    };
  }, [rows]);

  const coops = useMemo(() => Array.from(new Map(rows.filter((r) => r.id_cooperative).map((r) => [Number(r.id_cooperative), nomCoop(r)])).entries())
    .sort((a, b) => a[1].localeCompare(b[1], "fr")), [rows]);

  const q = recherche.trim().toLowerCase();
  const filtres = useMemo(() => rows.filter((r) => {
    if (phase === "actives" ? !r.a_traiter : phase === "retard" ? !r.risque_penalite : phase !== "toutes" && r.phase !== phase) return false;
    if (coop !== "toutes" && Number(r.id_cooperative) !== Number(coop)) return false;
    if (!q) return true;
    return [r.transaction, nomCoop(r), nomClient(r.client), r.client?.phone, r.chauffeur_nom, r.vehicule_plaque, r.transporteur?.nom, produitsDe(r)]
      .some((v) => v && String(v).toLowerCase().includes(q));
  }), [rows, phase, coop, q]);

  const pageCourante = Math.min(page, Math.max(1, Math.ceil(filtres.length / parPage)));
  const visibles = filtres.slice((pageCourante - 1) * parPage, pageCourante * parPage);
  const reset = () => setPage(1);

  const confirmerRefus = async () => {
    if (!motif.trim() || !refus) return;
    setEnvoi(true);
    try { await onRefuser(refus.id, motif.trim()); setRefus(null); setMotif(""); } catch { /* le toast affiche l'erreur */ } finally { setEnvoi(false); }
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { Icone: CalendarClock, l: "Créneaux à valider", v: nombre(stats.aValider.length), aide: stats.aValider.length ? "attendent votre décision" : "rien à valider", alerte: stats.aValider.length > 0 },
          { Icone: Package, l: "Commandes en cours", v: nombre(stats.actives), aide: `${montant(stats.montantActif)} à préparer ou livrer` },
          { Icone: AlarmClock, l: "En retard", v: nombre(stats.retard), aide: stats.retard ? "créneau validé dépassé, pas encore prête" : "aucun retard", alerte: stats.retard > 0 },
          { Icone: PackageCheck, l: "Payées sans expédition", v: nombre(stats.sansFiche), aide: `${nombre(stats.avecFiche)} fiche(s) d’expédition au total` },
        ].map(({ Icone, l, v, aide, alerte }) => (
          <div key={l} className={`rounded-xl border px-4 py-3 ${alerte ? "border-amber-200 bg-amber-50/60" : "border-slate-200/80 bg-white"}`}>
            <p className="flex items-center gap-1.5 text-[12px] text-slate-500"><Icone size={14} className={alerte ? "text-amber-600" : "text-emerald-700"} />{l}</p>
            <p className="mt-0.5 truncate text-[17px] font-extrabold text-slate-900 sm:text-[21px]">{v}</p>
            <p className="truncate text-[11.5px] text-slate-500">{aide}</p>
          </div>
        ))}
      </div>

      {/* Circuit : nombre de commandes à chaque phase, cliquable. */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-4">
        <p className="mb-3 flex items-center gap-1.5 text-[13px] font-bold text-slate-800"><Route size={15} className="text-emerald-700" />Circuit des commandes <span className="font-medium text-slate-400">· cliquer sur une étape pour filtrer</span></p>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 xl:flex xl:items-stretch">
          {["nouvelle", "preparation", "transfert", "a_livrer", "livraison", "livree"].map((p, i, a) => {
            const x = PHASES[p]; const actif = phase === p;
            return (
              <React.Fragment key={p}>
                <button type="button" aria-pressed={actif} onClick={() => { setPhase(actif ? "actives" : p); reset(); }}
                  className={`min-w-0 flex-1 rounded-xl px-3 py-2.5 text-left ring-1 transition ${actif ? "bg-emerald-700 text-white ring-emerald-700" : "bg-slate-50/70 ring-slate-200 hover:bg-white"}`}>
                  <span className={`flex items-center gap-1.5 text-[12px] font-semibold ${actif ? "text-white" : "text-slate-600"}`}><x.Icone size={14} />{x.libelle}</span>
                  <span className={`block text-[22px] font-extrabold ${actif ? "text-white" : "text-slate-900"}`}>{stats.parPhase[p] || 0}</span>
                  <span className={`block truncate text-[11px] ${actif ? "text-emerald-100" : "text-slate-400"}`}>{x.aide}</span>
                </button>
                {i < a.length - 1 && <ArrowRight size={16} className="hidden shrink-0 self-center text-slate-300 xl:block" />}
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {/* File de validation des créneaux. */}
      <section aria-labelledby="titre-valider">
        <h2 id="titre-valider" className="mb-2 flex items-center gap-2 text-[15px] font-bold text-slate-900"><CalendarClock size={17} className="text-emerald-700" />Créneaux à valider <span className="rounded-md bg-slate-100 px-1.5 text-[12px] font-semibold text-slate-500">{stats.aValider.length}</span></h2>
        {stats.aValider.length === 0 ? (
          <div className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/50 px-4 py-4">
            <CircleCheck size={22} className="shrink-0 text-emerald-600" />
            <div>
              <p className="text-[13.5px] font-semibold text-slate-800">Aucun créneau en attente.</p>
              <p className="text-[12.5px] text-slate-600">Quand une coopérative propose une heure de fin de préparation, elle apparaît ici pour que vous la validiez ou la refusiez.</p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {stats.aValider.map((r) => {
              const depasse = new Date(r.date_fin_preparation_proposee).getTime() < Date.now();
              return (
                <article key={r.id} className="min-w-0 rounded-2xl border border-amber-200 bg-white p-4 shadow-sm">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-mono text-[13.5px] font-bold text-slate-900">{r.transaction}</p>
                      <p className="flex items-center gap-1 truncate text-[12.5px] text-slate-600"><Building size={13} className="shrink-0 text-slate-400" />{nomCoop(r)}</p>
                    </div>
                    <p className="shrink-0 text-[15px] font-extrabold text-slate-900">{montant(r.montant_total, r.currency)}</p>
                  </div>
                  <div className={`mt-3 flex items-center gap-3 rounded-xl px-3 py-2.5 ring-1 ${depasse ? "bg-rose-50 ring-rose-200" : "bg-amber-50/70 ring-amber-200"}`}>
                    <CalendarClock size={20} className={depasse ? "text-rose-600" : "text-amber-600"} />
                    <div>
                      <p className="text-[11.5px] text-slate-500">Fin de préparation proposée</p>
                      <p className="text-[14px] font-bold text-slate-900">{dateHeure(r.date_fin_preparation_proposee)} <span className={`text-[12px] font-semibold ${depasse ? "text-rose-700" : "text-amber-800"}`}>· {echeance(r.date_fin_preparation_proposee)}</span></p>
                    </div>
                  </div>
                  <p className="mt-2.5 truncate text-[12.5px] text-slate-600"><span className="font-semibold text-slate-800">{nombre(r.nb_produits)} produit(s)</span> · {produitsDe(r) || "—"}</p>
                  <p className="truncate text-[12px] text-slate-500">Client : {nomClient(r.client) || "inconnu"} · commandé {ilYa(r.date_commande)}{r.motif_refus_preparation ? ` · refus précédent : « ${r.motif_refus_preparation} »` : ""}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Popconfirm title="Valider ce créneau ?" description={`La coopérative s’engage à finir le ${dateHeure(r.date_fin_preparation_proposee)}.`} okText="Valider" cancelText="Annuler" onConfirm={() => onValider(r.id)}>
                      <button type="button" className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 text-[13px] font-semibold text-white hover:bg-emerald-800"><CircleCheck size={15} />Valider</button>
                    </Popconfirm>
                    <button type="button" onClick={() => { setRefus(r); setMotif(""); }} className="inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-[13px] font-semibold text-rose-700 ring-1 ring-rose-200 hover:bg-rose-50"><CircleX size={15} />Refuser</button>
                    <Sheet>
                      <SheetTrigger className="ml-auto inline-flex h-9 items-center gap-1 rounded-lg px-3 text-[12.5px] font-semibold text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"><ListCollapse size={14} />Détails</SheetTrigger>
                      <SheetContent className="w-full overflow-y-auto p-0 sm:max-w-xl">
                        <SheetHeader className="sr-only"><SheetTitle>Expédition {r.transaction}</SheetTitle><SheetDescription>Circuit, créneau, produits, coopérative et transport.</SheetDescription></SheetHeader>
                        <FicheExpedition r={r} />
                      </SheetContent>
                    </Sheet>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Toutes les commandes suivies. */}
      <section aria-labelledby="titre-suivi" className="space-y-3">
        <h2 id="titre-suivi" className="flex items-center gap-2 text-[15px] font-bold text-slate-900"><Truck size={17} className="text-emerald-700" />Suivi des expéditions</h2>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filtrer les expéditions">
            {[["actives", "En cours", stats.actives], ["retard", "En retard", stats.retard], ["toutes", "Toutes", rows.length]].map(([v, l, n]) => {
              const actif = phase === v;
              return (
                <button key={v as string} type="button" role="tab" aria-selected={actif} onClick={() => { setPhase(v as string); reset(); }}
                  className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[13px] font-medium ring-1 transition ${actif ? "bg-emerald-700 text-white ring-emerald-700" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"}`}>
                  {l}<span className={`rounded-md px-1.5 text-[11.5px] font-semibold ${actif ? "bg-white/20" : "bg-slate-100 text-slate-500"}`}>{n as number}</span>
                </button>
              );
            })}
            {PHASES[phase] && <span className="flex items-center gap-1 rounded-xl bg-emerald-50 px-3 py-1.5 text-[13px] font-medium text-emerald-800 ring-1 ring-emerald-200">Étape : {PHASES[phase].libelle}</span>}
          </div>
          <select aria-label="Coopérative" value={coop} onChange={(e) => { setCoop(e.target.value); reset(); }} className="max-w-[240px] rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[13px] font-medium text-slate-700 outline-none focus:border-emerald-500">
            <option value="toutes">Toutes les coopératives</option>
            {coops.map(([id, nom]) => <option key={id} value={id}>{nom}</option>)}
          </select>
          <label className="relative ml-auto w-full sm:w-[280px]">
            <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input type="search" value={recherche} onChange={(e) => { setRecherche(e.target.value); reset(); }} placeholder="Référence, coopérative, produit, chauffeur…" aria-label="Rechercher une expédition"
              className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-2 text-[13px] text-slate-700 outline-none focus:border-emerald-500" />
          </label>
        </div>

        {visibles.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-white py-12 text-center text-[13.5px] text-slate-500">Aucune commande ne correspond à ces critères.</div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white">
            <div className="hidden grid-cols-[minmax(0,2fr)_minmax(0,1.4fr)_minmax(0,1.6fr)_minmax(0,1.4fr)_minmax(0,1fr)_auto] gap-4 border-b border-slate-100 bg-slate-50/70 px-4 py-2.5 text-[11.5px] font-semibold uppercase tracking-wide text-slate-400 xl:grid">
              <span>Commande</span><span>Coopérative</span><span>Avancement</span><span>Transport</span><span className="text-right">Montant</span><span className="w-[72px]" />
            </div>
            <ul className="divide-y divide-slate-100">
              {visibles.map((r) => {
                const n = etapeAtteinte(r); const c = etatCreneau(r);
                return (
                  <li key={r.id ?? `sans-${r.transaction}`} className="grid grid-cols-1 gap-3 px-4 py-3.5 transition hover:bg-emerald-50/30 sm:grid-cols-2 xl:grid-cols-[minmax(0,2fr)_minmax(0,1.4fr)_minmax(0,1.6fr)_minmax(0,1.4fr)_minmax(0,1fr)_auto] xl:items-center xl:gap-4">
                    <div className="flex min-w-0 items-center gap-3 sm:col-span-2 xl:col-span-1">
                      <ImageProduit c={(r.lignes || [])[0]} taille={42} />
                      <div className="min-w-0">
                        <p className="truncate font-mono text-[13px] font-bold text-slate-900" title={r.transaction}>{r.transaction}</p>
                        <p className="truncate text-[12px] text-slate-500">{nombre(r.nb_produits)} produit(s) · {produitsDe(r) || "—"}</p>
                        <p className="text-[11.5px] text-slate-400" title={dateHeure(r.date_commande)}>commandé {ilYa(r.date_commande)}{nomClient(r.client) ? ` · ${nomClient(r.client)}` : ""}</p>
                      </div>
                    </div>
                    <div className="min-w-0 text-[12.5px]">
                      <p className="flex items-center gap-1 truncate font-medium text-slate-800"><Building size={13} className="shrink-0 text-slate-400" />{nomCoop(r)}</p>
                      {r.cooperative?.phone && <p className="flex items-center gap-1 text-slate-500"><Phone size={12} className="shrink-0" />{r.cooperative.phone}</p>}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1"><BadgePhase phase={r.phase} />{r.risque_penalite && <span className="rounded-md bg-rose-50 px-1.5 py-0.5 text-[11px] font-semibold text-rose-700 ring-1 ring-rose-200">En retard</span>}</div>
                      {n >= 0 && r.etape !== "refusee" && (
                        <div className="mt-1.5 flex gap-0.5" title={`${ETAPES[n]} (${n + 1}/${ETAPES.length})`} aria-label={`Étape ${n + 1} sur ${ETAPES.length} : ${ETAPES[n]}`}>
                          {ETAPES.map((e, i) => <span key={e} className={`h-1.5 flex-1 rounded-full ${i <= n ? "bg-emerald-500" : "bg-slate-200"}`} />)}
                        </div>
                      )}
                      <p className={`mt-1 truncate text-[11.5px] ${c?.classe || "text-slate-500"}`}>{n >= 0 ? (c ? `${c.texte}${r.date_fin_preparation_proposee ? ` · ${echeance(r.date_fin_preparation_proposee)}` : ""}` : ETAPES[n]) : "Pas de fiche d’expédition"}</p>
                    </div>
                    <div className="min-w-0 text-[12.5px]">
                      <p className="flex items-center gap-1 truncate font-medium text-slate-800"><Truck size={13} className="shrink-0 text-slate-400" />{r.transporteur?.nom || r.type_livraison?.type || "Non précisé"}</p>
                      {r.chauffeur_nom ? <p className="truncate text-slate-500">{r.chauffeur_nom}{r.vehicule_plaque ? ` · ${r.vehicule_plaque}` : ""}</p> : r.phase === "transfert" && <p className="truncate text-amber-700">Chauffeur non saisi</p>}
                    </div>
                    <div className="flex items-center gap-2 sm:col-span-2 xl:contents">
                      <p className="text-[14.5px] font-extrabold text-slate-900 xl:text-right">{montant(r.montant_total, r.currency)}</p>
                      <div className="ml-auto flex justify-end xl:ml-0">
                        <Sheet>
                          <SheetTrigger className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[12px] font-semibold text-slate-600 ring-1 ring-slate-200 hover:bg-white" aria-label="Voir la fiche de l’expédition"><ListCollapse size={14} />Fiche</SheetTrigger>
                          <SheetContent className="w-full overflow-y-auto p-0 sm:max-w-xl">
                            <SheetHeader className="sr-only"><SheetTitle>Expédition {r.transaction}</SheetTitle><SheetDescription>Circuit, créneau, produits, coopérative et transport.</SheetDescription></SheetHeader>
                            <FicheExpedition r={r} />
                          </SheetContent>
                        </Sheet>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[12.5px] text-slate-500">{filtres.length} commande(s) · {montant(filtres.reduce((s, r) => s + Number(r.montant_total || 0), 0))}</span>
          {filtres.length > parPage && <Pagination current={pageCourante} pageSize={parPage} total={filtres.length} onChange={setPage} showSizeChanger={false} size="small" />}
        </div>
      </section>

      <Modal open={!!refus} title="Refuser ce créneau de préparation" okText="Refuser le créneau" cancelText="Annuler" onCancel={() => setRefus(null)} onOk={confirmerRefus}
        okButtonProps={{ danger: true, disabled: !motif.trim(), loading: envoi }} destroyOnClose>
        {refus && (
          <div className="space-y-3">
            <p className="text-[13px] text-slate-600"><span className="font-mono font-semibold text-slate-900">{refus.transaction}</span> · {nomCoop(refus)} · fin proposée le {dateHeure(refus.date_fin_preparation_proposee)}</p>
            <p className="text-[12.5px] text-slate-500">La coopérative verra ce motif et devra proposer un nouveau créneau.</p>
            <div className="flex flex-wrap gap-1.5">
              {MOTIFS.map((m) => <button key={m} type="button" onClick={() => setMotif(m)} className={`rounded-lg px-2.5 py-1 text-[12px] ring-1 ${motif === m ? "bg-rose-50 text-rose-700 ring-rose-200" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"}`}>{m}</button>)}
            </div>
            <Input.TextArea value={motif} onChange={(e) => setMotif(e.target.value)} rows={3} maxLength={250} showCount placeholder="Motif du refus (obligatoire)" aria-label="Motif du refus" />
          </div>
        )}
      </Modal>
      <p className="sr-only" aria-live="polite">{stats.aValider.length} créneau(x) à valider</p>
    </div>
  );
}
