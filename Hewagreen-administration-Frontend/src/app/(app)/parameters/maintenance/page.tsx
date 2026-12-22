"use client";
import useAuth from "@/controller/hooks/useAuth";
import {
  _enregistrerMaintenance, _etatMaintenance, EtatMaintenance, QUERY_KEY_MAINTENANCE, ReglageMaintenance, SITE_PUBLIC,
} from "@/controller/tanstack/maintenance/maintenance.service";
import { useToast } from "@/components/ui/use-toast";
import { Alert, Button, DatePicker, Input, Popconfirm, Spin, Tag } from "antd";
import dayjs, { Dayjs } from "dayjs";
import {
  CheckCircle2, Clock3, ExternalLink, Globe, Info, Power, PowerOff, RefreshCw, ShieldCheck, Wrench,
} from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "react-query";

const MAX_TITRE = 120;
const MAX_MESSAGE = 1000;
const TITRE_DEFAUT = "Nous améliorons HewAgri";
const MESSAGE_DEFAUT = "Le site est en maintenance pour quelques instants. Merci de votre patience : nous revenons très vite.";

/** Retours prévus proposés en un clic (en minutes ; -1 = demain 8 h). */
const RACCOURCIS: { libelle: string; minutes: number }[] = [
  { libelle: "30 min", minutes: 30 },
  { libelle: "1 h", minutes: 60 },
  { libelle: "2 h", minutes: 120 },
  { libelle: "Demain 8 h", minutes: -1 },
];

const leDate = (iso: string | null) => (iso ? dayjs(iso).format("DD/MM/YYYY à HH:mm") : null);

type Formulaire = { titre: string; message: string; fin: Dayjs | null };
const versFormulaire = (e: EtatMaintenance): Formulaire => ({ titre: e.titre, message: e.message, fin: e.fin ? dayjs(e.fin) : null });

/**
 * Maintenance du site public (kivugreen.cd) : un interrupteur pour remplacer
 * tout le site par une page de maintenance, avec le titre, le message et le
 * retour prévu affichés aux visiteurs. L'administration, le POS et l'API
 * (paiements, WhatsApp, SMS) continuent de fonctionner.
 */
const MaintenancePage = () => {
  const { token, isSuperAdmin } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [form, setForm] = useState<Formulaire | null>(null);

  const { data, isLoading, isFetching, refetch, error } = useQuery([QUERY_KEY_MAINTENANCE], () => _etatMaintenance(token!), {
    enabled: Boolean(token),
    refetchInterval: 60000,
  });

  useEffect(() => {
    if (data && !form) setForm(versFormulaire(data));
  }, [data, form]);

  const enregistrer = useMutation((r: ReglageMaintenance) => _enregistrerMaintenance(r, token!), {
    onSuccess: (etat, r) => {
      const changement = data && data.active !== r.active;
      qc.setQueryData([QUERY_KEY_MAINTENANCE], etat);
      setForm(versFormulaire(etat));
      toast({
        description: changement
          ? r.active ? "Maintenance activée : les visiteurs voient maintenant la page de maintenance." : "Maintenance désactivée : le site est de nouveau en ligne."
          : "Textes de la page de maintenance enregistrés.",
      });
    },
    onError: (e: any) => { toast({ variant: "destructive", description: e?.message }); },
  });

  const modifie = useMemo(() => {
    if (!data || !form) return false;
    const finData = data.fin ? dayjs(data.fin).valueOf() : null;
    const finForm = form.fin ? form.fin.valueOf() : null;
    return form.titre.trim() !== data.titre || form.message.trim() !== data.message || finData !== finForm;
  }, [data, form]);

  if (!isSuperAdmin) return <Alert type="warning" showIcon message="Réservé au super administrateur." />;
  if (error && !data) return <Alert type="error" showIcon message={(error as any)?.message} action={<Button onClick={() => refetch()}>Réessayer</Button>} />;
  if (isLoading || !data || !form) return <div className="flex justify-center py-16"><Spin /></div>;

  const reglage = (active: boolean): ReglageMaintenance => ({
    active,
    titre: form.titre.trim(),
    message: form.message.trim(),
    fin: form.fin ? form.fin.toISOString() : null,
  });
  const finPassee = Boolean(form.fin && form.fin.isBefore(dayjs()));
  const choisirRaccourci = (minutes: number) =>
    setForm({ ...form, fin: minutes < 0 ? dayjs().add(1, "day").hour(8).minute(0).second(0) : dayjs().add(minutes, "minute").second(0) });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-base font-semibold">Maintenance du site</h3>
          <p className="text-xs text-gray-500">
            Remplacez le site public <a href={SITE_PUBLIC} target="_blank" rel="noreferrer" className="text-green-700 underline">kivugreen.cd</a> par une page de maintenance pendant une mise à jour ou un incident.
          </p>
        </div>
        <Button icon={<RefreshCw className="h-4 w-4" />} loading={isFetching} onClick={() => refetch()}>Actualiser</Button>
      </div>

      {/* Interrupteur */}
      <div className={`min-w-0 overflow-hidden rounded-2xl border ${data.active ? "border-amber-300 bg-gradient-to-r from-amber-50 to-orange-50" : "border-green-200 bg-gradient-to-r from-green-50 to-emerald-50"}`}>
        <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-4">
            <div className={`relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-white shadow ${data.active ? "bg-amber-500" : "bg-green-600"}`}>
              {data.active && <span className="absolute inset-0 animate-ping rounded-2xl bg-amber-400 opacity-30" />}
              {data.active ? <Wrench className="relative h-7 w-7" /> : <Globe className="h-7 w-7" />}
            </div>
            <div className="min-w-0 break-words">
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="text-lg font-bold">{data.active ? "Site en maintenance" : "Site en ligne"}</h4>
                <Tag color={data.active ? "orange" : "green"}>{data.active ? "Maintenance active" : "Accessible à tous"}</Tag>
              </div>
              <p className="text-sm text-gray-600">
                {data.active
                  ? <>Les visiteurs voient la page de maintenance{data.depuis ? <> depuis le <b>{leDate(data.depuis)}</b></> : null}.{data.fin ? <> Retour annoncé : <b>{leDate(data.fin)}</b>.</> : null}</>
                  : "Les visiteurs naviguent et commandent normalement."}
              </p>
            </div>
          </div>
          <Popconfirm
            title={data.active ? "Remettre le site en ligne ?" : "Mettre le site en maintenance ?"}
            description={data.active
              ? "Les visiteurs retrouvent le site dans les 30 secondes."
              : "Tous les visiteurs de kivugreen.cd verront la page de maintenance dans la minute. Les commandes en ligne seront impossibles."}
            okText={data.active ? "Remettre en ligne" : "Activer la maintenance"}
            okButtonProps={{ danger: !data.active }}
            cancelText="Annuler"
            onConfirm={() => enregistrer.mutate(reglage(!data.active))}
          >
            <Button
              size="large"
              type="primary"
              danger={!data.active}
              loading={enregistrer.isLoading}
              icon={data.active ? <Power className="h-5 w-5" /> : <PowerOff className="h-5 w-5" />}
              className={data.active ? "!bg-green-600 hover:!bg-green-700" : ""}
            >
              {data.active ? "Remettre le site en ligne" : "Activer la maintenance"}
            </Button>
          </Popconfirm>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Textes affichés */}
        <div className="min-w-0 space-y-4 rounded-2xl border bg-white p-5">
          <div>
            <h4 className="text-sm font-semibold">Ce que voient les visiteurs</h4>
            <p className="text-xs text-gray-500">Laissez vide pour reprendre le texte par défaut. Modifiable pendant la maintenance.</p>
          </div>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-gray-600">Titre</span>
            <Input value={form.titre} maxLength={MAX_TITRE} showCount onChange={(e) => setForm({ ...form, titre: e.target.value })} placeholder={TITRE_DEFAUT} />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-gray-600">Message</span>
            <Input.TextArea value={form.message} maxLength={MAX_MESSAGE} showCount autoSize={{ minRows: 3, maxRows: 7 }} onChange={(e) => setForm({ ...form, message: e.target.value })} placeholder={MESSAGE_DEFAUT} />
          </label>
          <div>
            <span className="mb-1 block text-xs font-medium text-gray-600">Retour prévu (facultatif)</span>
            <div className="flex flex-wrap items-center gap-2">
              <DatePicker
                showTime={{ format: "HH:mm" }}
                format="DD/MM/YYYY HH:mm"
                value={form.fin}
                onChange={(v) => setForm({ ...form, fin: v })}
                placeholder="Date et heure"
                className="w-full sm:w-56"
              />
              {RACCOURCIS.map((r) => (
                <Button key={r.libelle} size="small" onClick={() => choisirRaccourci(r.minutes)}>{r.libelle}</Button>
              ))}
            </div>
            {finPassee && <p className="mt-1 text-xs text-amber-700">Cette heure est déjà passée : les visiteurs verront « Encore quelques instants… ».</p>}
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-4">
            {modifie && <span className="mr-auto text-xs text-amber-700">Modifications non enregistrées</span>}
            <Button disabled={!modifie} onClick={() => setForm(versFormulaire(data))}>Annuler</Button>
            <Button type="primary" disabled={!modifie} loading={enregistrer.isLoading} onClick={() => enregistrer.mutate(reglage(data.active))}>
              Enregistrer les textes
            </Button>
          </div>
        </div>

        {/* Aperçu */}
        <div className="min-w-0 rounded-2xl border bg-white p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-semibold">Aperçu</h4>
            <Button size="small" icon={<ExternalLink className="h-3.5 w-3.5" />} href={`${SITE_PUBLIC}/?apercu=maintenance`} target="_blank">
              Voir sur le site
            </Button>
          </div>
          <div className="relative overflow-hidden rounded-xl border bg-gradient-to-br from-green-50 via-white to-amber-50 px-5 py-8 text-center">
            <div className="pointer-events-none absolute -left-6 -top-6 h-24 w-24 rounded-full bg-green-200/40 blur-xl" />
            <div className="pointer-events-none absolute -bottom-8 -right-8 h-28 w-28 rounded-full bg-amber-200/40 blur-xl" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo3.png" alt="HewAgri" className="relative mx-auto mb-4 h-10 w-auto object-contain" />
            <div className="relative mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-green-700 text-white">
              <Wrench className="h-6 w-6" />
            </div>
            <span className="relative mb-2 inline-block rounded-full bg-amber-100 px-3 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-800">Maintenance en cours</span>
            <p className="relative break-words text-lg font-extrabold">{form.titre.trim() || TITRE_DEFAUT}</p>
            <p className="relative mx-auto mt-1 max-w-sm whitespace-pre-line break-words text-xs text-gray-600">{form.message.trim() || MESSAGE_DEFAUT}</p>
            {form.fin && (
              <p className="relative mx-auto mt-3 inline-flex flex-wrap items-center justify-center gap-1.5 rounded-lg border bg-white px-3 py-1.5 text-xs">
                <Clock3 className="h-3.5 w-3.5 text-green-700" /> Retour prévu : <b>{form.fin.format("DD/MM/YYYY [à] HH:mm")}</b>
              </p>
            )}
            <p className="relative mt-4 text-[11px] text-gray-400">+ boutons WhatsApp, téléphone et e-mail · vérification automatique du retour</p>
          </div>
          <p className="mt-2 text-xs text-gray-500">« Voir sur le site » montre la vraie page avec les textes <b>enregistrés</b>, sans activer la maintenance.</p>
        </div>
      </div>

      {/* Ce qui continue de fonctionner */}
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { icone: <ShieldCheck className="h-5 w-5" />, titre: "Administration", texte: "Reste accessible : vous pouvez remettre le site en ligne à tout moment." },
          { icone: <CheckCircle2 className="h-5 w-5" />, titre: "POS et API", texte: "Les coopératives, les paiements Mobile Money, WhatsApp et SMS continuent." },
          { icone: <Info className="h-5 w-5" />, titre: "Visiteurs", texte: "La page vérifie toute seule le retour du site : inutile de la recharger." },
        ].map((c) => (
          <div key={c.titre} className="flex min-w-0 items-start gap-3 rounded-xl border bg-white p-4">
            <div className="rounded-lg bg-green-50 p-2 text-green-700">{c.icone}</div>
            <div className="min-w-0 break-words">
              <p className="text-sm font-semibold">{c.titre}</p>
              <p className="text-xs text-gray-500">{c.texte}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default MaintenancePage;
