import { useAppDispatch, useAppSelector } from "@/lib/hook";
import { logout } from "@/lib/redux/slices/authSlice";
import { Menu, MenuButton, MenuItem, MenuItems } from "@headlessui/react";
import { ArrowLeftStartOnRectangleIcon } from "@heroicons/react/24/solid";
import Link from "next/link";
import React from "react";
import { CustomImage } from "../shared";
import { resolveAvatarUrl } from "@/utils";
import { useToast } from "@/context";

const ProfileButton = () => {
  const notify = useToast();
  const dispatch = useAppDispatch();
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const user = useAppSelector(
    (state) =>
      state.auth.user as unknown as {
        avatar: string;
        nom: string;
        postnom: string;
        email: string;
        phone: string;
        bank?: { id: number; bank: string; statut: string };
        transporteur?: { id: number; nom: string; statut: string };
        __tbl_ecom_roles?: { id: number }[];
      }
  );

  const handleSignOut = () => {
    dispatch(logout());
    notify("Vous êtes déconnecté", "success");
  };

  if (!isAuthenticated) {
    return null;
  }

  return (
    <Menu as="div" className="relative">
      <div>
        <MenuButton className="relative flex items-center justify-center text-sm space-x-3">
          <span className="sr-only">Open user menu</span>
          <span className="notranslate text-yellow-200 hover:text-white font-semibold notranslate">
            {user?.nom?.trim()} {user?.postnom?.trim()}
          </span>
          <div className="w-[30px] h-[30px] border p-1 rounded-full overflow-hidden">
            <CustomImage
              src={resolveAvatarUrl(user.avatar)}
              alt={`${user.nom} profile`}
              className="w-full h-full object-center object-fit"
              width={1000}
              height={1000}
            />
          </div>
        </MenuButton>
      </div>
      <MenuItems
        transition
        className="absolute right-0 z-10 mt-2 w-48 origin-top-right rounded-md py-2 bg-white shadow-lg ring-1 ring-black ring-opacity-5 transition focus:outline-none data-[closed]:scale-95 data-[closed]:transform data-[closed]:opacity-0 data-[enter]:duration-100 data-[leave]:duration-75 data-[enter]:ease-out data-[leave]:ease-in"
      >
        <MenuItem>
          <div className="pb-3 px-3 border-b flex flex-col items-center justify-between space-y-2">
            <p className="block notranslate font-semibold text-sm text-gray-700 w-full text-center">
              {user?.nom?.trim()} {user?.postnom?.trim()}
            </p>
            {user.phone && (
              <p className="block notranslate text-sm text-primary-green font-semibold w-full text-center">
                {user?.phone}
              </p>
            )}
          </div>
        </MenuItem>

        <MenuItem>
          <Link
            href={"/espace-agriculteur"}
            className="block px-4 py-2 text-sm text-gray-700 data-[focus]:bg-gray-100"
          >
            Espace agriculteur
          </Link>
        </MenuItem>
        <MenuItem>
          <Link
            href={"/orders"}
            className="block px-4 py-2 text-sm text-gray-700 data-[focus]:bg-gray-100"
          >
            Vos Commandes
          </Link>
        </MenuItem>
        {user?.bank && user.bank.statut === "active" && (
          <MenuItem>
            <Link
              href={"/espace-banque"}
              className="block px-4 py-2 text-sm text-gray-700 data-[focus]:bg-gray-100"
            >
              Espace Banque
            </Link>
          </MenuItem>
        )}
        <MenuItem>
          <Link
            href={"/demandes-achat#mes"}
            className="block px-4 py-2 text-sm text-gray-700 data-[focus]:bg-gray-100"
          >
            Mes demandes d&apos;achat
          </Link>
        </MenuItem>
        {user?.__tbl_ecom_roles?.some((r: any) => Number(r?.id) === 10) && (
          <MenuItem>
            <Link
              href={"/espace-annonceur"}
              className="block px-4 py-2 text-sm text-gray-700 data-[focus]:bg-gray-100"
            >
              Espace Annonceur
            </Link>
          </MenuItem>
        )}
        {user?.__tbl_ecom_roles?.some((r: any) => Number(r?.id) === 11) && (
          <MenuItem>
            <Link
              href={"/espace-semencier"}
              className="block px-4 py-2 text-sm text-gray-700 data-[focus]:bg-gray-100"
            >
              Espace Semencier
            </Link>
          </MenuItem>
        )}
        {user?.transporteur && user.transporteur.statut === "active" && (
          <MenuItem>
            <Link
              href={"/espace-transporteur"}
              className="block px-4 py-2 text-sm text-gray-700 data-[focus]:bg-gray-100"
            >
              Espace Transporteur
            </Link>
          </MenuItem>
        )}
        <MenuItem>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full px-4 py-2 text-sm text-red-500 font-semibold data-[focus]:bg-gray-100 flex flex-row items-center justify-between space-x-2"
          >
            <span>Se déconnecter</span>
            <ArrowLeftStartOnRectangleIcon className="w-5 h-5 rotate-180" />
          </button>
        </MenuItem>
      </MenuItems>
    </Menu>
  );
};

export default ProfileButton;
