"use client";

import { Input, Progress, Spin, Tooltip, message } from "antd";
import { useQueryClient } from "react-query";
import { useMemo, useRef, useState } from "react";
import * as XLSX from "xlsx";
import {
  AlertTriangle, CheckCircle2, ChevronRight, Download, FileSpreadsheet, Globe2, Landmark, Layers, MapPin, MapPinOff,
  Network, RefreshCw, Search, Upload, XCircle,
} from "lucide-react";
import useAuth from "@/controller/hooks/useAuth";
import { useDownloadTemplate, useImportStatus, useHierarchy, useAsyncImportLocalities } from "@/controller/tanstack/localities/useImportLocalities";
import { LocalityRow, ImportResult, AsyncImportStatus, STATS_IMPORT_VIDES } from "@/controller/tanstack/localities/getLocalities.service";

/* ------------------------------------------------------------------ */
/*  Constantes et outils                                               */
/* ------------------------------------------------------------------ */

const PROVINCES_RDC = 26;
/** Lignes envoyées par requête (voir lancer). */
const TAILLE_PARTIE = 5000;
const COLONNES_REQUISES = ["province_nom", "territoire_nom", "village_nom"] as const;
const COLONNES_OPTION = ["pays_code", "pays_nom", "province_code", "chefferie_secteur", "chefferie_type", "groupement_nom", "type_localite", "zone_de_sante", "aire_de_sante"] as const;
const NIVEAUX = [
  { cle: "provinces", label: "Provinces", Icone: Landmark },
  { cle: "territoires", label: "Territoires", Icone: Layers },
  { cle: "chefferies", label: "Chefferies", Icone: Network },
  { cle: "groupements", label: "Groupements", Icone: Network },
  { cle: "villages", label: "Villages / villes", Icone: MapPin },
] as const;
type CleNiveau = (typeof NIVEAUX)[number]["cle"];

const nf = (n?: number | null) => (n ?? 0).toLocaleString("fr-FR");
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const dateHeure = (d?: string | null) => (d ? new Date(d).toLocaleString("fr-FR", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : null);
const aGps = (lat?: number | null, lng?: number | null) => lat != null && lng != null && !(Number(lat) === 0 && Number(lng) === 0);
const carte = (lat: number, lng: number) => `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=13/${lat}/${lng}`;

interface LigneApercu extends LocalityRow { _ligne: number; _erreurs: string[] }

/** Contrôle d'une ligne du fichier, avant envoi (mêmes règles que le serveur). */
function verifierLigne(brut: Record<string, unknown>, ligne: number): LigneApercu {
  const l: LigneApercu = { _ligne: ligne, _erreurs: [] };
  const txt = (v: unknown) => (v === undefined || v === null ? "" : String(v).trim());
  COLONNES_REQUISES.forEach((c) => { const v = txt(brut[c]); if (!v) l._erreurs.push(`${c} manquant`); else (l as any)[c] = v; });
  COLONNES_OPTION.forEach((c) => { const v = txt(brut[c]); if (v) (l as any)[c] = v; });
  const coord = (c: "latitude" | "longitude", max: number) => {
    const v = txt(brut[c]); if (!v) return;
    const n = Number(v.replace(",", "."));
    if (Number.isNaN(n) || n < -max || n > max) l._erreurs.push(`${c} invalide`); else l[c] = n;
  };
  coord("latitude", 90); coord("longitude", 180);
  if (l.chefferie_type && !["chefferie", "secteur"].includes(l.chefferie_type)) l.chefferie_type = "chefferie";
  if (l.type_localite && !["village", "ville", "quartier"].includes(l.type_localite)) l.type_localite = "village";
  return l;
}

/* ------------------------------------------------------------------ */
/*  Petits composants                                                  */
/* ------------------------------------------------------------------ */

const Pastille = ({ actif, onClick, children }: { actif: boolean; onClick: () => void; children: React.ReactNode }) => (
  <button onClick={onClick} className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12.5px] font-semibold ring-1 transition ${actif ? "bg-emerald-700 text-white ring-emerald-700" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"}`}>{children}</button>
);

const Barre = ({ valeur, total }: { valeur: number; total: number }) => {
  const p = pct(valeur, total);
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-full min-w-[60px] overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-600" style={{ width: `${p}%` }} /></div>
      <span className="w-9 shrink-0 text-right text-[12px] font-semibold tabular-nums text-slate-700">{p} %</span>
    </div>
  );
};

const Gps = ({ lat, lng }: { lat?: number | null; lng?: number | null }) =>
  aGps(lat, lng) ? (
    <a href={carte(Number(lat), Number(lng))} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 text-[12px] tabular-nums text-emerald-700 hover:underline" title="Voir sur la carte">
      <MapPin className="h-3.5 w-3.5" />{Number(lat).toFixed(4)}, {Number(lng).toFixed(4)}
    </a>
  ) : (
    <span className="inline-flex items-center gap-1 text-[12px] text-slate-400"><MapPinOff className="h-3.5 w-3.5" />sans GPS</span>
  );

/* ------------------------------------------------------------------ */
/*  Page                                                               */
/* ------------------------------------------------------------------ */

type Onglet = "couverture" | "explorer" | "import";
type Etape = { niveau: "province" | "territoire" | "chefferie" | "groupement"; id: number; nom: string };

const Localites = () => {
  const { token } = useAuth();
  const qc = useQueryClient();
  const [ongletChoisi, setOnglet] = useState<Onglet | null>(null);
  const { data: stats, isLoading, refetch } = useImportStatus(token || "");

  const total = (c: CleNiveau) => Number(c === "territoires" ? stats?.territoires ?? stats?.territories ?? 0 : (stats as any)?.[c] ?? 0);
  const vide = !isLoading && total("provinces") === 0;
  const onglet: Onglet = ongletChoisi ?? (vide ? "import" : "couverture");

  /* ----------------------------- Explorateur ----------------------------- */
  const [chemin, setChemin] = useState<Etape[]>([]);
  const [recherche, setRecherche] = useState("");
  const [vueTerritoire, setVueTerritoire] = useState<"chefferies" | "villages">("chefferies");
  const { data: racine } = useHierarchy(token || "", {}, onglet === "explorer");
  const idpays = racine?.pays?.[0]?.id;
  const dernier = chemin[chemin.length - 1];
  const params = !dernier ? (idpays ? { idpays } : undefined)
    : dernier.niveau === "province" ? { idprovince: dernier.id, sans_villages: true }
    : dernier.niveau === "territoire" ? { idterritoire: dernier.id }
    : dernier.niveau === "chefferie" ? { idchefferie: dernier.id }
    : { idgroupement: dernier.id };
  const { data: niveau, isFetching: chargeNiveau } = useHierarchy(token || "", params, onglet === "explorer" && Boolean(params));

  type Element = { id: number; nom: string; badge?: string; lat?: number | null; lng?: number | null; detail?: string; suivant?: Etape["niveau"] };
  const elements: { titre: string; liste: Element[] } = useMemo(() => {
    if (!niveau) return { titre: "", liste: [] };
    if (!dernier) return { titre: "Provinces", liste: (niveau.provinces ?? []).map((p) => ({ id: p.id, nom: p.province, badge: p.code, lat: p.latitude, lng: p.longitude, suivant: "province" as const })) };
    if (dernier.niveau === "province") return { titre: "Territoires", liste: (niveau.territoires ?? []).map((t) => ({ id: t.id, nom: t.territoire, lat: t.latitude, lng: t.longitude, suivant: "territoire" as const })) };
    if (dernier.niveau === "territoire") {
      if (vueTerritoire === "villages") return { titre: "Villages du territoire", liste: (niveau.villagesDirect ?? []).map((v) => ({ id: v.id, nom: v.village, badge: v.type_localite, lat: v.latitude, lng: v.longitude, detail: [v.zone_de_sante, v.aire_de_sante].filter(Boolean).join(" · ") })) };
      return { titre: "Chefferies et secteurs", liste: (niveau.chefferies ?? []).map((c) => ({ id: c.id, nom: c.chefferie_secteur, badge: c.type, lat: c.latitude, lng: c.longitude, suivant: "chefferie" as const })) };
    }
    if (dernier.niveau === "chefferie") return { titre: "Groupements", liste: (niveau.groupements ?? []).map((g) => ({ id: g.id, nom: g.groupement, lat: g.latitude, lng: g.longitude, suivant: "groupement" as const })) };
    return { titre: "Villages", liste: (niveau.villages ?? []).map((v) => ({ id: v.id, nom: v.village, badge: v.type_localite, lat: v.latitude, lng: v.longitude, detail: [v.zone_de_sante, v.aire_de_sante].filter(Boolean).join(" · ") })) };
  }, [niveau, dernier, vueTerritoire]);
  const filtres = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    return q ? elements.liste.filter((e) => e.nom?.toLowerCase().includes(q)) : elements.liste;
  }, [elements, recherche]);
  const MAX = 300;
  const descendre = (e: Element) => { if (!e.suivant) return; setChemin((c) => [...c, { niveau: e.suivant!, id: e.id, nom: e.nom }]); setRecherche(""); setVueTerritoire("chefferies"); };
  const ouvrirProvince = (id: number, nom: string) => { setChemin([{ niveau: "province", id, nom }]); setRecherche(""); setOnglet("explorer"); };

  /* -------------------------------- Import -------------------------------- */
  const entree = useRef<HTMLInputElement>(null);
  const [fichier, setFichier] = useState<File | null>(null);
  const [lignes, setLignes] = useState<LigneApercu[]>([]);
  const [survol, setSurvol] = useState(false);
  const [progression, setProgression] = useState<AsyncImportStatus | null>(null);
  const [resultat, setResultat] = useState<ImportResult | null>(null);
  const [voirErreurs, setVoirErreurs] = useState(true);
  const { mutateAsync: telechargerModele, isLoading: chargeModele } = useDownloadTemplate();
  const { mutateAsync: importer, isLoading: enImport } = useAsyncImportLocalities();

  const valides = lignes.filter((l) => !l._erreurs.length);
  const enErreur = lignes.filter((l) => l._erreurs.length);
  const resume = useMemo(() => ({
    provinces: new Set(valides.map((l) => l.province_nom?.toLowerCase())).size,
    territoires: new Set(valides.map((l) => `${l.province_nom}|${l.territoire_nom}`.toLowerCase())).size,
    gps: valides.filter((l) => aGps(l.latitude, l.longitude)).length,
  }), [valides]); // eslint-disable-line react-hooks/exhaustive-deps

  const lireFichier = (f: File) => {
    if (!/\.(xlsx|xls|csv)$/i.test(f.name)) { message.error("Format non pris en charge : utilisez un fichier .xlsx, .xls ou .csv."); return; }
    setFichier(f); setResultat(null); setProgression(null);
    const r = new FileReader();
    r.onload = (e) => {
      try {
        const wb = XLSX.read(new Uint8Array(e.target?.result as ArrayBuffer), { type: "array" });
        const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[wb.SheetNames[0]], { defval: "" });
        setLignes(json.map((row, i) => verifierLigne(row, i + 2)));
        if (!json.length) message.warning("Le fichier ne contient aucune ligne.");
      } catch (err) { message.error(`Fichier illisible : ${(err as Error).message}`); setLignes([]); }
    };
    r.readAsArrayBuffer(f);
  };
  const recommencer = () => { setFichier(null); setLignes([]); setResultat(null); setProgression(null); if (entree.current) entree.current.value = ""; };
  const modele = async () => {
    if (!token) return;
    try {
      const blob = await telechargerModele({ token });
      const url = URL.createObjectURL(blob); const a = document.createElement("a");
      a.href = url; a.download = "modele-localites-rdc.xlsx"; a.click(); URL.revokeObjectURL(url);
    } catch (err) { message.error(`Téléchargement impossible : ${(err as Error).message}`); }
  };
  /**
   * Envoi par parties : le serveur lit chaque fichier entièrement en mémoire
   * et redémarre au-delà de 500 Mo (un classeur de 5 Mo suffisait). Les lignes
   * déjà vérifiées ici partent donc en petits CSV successifs ; l'import étant
   * idempotent, relancer après une coupure ne crée pas de doublons.
   */
  const lancer = async () => {
    if (!fichier || !token || !valides.length) return;
    const colonnes = [...COLONNES_REQUISES, ...COLONNES_OPTION, "latitude", "longitude"];
    const parties: LigneApercu[][] = [];
    for (let i = 0; i < valides.length; i += TAILLE_PARTIE) parties.push(valides.slice(i, i + TAILLE_PARTIE));
    const debut = Date.now();
    const cumul: ImportResult["stats"] = JSON.parse(JSON.stringify(STATS_IMPORT_VIDES));
    const ajouter = (s: ImportResult["stats"]) => {
      NIVEAUX.map((n) => n.cle).concat(["pays"] as any).forEach((k) => {
        const a = (cumul as any)[k], b = (s as any)?.[k] ?? {};
        a.created += b.created ?? 0; a.updated += b.updated ?? 0; a.errors += b.errors ?? 0;
      });
      cumul.processedRows += s?.processedRows ?? 0; cumul.skippedRows += s?.skippedRows ?? 0;
    };
    const suivre = (i: number, r?: AsyncImportStatus) => {
      const s = r?.stats;
      setProgression({
        progress: Math.round(((i + (r?.progress ?? 0) / 100) / parties.length) * 100), status: "processing",
        currentBatch: i + 1, totalBatches: parties.length, elapsedMs: Date.now() - debut, elapsedSec: Math.round((Date.now() - debut) / 1000),
        stats: { ...cumul, processedRows: cumul.processedRows + (s?.processedRows ?? 0), skippedRows: cumul.skippedRows + (s?.skippedRows ?? 0) }, jobId: r?.jobId ?? "", success: true,
      });
    };
    let echec: string | null = null;
    for (let i = 0; i < parties.length && !echec; i++) {
      suivre(i);
      const feuille = XLSX.utils.json_to_sheet(parties[i].map((l) => Object.fromEntries(colonnes.map((c) => [c, (l as any)[c] ?? ""]))), { header: colonnes });
      const csv = new File([XLSX.utils.sheet_to_csv(feuille)], `localites-partie-${i + 1}.csv`, { type: "text/csv" });
      try {
        const r = await importer({ token, file: csv, onProgress: (p) => suivre(i, p) });
        if (r.status !== "completed") echec = `partie ${i + 1} sur ${parties.length} : ${r.error || "échec"}`;
        else ajouter(r.stats);
      } catch (err) { echec = `partie ${i + 1} sur ${parties.length} : ${(err as Error).message}`; }
    }
    cumul.totalRows = lignes.length; cumul.skippedRows += enErreur.length;
    setProgression(null);
    const reussi = !echec;
    setResultat({ success: reussi, message: reussi ? "Import terminé" : `L'import s'est arrêté (${echec}). Les parties précédentes sont enregistrées : relancez le même fichier, rien ne sera dupliqué.`, stats: cumul });
    if (reussi) message.success(`Import terminé : ${nf(cumul.processedRows)} lignes traitées.`); else message.error("L'import s'est arrêté avant la fin.");
    refetch(); qc.invalidateQueries("localities-hierarchy");
  };

  if (isLoading) return <div className="flex justify-center py-16"><Spin /></div>;

  const villages = total("villages");
  const villagesGps = stats?.gps?.villages ?? 0;
  const maj = dateHeure(stats?.derniere_maj);
  const provinces = [...(stats?.par_province ?? [])].sort((a, b) => b.villages - a.villages || a.province.localeCompare(b.province));

  return (
    <div className="space-y-6">
      {/* ------------------------------ En-tête ------------------------------ */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[20px] font-bold text-slate-900">Localités & GPS</h2>
          <p className="max-w-3xl text-[13px] text-slate-500">Le référentiel géographique de la RDC, des provinces jusqu&apos;aux villages, avec leurs coordonnées GPS. Les formulaires d&apos;identification des coopératives et des agriculteurs proposent ces localités.</p>
          <p className="mt-0.5 text-[12px] text-slate-400">{maj ? `Dernière mise à jour : ${maj}` : "Aucun import pour l'instant"}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={modele} disabled={!token || chargeModele} className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-semibold text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-50 disabled:opacity-50"><Download className="h-4 w-4" />Modèle Excel</button>
          <button onClick={() => setOnglet("import")} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-emerald-800"><Upload className="h-4 w-4" />Importer un fichier</button>
        </div>
      </div>

      {/* ------------------------------ Chiffres ------------------------------ */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {NIVEAUX.map(({ cle, label, Icone }) => {
          const n = total(cle); const g = stats?.gps?.[cle] ?? 0;
          const alerte = cle === "provinces" && n === 0;
          return (
            <div key={cle} className={`min-w-0 rounded-xl border px-4 py-3 ${alerte ? "border-amber-200 bg-amber-50/60" : "border-slate-200/80 bg-white"}`}>
              <p className="flex items-center gap-1.5 truncate text-[12px] text-slate-500"><Icone className={`h-3.5 w-3.5 shrink-0 ${alerte ? "text-amber-600" : "text-emerald-700"}`} />{label}</p>
              <p className="mt-0.5 text-[21px] font-extrabold tabular-nums text-slate-900">{nf(n)}{cle === "provinces" && <span className="text-[13px] font-semibold text-slate-400"> / {PROVINCES_RDC}</span>}</p>
              <p className="truncate text-[11.5px] text-slate-500">{n ? `${pct(g, n)} % avec GPS` : cle === "provinces" ? "à importer" : "—"}</p>
            </div>
          );
        })}
        <div className={`min-w-0 rounded-xl border px-4 py-3 ${villages && pct(villagesGps, villages) < 50 ? "border-amber-200 bg-amber-50/60" : "border-slate-200/80 bg-white"}`}>
          <p className="flex items-center gap-1.5 truncate text-[12px] text-slate-500"><Globe2 className="h-3.5 w-3.5 shrink-0 text-emerald-700" />GPS des villages</p>
          <p className="mt-0.5 text-[21px] font-extrabold tabular-nums text-slate-900">{villages ? `${pct(villagesGps, villages)} %` : "—"}</p>
          <p className="truncate text-[11.5px] text-slate-500">{villages ? `${nf(villagesGps)} sur ${nf(villages)}` : "aucun village"}</p>
        </div>
      </div>

      {vide && (
        <div className="flex gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div className="text-[13px] text-amber-900">
            <p className="font-semibold">Le référentiel est vide : aucune province n&apos;est enregistrée.</p>
            <p className="mt-0.5 text-amber-800">Tant qu&apos;il est vide, les formulaires d&apos;identification ne proposent aucune province, aucun territoire et aucun village. Téléchargez le modèle, remplissez-le (une ligne par village), puis importez-le ci-dessous.</p>
          </div>
        </div>
      )}

      {/* ------------------------------- Onglets ------------------------------- */}
      <div className="flex flex-wrap gap-2">
        <Pastille actif={onglet === "couverture"} onClick={() => setOnglet("couverture")}>Couverture par province</Pastille>
        <Pastille actif={onglet === "explorer"} onClick={() => setOnglet("explorer")}>Explorer</Pastille>
        <Pastille actif={onglet === "import"} onClick={() => setOnglet("import")}>Importer</Pastille>
      </div>

      {/* ------------------------------ Couverture ------------------------------ */}
      {onglet === "couverture" && (
        <section className="rounded-2xl border border-slate-200/80 bg-white">
          {provinces.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-[13px]">
                <thead><tr className="border-b border-slate-100 text-left text-[11.5px] uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-2.5 font-semibold">Province</th><th className="px-3 py-2.5 text-right font-semibold">Territoires</th><th className="px-3 py-2.5 text-right font-semibold">Villages</th><th className="w-[30%] px-4 py-2.5 font-semibold">Villages avec GPS</th><th className="px-2" />
                </tr></thead>
                <tbody>
                  {provinces.map((p) => (
                    <tr key={p.id} onClick={() => ouvrirProvince(p.id, p.province)} className="cursor-pointer border-b border-slate-50 last:border-0 hover:bg-emerald-50/40">
                      <td className="px-4 py-2.5"><span className="font-semibold text-slate-900">{p.province}</span>{p.code && <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-500">{p.code}</span>}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">{nf(p.territoires)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">{nf(p.villages)}</td>
                      <td className="px-4 py-2.5">{p.villages ? <Barre valeur={p.villages_gps} total={p.villages} /> : <span className="text-[12px] text-slate-400">aucun village</span>}</td>
                      <td className="px-2 text-slate-300"><ChevronRight className="h-4 w-4" /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="px-6 py-12 text-center">
              <Landmark className="mx-auto h-8 w-8 text-slate-300" />
              <p className="mt-2 text-[14px] font-semibold text-slate-700">Aucune province pour l&apos;instant</p>
              <p className="mt-0.5 text-[12.5px] text-slate-500">Importez le fichier des localités : la couverture de chaque province apparaîtra ici.</p>
              <button onClick={() => setOnglet("import")} className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-emerald-800"><Upload className="h-4 w-4" />Importer</button>
            </div>
          )}
        </section>
      )}

      {/* ------------------------------- Explorer ------------------------------- */}
      {onglet === "explorer" && (
        <section className="rounded-2xl border border-slate-200/80 bg-white p-4">
          <nav className="flex flex-wrap items-center gap-1 text-[13px]" aria-label="Fil d'Ariane">
            <button onClick={() => { setChemin([]); setRecherche(""); }} className={`rounded px-1.5 py-0.5 font-semibold ${chemin.length ? "text-emerald-700 hover:bg-emerald-50" : "text-slate-900"}`}>RDC</button>
            {chemin.map((e, i) => (
              <span key={`${e.niveau}-${e.id}`} className="inline-flex items-center gap-1">
                <ChevronRight className="h-3.5 w-3.5 text-slate-300" />
                <button onClick={() => { setChemin(chemin.slice(0, i + 1)); setRecherche(""); }} className={`rounded px-1.5 py-0.5 font-semibold ${i < chemin.length - 1 ? "text-emerald-700 hover:bg-emerald-50" : "text-slate-900"}`}>{e.nom}</button>
              </span>
            ))}
          </nav>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-[15px] font-bold text-slate-900">{elements.titre || "…"} <span className="font-normal text-slate-400">{nf(elements.liste.length)}</span></h3>
              {dernier?.niveau === "territoire" && (
                <div className="flex gap-1">
                  <Pastille actif={vueTerritoire === "chefferies"} onClick={() => setVueTerritoire("chefferies")}>Chefferies</Pastille>
                  <Pastille actif={vueTerritoire === "villages"} onClick={() => setVueTerritoire("villages")}>Tous les villages</Pastille>
                </div>
              )}
            </div>
            <Input allowClear prefix={<Search className="h-4 w-4 text-slate-400" />} placeholder="Rechercher un nom" value={recherche} onChange={(e) => setRecherche(e.target.value)} className="max-w-xs" />
          </div>
          <div className="mt-3">
            {chargeNiveau || (!niveau && Boolean(params)) ? <div className="flex justify-center py-10"><Spin /></div>
              : !filtres.length ? (
                <div className="py-10 text-center text-[13px] text-slate-500">
                  <MapPinOff className="mx-auto mb-2 h-7 w-7 text-slate-300" />
                  {recherche ? "Aucun nom ne correspond à la recherche." : !chemin.length ? "Aucune province enregistrée : importez le fichier des localités." : "Rien d'enregistré à ce niveau."}
                </div>
              ) : (
                <ul className="divide-y divide-slate-100 rounded-xl ring-1 ring-slate-100">
                  {filtres.slice(0, MAX).map((e) => (
                    <li key={e.id} onClick={() => descendre(e)} className={`flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 ${e.suivant ? "cursor-pointer hover:bg-emerald-50/40" : ""}`}>
                      <span className="min-w-0 flex-1 truncate font-semibold text-slate-900">{e.nom}</span>
                      {e.badge && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold capitalize text-slate-600">{e.badge}</span>}
                      {e.detail && <span className="hidden text-[12px] text-slate-500 lg:inline">{e.detail}</span>}
                      <Gps lat={e.lat} lng={e.lng} />
                      {e.suivant && <ChevronRight className="h-4 w-4 text-slate-300" />}
                    </li>
                  ))}
                </ul>
              )}
            {filtres.length > MAX && <p className="mt-2 text-[12px] text-slate-500">{nf(MAX)} premiers sur {nf(filtres.length)} : affinez avec la recherche.</p>}
          </div>
        </section>
      )}

      {/* -------------------------------- Import -------------------------------- */}
      {onglet === "import" && (
        <div className="space-y-4">
          <section className="rounded-2xl border border-slate-200/80 bg-white p-4">
            <div className="grid gap-4 lg:grid-cols-3">
              {[
                { n: 1, t: "Télécharger le modèle", d: "Un fichier Excel avec les bonnes colonnes et deux lignes d'exemple." },
                { n: 2, t: "Une ligne par village", d: "Obligatoire : province_nom, territoire_nom, village_nom. Conseillé : chefferie, groupement, latitude, longitude." },
                { n: 3, t: "Importer", d: "Les localités déjà présentes sont mises à jour, jamais dupliquées : vous pouvez réimporter un fichier corrigé." },
              ].map((e) => (
                <div key={e.n} className="flex gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-[13px] font-bold text-emerald-700 ring-1 ring-emerald-200">{e.n}</span>
                  <div><p className="text-[13.5px] font-semibold text-slate-900">{e.t}</p><p className="text-[12.5px] text-slate-500">{e.d}</p></div>
                </div>
              ))}
            </div>
            <details className="mt-3 text-[12px] text-slate-500">
              <summary className="cursor-pointer font-semibold text-emerald-700">Toutes les colonnes acceptées</summary>
              <p className="mt-1.5 leading-relaxed">
                <b className="text-slate-700">Obligatoires :</b> {COLONNES_REQUISES.join(", ")}.{" "}
                <b className="text-slate-700">Facultatives :</b> {COLONNES_OPTION.join(", ")}, latitude, longitude.
                chefferie_type vaut « chefferie » ou « secteur » ; type_localite vaut « village », « ville » ou « quartier ». Les coordonnées sont en degrés décimaux (ex. -1.6792 et 29.2228 pour Goma).
              </p>
            </details>
          </section>

          {!fichier ? (
            <label
              onDragOver={(e) => { e.preventDefault(); setSurvol(true); }} onDragLeave={() => setSurvol(false)}
              onDrop={(e) => { e.preventDefault(); setSurvol(false); const f = e.dataTransfer.files?.[0]; if (f) lireFichier(f); }}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition ${survol ? "border-emerald-500 bg-emerald-50/60" : "border-slate-300 bg-white hover:border-emerald-400 hover:bg-emerald-50/30"}`}>
              <FileSpreadsheet className="h-9 w-9 text-emerald-700" />
              <p className="mt-2 text-[14px] font-semibold text-slate-800">Déposez votre fichier ici ou cliquez pour le choisir</p>
              <p className="text-[12.5px] text-slate-500">.xlsx, .xls ou .csv — vérifié dans votre navigateur avant tout envoi</p>
              <input ref={entree} type="file" accept=".xlsx,.xls,.csv" style={{ display: "none" }} aria-label="Fichier des localités" onChange={(e) => { const f = e.target.files?.[0]; if (f) lireFichier(f); }} />
            </label>
          ) : (
            <section className="rounded-2xl border border-slate-200/80 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <FileSpreadsheet className="h-8 w-8 shrink-0 text-emerald-700" />
                  <div className="min-w-0"><p className="truncate text-[14px] font-semibold text-slate-900">{fichier.name}</p><p className="text-[12px] text-slate-500">{fichier.size < 1048576 ? `${Math.max(1, Math.round(fichier.size / 1024))} Ko` : `${(fichier.size / 1048576).toFixed(1)} Mo`} · {nf(lignes.length)} lignes</p></div>
                </div>
                {!enImport && <button onClick={recommencer} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-semibold text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"><RefreshCw className="h-3.5 w-3.5" />Autre fichier</button>}
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-5">
                {[
                  { l: "Lignes prêtes", v: nf(valides.length) },
                  { l: "Lignes en erreur", v: nf(enErreur.length), alerte: enErreur.length > 0 },
                  { l: "Provinces", v: nf(resume.provinces) },
                  { l: "Territoires", v: nf(resume.territoires) },
                  { l: "Avec GPS", v: valides.length ? `${pct(resume.gps, valides.length)} %` : "—" },
                ].map((k) => (
                  <div key={k.l} className={`rounded-xl px-3 py-2 ring-1 ${k.alerte ? "bg-rose-50 ring-rose-200" : "bg-slate-50 ring-slate-100"}`}>
                    <p className="text-[11.5px] text-slate-500">{k.l}</p>
                    <p className={`text-[18px] font-extrabold tabular-nums ${k.alerte ? "text-rose-700" : "text-slate-900"}`}>{k.v}</p>
                  </div>
                ))}
              </div>

              {lignes.length > 0 && (
                <div className="mt-4">
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <Pastille actif={voirErreurs && enErreur.length > 0} onClick={() => setVoirErreurs(true)}><XCircle className="h-3.5 w-3.5" />Erreurs ({nf(enErreur.length)})</Pastille>
                    <Pastille actif={!voirErreurs || !enErreur.length} onClick={() => setVoirErreurs(false)}><CheckCircle2 className="h-3.5 w-3.5" />Aperçu des lignes</Pastille>
                  </div>
                  <div className="max-h-[360px] overflow-auto rounded-xl ring-1 ring-slate-100">
                    <table className="w-full min-w-[760px] text-[12.5px]">
                      <thead className="sticky top-0 bg-slate-50"><tr className="text-left text-[11px] uppercase tracking-wide text-slate-500">
                        {["Ligne", "Province", "Territoire", "Chefferie", "Groupement", "Village", "GPS", "Problème"].map((h) => <th key={h} className="px-3 py-2 font-semibold">{h}</th>)}
                      </tr></thead>
                      <tbody>
                        {(voirErreurs && enErreur.length ? enErreur : lignes).slice(0, 200).map((l) => (
                          <tr key={l._ligne} className={`border-t border-slate-50 ${l._erreurs.length ? "bg-rose-50/50" : ""}`}>
                            <td className="px-3 py-1.5 tabular-nums text-slate-400">{l._ligne}</td>
                            <td className="px-3 py-1.5">{l.province_nom ?? "—"}</td>
                            <td className="px-3 py-1.5">{l.territoire_nom ?? "—"}</td>
                            <td className="px-3 py-1.5 text-slate-600">{l.chefferie_secteur ?? "—"}</td>
                            <td className="px-3 py-1.5 text-slate-600">{l.groupement_nom ?? "—"}</td>
                            <td className="px-3 py-1.5 font-semibold text-slate-900">{l.village_nom ?? "—"}</td>
                            <td className="px-3 py-1.5"><Gps lat={l.latitude} lng={l.longitude} /></td>
                            <td className="px-3 py-1.5 text-rose-700">{l._erreurs.join(", ")}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="mt-1.5 text-[11.5px] text-slate-500">Numéros de ligne tels qu&apos;affichés dans Excel. {(voirErreurs && enErreur.length ? enErreur : lignes).length > 200 && "200 premières lignes affichées."} Les lignes en erreur seront ignorées : corrigez-les dans le fichier puis réimportez-le.</p>
                </div>
              )}

              {!resultat && (
                <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4">
                  <button onClick={lancer} disabled={enImport || !valides.length} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50">
                    {enImport ? <Spin size="small" /> : <Upload className="h-4 w-4" />}Importer {nf(valides.length)} ligne{valides.length > 1 ? "s" : ""}
                  </button>
                  <Tooltip title="Le fichier est envoyé par parties de 5 000 lignes, traitées l&apos;une après l&apos;autre. Restez sur la page jusqu&apos;à la fin.">
                    <span className="text-[12px] text-slate-500 underline decoration-dotted">Comment ça se passe ?</span>
                  </Tooltip>
                </div>
              )}

              {progression && (progression.status === "pending" || progression.status === "processing") && (
                <div className="mt-4 rounded-xl bg-emerald-50/50 p-3 ring-1 ring-emerald-100">
                  <div className="flex justify-between text-[12.5px] text-slate-700"><span>Import en cours… partie {progression.currentBatch} sur {progression.totalBatches || "?"}</span><span className="tabular-nums">{progression.elapsedSec} s</span></div>
                  <Progress percent={progression.progress} status="active" strokeColor="#047857" />
                  <p className="text-[12px] text-slate-500">{nf(progression.stats?.processedRows)} lignes traitées · {nf(progression.stats?.skippedRows)} ignorées</p>
                </div>
              )}
              {progression?.status === "failed" && <p className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-[12.5px] text-rose-800 ring-1 ring-rose-200">L&apos;import a échoué : {progression.error}</p>}

              {resultat && (
                <div className="mt-4 border-t border-slate-100 pt-4">
                  <p className={`flex items-center gap-2 text-[14px] font-bold ${resultat.success ? "text-emerald-800" : "text-rose-700"}`}>
                    {resultat.success ? <CheckCircle2 className="h-5 w-5" /> : <XCircle className="h-5 w-5" />}
                    {resultat.success ? `Import terminé : ${nf(resultat.stats.processedRows)} lignes sur ${nf(resultat.stats.totalRows)} traitées` : resultat.message}
                  </p>
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full min-w-[480px] text-[12.5px]">
                      <thead><tr className="text-left text-[11px] uppercase tracking-wide text-slate-500"><th className="py-1.5 font-semibold">Niveau</th><th className="py-1.5 text-right font-semibold">Créés</th><th className="py-1.5 text-right font-semibold">Mis à jour</th><th className="py-1.5 text-right font-semibold">Erreurs</th></tr></thead>
                      <tbody>
                        {NIVEAUX.map(({ cle, label }) => {
                          const s = (resultat.stats as any)[cle] ?? { created: 0, updated: 0, errors: 0 };
                          return (
                            <tr key={cle} className="border-t border-slate-50">
                              <td className="py-1.5 font-semibold text-slate-800">{label}</td>
                              <td className="py-1.5 text-right tabular-nums text-emerald-700">{nf(s.created)}</td>
                              <td className="py-1.5 text-right tabular-nums text-slate-700">{nf(s.updated)}</td>
                              <td className={`py-1.5 text-right tabular-nums ${s.errors ? "font-semibold text-rose-700" : "text-slate-400"}`}>{nf(s.errors)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button onClick={() => setOnglet("couverture")} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-emerald-800">Voir la couverture</button>
                    <button onClick={recommencer} className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-semibold text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50">Importer un autre fichier</button>
                  </div>
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
};

export default Localites;
