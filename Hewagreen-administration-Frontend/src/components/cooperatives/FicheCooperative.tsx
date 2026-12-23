"use client";

/**
 * Fiche d'une coopérative (panneau « Fiche » de la page Coopératives).
 * Combine la ligne de la liste, les indicateurs d'activité
 * (/statistiques/stat/cooperatives) et le profil complet chargé à
 * l'ouverture (/cooperatives/cooperative/:id : localisation, digitalisation,
 * formalisation, composition des membres, exploitation).
 */
import { Spin, Tooltip } from "antd";
import { useQuery } from "react-query";
import {
  AlertTriangle, BadgeCheck, Banknote, Building2, CalendarDays, CheckCircle2, CircleDashed, CreditCard, ExternalLink, FileText, Hash, LayoutDashboard,
  Mail, MapPin, Package, Phone, ShoppingCart, Smartphone, Sprout, Users, Wallet,
} from "lucide-react";
import apiRequest from "@/controller/api/config/config";
import { baseURL } from "@/controller/api/config/baseUrl";
import useAuth from "@/controller/hooks/useAuth";
import type { IndicateursCooperative } from "@/controller/tanstack/pilotage/pilotage.service";

/* ------------------------------------------------------------------ */
/*  Outils                                                             */
/* ------------------------------------------------------------------ */

const fr = (n: number, d = 0) => (Number(n) || 0).toLocaleString("fr-FR", { maximumFractionDigits: d });
const compact = (n: number) => {
  const a = Math.abs(n || 0);
  if (a >= 1e9) return `${fr(n / 1e9, 1)} Md`;
  if (a >= 1e6) return `${fr(n / 1e6, 1)} M`;
  if (a >= 1e3) return `${fr(n / 1e3, 1)} k`;
  return fr(n);
};
const poids = (kg: number) => (kg >= 1000 ? `${fr(kg / 1000, 1)} t` : `${fr(kg)} kg`);
const json = (v: any) => {
  if (Array.isArray(v) || (v && typeof v === "object")) return v;
  if (typeof v === "string" && v.trim()) { try { return JSON.parse(v); } catch { return null; } }
  return null;
};
const liste = (v: any): any[] => { const j = json(v); return Array.isArray(j) ? j : []; };
const date = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : null);
const ilYa = (iso?: string | null) => {
  if (!iso) return null;
  const j = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  if (j <= 0) return "aujourd'hui";
  if (j === 1) return "hier";
  if (j < 30) return `il y a ${j} j`;
  if (j < 365) return `il y a ${Math.round(j / 30)} mois`;
  return `il y a ${Math.round(j / 365)} an${j >= 730 ? "s" : ""}`;
};
const nomDe = (u: any) => [u?.prenom, u?.nom, u?.postnom].filter(Boolean).join(" ").trim();

const STATUTS: Record<string, { libelle: string; classe: string; point: string }> = {
  active: { libelle: "Active", classe: "bg-emerald-50 text-emerald-700 ring-emerald-200", point: "bg-emerald-500" },
  en_attente: { libelle: "En attente de validation", classe: "bg-amber-50 text-amber-800 ring-amber-200", point: "bg-amber-500" },
  inactive: { libelle: "Inactive", classe: "bg-slate-100 text-slate-600 ring-slate-200", point: "bg-slate-400" },
  rejetee: { libelle: "Rejetée", classe: "bg-rose-50 text-rose-700 ring-rose-200", point: "bg-rose-500" },
};
const FORMES: Record<string, string> = {
  scoops: "SCOOPS", scoop_ca: "SCOOP-CA", faitiere: "Coopérative faîtière", societe: "Société (SARL/SA)", gie: "GIE", asbl_ong: "ASBL / ONG",
};
const PERIODICITES: Record<string, string> = { unique: "unique", mensuelle: "par mois", saisonniere: "par saison", annuelle: "par an", datee: "pour la période" };
const CARTE: Record<string, { libelle: string; classe: string }> = {
  payee: { libelle: "Carte payée", classe: "text-emerald-700" },
  en_attente: { libelle: "Paiement de la carte en attente", classe: "text-amber-700" },
  echouee: { libelle: "Paiement de la carte échoué", classe: "text-rose-700" },
  non_commandee: { libelle: "Carte non commandée", classe: "text-slate-500" },
};

/* ------------------------------------------------------------------ */
/*  Petits composants                                                  */
/* ------------------------------------------------------------------ */

const Section = ({ titre, icone, children, droite }: { titre: string; icone: React.ReactNode; children: React.ReactNode; droite?: React.ReactNode }) => (
  <section className="rounded-2xl border border-slate-200/80 bg-white">
    <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5">
      <p className="flex items-center gap-2 text-[13px] font-bold text-slate-800">{icone}{titre}</p>
      {droite}
    </div>
    <div className="px-4 py-3">{children}</div>
  </section>
);

const Kpi = ({ icone, label, valeur, detail }: { icone: React.ReactNode; label: string; valeur: React.ReactNode; detail?: React.ReactNode }) => (
  <div className="min-w-0 rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5">
    <p className="flex items-center gap-1.5 truncate text-[11.5px] text-slate-500">{icone}{label}</p>
    <p className="mt-0.5 truncate text-[19px] font-extrabold tabular-nums text-slate-900">{valeur}</p>
    {detail && <p className="truncate text-[11px] text-slate-500">{detail}</p>}
  </div>
);

const Ligne = ({ icone, label, children }: { icone: React.ReactNode; label: string; children: React.ReactNode }) => (
  <div className="flex items-start gap-3 py-2">
    <span className="mt-0.5 text-slate-400">{icone}</span>
    <div className="min-w-0 flex-1">
      <p className="text-[11.5px] text-slate-500">{label}</p>
      <div className="break-words text-[13px] font-medium text-slate-800">{children}</div>
    </div>
  </div>
);
const Vide = () => <span className="font-normal text-slate-400">Non renseigné</span>;

const Jauge = ({ label, valeur, max, couleur }: { label: string; valeur: number; max: number; couleur: string }) => (
  <div>
    <div className="flex justify-between text-[11.5px]"><span className="text-slate-500">{label}</span><span className="font-semibold tabular-nums text-slate-700">{fr(valeur)} / {max}</span></div>
    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full" style={{ width: `${Math.min(100, (valeur / max) * 100)}%`, background: couleur }} /></div>
  </div>
);

const Score = ({ valeur, couleur }: { valeur: number; couleur: string }) => (
  <div className="relative h-16 w-16 shrink-0">
    <svg viewBox="0 0 36 36" className="h-16 w-16 -rotate-90">
      <circle cx="18" cy="18" r="15.5" fill="none" stroke="#E2E8F0" strokeWidth="3.5" />
      <circle cx="18" cy="18" r="15.5" fill="none" stroke={couleur} strokeWidth="3.5" strokeLinecap="round" strokeDasharray={`${(Math.min(100, valeur) / 100) * 97.4} 97.4`} />
    </svg>
    <span className="absolute inset-0 flex items-center justify-center text-[14px] font-extrabold tabular-nums text-slate-900">{fr(valeur)}%</span>
  </div>
);
const couleurScore = (v: number) => (v >= 70 ? "#059669" : v >= 40 ? "#D97706" : "#E11D48");

/* ------------------------------------------------------------------ */
/*  Fiche                                                              */
/* ------------------------------------------------------------------ */

type Props = {
  item: any;
  indicateurs?: IndicateursCooperative;
  categorie?: string;
  responsable?: any;
  adjoint?: any;
  isSuperAdmin?: boolean;
  onDocument?: () => void;
  onMembres?: () => void;
  onTableauDeBord?: () => void;
};

export default function FicheCooperative({ item, indicateurs: ind, categorie, responsable, adjoint, isSuperAdmin, onDocument, onMembres, onTableauDeBord }: Props) {
  const { token } = useAuth();
  const { data: profil, isLoading } = useQuery(["fiche-cooperative", item?.id], async () => {
    const r = await apiRequest<{ data: any }>({ method: "GET", endpoint: `api/cooperatives/cooperative/${item.id}`, token: token! });
    return r?.data?.data ?? null;
  }, { enabled: Boolean(token && item?.id), staleTime: 60_000, retry: 1 });

  const c = { ...item, ...(profil || {}) };
  const st = STATUTS[c.statut || "active"] ?? STATUTS.active;
  const digi = profil?.digitalisation;
  const forma = profil?.formalisation;
  const compo = profil?.composition_genre;
  const tel = profil?.statistiques_telephone;
  const expl = profil?.exploitation;

  const declares = Number(c.nombre_membres_declares) || 0;
  const digitalises = profil?.membres_digitalises ?? ind?.membres ?? 0;
  const province = c.__tbl_ecom_province?.province;
  const territoire = c.__tbl_ecom_territoire?.territoire;
  const cultures = liste(c.cultures_cultivees).map((x: any) => (typeof x === "string" ? x : x?.nom || x?.culture)).filter(Boolean);
  const comite = liste(c.comite_gestion).filter((m: any) => m?.nom);
  const banques = liste(c.comptes_bancaires).filter((b: any) => b && (b.numero_compte || b.banque));
  const momo = liste(c.mobile_money).filter((m: any) => m && (m.numero || m.operateur));
  const gps = String(c.coordonnees_gps || "").match(/(-?\d+(?:\.\d+)?)\s*[,; ]\s*(-?\d+(?:\.\d+)?)/);
  const sigle = String(c.sigle || c.cooperative || "?").slice(0, 4).toUpperCase();
  const carte = CARTE[c.statut_paiement_carte || "non_commandee"];
  const carteExpiree = c.date_expiration_carte && new Date(c.date_expiration_carte).getTime() < Date.now();

  return (
    <div className="space-y-4 pb-6">
      {/* ------------------------------ Identité ------------------------------ */}
      <div className="overflow-hidden rounded-2xl border border-emerald-100 bg-gradient-to-br from-emerald-50 via-white to-white">
        <div className="flex items-start gap-4 px-5 py-4">
          {c.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`${baseURL}/${c.logo}`} alt="" className="h-16 w-16 shrink-0 rounded-2xl object-cover ring-1 ring-slate-200" onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }} />
          ) : (
            <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-emerald-700 text-[15px] font-extrabold tracking-wide text-white">{sigle}</span>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-[18px] font-extrabold leading-tight text-slate-900">{c.cooperative}{c.sigle && <span className="ml-2 align-middle text-[12px] font-semibold text-slate-400">{c.sigle}</span>}</p>
            {c.description && <p className="mt-0.5 text-[12.5px] text-slate-500">{c.description}</p>}
            <div className="mt-2 flex flex-wrap gap-1.5">
              <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11.5px] font-semibold ring-1 ${st.classe}`}><span className={`h-1.5 w-1.5 rounded-full ${st.point}`} />{st.libelle}</span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[11.5px] font-semibold text-slate-600 ring-1 ring-slate-200">
                {Number(c.isformel) === 1 ? <BadgeCheck className="h-3 w-3 text-emerald-600" /> : <Sprout className="h-3 w-3 text-amber-600" />}
                {Number(c.isformel) === 1 ? (FORMES[c.forme_juridique] ? `Formelle · ${FORMES[c.forme_juridique]}` : "Formelle") : "Informelle"}
              </span>
              {categorie && <span className="rounded-full bg-white px-2 py-0.5 text-[11.5px] font-semibold text-slate-600 ring-1 ring-slate-200">{categorie}</span>}
            </div>
          </div>
        </div>
        {c.statut === "rejetee" && c.motif_rejet && (
          <div className="flex items-start gap-2 border-t border-rose-100 bg-rose-50 px-5 py-2.5 text-[12.5px] text-rose-700"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />Motif du rejet : {c.motif_rejet}</div>
        )}
      </div>

      {/* ------------------------------ Activité ------------------------------ */}
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <Kpi icone={<Users className="h-3.5 w-3.5 text-emerald-700" />} label="Membres digitalisés" valeur={<>{fr(digitalises)}{declares > 0 && <span className="text-[12px] font-semibold text-slate-400"> / {fr(declares)}</span>}</>}
          detail={ind?.membres_30j ? <span className="font-semibold text-emerald-700">+{fr(ind.membres_30j)} en 30 j</span> : declares ? `${fr(declares)} déclarés` : "effectif déclaré manquant"} />
        <Kpi icone={<Wallet className="h-3.5 w-3.5 text-emerald-700" />} label="Ventes payées" valeur={`${compact(ind?.ventes_cdf ?? 0)} CDF`} detail={ind?.ventes_30j_cdf ? `${compact(ind.ventes_30j_cdf)} CDF en 30 j` : ind?.derniere_vente ? `dernière vente ${ilYa(ind.derniere_vente)}` : "aucune vente récente"} />
        <Kpi icone={<ShoppingCart className="h-3.5 w-3.5 text-emerald-700" />} label="Commandes payées" valeur={fr(ind?.commandes_payees ?? 0)} detail={`${fr(ind?.clients ?? 0)} client${(ind?.clients ?? 0) > 1 ? "s" : ""}${ind?.commandes_a_livrer ? ` · ${fr(ind.commandes_a_livrer)} à livrer` : ""}`} />
        <Kpi icone={<Package className="h-3.5 w-3.5 text-emerald-700" />} label="Production" valeur={poids(ind?.production_kg ?? 0)} detail={`${fr(ind?.apports ?? 0)} apport${(ind?.apports ?? 0) > 1 ? "s" : ""} · ${fr(ind?.stocks ?? 0)} lot${(ind?.stocks ?? 0) > 1 ? "s" : ""} en stock`} />
      </div>
      {ind?.derniere_activite && <p className="-mt-1.5 text-[11.5px] text-slate-500">Dernière activité enregistrée {ilYa(ind.derniere_activite)}.</p>}

      {isLoading && !profil ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-200 py-8 text-[12.5px] text-slate-500"><Spin size="small" />Chargement du profil complet…</div>
      ) : null}

      {/* ------------------------------ Scores ------------------------------ */}
      {(digi || forma) && (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {digi && (
            <Section titre="Digitalisation" icone={<Smartphone className="h-4 w-4 text-emerald-700" />}>
              <div className="flex items-center gap-4">
                <Score valeur={digi.score_total ?? 0} couleur={couleurScore(digi.score_total ?? 0)} />
                <div className="min-w-0 flex-1 space-y-2">
                  <Jauge label={`Membres enrôlés${digi.ratio_membres_pct != null ? ` (${fr(digi.ratio_membres_pct)} %)` : ""}`} valeur={digi.score_membres ?? 0} max={60} couleur="#059669" />
                  <Jauge label="Profil complété" valeur={digi.score_completude ?? 0} max={20} couleur="#0F766E" />
                  <Jauge label="Activité tracée" valeur={digi.score_activite ?? 0} max={20} couleur="#1D4ED8" />
                </div>
              </div>
            </Section>
          )}
          {forma && (
            <Section titre="Formalisation" icone={<FileText className="h-4 w-4 text-emerald-700" />} droite={<span className="text-[11.5px] font-semibold text-slate-500">{forma.palier}</span>}>
              <div className="flex items-start gap-4">
                <Score valeur={forma.score_total ?? 0} couleur={couleurScore(forma.score_total ?? 0)} />
                <ul className="min-w-0 flex-1 space-y-1">
                  {(forma.documents_obligatoires ?? []).slice(0, 5).map((d: any) => (
                    <li key={d.categorie} className="flex items-start gap-1.5 text-[12px]">
                      {d.satisfait ? <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" /> : <CircleDashed className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-300" />}
                      <span className={d.satisfait ? "text-slate-700" : "text-slate-400"}>{d.libelle}</span>
                    </li>
                  ))}
                  {!(forma.documents_obligatoires ?? []).length && <li className="text-[12px] text-slate-500">Forme juridique non renseignée : aucune pièce obligatoire à vérifier.</li>}
                  {(forma.documents_obligatoires ?? []).length > 5 && <li className="text-[11.5px] text-slate-400">+ {forma.documents_obligatoires.length - 5} autre(s) pièce(s)</li>}
                </ul>
              </div>
              {forma.recommandations?.[0] && <p className="mt-2.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11.5px] text-amber-800">À fournir en priorité : {forma.recommandations[0]}</p>}
            </Section>
          )}
        </div>
      )}

      {/* ------------------------------ Membres ------------------------------ */}
      {profil && (
        <Section titre="Les membres" icone={<Users className="h-4 w-4 text-emerald-700" />} droite={onMembres && <button onClick={onMembres} className="text-[12px] font-semibold text-emerald-700 hover:underline">Voir la liste</button>}>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <p className="text-[11.5px] text-slate-500">Répartition par genre</p>
              {compo && compo.membres_actifs > 0 ? (
                <>
                  <div className="mt-1.5 flex h-2.5 gap-[2px] overflow-hidden rounded-full bg-slate-100">
                    {compo.femmes > 0 && <div style={{ width: `${(compo.femmes / compo.membres_actifs) * 100}%`, background: "#7C3AED" }} />}
                    {compo.hommes > 0 && <div style={{ width: `${(compo.hommes / compo.membres_actifs) * 100}%`, background: "#0F766E" }} />}
                    {compo.non_renseigne > 0 && <div style={{ width: `${(compo.non_renseigne / compo.membres_actifs) * 100}%`, background: "#CBD5E1" }} />}
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-x-3 text-[12px] text-slate-600">
                    <span><span className="mr-1 inline-block h-2 w-2 rounded-sm bg-[#7C3AED]" />{fr(compo.femmes)} femmes{compo.pourcentage_femmes != null && <span className="text-slate-400"> ({fr(compo.pourcentage_femmes)} %)</span>}</span>
                    <span><span className="mr-1 inline-block h-2 w-2 rounded-sm bg-[#0F766E]" />{fr(compo.hommes)} hommes{compo.pourcentage_hommes != null && <span className="text-slate-400"> ({fr(compo.pourcentage_hommes)} %)</span>}</span>
                    {compo.non_renseigne > 0 && <span className="text-slate-400">{fr(compo.non_renseigne)} non renseigné{compo.non_renseigne > 1 ? "s" : ""}</span>}
                  </div>
                </>
              ) : <p className="mt-1 text-[12.5px] text-slate-400">Aucun membre enrôlé pour l&apos;instant.</p>}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-slate-50 px-3 py-2">
                <p className="text-[11px] text-slate-500">Avec téléphone</p>
                <p className="text-[16px] font-extrabold tabular-nums text-slate-900">{tel?.pourcentage_avec_telephone != null ? `${fr(tel.pourcentage_avec_telephone)} %` : "–"}</p>
                <p className="text-[10.5px] text-slate-400">{fr(tel?.avec_telephone ?? 0)} / {fr(tel?.total ?? 0)}</p>
              </div>
              <div className="rounded-xl bg-slate-50 px-3 py-2">
                <p className="text-[11px] text-slate-500">Surface cultivée</p>
                <p className="text-[16px] font-extrabold tabular-nums text-slate-900">{expl?.surface?.hectares_total ? `${fr(expl.surface.hectares_total, 1)} ha` : "–"}</p>
                <p className="text-[10.5px] text-slate-400">{expl?.surface?.nb_parcelles ? `${fr(expl.surface.nb_parcelles)} parcelle(s)` : `${fr(expl?.surface?.membres_avec_surface ?? 0)} membre(s) renseigné(s)`}</p>
              </div>
            </div>
          </div>
          {(expl?.cultures?.length || cultures.length) ? (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {(expl?.cultures?.length ? expl.cultures.slice(0, 6).map((x: any) => ({ k: x.culture, t: `${x.culture} · ${fr(x.membres)} membre${x.membres > 1 ? "s" : ""}${x.hectares ? ` · ${fr(x.hectares, 1)} ha` : ""}` })) : cultures.map((x: string) => ({ k: x, t: x }))).map((x: any) => (
                <span key={x.k} className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11.5px] font-medium text-emerald-800"><Sprout className="h-3 w-3" />{x.t}</span>
              ))}
            </div>
          ) : null}
        </Section>
      )}

      {/* ------------------------------ Coordonnées et gouvernance ------------------------------ */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <Section titre="Coordonnées" icone={<Building2 className="h-4 w-4 text-emerald-700" />}>
          <div className="divide-y divide-slate-100">
            <Ligne icone={<Phone className="h-4 w-4" />} label="Téléphone">{c.phone ? <a href={`tel:${c.phone}`} className="text-emerald-700 hover:underline">{c.phone}</a> : <Vide />}</Ligne>
            <Ligne icone={<Mail className="h-4 w-4" />} label="E-mail">{c.email ? <a href={`mailto:${c.email}`} className="text-emerald-700 hover:underline">{c.email}</a> : <Vide />}</Ligne>
            <Ligne icone={<MapPin className="h-4 w-4" />} label="Localisation">
              {[c.adresse, territoire, province].filter(Boolean).join(", ") || <Vide />}
              {gps && <a href={`https://www.google.com/maps?q=${gps[1]},${gps[2]}`} target="_blank" rel="noreferrer" className="ml-2 inline-flex items-center gap-0.5 text-[11.5px] font-semibold text-emerald-700 hover:underline">Carte<ExternalLink className="h-3 w-3" /></a>}
            </Ligne>
            {(profil?.centre?.libelle || c.centre_collecte_ville) && <Ligne icone={<Package className="h-4 w-4" />} label="Centre de collecte">{profil?.centre?.libelle || [c.centre_collecte_adresse, c.centre_collecte_ville].filter(Boolean).join(", ")}</Ligne>}
            <Ligne icone={<Hash className="h-4 w-4" />} label="N° d'enregistrement">{c.num_enregistrement || <Vide />}</Ligne>
            <Ligne icone={<CalendarDays className="h-4 w-4" />} label="Création">
              {date(c.date_creation) || <Vide />}
              {c.createdAt && <span className="block text-[11.5px] font-normal text-slate-500">Sur HewAgri depuis le {date(c.createdAt)}</span>}
            </Ligne>
          </div>
        </Section>

        <Section titre="Gouvernance" icone={<Users className="h-4 w-4 text-emerald-700" />}>
          <div className="divide-y divide-slate-100">
            {[{ label: "Responsable", u: responsable }, { label: "Adjoint", u: adjoint }].map(({ label, u }) => (
              <div key={label} className="flex items-center gap-3 py-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[11px] font-bold text-emerald-800">{u ? (nomDe(u) || "?").split(" ").slice(0, 2).map((m) => m[0]).join("").toUpperCase() : "–"}</span>
                <div className="min-w-0">
                  <p className="text-[11.5px] text-slate-500">{label}</p>
                  {u ? <p className="truncate text-[13px] font-semibold text-slate-800">{nomDe(u) || `Compte n° ${u.id}`}{u.phone && <a href={`tel:${u.phone}`} className="ml-2 text-[12px] font-medium text-emerald-700 hover:underline">{u.phone}</a>}</p> : <p className="text-[13px] text-slate-400">Non désigné</p>}
                </div>
              </div>
            ))}
            <div className="py-2">
              <p className="text-[11.5px] text-slate-500">Comité de gestion</p>
              {comite.length ? (
                <ul className="mt-1 space-y-0.5">
                  {comite.slice(0, 5).map((m: any, i: number) => (
                    <li key={i} className="flex justify-between gap-2 text-[12.5px]"><span className="truncate font-medium text-slate-800">{m.nom}</span><span className="shrink-0 text-slate-500">{m.role === "autre" ? m.autre_role : m.role}</span></li>
                  ))}
                  {comite.length > 5 && <li className="text-[11.5px] text-slate-400">+ {comite.length - 5} autre(s)</li>}
                </ul>
              ) : <p className="text-[13px] text-slate-400">Non renseigné</p>}
            </div>
          </div>
        </Section>
      </div>

      {/* ------------------------------ Finances ------------------------------ */}
      <Section titre="Paiements et adhésion" icone={<Banknote className="h-4 w-4 text-emerald-700" />}>
        <div className="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
          <Ligne icone={<Wallet className="h-4 w-4" />} label="Commission sur les ventes">{c.taux_commission_vente != null ? `${fr(Number(c.taux_commission_vente), 2)} %` : <Vide />}</Ligne>
          <Ligne icone={<Users className="h-4 w-4" />} label="Frais d'adhésion">
            {Number(c.frais_adhesion_montant) > 0 ? `${fr(Number(c.frais_adhesion_montant))} CDF ${PERIODICITES[c.frais_adhesion_periodicite] ?? ""}` : <span className="font-normal text-slate-500">Aucun</span>}
          </Ligne>
          <Ligne icone={<Smartphone className="h-4 w-4" />} label="Mobile money">
            {momo.length ? momo.map((m: any, i: number) => <span key={i} className="block">{m.operateur} · {m.numero}</span>) : <Vide />}
            {c.compte_mobile_money_business && <span className="text-[11.5px] font-normal text-emerald-700">Compte business</span>}
          </Ligne>
          <Ligne icone={<Banknote className="h-4 w-4" />} label="Comptes bancaires">{banques.length ? banques.map((b: any, i: number) => <span key={i} className="block">{b.banque}{b.numero_compte && <span className="text-slate-500"> · {b.numero_compte}</span>}</span>) : <Vide />}</Ligne>
          <Ligne icone={<CreditCard className="h-4 w-4" />} label="Carte coopérative">
            <span className={carte.classe}>{carte.libelle}</span>
            {c.date_expiration_carte && <span className={`block text-[11.5px] font-normal ${carteExpiree ? "text-rose-600" : "text-slate-500"}`}>{carteExpiree ? "Expirée le" : "Valide jusqu'au"} {date(c.date_expiration_carte)}</span>}
          </Ligne>
        </div>
      </Section>

      {/* ------------------------------ Actions ------------------------------ */}
      <div className="flex flex-wrap gap-2">
        {c.file ? (
          <button onClick={onDocument} className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-[13px] font-semibold text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-50"><FileText className="h-4 w-4" />Document d&apos;enregistrement</button>
        ) : (
          <Tooltip title="Aucun document téléversé"><span className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-lg px-3.5 py-2 text-[13px] font-semibold text-slate-300 ring-1 ring-slate-200"><FileText className="h-4 w-4" />Document d&apos;enregistrement</span></Tooltip>
        )}
        {onMembres && <button onClick={onMembres} className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-[13px] font-semibold text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-50"><Users className="h-4 w-4" />Liste des membres</button>}
        {isSuperAdmin && onTableauDeBord && <button onClick={onTableauDeBord} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-emerald-800"><LayoutDashboard className="h-4 w-4" />Tableau de bord complet</button>}
      </div>
    </div>
  );
}
