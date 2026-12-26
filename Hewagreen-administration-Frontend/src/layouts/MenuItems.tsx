import Link from "next/link";
import {
  LayoutDashboard, Users, ShoppingBag, Truck, Package, Landmark, Megaphone, Settings2,
  Building2, Sprout, Contact, UserCog, ListOrdered, Clock3, Navigation, PackageCheck, XCircle,
  Search, Wallet, ClipboardCheck, MapPinned, Map as MapIcon, Boxes, Tags, Warehouse, Coins, HandCoins, Handshake,
  Mail, Newspaper, Images, MessageSquareText, BellRing, Ruler, ShieldCheck, Globe2, Construction, LandPlot, FileCheck2, ScanSearch, AppWindow, CloudSun,
} from "lucide-react";
import { CreditCardOutlined } from "@ant-design/icons";
import { BsBank2 } from "react-icons/bs";
import { FaListOl } from "react-icons/fa";
import { MdAddShoppingCart } from "react-icons/md";

/**
 * Menu de l'administration, organisé par métier : pilotage, acteurs,
 * ventes, logistique, catalogue, finance, communication, paramètres.
 * Chaque entrée mène directement à la page (les sous-pages des onglets
 * existent aussi à leur propre adresse). Les pastilles comptent ce qui
 * attend une action (GET /statistiques/stat/pilotage, champ a_traiter).
 */

type Badges = Partial<Record<"cooperatives" | "livraisons" | "preparations" | "credits" | "transporteurs" | "messages" | "annonceurs" | "semenciers" | "hewagriai", number>>;

const I = (C: any) => <C size={16} strokeWidth={1.9} />;

const Pastille = ({ n }: { n?: number }) =>
  n ? (
    <span className="ml-auto inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-amber-500 px-1.5 text-[10.5px] font-bold leading-none text-white">
      {n > 99 ? "99+" : n}
    </span>
  ) : null;

const lien = (href: string, texte: string, n?: number) => (
  <Link href={href} className="flex items-center gap-2">
    <span className="truncate">{texte}</span>
    <Pastille n={n} />
  </Link>
);

const groupe = (texte: string, n?: number) => (
  <span className="flex items-center gap-2">
    <span className="truncate">{texte}</span>
    {n ? <span className="ml-auto h-2 w-2 shrink-0 rounded-full bg-amber-500" aria-label={`${n} à traiter`} /> : null}
  </span>
);

const item = (href: string, texte: string, icone: any, n?: number) => ({ key: href, icon: I(icone), label: lien(href, texte, n) });

export const construireMenuAdmin = (b: Badges = {}) => {
  const somme = (...k: (keyof Badges)[]) => k.reduce((s, x) => s + (b[x] || 0), 0);
  return [
    { type: "group", key: "sec-pilotage", label: "Pilotage", children: [
      item("/dashboard", "Tableau de bord", LayoutDashboard),
      item("/meteo", "Météo", CloudSun),
    ] },
    { type: "group", key: "sec-operations", label: "Opérations", children: [
      { key: "grp-acteurs", icon: I(Users), label: groupe("Acteurs", somme("cooperatives")), children: [
        item("/cooperative", "Coopératives", Building2, b.cooperatives),
        item("/agriculteurs", "Agriculteurs", Sprout),
        item("/parcelles", "Parcelles", LandPlot),
        item("/cartes", "Cartes de membres", Contact),
        item("/formalisation", "Formalisation", FileCheck2),
        item("/identification", "Utilisateurs", UserCog),
      ] },
      { key: "grp-ventes", icon: I(ShoppingBag), label: groupe("Ventes", somme("livraisons", "annonceurs", "semenciers")), children: [
        item("/commande/toutlecommande", "Toutes les commandes", ListOrdered),
        item("/commande/commandetraiter", "Payées, à livrer", PackageCheck, b.livraisons),
        item("/commande/commandeencours", "En livraison", Navigation),
        item("/commande/commandelivrer", "Livrées", ClipboardCheck),
        item("/commande/commandenonpayer", "Non payées", Clock3),
        item("/commande/commandeannuler", "Annulées", XCircle),
        item("/commande/reference", "Recherche par référence", Search),
        item("/payment", "Paiements", Wallet),
        item("/annonces", "Annonces", LandPlot, b.annonceurs),
        item("/semences", "Semences & phyto", Sprout, b.semenciers),
        item("/hewagri-ai", "HewAgri AI", ScanSearch, b.hewagriai),
      ] },
      { key: "grp-logistique", icon: I(Truck), label: groupe("Logistique", somme("preparations", "transporteurs")), children: [
        item("/preparationscommande", "Préparation des commandes", ClipboardCheck, b.preparations),
        item("/transporteurs", "Transporteurs", Truck, b.transporteurs),
        item("/parameters/configuration/centres", "Centres & trajets", MapPinned),
        item("/parameters/configuration/zoneslivraison", "Zones de livraison", MapIcon),
        item("/parameters/configuration/typelivraison", "Types de livraison", Navigation),
        item("/parameters/configuration/emballages", "Emballages", Boxes),
      ] },
      { key: "grp-catalogue", icon: I(Package), label: "Catalogue & stocks", children: [
        item("/produit", "Produits", Package),
        item("/stock/tout", "Tous les stocks", Warehouse),
        item("/stock/stockbycoop", "Stocks par coopérative", Building2),
        item("/parameters/category/categorieproduit", "Catégories de produits", Tags),
        item("/parameters/category/souscategorie", "Sous-catégories", Tags),
      ] },
      { key: "grp-finance", icon: I(Landmark), label: groupe("Finance", somme("credits")), children: [
        item("/credit", "Crédits", HandCoins, b.credits),
        item("/banques", "Banques", Landmark),
        item("/partenaires", "Autres partenaires", Handshake),
        item("/parameters/configuration/taux", "Taux de change", Coins),
      ] },
    ] },
    { type: "group", key: "sec-plateforme", label: "Plateforme", children: [
      { key: "grp-communication", icon: I(Megaphone), label: groupe("Communication", somme("messages")), children: [
        item("/parameters/messages", "Messagerie", Mail, b.messages),
        item("/partenaires-en-ligne", "Partenaires sur le site", AppWindow),
        item("/parameters/newsletter", "Abonnés newsletter", Newspaper),
        item("/parameters/blog", "Blog", MessageSquareText),
        item("/parameters/carousel", "Carrousels", Images),
        item("/parameters/messagerie", "OTP et notifications", BellRing),
      ] },
      { key: "grp-parametres", icon: I(Settings2), label: "Paramètres", children: [
        item("/parameters/maintenance", "Maintenance du site", Construction),
        item("/parameters/category/categoriecoop", "Catégories de coopératives", Tags),
        item("/parameters/configuration/unitemesure", "Unités de mesure", Ruler),
        item("/parameters/configuration/roles", "Rôles", ShieldCheck),
        item("/parameters/localities", "Localités & GPS", Globe2),
      ] },
    ] },
  ];
};

/** Clés des sous-menus et routes qu'ils contiennent (déduites du menu : jamais à maintenir à la main). */
const sousMenus = (items: any[]): { key: string; routes: string[] }[] =>
  items.flatMap((it) =>
    it.type === "group" ? sousMenus(it.children || []) : it.children ? [{ key: it.key, routes: it.children.map((c: any) => c.key) }] : []
  );

/** Page active -> clé de menu à sélectionner (la route la plus longue qui correspond). */
export const cleSelectionnee = (pathname: string, items: any[]): string => {
  const routes: string[] = [];
  const parcourir = (l: any[]): void => l.forEach((it) => (it.children ? parcourir(it.children) : routes.push(it.key)));
  parcourir(items);
  return routes.filter((r) => pathname === r || pathname.startsWith(`${r}/`)).sort((a, b) => b.length - a.length)[0] || pathname;
};

export const findOpenKeyForPath = (pathname: string, items: any[] = construireMenuAdmin()): string | null => {
  const cle = cleSelectionnee(pathname, items);
  return sousMenus(items).find((g) => g.routes.includes(cle))?.key ?? null;
};

export const menuBank = [
  { key: "/infosbank", icon: <BsBank2 />, label: <Link href="/infosbank">Infos Bank</Link> },
  { key: "/creditbank", icon: <CreditCardOutlined />, label: <Link href="/creditbank">Crédit</Link> },
  { key: "/historiqueapprovisionnement", icon: <FaListOl />, label: <Link href="/historiqueapprovisionnement">Historique Appro.</Link> },
  { key: "/historiqueventes", icon: <MdAddShoppingCart />, label: <Link href="/historiqueventes">Historique Vente</Link> },
];
