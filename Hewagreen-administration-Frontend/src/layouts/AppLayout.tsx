import React, { useEffect, useMemo, useState } from "react";
import { MenuFoldOutlined, MenuUnfoldOutlined, UserOutlined } from "@ant-design/icons";
import { Avatar, Button, ConfigProvider, Drawer, Dropdown, Grid, Layout, Menu, Popconfirm, PopconfirmProps, theme } from "antd";
import AntdLayout from "./AntdLayout";
import Link from "next/link";
import useAuth from "@/controller/hooks/useAuth";
import { baseURL } from "@/controller/api/config/baseUrl";
import { BiLogOut } from "react-icons/bi";
import { usePathname } from "next/navigation";
import Image from "next/image";
import logo from "../components/images/HewAgrii.png";
import { construireMenuAdmin, menuBank, findOpenKeyForPath, cleSelectionnee } from "./MenuItems";
import { usePilotage } from "@/controller/tanstack/pilotage/pilotage.service";
import BandeauMaintenance from "@/components/maintenance/BandeauMaintenance";

const { Header, Sider, Content } = Layout;

export interface IRoleObject {
  id: number
  role: string
  __tbl_ecom_hasroles: TblEcomHasroles
}

export interface TblEcomHasroles {
  id: number
  TblEcomUserId: number
  TblEcomRoleId: number
  createdAt: string
  updatedAt: string
}

/** Thème du menu latéral : vert HewAgri, éléments arrondis, titres de section discrets. */
const THEME_MENU = {
  token: { colorPrimary: "#15803d", fontSize: 13.5 },
  components: {
    Menu: {
      itemBg: "transparent",
      subMenuItemBg: "transparent",
      itemColor: "#334155",
      itemHoverBg: "#f0fdf4",
      itemHoverColor: "#166534",
      itemSelectedBg: "#dcfce7",
      itemSelectedColor: "#166534",
      itemActiveBg: "#dcfce7",
      itemBorderRadius: 10,
      itemHeight: 38,
      itemMarginInline: 10,
      itemMarginBlock: 2,
      groupTitleColor: "#94a3b8",
      groupTitleFontSize: 11,
      iconSize: 16,
      collapsedIconSize: 18,
      activeBarBorderWidth: 0,
    },
  },
};

const AppLayout = ({ children }: { children: React.ReactNode | React.ReactNode[] }) => {
  const [estBanque, setEstBanque] = useState<boolean | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [tiroir, setTiroir] = useState(false);
  const ecran = Grid.useBreakpoint();
  const mobile = ecran.lg === false;
  const { token: { colorBgContainer, borderRadiusLG } } = theme.useToken();
  const chemin = usePathname();
  const [openKeys, setOpenKeys] = useState<string[]>([]);

  useEffect(() => { setEstBanque(localStorage.getItem("xxx") === "yes"); }, []);

  // Compteurs « à traiter » (même requête que le tableau de bord, mise en cache).
  const { data: pilotage } = usePilotage(estBanque === false);
  const badges = useMemo(
    () => Object.fromEntries((pilotage?.a_traiter || []).map((t) => [t.code, t.nombre])),
    [pilotage]
  );
  const menuItems: any[] = useMemo(() => (estBanque ? menuBank : estBanque === false ? construireMenuAdmin(badges) : []), [estBanque, badges]);
  const selectedKey = useMemo(() => cleSelectionnee(chemin, menuItems), [chemin, menuItems]);

  // Le sous-menu de la page active s'ouvre, y compris en arrivant directement sur l'URL.
  useEffect(() => {
    const k = estBanque === false ? findOpenKeyForPath(chemin, menuItems) : null;
    if (k) setOpenKeys((prev) => (prev.includes(k) ? prev : [...prev, k]));
    setTiroir(false);
  }, [chemin, estBanque, menuItems]);

  const { nameUser, avatarUser, destroySession } = useAuth();
  const logout = () => {
    localStorage.removeItem("authToken");
    localStorage.removeItem("user-session");
    destroySession();
    window.location.href = "/";
  };
  const confirm: PopconfirmProps["onConfirm"] = () => logout();

  const userMenuItems = [
    { key: "profile", label: <Link href="/profil" className="flex items-center gap-2"><UserOutlined /> Profil</Link> },
    {
      key: "logout",
      label: (
        <Popconfirm title="Déconnexion" description="Voulez-vous vraiment vous déconnecter" onConfirm={confirm} okText="Déconnexion" cancelText="Non">
          <p className="flex items-center text-base gap-2"><BiLogOut size={20} /> Déconnexion</p>
        </Popconfirm>
      ),
    },
  ];

  const aTraiter = (pilotage?.a_traiter || []).reduce((s, t) => s + t.nombre, 0);
  const replie = collapsed && !mobile;

  const navigation = (
    <ConfigProvider theme={THEME_MENU}>
      <div className="flex h-full flex-col">
        <Link href="/dashboard" className={`flex items-center gap-2 border-b border-slate-100 ${replie ? "justify-center px-2 py-4" : "px-5 py-4"}`}>
          <Image src={logo} alt="HewAgri" priority width={replie ? 44 : 132} style={{ height: "auto" }} />
        </Link>
        <nav className="flex-1 overflow-y-auto py-3" aria-label="Menu principal">
          <Menu
            mode="inline"
            inlineCollapsed={replie}
            selectedKeys={[selectedKey]}
            openKeys={replie ? undefined : openKeys}
            onOpenChange={setOpenKeys}
            items={menuItems}
            inlineIndent={18}
            style={{ borderInlineEnd: 0 }}
          />
        </nav>
        {!replie && estBanque === false && (
          <div className="m-3 rounded-xl bg-gradient-to-br from-emerald-50 to-white p-3 ring-1 ring-emerald-100">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">À traiter</p>
            <p className="mt-0.5 text-[13px] text-slate-600">
              {pilotage ? (aTraiter ? <><b className="text-slate-900">{aTraiter}</b> élément{aTraiter > 1 ? "s" : ""} attendent une action</> : "Rien en attente, tout est à jour.") : "Chargement…"}
            </p>
          </div>
        )}
      </div>
    </ConfigProvider>
  );

  return (
    <AntdLayout>
      <Layout className="min-h-screen bg-slate-50">
        {!mobile && (
          <Sider
            trigger={null} collapsible collapsed={collapsed} width={272} collapsedWidth={76}
            className="!sticky top-0 h-screen border-r border-slate-200/80"
            style={{ backgroundColor: "white" }}
          >
            {navigation}
          </Sider>
        )}
        {mobile && (
          <Drawer placement="left" open={tiroir} onClose={() => setTiroir(false)} width={288} closable={false} styles={{ body: { padding: 0 } }}>
            {navigation}
          </Drawer>
        )}
        <Layout className="bg-slate-50">
          <Header style={{ background: colorBgContainer }} className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200/80 !px-2 !h-16">
            <Button
              type="text"
              aria-label={mobile ? "Ouvrir le menu" : collapsed ? "Déplier le menu" : "Replier le menu"}
              icon={mobile ? <MenuUnfoldOutlined /> : collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
              onClick={() => (mobile ? setTiroir(true) : setCollapsed(!collapsed))}
              style={{ fontSize: 16, width: 48, height: 48 }}
            />
            <div className="pr-4 flex gap-2 items-center">
              <Dropdown menu={{ items: userMenuItems }} trigger={["click"]}>
                <button type="button" className="flex items-center gap-2 rounded-full py-1 pl-1 pr-3 hover:bg-slate-100">
                  <Avatar style={{ backgroundColor: "#87d068" }} src={avatarUser ? `${baseURL}/${avatarUser}` : undefined} icon={<UserOutlined />} />
                  <span className="hidden text-[13px] font-medium text-slate-700 sm:inline">{nameUser}</span>
                </button>
              </Dropdown>
            </div>
          </Header>
          <BandeauMaintenance />
          <Content style={{ margin: mobile ? "12px 8px" : "20px 20px", padding: mobile ? 12 : 24, minHeight: 280, background: colorBgContainer, borderRadius: borderRadiusLG }}>
            {children}
          </Content>
        </Layout>
      </Layout>
    </AntdLayout>
  );
};

export default AppLayout;
