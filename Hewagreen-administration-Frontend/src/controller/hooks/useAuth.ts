"use client";
import { useQuery, useMutation, useQueryClient } from "react-query";
import Cookies from "js-cookie";
import { useEffect, useState } from "react";

// Helper sécurisé pour parser le JSON
const safeJsonParse = <T>(value: string | null | undefined): T | null => {
  if (!value || value === "undefined" || value === "null") return null;
  try {
    return JSON.parse(value) as T;
  } catch {
    return null;
  }
};

interface UserSession {
  data?: {
    user?: {
      id?: number;
      nom?: string;
      avatar?: string;
      __tbl_ecom_roles?: { id: number; role: string }[];
    };
  };
}

const useAuth = () => {
  const queryClient = useQueryClient();
  const [isClient, setIsClient] = useState(false);

  // Guard against SSR - only access localStorage/cookies on client side
  useEffect(() => {
    setIsClient(true);
  }, []);

  // Fetch user session either from localStorage or cookies
  const fetchSession = () => {
    if (!isClient) return null;
    return safeJsonParse(localStorage.getItem("user-session")) ||
           safeJsonParse(Cookies.get("user-session"));
  };

  // Only read localStorage on client side
  const token = isClient ? localStorage.getItem("authToken") : null;
  const User = isClient ? safeJsonParse<UserSession>(localStorage.getItem("user-session")) : null;

  // React Query to manage session state
  const idUser = User?.data?.user?.id;
  const nameUser = User?.data?.user?.nom;
  const avatarUser = User?.data?.user?.avatar;
  // Rôle 1 = super_admin (voir enum.interfacemodels.ts côté backend) -
  // utilisé pour cacher/désactiver côté UI les actions réservées (création
  // et validation de coopérative). Le backend reste la source de vérité :
  // ceci n'est qu'une commodité d'affichage, jamais un contrôle de sécurité.
  const roles = User?.data?.user?.__tbl_ecom_roles?.map((r) => r.id) ?? [];
  const isSuperAdmin = roles.includes(1);

  const {
    data: session,
    isFetching,
    isSuccess,
  } = useQuery(["user-session"], fetchSession, {
    staleTime: Infinity,
    cacheTime: Infinity,
    enabled: isClient && !Cookies.get("user-session"),
  });

  const { mutate: logoutUser } = useMutation(
    () => {
      return new Promise((resolve) => {
        setTimeout(() => {
          if (typeof window !== "undefined") {
            localStorage.removeItem("user-session");
            localStorage.removeItem("authToken");
            Cookies.remove("user-session");
          }
          resolve(undefined);
        }, 500);
      });
    },
    {
      onSuccess: () => {
        queryClient.invalidateQueries(["user-session"]);
      },
    }
  );

  const destroySession = () => {
    logoutUser();
  };

  const isLogin = !!session;

  return {
    session,
    isLogin,
    destroySession,
    isFetching,
    isSuccess,
    token,
    idUser,
    User,
    nameUser,
    avatarUser,
    roles,
    isSuperAdmin,
  };
};

export default useAuth;
