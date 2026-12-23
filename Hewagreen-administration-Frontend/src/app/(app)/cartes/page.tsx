"use client";
import React, { useEffect, useMemo, useRef, useState } from "react";
import jsPDF from "jspdf";
import { useQuery } from "react-query";
import { Input, Pagination, Tooltip } from "antd";
import { useScreenshot, createFileName } from "use-react-screenshot";
import {
  BadgeCheck, CalendarClock, CheckCircle2, CreditCard, Download, Contact, MapPin, Phone, QrCode, Search, ShieldAlert, Sparkles, Users,
} from "lucide-react";
import useAuth from "@/controller/hooks/useAuth";
import { _agriculteur } from "@/controller/tanstack/agriculteurs/getAgriculteur.service";
import { _province } from "@/controller/tanstack/province/getProvince.service";
import { _territoire } from "@/controller/tanstack/territoire/getTerritoire.service";
import { _categorieCooperative } from "@/controller/tanstack/categorieCooperative/getCategCooperative.service";
import { useToast } from "@/components/ui/use-toast";
import SpinLoader from "@/components/global/lazy/SpinLoader";
import { ApercuCarte, CarteNative, type DonneesCarte } from "@/components/cartes/CarteMembre";
import { ApercuVertical, RectoVertical, VersoVertical, type DonneesCarteVerticale } from "@/components/cartes/CarteVerticale";
import { baseURL } from "@/controller/api/config/baseUrl";

/**
 * Cartes de membres : tous les agriculteurs (GET /members/list) avec l'état
 * de leur carte, et l'aperçu de la carte remplie avec leurs vraies données.
 * Carte PVC : date_achat_carte / date_expiration_carte (achat payant, 1 an) ;
 * sinon carte QR gratuite de l'enrôlement.
 */
type EtatCarte = "valide" | "expiree" | "qr";
const etatCarte = (r: any): EtatCarte => {
  const exp = r?.date_expiration_carte ? new Date(r.date_expiration_carte).getTime() : null;
  if (r?.date_achat_carte && exp) return exp >= Date.now() ? "valide" : "expiree";
  return "qr";
};
const ETATS: Record<EtatCarte, { libelle: string; classe: string; point: string }> = {
  valide: { libelle: "PVC valide", classe: "bg-emerald-50 text-emerald-700 ring-emerald-200", point: "bg-emerald-500" },
  expiree: { libelle: "PVC expirée", classe: "bg-rose-50 text-rose-700 ring-rose-200", point: "bg-rose-500" },
  qr: { libelle: "Carte QR", classe: "bg-slate-50 text-slate-600 ring-slate-200", point: "bg-slate-400" },
};
const jj = (d: any) => (d ? new Date(d).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" }) : "");
const nomDe = (u: any) => [u?.nom, u?.postnom, u?.prenom].filter(Boolean).join(" ");
const numeroCarte = (r: any) => String(r?.id ?? "").padStart(12, "0").replace(/(.{4})(?=.)/g, "$1 ");
const joursAvant = (d: any) => (d ? Math.ceil((new Date(d).getTime() - Date.now()) / 86400000) : null);

const Page = () => {
  const { token } = useAuth();
  const { toast } = useToast();
  const opts = { enabled: Boolean(token), retry: (n: number, e: any) => e?.response?.status !== 401 && n < 2 };
  const { data, isLoading } = useQuery("auth-agri", () => _agriculteur(token!), opts);
  const { data: provinces } = useQuery("data-province", () => _province(token!), opts);
  const { data: territoires } = useQuery("auth-territoire", () => _territoire(token!, ""), opts);
  const { data: categories } = useQuery("auth-categ", () => _categorieCooperative(token!), opts);

  const [q, setQ] = useState("");
  const [coop, setCoop] = useState("toutes");
  const [etat, setEtat] = useState<"tous" | EtatCarte>("tous");
  const [page, setPage] = useState(1);
  const [choisi, setChoisi] = useState<any | null>(null);
  const refApercu = useRef<HTMLElement | null>(null);
  // Sous 1280 px la carte est sous la liste : on l'amène à l'écran au choix d'un membre.
  const choisir = (r: any) => {
    setChoisi(r);
    if (typeof window !== "undefined" && window.innerWidth < 1280) setTimeout(() => refApercu.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };
  const parPage = 12;

  const lignes: any[] = useMemo(() => (data?.data?.rows as any[]) || [], [data]);
  const comptes = useMemo(() => {
    const c = { tous: lignes.length, valide: 0, expiree: 0, qr: 0, bientot: 0 };
    lignes.forEach((r) => { const e = etatCarte(r); c[e] += 1; const j = joursAvant(r?.date_expiration_carte); if (e === "valide" && j !== null && j <= 30) c.bientot += 1; });
    return c;
  }, [lignes]);
  const cooperatives = useMemo(() => {
    const m = new Map<string, string>();
    lignes.forEach((r) => { const c = r?.__tbl_ecom_cooperative; if (c) m.set(String(c.id), c.sigle || c.cooperative); });
    return Array.from(m.entries()).sort((a, b) => a[1].localeCompare(b[1], "fr"));
  }, [lignes]);
  const filtres = useMemo(() => {
    const t = q.trim().toLowerCase();
    return lignes.filter((r) => {
      if (coop !== "toutes" && String(r?.__tbl_ecom_cooperative?.id) !== coop) return false;
      if (etat !== "tous" && etatCarte(r) !== etat) return false;
      if (!t) return true;
      const u = r?.__tbl_ecom_user || {};
      return [nomDe(u), u.phone, r?.carte, numeroCarte(r).replace(/\s/g, ""), r?.__tbl_ecom_cooperative?.cooperative, r?.__tbl_ecom_cooperative?.sigle]
        .some((v) => v && String(v).toLowerCase().includes(t));
    });
  }, [lignes, coop, etat, q]);
  const pageCourante = Math.min(page, Math.max(1, Math.ceil(filtres.length / parPage)));
  const visibles = filtres.slice((pageCourante - 1) * parPage, pageCourante * parPage);
  const actif = choisi || filtres[0] || null;

  const donnees: DonneesCarte | null = useMemo(() => {
    if (!actif) return null;
    const u = actif.__tbl_ecom_user || {};
    const c = actif.__tbl_ecom_cooperative || {};
    const pf = actif.profil || {};
    const prov = pf.province || (provinces?.data?.rows as any[])?.find((p: any) => p.id === c.id_province)?.province;
    const terr = pf.territoire || (territoires?.data?.rows as any[])?.find((t: any) => t.id === c.id_territoire)?.territoire;
    const cat = (categories?.data?.rows as any[])?.find((x: any) => x.id === c.id_category)?.category;
    const e = etatCarte(actif);
    return {
      qr: String(actif.carte || actif.id || ""),
      numero: numeroCarte(actif),
      nom: nomDe(u),
      province: prov, territoire: terr, village: pf.village,
      cooperative: c.sigle ? `${c.cooperative}`.length > 26 ? c.sigle : c.cooperative : c.cooperative,
      categorie: cat || null,
      validite: e === "qr" ? `Membre depuis ${jj(actif.date_adhesion || actif.createdAt)}` : `${jj(actif.date_achat_carte)} – ${jj(actif.date_expiration_carte)}`,
    };
  }, [actif, provinces, territoires, categories]);

  // Photo du membre en data URL : l'export (html2canvas) ne peut pas lire une
  // image d'un autre domaine ; sans photo lisible, la carte affiche les initiales.
  const [photo, setPhoto] = useState<string | null>(null);
  const avatar = actif?.__tbl_ecom_user?.avatar as string | undefined;
  useEffect(() => {
    setPhoto(null);
    if (!avatar) return;
    let annule = false;
    const url = /^https?:/i.test(avatar) ? avatar : `${baseURL}/${String(avatar).replace(/^\/+/, "")}`;
    fetch(url).then((r) => (r.ok ? r.blob() : Promise.reject()))
      .then((b) => (b.type.startsWith("image/") ? new Promise<string>((ok) => { const f = new FileReader(); f.onload = () => ok(String(f.result)); f.readAsDataURL(b); }) : Promise.reject()))
      .then((d) => { if (!annule) setPhoto(d); })
      .catch(() => undefined);
    return () => { annule = true; };
  }, [avatar]);

  const [format, setFormat] = useState<"vertical" | "horizontal">("vertical");
  const donneesV: DonneesCarteVerticale | null = useMemo(() => {
    if (!actif || !donnees) return null;
    const c = actif.__tbl_ecom_cooperative || {};
    const e = etatCarte(actif);
    return {
      qr: donnees.qr, numero: donnees.numero, nom: donnees.nom, photo, sexe: actif.__tbl_ecom_user?.sexe,
      province: donnees.province, territoire: donnees.territoire, village: donnees.village,
      cooperative: c.cooperative, sigle: c.sigle, categorie: donnees.categorie,
      membreDepuis: jj(actif.date_adhesion || actif.createdAt) || null,
      // Carte achetée : dates enregistrées (achat + 1 an, helper.cartemembre.ts côté serveur).
      // Sinon : émise aujourd'hui, expire dans un an (aperçu, non enregistré).
      emission: e === "qr" ? jj(new Date()) : jj(actif.date_achat_carte),
      expiration: e === "qr" ? jj(new Date(new Date().setFullYear(new Date().getFullYear() + 1))) : jj(actif.date_expiration_carte),
    };
  }, [actif, donnees, photo]);
  const refRecto = useRef<HTMLDivElement | null>(null);
  const refVerso = useRef<HTMLDivElement | null>(null);
  const nomFichier = () => `carte-${(nomDe(actif?.__tbl_ecom_user) || "membre").replace(/\s+/g, "-").toLowerCase()}`;
  const telechargerVertical = async (mode: "pdf" | "png") => {
    if (!refRecto.current || !refVerso.current || !actif) return;
    setExport(true);
    try {
      const recto = (await capturer(refRecto.current)) as string;
      const verso = (await capturer(refVerso.current)) as string;
      if (mode === "pdf") {
        // Format CR80 exact (54 × 85,6 mm), une page par face, pour l'imprimante PVC.
        const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: [54, 85.6] });
        doc.addImage(recto, "PNG", 0, 0, 54, 85.6);
        doc.addPage([54, 85.6], "portrait");
        doc.addImage(verso, "PNG", 0, 0, 54, 85.6);
        doc.save(`${nomFichier()}-pvc.pdf`);
        toast({ description: "Carte PVC téléchargée : PDF recto-verso au format CR80 (54 × 85,6 mm)." });
      } else {
        [[recto, "recto"], [verso, "verso"]].forEach(([img, face]) => { const a = document.createElement("a"); a.href = img; a.download = `${nomFichier()}-${face}.png`; a.click(); });
        toast({ description: "Recto et verso téléchargés en PNG (638 × 1012 px, 300 dpi)." });
      }
    } catch {
      toast({ description: "La carte n'a pas pu être générée. Réessayez." });
    } finally { setExport(false); }
  };

  // Export PNG depuis la carte native (hors écran), pas depuis l'aperçu réduit.
  const refNative = useRef<HTMLDivElement | null>(null);
  const [, capturer] = useScreenshot();
  const [export_, setExport] = useState(false);
  const telecharger = async () => {
    if (!refNative.current || !actif) return;
    setExport(true);
    try {
      const img = await capturer(refNative.current);
      const a = document.createElement("a");
      a.href = img as string;
      a.download = createFileName("png", `carte-${(nomDe(actif.__tbl_ecom_user) || "membre").replace(/\s+/g, "-").toLowerCase()}`);
      a.click();
      toast({ description: "Carte téléchargée en PNG (1004 × 650 px)." });
    } catch {
      toast({ description: "La carte n'a pas pu être générée. Réessayez." });
    } finally { setExport(false); }
  };

  if (isLoading) return <SpinLoader />;

  const e = actif ? etatCarte(actif) : "qr";
  const jours = actif ? joursAvant(actif.date_expiration_carte) : null;

  return (
    <div className="space-y-5 py-2">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-extrabold tracking-tight text-slate-900">Cartes de membres</h1>
          <p className="text-[13px] text-slate-500">Choisissez un agriculteur pour voir et télécharger sa carte, remplie avec ses données.</p>
        </div>
      </div>

      {/* Chiffres */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { Icone: Users, l: "Membres", v: comptes.tous, aide: "tous détiennent une carte QR" },
          { Icone: BadgeCheck, l: "Cartes PVC valides", v: comptes.valide, aide: comptes.bientot ? `${comptes.bientot} expirent dans 30 j` : "achat payant, valable 1 an" },
          { Icone: ShieldAlert, l: "Cartes PVC expirées", v: comptes.expiree, aide: "à renouveler" },
          { Icone: QrCode, l: "Sans carte PVC", v: comptes.qr, aide: comptes.tous ? `${Math.round((comptes.qr / comptes.tous) * 100)} % des membres` : undefined },
        ].map(({ Icone, l, v, aide }) => (
          <div key={l} className="rounded-xl border border-slate-200/80 bg-white px-4 py-3">
            <p className="flex items-center gap-1.5 text-[12px] text-slate-500"><Icone size={14} className="text-emerald-700" />{l}</p>
            <p className="mt-0.5 text-[22px] font-extrabold text-slate-900">{v.toLocaleString("fr-FR")}</p>
            {aide && <p className="text-[11.5px] text-slate-500">{aide}</p>}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
        {/* Liste */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-4">
          <div className="flex flex-wrap items-center gap-2">
            <Input allowClear prefix={<Search size={15} className="text-slate-400" />} placeholder="Nom, téléphone, n° de carte, coopérative…" value={q}
              onChange={(ev) => { setQ(ev.target.value); setPage(1); }} className="min-w-[220px] flex-1" />
            <select value={coop} onChange={(ev) => { setCoop(ev.target.value); setPage(1); }} aria-label="Coopérative"
              className="max-w-[200px] rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[13px] font-medium text-slate-700 outline-none focus:border-emerald-500">
              <option value="toutes">Toutes les coopératives</option>
              {cooperatives.map(([id, n]) => <option key={id} value={id}>{n}</option>)}
            </select>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5" role="tablist" aria-label="État de la carte">
            {(["tous", "valide", "expiree", "qr"] as const).map((k) => (
              <button key={k} type="button" role="tab" aria-selected={etat === k} onClick={() => { setEtat(k); setPage(1); }}
                className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[12.5px] font-medium ring-1 transition ${etat === k ? "bg-emerald-700 text-white ring-emerald-700" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"}`}>
                {k !== "tous" && <span className={`h-1.5 w-1.5 rounded-full ${etat === k ? "bg-white" : ETATS[k].point}`} />}
                {k === "tous" ? "Toutes" : ETATS[k].libelle}
                <span className={`rounded px-1 text-[11px] font-semibold ${etat === k ? "bg-white/20" : "bg-slate-100 text-slate-500"}`}>{comptes[k]}</span>
              </button>
            ))}
          </div>

          {visibles.length === 0 ? (
            <p className="mt-4 rounded-xl border border-dashed border-slate-200 py-10 text-center text-[13px] text-slate-500">Aucun membre ne correspond.</p>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100">
              {visibles.map((r) => {
                const u = r.__tbl_ecom_user || {};
                const st = ETATS[etatCarte(r)];
                const sel = actif?.id === r.id;
                return (
                  <li key={r.id}>
                    <button type="button" onClick={() => choisir(r)} aria-pressed={sel}
                      className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left transition ${sel ? "bg-emerald-50 ring-1 ring-emerald-200" : "hover:bg-slate-50"}`}>
                      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[12.5px] font-bold ${/^f/i.test(u.sexe || "") ? "bg-orange-50 text-orange-700" : "bg-sky-50 text-sky-700"}`}>
                        {((u.nom?.[0] || "") + (u.prenom?.[0] || "")).toUpperCase() || "?"}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13.5px] font-semibold text-slate-900">{nomDe(u) || "Sans nom"}</span>
                        <span className="block truncate text-[12px] text-slate-500">{r.__tbl_ecom_cooperative?.sigle || r.__tbl_ecom_cooperative?.cooperative} · n° {numeroCarte(r)}</span>
                      </span>
                      <span className={`inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold ring-1 ${st.classe}`}><span className={`h-1.5 w-1.5 rounded-full ${st.point}`} />{st.libelle}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {filtres.length > parPage && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[12px] text-slate-500">{(pageCourante - 1) * parPage + 1}–{Math.min(pageCourante * parPage, filtres.length)} sur {filtres.length}</span>
              <Pagination size="small" current={pageCourante} pageSize={parPage} total={filtres.length} onChange={setPage} showSizeChanger={false} />
            </div>
          )}
        </section>

        {/* Carte */}
        <section ref={refApercu} className="scroll-mt-20 space-y-4 xl:sticky xl:top-20 xl:self-start">
          {actif && donnees ? (
            <>
              <div className="rounded-2xl border border-slate-200/80 bg-gradient-to-br from-slate-50 to-emerald-50/40 p-4">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <p className="flex items-center gap-2 text-[13px] font-bold text-slate-800"><Contact size={16} className="text-emerald-700" />Aperçu de la carte</p>
                  <span className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11.5px] font-semibold ring-1 ${ETATS[e].classe}`}><CreditCard size={12} />{ETATS[e].libelle}</span>
                </div>
                <div className="mb-3 inline-flex rounded-lg bg-white p-0.5 ring-1 ring-slate-200" role="tablist" aria-label="Format de la carte">
                  {([["vertical", "PVC vertical · recto-verso"], ["horizontal", "Horizontale (modèle actuel)"]] as const).map(([k, l]) => (
                    <button key={k} type="button" role="tab" aria-selected={format === k} onClick={() => setFormat(k)}
                      className={`rounded-md px-3 py-1 text-[12.5px] font-semibold transition ${format === k ? "bg-emerald-700 text-white" : "text-slate-600 hover:bg-slate-50"}`}>{l}</button>
                  ))}
                </div>
                {format === "vertical" && donneesV ? (
                  <>
                    <div className="mx-auto grid max-w-[560px] grid-cols-2 gap-4">
                      {[["Recto", <RectoVertical key="r" d={donneesV} />], ["Verso", <VersoVertical key="v" d={donneesV} />]].map(([l, face]) => (
                        <div key={l as string}>
                          <p className="mb-1.5 text-center text-[11.5px] font-semibold uppercase tracking-wide text-slate-500">{l}</p>
                          <ApercuVertical>{face}</ApercuVertical>
                        </div>
                      ))}
                    </div>
                    {e === "qr" && <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-center text-[12px] text-amber-800">Ce membre n&apos;a pas encore acheté sa carte PVC : la carte est datée d&apos;aujourd&apos;hui et expire dans un an, mais ces dates ne sont pas enregistrées. Faites payer la carte depuis le POS pour qu&apos;elles le soient.</p>}
                    {e === "expiree" && <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-center text-[12px] text-rose-700">Carte expirée le {jj(actif.date_expiration_carte)} : renouvelez-la avant de l&apos;imprimer.</p>}
                    {!photo && <p className="mt-3 text-center text-[11.5px] text-amber-700">{avatar ? "La photo du membre n'a pas pu être chargée : les initiales la remplacent." : "Pas de photo pour ce membre : les initiales la remplacent. Ajoutez-la depuis le POS."}</p>}
                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      <button type="button" onClick={() => telechargerVertical("pdf")} disabled={export_}
                        className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2 text-[13px] font-semibold text-white hover:bg-emerald-800 disabled:opacity-60">
                        {export_ ? <Sparkles size={15} className="animate-pulse" /> : <Download size={15} />}PDF recto-verso (CR80)
                      </button>
                      <button type="button" onClick={() => telechargerVertical("png")} disabled={export_}
                        className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-[13px] font-semibold text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-50 disabled:opacity-60">
                        <Download size={15} />2 PNG
                      </button>
                      <span className="text-[11.5px] text-slate-500">54 × 85,6 mm, 300 dpi, prête pour l&apos;imprimante PVC</span>
                    </div>
                  </>
                ) : (
                  <>
                    <ApercuCarte d={donnees} />
                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      <button type="button" onClick={telecharger} disabled={export_}
                        className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2 text-[13px] font-semibold text-white hover:bg-emerald-800 disabled:opacity-60">
                        {export_ ? <Sparkles size={15} className="animate-pulse" /> : <Download size={15} />}Télécharger la carte (PNG)
                      </button>
                      <span className="text-[11.5px] text-slate-500">1004 × 650 px, prête à imprimer</span>
                    </div>
                  </>
                )}
              </div>

              <div className="rounded-2xl border border-slate-200/80 bg-white p-4">
                <p className="text-[15px] font-bold text-slate-900">{donnees.nom}</p>
                <p className="mt-0.5 flex flex-wrap gap-x-3 gap-y-1 text-[12.5px] text-slate-500">
                  {actif.__tbl_ecom_user?.phone && <span className="inline-flex items-center gap-1"><Phone size={12} />{actif.__tbl_ecom_user.phone}</span>}
                  {(donnees.territoire || donnees.province) && <span className="inline-flex items-center gap-1"><MapPin size={12} />{[donnees.village, donnees.territoire, donnees.province].filter(Boolean).join(", ")}</span>}
                </p>
                <dl className="mt-3 grid grid-cols-1 gap-2 text-[13px] sm:grid-cols-2">
                  <div className="rounded-xl bg-slate-50 px-3 py-2"><dt className="text-[11.5px] text-slate-500">N° de carte</dt><dd className="font-semibold tracking-wide text-slate-900">{donnees.numero}</dd></div>
                  <div className="rounded-xl bg-slate-50 px-3 py-2"><dt className="text-[11.5px] text-slate-500">Code QR</dt><dd className="truncate font-mono text-[12px] text-slate-800" title={donnees.qr}>{donnees.qr}</dd></div>
                  <div className="rounded-xl bg-slate-50 px-3 py-2"><dt className="text-[11.5px] text-slate-500">Coopérative</dt><dd className="truncate font-semibold text-slate-900">{actif.__tbl_ecom_cooperative?.cooperative}</dd></div>
                  <div className="rounded-xl bg-slate-50 px-3 py-2"><dt className="text-[11.5px] text-slate-500">Adhésion</dt><dd className="font-semibold text-slate-900">{jj(actif.date_adhesion || actif.createdAt)}</dd></div>
                </dl>
                <div className={`mt-3 flex items-start gap-2 rounded-xl px-3 py-2.5 text-[12.5px] ${e === "valide" ? (jours !== null && jours <= 30 ? "bg-amber-50 text-amber-900" : "bg-emerald-50 text-emerald-900") : e === "expiree" ? "bg-rose-50 text-rose-900" : "bg-slate-50 text-slate-700"}`}>
                  {e === "valide" ? <CheckCircle2 size={16} className="mt-0.5 shrink-0" /> : e === "expiree" ? <ShieldAlert size={16} className="mt-0.5 shrink-0" /> : <CalendarClock size={16} className="mt-0.5 shrink-0" />}
                  <span>
                    {e === "valide" && <>Carte PVC achetée le <b>{jj(actif.date_achat_carte)}</b>, valable jusqu&apos;au <b>{jj(actif.date_expiration_carte)}</b>{jours !== null ? ` (encore ${jours} jour${jours > 1 ? "s" : ""})` : ""}.</>}
                    {e === "expiree" && <>Carte PVC expirée le <b>{jj(actif.date_expiration_carte)}</b>. Le membre peut la renouveler depuis le POS ou l&apos;application.</>}
                    {e === "qr" && <>Pas de carte PVC achetée : le membre utilise sa carte QR gratuite. La carte PVC (payante, 1 an) s&apos;achète depuis le POS ou l&apos;application.</>}
                    {actif.statut_paiement_carte && e !== "valide" && <Tooltip title="Statut du dernier paiement de carte"><span className="ml-1 rounded bg-white/70 px-1 font-semibold">paiement : {String(actif.statut_paiement_carte).replace(/_/g, " ")}</span></Tooltip>}
                  </span>
                </div>
              </div>

              {/* Carte native, hors écran, pour l'export PNG */}
              <div aria-hidden style={{ position: "fixed", left: -12000, top: 0, pointerEvents: "none" }}>
                <CarteNative ref={refNative} d={donnees} pourExport />
                {donneesV && <RectoVertical ref={refRecto} d={donneesV} impression />}
                {donneesV && <VersoVertical ref={refVerso} d={donneesV} impression />}
              </div>
            </>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-white py-16 text-center text-[13px] text-slate-500">Aucun membre à afficher.</div>
          )}
        </section>
      </div>
    </div>
  );
};

export default Page;
