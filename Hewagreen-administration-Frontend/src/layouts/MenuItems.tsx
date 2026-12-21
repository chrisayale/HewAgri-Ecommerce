
import {
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  UserOutlined,
  HomeOutlined,
  UsergroupAddOutlined,
  ShopOutlined,
  ShoppingCartOutlined,
  ScheduleOutlined,
  CreditCardOutlined,
  DoubleLeftOutlined,
  SettingOutlined,
  EnvironmentOutlined,
} from "@ant-design/icons";
import { MdAddShoppingCart } from "react-icons/md";
import Link from "next/link";
import { LiaHandsSolid } from "react-icons/lia";
import { FaAmazonPay } from "react-icons/fa6";
import { BsBank2 } from "react-icons/bs";
import { FaListOl } from "react-icons/fa";

// Regroupé par domaine métier (acteurs / catalogue & stocks / activité
// commerciale / finance / paramètres) au lieu d'une liste plate de 11
// entrées - voir `GROUP_KEYS` ci-dessous pour l'ouverture automatique du
// groupe correspondant à la page active (gérée dans AppLayout).
export const menuAdmin = [
  {
    key: "/dashboard",
    icon: <HomeOutlined />,
    label: <Link href="/dashboard">Dashboard</Link>,
  },
  {
    key: "grp-acteurs",
    icon: <UserOutlined />,
    label: "Acteurs",
    children: [
      {
        key: "/identification",
        label: <Link href="/identification">Identification</Link>,
      },
      {
        key: "/cooperative",
        icon: <LiaHandsSolid />,
        label: <Link href="/cooperative">Cooperative</Link>,
      },
      {
        key: "/agriculteurs",
        icon: <UsergroupAddOutlined />,
        label: <Link href="/agriculteurs">Agriculteurs</Link>,
      },
    ],
  },
  {
    key: "grp-catalogue",
    icon: <ShopOutlined />,
    label: "Catalogue & stocks",
    children: [
      {
        key: "/produit",
        icon: <ShoppingCartOutlined />,
        label: <Link href="/produit">Produit</Link>,
      },
      {
        key: "/cartes",
        icon: <UsergroupAddOutlined />,
        label: <Link href="/cartes">Cartes</Link>,
      },
      {
        key: "/stock",
        icon: <ShopOutlined />,
        label: <Link href="/stock">Stocks</Link>,
      },
    ],
  },
  {
    key: "grp-activite",
    icon: <ScheduleOutlined />,
    label: "Activité commerciale",
    children: [
      {
        key: "/commande",
        icon: <ScheduleOutlined />,
        label: <Link href="/commande">Commandes</Link>,
      },
      {
        key: "/payment",
        icon: <FaAmazonPay />,
        label: <Link href="/payment">Paiements</Link>,
      },
    ],
  },
  {
    key: "grp-finance",
    icon: <CreditCardOutlined />,
    label: "Finance",
    children: [
      {
        key: "/credit",
        icon: <CreditCardOutlined />,
        label: <Link href="/credit">Crédit</Link>,
      },
      {
        key: "/banques",
        icon: <DoubleLeftOutlined />,
        label: <Link href="/banques">Banques</Link>,
      },
      {
        key: "/partenaires",
        icon: <DoubleLeftOutlined />,
        label: <Link href="/partenaires">Autres partenaires</Link>,
      },
      {
        key: "/transporteurs",
        icon: <DoubleLeftOutlined />,
        label: <Link href="/transporteurs">Transporteurs</Link>,
      },
      {
        key: "/preparationscommande",
        icon: <DoubleLeftOutlined />,
        label: <Link href="/preparationscommande">Validation préparation</Link>,
      },
    ],
  },
  {
    key: "Paramètres",
    icon: <SettingOutlined />,
    label: "Paramètres",
    children: [
      {
        key: "/parameters/category",
        label: <Link href="/parameters/category">Catégorie</Link>,
      },
      {
        key: "/parameters/configuration",
        label: (
          <Link href="/parameters/configuration">
            Configuration
          </Link>
        ),
      },
      {
        key: "/parameters/carousel",
        label: (
          <Link href="/parameters/carousel">
            Carousels
          </Link>
        ),
      },
      {
        key: "/parameters/blog",
        label: <Link href="/parameters/blog">Blog</Link>,
      },
      {
        key: "/parameters/messages",
        label: <Link href="/parameters/messages">Messages de contact</Link>,
      },
      {
        key: "/parameters/newsletter",
        label: <Link href="/parameters/newsletter">Abonnés newsletter</Link>,
      },
      {
        key: "/parameters/messagerie",
        label: <Link href="/parameters/messagerie">OTP et notifications</Link>,
      },
      {
        key: "/parameters/localities",
        icon: <EnvironmentOutlined />,
        label: <Link href="/parameters/localities">Localités & GPS</Link>,
      },
    ],
  },
]

// Mappe chaque groupe repliable à ses préfixes de route, pour ouvrir
// automatiquement le bon groupe quand on arrive directement sur une page
// (lien externe, rechargement) et pas seulement via un clic dans le menu.
export const GROUP_KEYS: { key: string; prefixes: string[] }[] = [
  { key: "grp-acteurs", prefixes: ["/identification", "/cooperative", "/agriculteurs"] },
  { key: "grp-catalogue", prefixes: ["/produit", "/cartes", "/stock"] },
  { key: "grp-activite", prefixes: ["/commande", "/payment"] },
  { key: "grp-finance", prefixes: ["/credit", "/banques"] },
  { key: "Paramètres", prefixes: ["/parameters"] },
]

export const findOpenKeyForPath = (pathname: string): string | null => {
  const group = GROUP_KEYS.find(({ prefixes }) =>
    prefixes.some((prefix) => pathname.startsWith(prefix))
  );
  return group?.key ?? null;
}

export const menuBank = [
  {
    key: "/infosbank",
    icon: <BsBank2 />,
    label: <Link href="/infosbank">Infos Bank</Link>,
  },
  {
    key: "/creditbank",
    icon: <CreditCardOutlined />,
    label: <Link href="/creditbank">Crédit</Link>,
  },
  {
    key: "/historiqueapprovisionnement",
    icon: <FaListOl />,
    label: <Link href="/historiqueapprovisionnement">Historique Appro.</Link>,
  },

  {
    key: "/historiqueventes",
    icon: <MdAddShoppingCart />,
    label: <Link href="/historiqueventes">Historique Vente</Link>,
  },

]
