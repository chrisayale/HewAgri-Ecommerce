"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useQuery } from "react-query";
import { Wrench } from "lucide-react";
import dayjs from "dayjs";
import useAuth from "@/controller/hooks/useAuth";
import { _etatMaintenance, QUERY_KEY_MAINTENANCE } from "@/controller/tanstack/maintenance/maintenance.service";

/**
 * Bandeau orange sous l'en-tête de l'administration tant que le site public
 * est en maintenance, pour ne jamais l'oublier activée. Masqué sur la page
 * Maintenance elle-même (qui affiche déjà l'état).
 */
export default function BandeauMaintenance() {
  const { token, isSuperAdmin } = useAuth();
  const chemin = usePathname();
  const { data } = useQuery([QUERY_KEY_MAINTENANCE], () => _etatMaintenance(token!), {
    enabled: Boolean(token) && isSuperAdmin,
    refetchInterval: 60000,
    retry: false,
  });
  if (!isSuperAdmin || !data?.active || chemin?.startsWith("/parameters/maintenance")) return null;
  return (
    <div className="mx-2 mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm text-amber-900 sm:mx-5">
      <Wrench className="h-4 w-4 shrink-0 text-amber-600" />
      <span className="min-w-0 flex-1">
        <b>Le site public est en maintenance</b>
        {data.depuis ? ` depuis le ${dayjs(data.depuis).format("DD/MM à HH:mm")}` : ""} : les visiteurs ne peuvent pas commander.
      </span>
      <Link href="/parameters/maintenance" className="font-semibold text-amber-800 underline hover:text-amber-950">
        Gérer la maintenance
      </Link>
    </div>
  );
}
