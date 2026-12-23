"use client";
import useAuth from "@/controller/hooks/useAuth";
import {
  _annuaire, _detailDiffusion, _envoyerDiffusion, _historiqueDiffusions, _messagesContact, _statutMessage, _supprimerMessage,
  Canal, Contact, Envoi, MessageContact, Tentative,
} from "@/controller/tanstack/contact/contact.service";
import { useToast } from "@/components/ui/use-toast";
import { Checkbox, Drawer, Input, Modal, Popconfirm, Select, Spin, Tooltip } from "antd";
import {
  AlertTriangle, Banknote, Building2, Check, CheckCircle2, ChevronDown, Clock, Handshake, History, Inbox, Mail, MessageCircle, MessageSquare,
  Phone, Plus, RotateCcw, Search, Send, ShoppingBag, Sprout, Trash2, Truck, UserCog, Users, XCircle,
} from "lucide-react";
import Link from "next/link";
import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "react-query";

/* ------------------------------------------------------------------ */
/*  Repères                                                            */
/* ------------------------------------------------------------------ */
const CATEGORIES: { k: string; l: string; Icone: any }[] = [
  { k: "cooperatives", l: "Coopératives", Icone: Building2 },
  { k: "agriculteurs", l: "Agriculteurs", Icone: Sprout },
  { k: "clients", l: "Clients", Icone: ShoppingBag },
  { k: "transporteurs", l: "Transporteurs", Icone: Truck },
  { k: "banques", l: "Banques", Icone: Banknote },
  { k: "partenaires", l: "Partenaires", Icone: Handshake },
  { k: "equipe", l: "Équipe HewAgri", Icone: UserCog },
  { k: "autres", l: "Autres utilisateurs", Icone: Users },
];
const LIB: Record<string, string> = Object.fromEntries([...CATEGORIES.map((c) => [c.k, c.l]), ["manuel", "Numéros saisis"]]);
const CANAUX: { v: Canal; l: string; aide: string; Icone: any }[] = [
  { v: "whatsapp", l: "WhatsApp", aide: "SMS en secours si WhatsApp échoue", Icone: MessageCircle },
  { v: "sms", l: "SMS", aide: "Reçu sur tous les téléphones", Icone: MessageSquare },
  { v: "les_deux", l: "Les deux", aide: "WhatsApp et SMS", Icone: Send },
];
const MODELES = [
  { l: "Collecte", t: "Bonjour {nom}, la prochaine collecte aura lieu le [date] au centre de [lieu]. Merci de préparer vos produits. — HewAgri" },
  { l: "Réunion", t: "Bonjour {nom}, vous êtes invité(e) à une réunion le [date] à [heure], à [lieu]. Ordre du jour : [sujet]. — HewAgri" },
  { l: "Paiement", t: "Bonjour {nom}, votre paiement de [montant] a été envoyé sur votre compte mobile money. Merci pour votre confiance. — HewAgri" },
  { l: "Information", t: "Bonjour {nom}, [votre message]. Pour toute question, répondez à ce message. — HewAgri" },
];
const MAX = 1000;
const MAX_DEST = 500;
const PAUSE_S = 1.5;

/* Mêmes règles que helper.diffusion.ts (backend). */
const normTel = (brut: unknown): string | null => {
  let t = String(brut ?? "").replace(/[\s().\-/]/g, "");
  if (t.startsWith("+")) t = t.slice(1);
  if (t.startsWith("00")) t = t.slice(2);
  if (t.startsWith("243")) t = t.slice(3);
  if (t.startsWith("0")) t = t.slice(1);
  return /^[1-9]\d{8}$/.test(t) ? `0${t}` : null;
};
const perso = (m: string, nom?: string) =>
  m.replace(/[ \t]*\{nom\}/gi, (x) => (nom ? x.replace(/\{nom\}/i, nom) : "")).replace(/[ \t]+([,.!?])/g, "$1").trim();
const segments = (m: string) => {
  if (!m) return 0;
  const gsm = /^[\n\r -~£¥èéùìòÇØøÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉÄÖÑÜ§¿äöñüà€^{}[\]~|\\]*$/.test(m);
  const [a, b] = gsm ? [160, 153] : [70, 67];
  return m.length <= a ? 1 : Math.ceil(m.length / b);
};
const dateHeure = (d?: string | null) =>
  d ? new Date(d).toLocaleString("fr-FR", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "à l'instant";
const duree = (n: number) => { const s = Math.ceil(n * PAUSE_S); return s < 60 ? `${s} s` : `${Math.ceil(s / 60)} min`; };
const lienWa = (tel: string) => `https://wa.me/${tel.replace(/\D/g, "")}`;

type Choisi = { cle: string; nom: string; phone: string; categorie: string };
type Destinataires = { nom?: string; phone: string; categorie?: string }[];

/**
 * Messagerie : messages groupés WhatsApp / SMS vers les acteurs de la
 * plateforme (controller.diffusions.ts côté backend), historique des envois,
 * et boîte de réception du formulaire « Nous contacter ».
 */
const MessageriePage = () => {
  const { token, isSuperAdmin } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [onglet, setOnglet] = useState<"envoyer" | "historique" | "recus">("envoyer");

  const annuaire = useQuery(["diffusion-annuaire"], () => _annuaire(token!), { enabled: Boolean(token), staleTime: 5 * 60000 });
  const recus = useQuery(["messages-contact"], () => _messagesContact(token!), { enabled: Boolean(token), refetchInterval: 60000 });
  const historique = useQuery(["diffusion-historique"], () => _historiqueDiffusions(token!), {
    enabled: Boolean(token),
    refetchInterval: (d) => ((d ?? []).some((e) => e.en_cours) ? 3000 : 60000),
  });
  const aTraiter = (recus.data?.rows ?? []).filter((m) => m.statut === "nouveau").length;
  const enCours = (historique.data ?? []).filter((e) => e.en_cours).length;

  /* Numéro → nom, pour le détail des envois. */
  const nomsParTel = useMemo(() => {
    const m = new Map<string, string>();
    Object.entries(annuaire.data?.categories ?? {}).forEach(([cat, l]) =>
      l.forEach((c) => { const t = normTel(c.phone); if (t && !m.has(t)) m.set(t, `${c.nom} · ${LIB[cat] ?? cat}`); }));
    return m;
  }, [annuaire.data]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[20px] font-bold text-slate-900">Messagerie</h2>
          <p className="max-w-3xl text-[13px] text-slate-500">Écrivez par WhatsApp ou SMS à une ou plusieurs coopératives, agriculteurs, clients, transporteurs, banques, partenaires ou membres de l&apos;équipe, et répondez aux messages reçus du site.</p>
        </div>
        <EtatWhatsApp etat={annuaire.data?.whatsapp?.etat} numero={annuaire.data?.whatsapp?.numero} />
      </div>

      <div className="flex flex-wrap gap-1 border-b border-slate-200">
        {[
          { k: "envoyer", l: "Nouveau message", Icone: Send, n: 0 },
          { k: "historique", l: "Envois", Icone: History, n: enCours },
          { k: "recus", l: "Messages reçus", Icone: Inbox, n: aTraiter },
        ].map(({ k, l, Icone, n }) => (
          <button key={k} onClick={() => setOnglet(k as any)} className={`-mb-px inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-[13.5px] font-semibold ${onglet === k ? "border-emerald-700 text-emerald-800" : "border-transparent text-slate-500 hover:text-slate-800"}`}>
            <Icone className="h-4 w-4" />{l}
            {n > 0 && <span className="rounded-full bg-amber-500 px-1.5 text-[11px] font-bold text-white">{n}</span>}
          </button>
        ))}
      </div>

      {onglet === "envoyer" && (
        <Composer
          categories={annuaire.data?.categories ?? {}}
          chargement={annuaire.isLoading}
          peutEnvoyer={isSuperAdmin}
          envoyer={async (v) => {
            const r = await _envoyerDiffusion(v, token!);
            toast({ description: `Envoi lancé vers ${r.total} destinataire(s).` });
            qc.invalidateQueries("diffusion-historique");
            setOnglet("historique");
          }}
          erreur={(m) => toast({ variant: "destructive", description: m })}
        />
      )}
      {onglet === "historique" && <Historique envois={historique.data ?? []} chargement={historique.isLoading} token={token!} nomsParTel={nomsParTel} />}
      {onglet === "recus" && <Recus />}
    </div>
  );
};

/* ------------------------------------------------------------------ */
const EtatWhatsApp = ({ etat, numero }: { etat?: string; numero?: string }) => {
  if (!etat) return null;
  const ok = etat === "connecte";
  return (
    <Link href="/parameters/messagerie" className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[12.5px] font-semibold ring-1 ${ok ? "bg-emerald-50 text-emerald-800 ring-emerald-200" : "bg-amber-50 text-amber-800 ring-amber-200"}`}>
      <span className={`h-2 w-2 shrink-0 rounded-full ${ok ? "bg-emerald-500" : "bg-amber-500"}`} />
      {ok ? `WhatsApp connecté${numero ? ` · ${numero}` : ""}` : "WhatsApp non connecté : les messages partiront par SMS"}
    </Link>
  );
};

/* ------------------------------------------------------------------ */
/*  Nouveau message                                                    */
/* ------------------------------------------------------------------ */
const Composer = ({ categories: cats, chargement, peutEnvoyer, envoyer, erreur }: {
  categories: Record<string, Contact[]>; chargement: boolean; peutEnvoyer: boolean;
  envoyer: (v: { message: string; canal: Canal; destinataires: Destinataires }) => Promise<void>;
  erreur: (m: string) => void;
}) => {
  const [cat, setCat] = useState("cooperatives");
  const [recherche, setRecherche] = useState("");
  const [coop, setCoop] = useState<number | undefined>();
  const [actifsSeuls, setActifsSeuls] = useState(true);
  const [choisis, setChoisis] = useState<Map<string, Choisi>>(new Map());
  const [manuels, setManuels] = useState("");
  const [canal, setCanal] = useState<Canal>("whatsapp");
  const [message, setMessage] = useState("");
  const [confirmer, setConfirmer] = useState(false);
  const [envoi, setEnvoi] = useState(false);

  const q = recherche.trim().toLowerCase();
  const avecStatut = (cats[cat] ?? []).some((c) => c.statut);
  const liste = (cats[cat] ?? []).filter((c) =>
    (!actifsSeuls || !c.statut || c.statut === "active")
    && (!coop || cat !== "agriculteurs" || (c.ids_cooperatives ?? []).includes(coop))
    && (!q || [c.nom, c.detail, c.phone].some((v) => String(v ?? "").toLowerCase().includes(q))));
  const joignables = liste.filter((c) => normTel(c.phone));
  const cle = (c: Contact) => `${cat}:${c.id}`;
  const toutCoche = joignables.length > 0 && joignables.every((c) => choisis.has(cle(c)));
  const partiel = !toutCoche && joignables.some((c) => choisis.has(cle(c)));

  const ajouter = (n: Map<string, Choisi>, c: Contact) => n.set(cle(c), { cle: cle(c), nom: c.nom, phone: normTel(c.phone)!, categorie: cat });
  const basculer = (c: Contact) => setChoisis((m) => { const n = new Map(m); if (n.has(cle(c))) n.delete(cle(c)); else ajouter(n, c); return n; });
  const toutBasculer = () => setChoisis((m) => {
    const n = new Map(m);
    joignables.forEach((c) => (toutCoche ? n.delete(cle(c)) : ajouter(n, c)));
    return n;
  });

  const numerosManuels = manuels.split(/[\n,;]+/).map((s) => s.trim()).filter(Boolean);
  const manuelsValides = numerosManuels.map(normTel).filter(Boolean) as string[];
  const cleManuels = manuelsValides.join(",");
  const destinataires = useMemo(() => {
    const vus = new Set<string>();
    const out: Choisi[] = [];
    const tous = [...Array.from(choisis.values()), ...(cleManuels ? cleManuels.split(",") : []).map((p) => ({ cle: `manuel:${p}`, nom: "", phone: p, categorie: "manuel" }))];
    for (const d of tous) { if (!vus.has(d.phone)) { vus.add(d.phone); out.push(d); } }
    return out;
  }, [choisis, cleManuels]);
  const parCategorie = destinataires.reduce<Record<string, number>>((a, d) => ({ ...a, [d.categorie]: (a[d.categorie] ?? 0) + 1 }), {});
  const doublons = choisis.size + manuelsValides.length - destinataires.length;
  const exemple = destinataires.find((d) => d.nom) ?? destinataires[0];
  const apercu = perso(message, exemple?.nom);
  const nbSeg = segments(apercu || message);
  const coops = (cats.cooperatives ?? []).map((c) => ({ value: c.id, label: c.nom }));
  const pret = peutEnvoyer && Boolean(message.trim()) && destinataires.length > 0 && destinataires.length <= MAX_DEST;

  const lancer = async () => {
    setEnvoi(true);
    try {
      await envoyer({ message: message.trim(), canal, destinataires: destinataires.map(({ nom, phone, categorie }) => ({ nom: nom || undefined, phone, categorie })) });
      setConfirmer(false); setChoisis(new Map()); setManuels(""); setMessage("");
    } catch (e: any) {
      erreur(e?.message || "L'envoi n'a pas pu être lancé.");
    } finally { setEnvoi(false); }
  };

  if (chargement) return <div className="flex justify-center py-16"><Spin /></div>;

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.15fr),minmax(0,1fr)]">
      {/* ------------------------- Destinataires ------------------------- */}
      <section className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="text-[15px] font-bold text-slate-900">1. Destinataires</h3>
          {choisis.size > 0 && <button onClick={() => setChoisis(new Map())} className="text-[12.5px] font-semibold text-slate-500 hover:text-rose-700">Tout retirer ({choisis.size})</button>}
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {CATEGORIES.map(({ k, l, Icone }) => {
            const n = (cats[k] ?? []).length;
            const pris = Array.from(choisis.values()).filter((c) => c.categorie === k).length;
            return (
              <button key={k} onClick={() => { setCat(k); setRecherche(""); setCoop(undefined); }}
                className={`relative min-w-0 rounded-xl px-3 py-2 text-left transition ${cat === k ? "bg-emerald-50 ring-2 ring-emerald-600" : "bg-white ring-1 ring-slate-200 hover:bg-slate-50"}`}>
                <span className="flex items-center gap-1.5 pr-5 text-[12px] text-slate-600"><Icone className="h-3.5 w-3.5 shrink-0 text-emerald-700" /><span className="truncate">{l}</span></span>
                <span className="block text-[17px] font-extrabold text-slate-900">{n}</span>
                {pris > 0 && <span className="absolute right-2 top-2 rounded-full bg-emerald-700 px-1.5 text-[10.5px] font-bold text-white">{pris}</span>}
              </button>
            );
          })}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Input allowClear prefix={<Search className="h-3.5 w-3.5 text-slate-400" />} placeholder={`Rechercher (${LIB[cat].toLowerCase()})…`} value={recherche} onChange={(e) => setRecherche(e.target.value)} className="min-w-[12rem] flex-1" aria-label="Rechercher un destinataire" />
          {cat === "agriculteurs" && <Select allowClear showSearch optionFilterProp="label" placeholder="Toutes les coopératives" value={coop} onChange={setCoop} options={coops} className="w-full sm:!w-56" aria-label="Filtrer par coopérative" />}
          {avecStatut && <Checkbox checked={actifsSeuls} onChange={(e) => setActifsSeuls(e.target.checked)}><span className="text-[12.5px]">Actifs seulement</span></Checkbox>}
        </div>

        <div className="mt-3 overflow-hidden rounded-xl ring-1 ring-slate-200">
          <label className="flex cursor-pointer items-center gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2 text-[12.5px] font-semibold text-slate-700">
            <Checkbox checked={toutCoche} indeterminate={partiel} onChange={toutBasculer} disabled={!joignables.length} />
            Tout sélectionner
            <span className="font-normal text-slate-500">({joignables.length} joignable{joignables.length > 1 ? "s" : ""}{liste.length > joignables.length ? `, ${liste.length - joignables.length} sans numéro valide` : ""})</span>
          </label>
          <ul className="max-h-[22rem] divide-y divide-slate-100 overflow-y-auto">
            {liste.length === 0 && <li className="px-3 py-8 text-center text-[12.5px] text-slate-400">Personne dans cette catégorie{q ? " pour cette recherche" : ""}.</li>}
            {liste.map((c) => {
              const tel = normTel(c.phone);
              return (
                <li key={c.id}>
                  <label className={`flex items-center gap-3 px-3 py-2 ${tel ? "cursor-pointer hover:bg-emerald-50/40" : "opacity-50"}`}>
                    <Checkbox checked={choisis.has(cle(c))} onChange={() => basculer(c)} disabled={!tel} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold text-slate-900">{c.nom || "Sans nom"}</span>
                      {c.detail && <span className="block truncate text-[11.5px] text-slate-500">{c.detail}</span>}
                    </span>
                    {c.statut && c.statut !== "active" && <span className="whitespace-nowrap rounded-full bg-slate-100 px-2 py-0.5 text-[10.5px] text-slate-600">{c.statut === "en_attente" ? "En attente" : c.statut}</span>}
                    <span className="whitespace-nowrap text-[12px] tabular-nums text-slate-500">{tel ?? "pas de numéro"}</span>
                  </label>
                </li>
              );
            })}
          </ul>
        </div>

        <details className="group mt-3 rounded-xl ring-1 ring-slate-200">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 px-3 py-2 text-[12.5px] font-semibold text-slate-700">
            <Plus className="h-3.5 w-3.5" />Ajouter des numéros à la main{manuelsValides.length ? ` (${manuelsValides.length})` : ""}
            <ChevronDown className="ml-auto h-4 w-4 transition group-open:rotate-180" />
          </summary>
          <div className="px-3 pb-3">
            <Input.TextArea rows={2} value={manuels} onChange={(e) => setManuels(e.target.value)} placeholder="0812345678, +243 99 111 2223…" aria-label="Numéros supplémentaires" />
            {numerosManuels.length > manuelsValides.length && <p className="mt-1 text-[11.5px] text-amber-700">{numerosManuels.length - manuelsValides.length} numéro(s) ignoré(s) : format non reconnu.</p>}
          </div>
        </details>
      </section>

      {/* --------------------------- Message --------------------------- */}
      <section className="min-w-0 space-y-4 rounded-2xl border border-slate-200/80 bg-white p-4">
        <h3 className="text-[15px] font-bold text-slate-900">2. Message</h3>
        <div className="grid grid-cols-3 gap-2">
          {CANAUX.map(({ v, l, aide, Icone }) => (
            <button key={v} onClick={() => setCanal(v)} className={`min-w-0 rounded-xl px-3 py-2 text-left ${canal === v ? "bg-emerald-50 ring-2 ring-emerald-600" : "ring-1 ring-slate-200 hover:bg-slate-50"}`}>
              <span className="flex items-center gap-1.5 text-[13px] font-bold text-slate-900"><Icone className="h-4 w-4 shrink-0 text-emerald-700" />{l}</span>
              <span className="hidden text-[11px] text-slate-500 sm:block">{aide}</span>
            </button>
          ))}
        </div>

        <div>
          <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
            <span className="text-[12px] text-slate-500">Modèles :</span>
            {MODELES.map((m) => <button key={m.l} onClick={() => setMessage(m.t)} className="rounded-full bg-slate-50 px-2.5 py-0.5 text-[12px] text-slate-700 ring-1 ring-slate-200 hover:bg-emerald-50 hover:ring-emerald-200">{m.l}</button>)}
            <button onClick={() => setMessage((t) => `${t}${t && !t.endsWith(" ") ? " " : ""}{nom}`)} className="ml-auto rounded-full bg-emerald-50 px-2.5 py-0.5 text-[12px] font-semibold text-emerald-800 ring-1 ring-emerald-200">+ {"{nom}"}</button>
          </div>
          <Input.TextArea rows={6} value={message} onChange={(e) => setMessage(e.target.value.slice(0, MAX))} placeholder="Écrivez votre message. {nom} sera remplacé par le nom de chaque destinataire." aria-label="Message" />
          <div className="mt-1 flex justify-between gap-2 text-[11.5px] text-slate-500">
            <span>{/\[[^\]]+\]/.test(message) ? <span className="text-amber-700">Remplacez les passages entre [crochets].</span> : "{nom} = nom du destinataire"}</span>
            <span className="whitespace-nowrap tabular-nums">{message.length}/{MAX}{canal !== "whatsapp" && message ? ` · ${nbSeg} SMS/pers.` : ""}</span>
          </div>
        </div>

        <div className="rounded-xl bg-[#efeae2] p-3">
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">Aperçu{exemple?.nom ? ` pour ${exemple.nom}` : ""}</p>
          <div className="ml-auto max-w-[85%] whitespace-pre-wrap break-words rounded-lg rounded-tr-none bg-[#d9fdd3] px-3 py-2 text-[13px] text-slate-800 shadow-sm">
            {apercu || <span className="text-slate-400">Votre message apparaîtra ici.</span>}
          </div>
        </div>

        <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200">
          <p className="text-[13px] text-slate-700">
            <b className="text-[17px] text-slate-900">{destinataires.length}</b> destinataire{destinataires.length > 1 ? "s" : ""}
            {doublons > 0 && <span className="text-slate-500"> · {doublons} doublon(s) retiré(s)</span>}
          </p>
          {destinataires.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {Object.entries(parCategorie).map(([k, n]) => <span key={k} className="rounded-full bg-white px-2 py-0.5 text-[11.5px] text-slate-700 ring-1 ring-slate-200">{LIB[k]} · {n}</span>)}
            </div>
          )}
          {destinataires.length > MAX_DEST && <p className="mt-1.5 text-[12px] text-rose-700">Au plus {MAX_DEST} destinataires par envoi.</p>}
        </div>

        <Tooltip title={!peutEnvoyer ? "Réservé au super administrateur" : undefined}>
          <button disabled={!pret} onClick={() => setConfirmer(true)}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 py-2.5 text-[14px] font-bold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-40">
            <Send className="h-4 w-4" />Envoyer{destinataires.length ? ` à ${destinataires.length} destinataire${destinataires.length > 1 ? "s" : ""}` : ""}
          </button>
        </Tooltip>
      </section>

      <Modal open={confirmer} onCancel={() => setConfirmer(false)} onOk={lancer} confirmLoading={envoi} okText="Confirmer l'envoi" cancelText="Annuler" title="Confirmer l'envoi">
        <ul className="space-y-1.5 text-[13px] text-slate-700">
          <li><b>{destinataires.length}</b> destinataire(s) : {Object.entries(parCategorie).map(([k, n]) => `${LIB[k]} (${n})`).join(", ")}</li>
          <li>Canal : <b>{CANAUX.find((c) => c.v === canal)?.l}</b>{canal === "whatsapp" ? " (SMS si WhatsApp échoue)" : ""}</li>
          {canal !== "whatsapp" && <li>Environ {nbSeg * destinataires.length} SMS au total ({nbSeg} par personne)</li>}
          <li>Durée estimée : {duree(destinataires.length)}. Vous pouvez quitter la page, l&apos;envoi continue.</li>
        </ul>
        <p className="mt-3 flex items-start gap-1.5 rounded-lg bg-amber-50 px-3 py-2 text-[12px] text-amber-800"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />Un message envoyé ne peut pas être annulé.</p>
      </Modal>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/*  Historique des envois                                              */
/* ------------------------------------------------------------------ */
/* Dernière tentative utile par numéro (le SMS de secours remplace l'échec WhatsApp). */
const resultatsParNumero = (rows: Tentative[]) => {
  const m = new Map<string, Tentative & { secours: boolean }>();
  rows.forEach((r) => { const p = m.get(r.telephone); if (!p || p.statut_envoi !== "succes") m.set(r.telephone, { ...r, secours: Boolean(p) && r.canal === "sms" }); });
  return Array.from(m.values());
};

const Historique = ({ envois, chargement, token, nomsParTel }: { envois: Envoi[]; chargement: boolean; token: string; nomsParTel: Map<string, string> }) => {
  const [ouvert, setOuvert] = useState<Envoi | null>(null);
  const detail = useQuery(["diffusion-detail", ouvert?.reference], () => _detailDiffusion(ouvert!.reference, token), {
    enabled: Boolean(ouvert), refetchInterval: ouvert?.en_cours ? 3000 : false,
  });
  const lignes = useMemo(() => resultatsParNumero(detail.data ?? []), [detail.data]);
  if (chargement) return <div className="flex justify-center py-16"><Spin /></div>;

  const total = envois.reduce((a, e) => a + e.destinataires, 0);
  const ok = envois.reduce((a, e) => a + e.reussis, 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { Icone: Send, l: "Envois groupés", v: String(envois.length) },
          { Icone: Users, l: "Personnes contactées", v: String(total) },
          { Icone: CheckCircle2, l: "Messages reçus", v: total ? `${Math.round((ok / total) * 100)} %` : "—", aide: total ? `${ok} sur ${total}` : undefined },
          { Icone: MessageCircle, l: "WhatsApp / SMS", v: `${envois.reduce((a, e) => a + e.par_whatsapp, 0)} / ${envois.reduce((a, e) => a + e.par_sms, 0)}` },
        ].map(({ Icone, l, v, aide }) => (
          <div key={l} className="rounded-xl border border-slate-200/80 bg-white px-4 py-3">
            <p className="flex items-center gap-1.5 text-[12px] text-slate-500"><Icone className="h-3.5 w-3.5 text-emerald-700" />{l}</p>
            <p className="mt-0.5 text-[19px] font-extrabold text-slate-900">{v}</p>
            {aide && <p className="text-[11.5px] text-slate-500">{aide}</p>}
          </div>
        ))}
      </div>

      {!envois.length ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
          <History className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-2 text-[14px] font-semibold text-slate-700">Aucun envoi pour l&apos;instant</p>
          <p className="text-[12.5px] text-slate-500">Les messages groupés apparaîtront ici, avec le résultat pour chaque destinataire.</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {envois.map((e) => {
            const base = e.total ?? e.destinataires;
            const fait = e.en_cours ? e.traites ?? 0 : e.destinataires;
            const pct = base ? Math.round(((e.en_cours ? fait : e.reussis) / base) * 100) : 0;
            return (
              <button key={e.reference} onClick={() => setOuvert(e)} className="block w-full rounded-2xl border border-slate-200/80 bg-white p-4 text-left hover:border-emerald-300">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-[12.5px] text-slate-500"><Clock className="h-3.5 w-3.5" />{dateHeure(e.debut)}</span>
                  {e.en_cours
                    ? <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-2 py-0.5 text-[11.5px] font-semibold text-sky-700 ring-1 ring-sky-200"><Spin size="small" />En cours · {fait}/{base}</span>
                    : <span className={`rounded-full px-2 py-0.5 text-[11.5px] font-semibold ring-1 ${e.reussis === e.destinataires ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : "bg-amber-50 text-amber-800 ring-amber-200"}`}>{e.reussis}/{e.destinataires} reçus</span>}
                </div>
                <p className="mt-1.5 line-clamp-2 text-[13px] text-slate-800">{e.apercu || "Préparation de l'envoi…"}</p>
                <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${e.en_cours ? "bg-sky-500" : "bg-emerald-600"}`} style={{ width: `${pct}%` }} /></div>
                <p className="mt-1.5 text-[11.5px] text-slate-500">{e.par_whatsapp} par WhatsApp · {e.par_sms} par SMS{!e.en_cours && e.destinataires > e.reussis ? ` · ${e.destinataires - e.reussis} échec(s)` : ""}</p>
              </button>
            );
          })}
        </div>
      )}

      <Drawer open={!!ouvert} onClose={() => setOuvert(null)} width={620} title={ouvert ? `Envoi du ${dateHeure(ouvert.debut)}` : ""}>
        {detail.isLoading ? <div className="flex justify-center py-10"><Spin /></div> : (
          <div className="space-y-4 text-[13px]">
            {lignes[0] && <p className="whitespace-pre-wrap break-words rounded-lg bg-[#d9fdd3] px-3 py-2 text-slate-800">{lignes[0].contenu}</p>}
            <div className="flex flex-wrap gap-2 text-[12px]">
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700 ring-1 ring-emerald-200">{lignes.filter((l) => l.statut_envoi === "succes").length} reçus</span>
              <span className="rounded-full bg-rose-50 px-2 py-0.5 text-rose-700 ring-1 ring-rose-200">{lignes.filter((l) => l.statut_envoi === "echec").length} échec(s)</span>
            </div>
            <ul className="divide-y divide-slate-100 rounded-xl ring-1 ring-slate-200">
              {lignes.map((l) => (
                <li key={l.telephone} className="flex items-center gap-3 px-3 py-2">
                  {l.statut_envoi === "succes" ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" /> : <XCircle className="h-4 w-4 shrink-0 text-rose-600" />}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-slate-900">{nomsParTel.get(l.telephone) ?? l.telephone}</span>
                    <span className="text-[11.5px] text-slate-500">{l.telephone}</span>
                  </span>
                  <span className="whitespace-nowrap text-[12px] text-slate-600">{l.canal === "whatsapp" ? "WhatsApp" : "SMS"}{l.secours ? " (secours)" : ""}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Drawer>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/*  Messages reçus (formulaire « Nous contacter »)                    */
/* ------------------------------------------------------------------ */
const Recus = () => {
  const { token } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [filtre, setFiltre] = useState("nouveau");
  const [ouvert, setOuvert] = useState<number | null>(null);
  const { data, isLoading } = useQuery(["messages-contact"], () => _messagesContact(token!), { enabled: Boolean(token), refetchInterval: 60000 });
  const statut = useMutation((v: { id: number; statut: "nouveau" | "traite" }) => _statutMessage(v.id, v.statut, token!), {
    onSuccess: () => { qc.invalidateQueries("messages-contact"); },
    onError: (e: any) => { toast({ variant: "destructive", description: e?.message }); },
  });
  const supprimer = useMutation((id: number) => _supprimerMessage(id, token!), {
    onSuccess: () => { toast({ description: "Message supprimé." }); qc.invalidateQueries("messages-contact"); },
    onError: (e: any) => { toast({ variant: "destructive", description: e?.message }); },
  });
  if (isLoading) return <div className="flex justify-center py-16"><Spin /></div>;

  const tous = data?.rows ?? [];
  const rows = tous.filter((m) => filtre === "tous" || m.statut === filtre);
  const nb = (s: string) => tous.filter((m) => m.statut === s).length;

  return (
    <div className="space-y-4">
      {data && !data.notification_active && (
        <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-4 py-2.5 text-[12.5px] text-amber-800 ring-1 ring-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />Les messages arrivent bien ici, mais l&apos;équipe n&apos;est pas prévenue par e-mail : l&apos;envoi d&apos;e-mails (CONTACT_SMTP_USER / CONTACT_SMTP_PASS) n&apos;est pas configuré sur le serveur.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {[{ k: "nouveau", l: "À traiter" }, { k: "traite", l: "Traités" }, { k: "tous", l: "Tous" }].map(({ k, l }) => (
          <button key={k} onClick={() => setFiltre(k)} className={`rounded-full px-3 py-1 text-[12.5px] ring-1 ${filtre === k ? "bg-emerald-700 text-white ring-emerald-700" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"}`}>
            {l} <span className={filtre === k ? "text-emerald-100" : "text-slate-400"}>{k === "tous" ? tous.length : nb(k)}</span>
          </button>
        ))}
      </div>
      {!rows.length ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
          <Inbox className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-2 text-[14px] font-semibold text-slate-700">{filtre === "nouveau" ? "Aucun message à traiter" : "Aucun message"}</p>
          <p className="text-[12.5px] text-slate-500">Les messages envoyés depuis la page « Nous contacter » de kivugreen.cd arrivent ici.</p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {rows.map((m: MessageContact) => (
            <li key={m.id} className={`rounded-2xl border bg-white p-4 ${m.statut === "nouveau" ? "border-amber-200" : "border-slate-200/80"}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[14px] font-bold text-slate-900">{m.nom} <span className="ml-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">{m.sujet_libelle ?? m.sujet}</span></p>
                  <p className="flex flex-wrap gap-x-3 text-[12px] text-slate-500">
                    <span className="flex items-center gap-1"><Mail className="h-3.5 w-3.5" />{m.email}</span>
                    {m.telephone && <span className="flex items-center gap-1"><Phone className="h-3.5 w-3.5" />{m.telephone}</span>}
                    <span>{dateHeure(m.createdAt)}</span>
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <Tooltip title="Répondre par e-mail"><a href={`mailto:${m.email}?subject=${encodeURIComponent(`Re : votre message à HewAgri (${m.sujet_libelle ?? m.sujet})`)}`} className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"><Mail className="h-4 w-4" /></a></Tooltip>
                  {m.telephone && <Tooltip title="Répondre sur WhatsApp"><a href={lienWa(m.telephone)} target="_blank" rel="noreferrer" className="rounded-lg p-1.5 text-emerald-700 hover:bg-emerald-50"><MessageCircle className="h-4 w-4" /></a></Tooltip>}
                  {m.statut === "nouveau"
                    ? <button onClick={() => statut.mutate({ id: m.id, statut: "traite" })} className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1 text-[12px] font-semibold text-white hover:bg-emerald-800"><Check className="h-3.5 w-3.5" />Traité</button>
                    : <Tooltip title="Remettre à traiter"><button onClick={() => statut.mutate({ id: m.id, statut: "nouveau" })} className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"><RotateCcw className="h-4 w-4" /></button></Tooltip>}
                  <Popconfirm title="Supprimer ce message ?" onConfirm={() => supprimer.mutate(m.id)} okText="Supprimer" cancelText="Annuler" okButtonProps={{ danger: true }}>
                    <button className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700" aria-label="Supprimer"><Trash2 className="h-4 w-4" /></button>
                  </Popconfirm>
                </div>
              </div>
              <p className={`mt-2 whitespace-pre-wrap break-words text-[13px] text-slate-700 ${ouvert === m.id ? "" : "line-clamp-2"}`}>{m.message}</p>
              {m.message.length > 160 && <button onClick={() => setOuvert(ouvert === m.id ? null : m.id)} className="mt-1 text-[12px] font-semibold text-emerald-700">{ouvert === m.id ? "Réduire" : "Lire tout"}</button>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default MessageriePage;
