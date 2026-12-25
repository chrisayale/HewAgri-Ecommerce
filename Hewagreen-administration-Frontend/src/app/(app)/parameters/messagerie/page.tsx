"use client";
import useAuth from "@/controller/hooks/useAuth";
import {
  _connecterWhatsApp, _deconnecterWhatsApp, _enregistrerCanaux, _reglageMessagerie, _testerWhatsApp,
  Canal, StatutWhatsApp,
} from "@/controller/tanstack/messagerie/messagerie.service";
import { useToast } from "@/components/ui/use-toast";
import { Alert, Button, Input, Popconfirm, Radio, Spin, Tag } from "antd";
import { KeyRound, MessageCircle, Send, Smartphone, Unplug, BellRing, RefreshCw } from "lucide-react";
import AssistantWhatsApp from "./AssistantWhatsApp";
import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "react-query";

const QUERY_KEY = "reglage-messagerie";

const OPTIONS: { value: Canal; titre: string; detail: string }[] = [
  { value: "whatsapp", titre: "WhatsApp", detail: "Par défaut. Si WhatsApp échoue, le SMS prend le relais automatiquement." },
  { value: "sms", titre: "SMS", detail: "Uniquement par SMS." },
  { value: "les_deux", titre: "Les deux", detail: "Envoyé à la fois par WhatsApp et par SMS." },
];

const ETATS: Record<StatutWhatsApp["etat"], { libelle: string; couleur: string }> = {
  connecte: { libelle: "Connecté", couleur: "green" },
  en_attente_qr: { libelle: "En attente du scan", couleur: "gold" },
  connexion: { libelle: "Connexion…", couleur: "blue" },
  demarrage: { libelle: "Démarrage…", couleur: "blue" },
  deconnecte: { libelle: "Non connecté", couleur: "default" },
  indisponible: { libelle: "Service indisponible", couleur: "red" },
};

/**
 * OTP et notifications : choix du canal d'envoi (WhatsApp par défaut, SMS, ou
 * les deux) séparément pour les codes de vérification et pour les
 * notifications, et appairage du numéro WhatsApp de la plateforme par QR code.
 */
const MessageriePage = () => {
  const { token, isSuperAdmin } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [canaux, setCanaux] = useState<{ canal_otp: Canal; canal_notifications: Canal } | null>(null);
  const [telTest, setTelTest] = useState("");

  const { data, isLoading, refetch, isFetching } = useQuery([QUERY_KEY], () => _reglageMessagerie(token!), {
    enabled: Boolean(token),
    // Pendant l'appairage, on suit le scan du QR code toutes les 3 s.
    refetchInterval: (d) => (d && ["en_attente_qr", "connexion", "demarrage"].includes(d.whatsapp?.etat) ? 3000 : false),
  });
  const wa = data?.whatsapp;

  useEffect(() => {
    if (data && !canaux) setCanaux({ canal_otp: data.canal_otp, canal_notifications: data.canal_notifications });
  }, [data, canaux]);

  const erreurToast = (e: any) => { toast({ variant: "destructive", description: e?.message }); };
  const majStatut = (statut: StatutWhatsApp) => {
    qc.setQueryData([QUERY_KEY], (old: any) => (old ? { ...old, whatsapp: statut } : old));
    qc.invalidateQueries(QUERY_KEY);
  };

  const enregistrer = useMutation(() => _enregistrerCanaux(canaux!, token!), {
    onSuccess: () => { toast({ description: "Réglage enregistré." }); qc.invalidateQueries(QUERY_KEY); },
    onError: erreurToast,
  });
  const connecter = useMutation(() => _connecterWhatsApp(token!), { onSuccess: majStatut, onError: erreurToast });
  const deconnecter = useMutation(() => _deconnecterWhatsApp(token!), {
    onSuccess: (s) => { toast({ description: "Numéro WhatsApp déconnecté." }); majStatut(s); },
    onError: erreurToast,
  });
  const tester = useMutation(() => _testerWhatsApp(telTest, token!), {
    onSuccess: (m) => { toast({ description: m }); },
    onError: erreurToast,
  });

  if (!isSuperAdmin) {
    return <Alert type="warning" showIcon message="Réservé au super administrateur." />;
  }
  if (isLoading || !canaux) {
    return <div className="flex justify-center py-16"><Spin /></div>;
  }

  const modifie = data && (canaux.canal_otp !== data.canal_otp || canaux.canal_notifications !== data.canal_notifications);
  const whatsappUtilise = canaux.canal_otp !== "sms" || canaux.canal_notifications !== "sms";

  const ChoixCanal = ({ champ, titre, sousTitre, icone }: { champ: "canal_otp" | "canal_notifications"; titre: string; sousTitre: string; icone: React.ReactNode }) => (
    <div className="min-w-0 rounded-xl border bg-white p-4">
      <div className="mb-3 flex min-w-0 items-start gap-3">
        <div className="hidden rounded-lg bg-green-50 p-2 text-green-700 sm:block">{icone}</div>
        <div className="min-w-0 break-words">
          <h4 className="text-sm font-semibold">{titre}</h4>
          <p className="text-xs text-gray-500">{sousTitre}</p>
        </div>
      </div>
      <Radio.Group className="w-full" value={canaux[champ]} onChange={(e) => setCanaux({ ...canaux, [champ]: e.target.value })}>
        <div className="grid gap-2">
          {OPTIONS.map((o) => (
            <label key={o.value} className={`flex cursor-pointer items-start gap-2 rounded-lg border p-3 transition ${canaux[champ] === o.value ? "border-green-600 bg-green-50/60" : "hover:bg-gray-50"}`}>
              <Radio value={o.value} />
              <span className="min-w-0 break-words">
                <span className="block text-sm font-medium">{o.titre}</span>
                <span className="block text-xs text-gray-500">{o.detail}</span>
              </span>
            </label>
          ))}
        </div>
      </Radio.Group>
    </div>
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold">OTP et notifications</h3>
          <p className="text-xs text-gray-500">
            Choisissez comment la plateforme envoie les codes de vérification et les notifications aux agriculteurs, transporteurs et clients.
          </p>
        </div>
        <Button icon={<RefreshCw className="h-4 w-4" />} loading={isFetching} onClick={() => refetch()}>Actualiser</Button>
      </div>

      {/* Numéro WhatsApp de la plateforme */}
      <div className="min-w-0 rounded-xl border bg-white p-4">
        <div className="flex flex-col items-stretch justify-between gap-3 sm:flex-row sm:items-start">
          <div className="flex min-w-0 items-start gap-3">
            <div className="hidden rounded-lg bg-green-50 p-2 text-green-700 sm:block"><MessageCircle className="h-5 w-5" /></div>
            <div className="min-w-0 break-words">
              <h4 className="text-sm font-semibold">Numéro WhatsApp de la plateforme</h4>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-gray-600">
                <Tag color={ETATS[wa?.etat || "indisponible"].couleur}>{ETATS[wa?.etat || "indisponible"].libelle}</Tag>
                {wa?.etat === "connecte" && <span>{wa.numero}{wa.nom ? ` · ${wa.nom}` : ""}</span>}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 [&>*]:w-full sm:[&>*]:w-auto">
            {wa?.etat !== "connecte" && wa?.etat !== "en_attente_qr" && (
              <Button type="primary" icon={<Smartphone className="h-4 w-4" />} loading={connecter.isLoading} onClick={() => connecter.mutate()} disabled={wa?.etat === "indisponible"}>
                Connecter WhatsApp
              </Button>
            )}
            {(wa?.etat === "connecte" || wa?.etat === "en_attente_qr") && (
              <Popconfirm
                title="Déconnecter le numéro WhatsApp ?"
                description="Les messages partiront par SMS jusqu'à la reconnexion."
                okText="Déconnecter" cancelText="Annuler"
                onConfirm={() => deconnecter.mutate()}
              >
                <Button danger icon={<Unplug className="h-4 w-4" />} loading={deconnecter.isLoading}>Déconnecter</Button>
              </Popconfirm>
            )}
          </div>
        </div>

        {wa?.etat === "indisponible" && (
          <Alert className="mt-3" type="error" showIcon message="Le service WhatsApp ne répond pas." description={`${wa.erreur || ""} Les messages partent par SMS en attendant.`} />
        )}

        {wa?.etat === "en_attente_qr" && (
          <div className="mt-4 grid items-center gap-4 rounded-lg bg-gray-50 p-4 sm:grid-cols-[auto,1fr]">
            {wa.qr_image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={wa.qr_image} alt="QR code WhatsApp à scanner" className="mx-auto h-56 w-56 rounded-lg border bg-white p-2" />
            ) : (
              <div className="flex h-56 w-56 items-center justify-center"><Spin /></div>
            )}
            <div className="text-sm text-gray-700">
              <p className="mb-2 font-medium">Scannez ce QR code avec le téléphone du numéro de la plateforme :</p>
              <ol className="list-decimal space-y-1 pl-5 text-xs">
                <li>Ouvrez WhatsApp sur le téléphone.</li>
                <li>Menu <b>⋮</b> (ou Réglages) &gt; <b>Appareils connectés</b>.</li>
                <li><b>Connecter un appareil</b>, puis visez ce QR code.</li>
              </ol>
              <p className="mt-3 text-xs text-gray-500">
                Le code se renouvelle tout seul{wa.qr_expire_dans ? ` (encore ${wa.qr_expire_dans} s)` : ""}. Cette page se met à jour dès que le scan est fait.
              </p>
            </div>
          </div>
        )}

        {wa?.etat === "connecte" && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Input className="sm:max-w-xs" placeholder="Numéro de test, ex. 0825391607" value={telTest} onChange={(e) => setTelTest(e.target.value)} onPressEnter={() => telTest && tester.mutate()} />
            <Button icon={<Send className="h-4 w-4" />} loading={tester.isLoading} disabled={!telTest.trim()} onClick={() => tester.mutate()}>
              Envoyer un message de test
            </Button>
          </div>
        )}

        {whatsappUtilise && wa?.etat !== "connecte" && wa?.etat !== "indisponible" && (
          <p className="mt-3 text-xs text-amber-700">
            Tant que le numéro n&apos;est pas connecté, les messages prévus par WhatsApp partent par SMS.
          </p>
        )}
      </div>

      <AssistantWhatsApp token={token!} connecte={wa?.etat === "connecte"} numero={wa?.numero} />

      {/* Canaux */}
      <div className="grid gap-4 md:grid-cols-2">
        <ChoixCanal champ="canal_otp" titre="Codes de vérification (OTP)" sousTitre="Codes de connexion, création ou oubli de code PIN, identifiants, codes de livraison." icone={<KeyRound className="h-5 w-5" />} />
        <ChoixCanal champ="canal_notifications" titre="Notifications" sousTitre="Commandes, paiements, livraisons, crédits et autres messages d'information." icone={<BellRing className="h-5 w-5" />} />
      </div>

      <div className="flex flex-wrap items-center justify-end gap-3">
        {modifie && <span className="text-xs text-amber-700">Modifications non enregistrées</span>}
        <Button disabled={!modifie} onClick={() => data && setCanaux({ canal_otp: data.canal_otp, canal_notifications: data.canal_notifications })}>Annuler</Button>
        <Button type="primary" disabled={!modifie} loading={enregistrer.isLoading} onClick={() => enregistrer.mutate()}>Enregistrer</Button>
      </div>
    </div>
  );
};

export default MessageriePage;
