"use client";
import Image from "next/image";
import { useState, useEffect } from "react";
import { EyeOutlined, EyeInvisibleOutlined } from "@ant-design/icons";
import { useLogin } from "@/controller/tanstack/auth/useAuthCredential";
import { useLoginBanque } from "@/controller/tanstack/auth/useAuthCredential";
import Loader from "@/components/global/loader/Loader";
import { LoginCredentials } from "@/types";

export default function Home() {
  const [showPassword, setShowPassword] = useState(false);
  const [credentials, setCredentials] = useState<LoginCredentials>({
    phone: "",
    password: "",
  });
  const [activeTab, setActiveTab] = useState<"admin" | "banque">("admin");

  const { mutateAsync: login, isLoading: isLoadingAdmin } = useLogin();
  const { mutateAsync: loginBanque, isLoading: isLoadingBanque } = useLoginBanque();

  const togglePasswordVisibility = () => {
    setShowPassword(!showPassword);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setCredentials((prevCredentials) => ({
      ...prevCredentials,
      [name]: value,
    }));
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    try {
      if (activeTab === "admin") {
        await login(credentials);
        console.log("Admin login réussi");
      } else {
        await loginBanque(credentials);
        console.log("Banque login réussi");
      }
    } catch (error) {
      console.error("Erreur lors de la tentative de login:", error);
    }
  };

  return (
    <section className="bg-gray-50 dark:bg-background">
      <div className="flex flex-col items-center justify-center px-6 py-8 mx-auto md:h-screen lg:py-0">
        <a
          href="/"
          className="flex flex-col gap-6 items-center mb-6 text-2xl font-semibold text-gray-900 dark:text-white"
        >
          <Image
            src="/HewAgrii.png"
            alt="logo"
            width={150}
            height={150}
            priority
            style={{ width: 'auto', height: 'auto' }}
          />
        </a>
        <div className="w-full bg-white rounded-lg shadow dark:border md:mt-0 sm:max-w-md xl:p-0 dark:bg-gray-800 dark:border-gray-700">
          <div className="p-6 space-y-4 md:space-y-6 sm:p-8">
            <h1 className="text-xl text-center font-bold leading-tight tracking-tight text-gray-900 md:text-2xl dark:text-white">
              Connexion
            </h1>

            {/* Tab selector */}
            <div className="flex gap-2 mb-4">
              <button
                type="button"
                onClick={() => setActiveTab("admin")}
                className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-colors ${
                  activeTab === "admin"
                    ? "bg-green-600 text-white"
                    : "bg-gray-100 text-gray-700 hover:bg-gray-200 dark:bg-gray-700 dark:text-gray-300 dark:hover:bg-gray-600"
                }`}
              >
                Admin
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("banque")}
                className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-colors ${
                  activeTab === "banque"
                    ? "bg-blue-600 text-white"
                    : "bg-gray-100 text-gray-700 hover:bg-gray-200 dark:bg-gray-700 dark:text-gray-300 dark:hover:bg-gray-600"
                }`}
              >
                Banque
              </button>
            </div>

            <form
              className="space-y-6 md:space-y-6"
              onSubmit={handleSubmit}
            >
              <div>
                <label
                  htmlFor="email"
                  className="block mb-2 text-sm font-medium text-gray-900 dark:text-white"
                >
                  Téléphone ou email
                </label>
                <input
                  type="text"
                  name="phone"
                  id="email"
                  className="bg-gray-50 border border-gray-300 text-gray-900 sm:text-sm rounded-lg focus:ring-primary-600 focus:border-primary-600 block w-full p-2.5 dark:bg-gray-700 dark:border-gray-600 dark:placeholder-gray-400 dark:text-white dark:focus:ring-blue-500 dark:focus:border-blue-500"
                  placeholder="Téléphone ou email"
                  value={credentials.phone}
                  onChange={handleChange}
                />
              </div>
              <div>
                <label
                  htmlFor="password"
                  className="block mb-2 text-sm font-medium text-gray-900 dark:text-white"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    name="password"
                    id="password"
                    placeholder="••••••••"
                    className="bg-gray-50 border border-gray-300 text-gray-900 sm:text-sm rounded-lg focus:ring-primary-600 focus:border-primary-600 block w-full p-2.5 dark:bg-gray-700 dark:border-gray-600 dark:placeholder-gray-400 dark:text-white dark:focus:ring-blue-500 dark:focus:border-blue-500"
                    value={credentials.password}
                    onChange={handleChange}
                  />
                  <button
                    type="button"
                    onClick={togglePasswordVisibility}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-sm leading-5"
                  >
                    {showPassword ? (
                      <EyeOutlined />
                    ) : (
                      <EyeInvisibleOutlined />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={activeTab === "admin" ? isLoadingAdmin : isLoadingBanque}
                className="w-full text-white bg-green-600 hover:bg-green-500 focus:ring-4 focus:outline-none focus:ring-primary-300 font-medium rounded-lg text-sm px-5 py-2.5 text-center dark:bg-primary-600 dark:hover:bg-primary-700 dark:focus:ring-primary-800 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {activeTab === "admin" ? (isLoadingAdmin ? <Loader /> : " Connexion Admin") : (isLoadingBanque ? <Loader /> : " Connexion Banque")}
              </button>
            </form>

          </div>
        </div>
      </div>
    </section>
  );
}