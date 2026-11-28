"use client";
import { useQuery, useMutation, useQueryClient } from "react-query";
import Cookies from "js-cookie";

// Helper sécurisé pour parser le JSON
const safeJsonParse = <T>(value: string | null | undefined): T | null => {
  if (!value || value === "undefined" || value === "null") return null;
  try {
    return JSON.parse(value) as T;
  } catch {
    return null;
  }
};

const useAuth = () => {
  const queryClient = useQueryClient();

  // Fetch user session either from localStorage or cookies
  const fetchSession = () => {
    return safeJsonParse(localStorage.getItem("user-session")) ||
           safeJsonParse(Cookies.get("user-session"));
  };

  interface UserSession {
  data?: {
    user?: {
      id?: number;
      nom?: string;
      avatar?: string;
    };
  };
}

  const token = localStorage.getItem("authToken");
  const User = safeJsonParse<UserSession>(localStorage.getItem("user-session"));

  // React Query to manage session state
  const idUser = User?.data?.user?.id;
  const nameUser = User?.data?.user?.nom;
  const avatarUser = User?.data?.user?.avatar;

  const {
    data: session,
    isFetching,
    isSuccess,
  } = useQuery(["user-session"], fetchSession, {
    staleTime: Infinity,
    cacheTime: Infinity,
    enabled: !Cookies.get("user-session"),
  });

  const { mutate: logoutUser } = useMutation(
    () => {
      return new Promise((resolve) => {
        setTimeout(() => {
          localStorage.removeItem("user-session");
          localStorage.removeItem("authToken");
          Cookies.remove("user-session");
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
  };
};

export default useAuth;
