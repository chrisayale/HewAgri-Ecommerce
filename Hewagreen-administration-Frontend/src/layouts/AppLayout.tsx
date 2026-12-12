import React, { useEffect, useState, ReactElement } from "react";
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
} from "@ant-design/icons";
import { Avatar, Button, Dropdown, Layout, Menu, Popconfirm, PopconfirmProps, theme } from "antd";
import AntdLayout from "./AntdLayout";
import Link from "next/link";
import useAuth from "@/controller/hooks/useAuth";
import { baseURL } from "@/controller/api/config/baseUrl";
import { BiLogOut } from "react-icons/bi";
import { FaAmazonPay } from "react-icons/fa6";
import { usePathname } from "next/navigation";
import Image from "next/image";
import logo from "../components/images/HewAgrii.png"
import { LiaHandsSolid } from "react-icons/lia";
import { menuAdmin, menuBank, findOpenKeyForPath } from "./MenuItems";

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



const AppLayout = ({
  children,
}: {
  children: React.ReactNode | React.ReactNode[];
}) => {
  const [menuItems, setMenu] = useState<any>(null);
  const [collapsed, setCollapsed] = useState(false);
  const {
    token: { colorBgContainer, borderRadiusLG },
  } = theme.useToken();
  const router = usePathname();

  // Déterminez la clé basée sur le chemin de la route actuelle
  const [selectedKey, setSelectedKey] = useState("");
  // Garde le groupe (Acteurs, Finance, Paramètres...) de la page active
  // ouvert, y compris en arrivant directement sur l'URL (pas seulement
  // via un clic dans le menu) - sinon l'item sélectionné reste caché dans
  // un sous-menu replié.
  const [openKeys, setOpenKeys] = useState<string[]>([]);

  useEffect(() => {
    setSelectedKey(router);
    const openKey = findOpenKeyForPath(router);
    if (openKey) setOpenKeys((prev) => (prev.includes(openKey) ? prev : [...prev, openKey]));
  }, [router]);

  useEffect(() => {
    redirectUser();
  }, [menuItems]);
  // Le reste de votre composant...


  const handleMenuClick = (e: any) => {
    setSelectedKey(e.key);
  };

  const redirectUser = () => {
    const xxxRole = localStorage.getItem("xxx");
    if (xxxRole && xxxRole === 'yes') {
      setMenu(menuBank);
    } else {
      setMenu(menuAdmin);
    }
  }

  const { nameUser, avatarUser, destroySession } = useAuth();
  const logout = () => {
    localStorage.removeItem("authToken");
    localStorage.removeItem("user-session");
    destroySession();
    window.location.href = "/";
  };

  const confirm: PopconfirmProps["onConfirm"] = (e) => {
    logout();
  };

  const userMenuItems = [
    {
      key: 'profile',
      label: (
        <Link href="/profil" className="flex items-center gap-2">
          <UserOutlined /> Profil
        </Link>
      ),
    },
    {
      key: 'logout',
      label: (
        <Popconfirm
          title="Déconnexion"
          description="Voulez-vous vraiment vous déconnecter"
          onConfirm={confirm}
          okText="Déconnexion"
          cancelText="Non"
        >
          <p className="flex items-center text-base gap-2">
            <BiLogOut size={20} /> Déconnexion
          </p>
        </Popconfirm>
      ),
    },
  ];

  return (
    <AntdLayout>
      <Layout>
        <Sider
          trigger={null}
          collapsible
          collapsed={collapsed}
          // className=" h-[98vh] relative"
          className=" h-[98vh] overflow-auto"
          style={{ backgroundColor: "white" }}
        >
          <div className="demo-logo-vertical" />
          <div className=" pt-2 pb-2 px-3">
            <Image
              src={logo}
              width={150}
              height={140}
              alt="HewAgrii Logo"
              priority
              style={{ width: 'auto', height: 'auto' }}
            />
            {/* <p className=" text-xl font-bold text-green-700">
              {collapsed ? "" : "HewAgri"}
            </p> */}
          </div>
          <Menu
            // theme="dark"
            mode="inline"
            defaultSelectedKeys={["1"]}
            selectedKeys={[selectedKey]}
            openKeys={openKeys}
            onOpenChange={setOpenKeys}
            onClick={handleMenuClick}
            items={menuItems}
          />
          {/* <>
            <Popconfirm
              placement="bottom"
              title="Suppression utilisateur"
              description="Voulez-vous vraiment vous deconnectez"
              okText="Deconnexion"
              cancelText="NON"
              onConfirm={logout}
            >
              <div className=" absolute bottom-4 pl-6">
                <p className=" flex items-center text-base gap-2">
                  <BiLogOut size={20} /> Déconnexion
                </p>
              </div>
            </Popconfirm>
          </> */}
        </Sider>
        <Layout>
          <Header
            style={{ background: colorBgContainer }}
            className=" flex justify-between items-center px-0"
          >
            <Button
              type="text"
              icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
              onClick={() => setCollapsed(!collapsed)}
              style={{
                fontSize: "16px",
                width: 64,
                height: 64,
              }}
            />
            <div className=" pr-6 flex gap-2 items-center">


              <Dropdown menu={{ items: userMenuItems }} trigger={["click"]}>
                <div className=" flex flex-col gap-0 items-center cursor-pointer">
                  <Avatar
                    style={{ backgroundColor: "#87d068", marginBottom: -0 }}
                    // icon={<UserOutlined />}
                    src={`${baseURL}/${avatarUser}`}
                  />
                  <p className=" text-xs">{nameUser}</p>
                </div>
              </Dropdown>
            </div>
          </Header>
          <Content
            style={{
              margin: "24px 16px",
              padding: 24,
              minHeight: 280,
              background: colorBgContainer,
              borderRadius: borderRadiusLG,
            }}
          >
            {children}
          </Content>
        </Layout>
      </Layout>
    </AntdLayout>
  );
};

export default AppLayout;
