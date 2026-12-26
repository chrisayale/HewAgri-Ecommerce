"use client";
import { _assistant, _reglerAssistant, _traiterDemande } from "@/controller/tanstack/messagerie/messagerie.service";
import { useToast } from "@/components/ui/use-toast";
import { Alert, Button, Popconfirm, Skeleton, Switch } from "antd";
import { Bot, Check, MessageCircle } from "lucide-react";
import Link from "next/link";
import React from "react";
import { useMutation, useQuery, useQueryClient } from "react-query";

const CLE = "assistant-whatsapp";
const quand = (d: string) => new Date(d).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** Assistant automatique du numéro WhatsApp : marche/arrêt, activité du jour et personnes qui attendent une réponse humaine. */
const AssistantWhatsApp = ({ token, connecte, numero }: { token: string; connecte: boolean; numero?: string }) => {
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data, isLoading, isError, refetch } = useQuery([CLE], () => _assistant(token), { enabled: Boolean(token), refetchInterval: 30000 });
  const fini = { onSuccess: (m: string) => { toast({ description: m }); qc.invalidateQueries(CLE); }, onError: (e: any) => { toast({ variant: "destructive", description: e?.message }); } };
  const regler = useMutation((actif: boolean) => _reglerAssistant(actif, token), fini);
  const traiter = useMutation((id: number) => _traiterDemande(id, token), fini);

  if (isLoading) return <div className="rounded-xl border bg-white p-4"><Skeleton active paragraph={{ rows: 2 }} /></div>;
  if (isError || !data) return <Alert type="error" showIcon message="L'assistant WhatsApp ne peut pas être chargé." action={<Button size="small" onClick={() => refetch()}>Réessayer</Button>} />;

  const interrupteur = <Switch checked={data.actif} loading={regler.isLoading} aria-label="Assistant WhatsApp" onChange={data.actif ? () => regler.mutate(false) : undefined} />;
  const chiffres: [string, number][] = [["Personnes sur 7 jours", data.personnes_semaine], ["Messages reçus aujourd'hui", data.aujourdhui.messages], ["Photos analysées aujourd'hui", data.aujourdhui.photos], ["Questions à l'IA aujourd'hui", data.aujourdhui.questions]];

  return (
    <section className="min-w-0 rounded-xl border bg-white p-4" aria-label="Assistant WhatsApp">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <div className="hidden rounded-lg bg-green-50 p-2 text-green-700 sm:block"><Bot className="h-5 w-5" /></div>
          <div className="min-w-0">
            <h4 className="text-sm font-semibold">Assistant WhatsApp</h4>
            <p className="max-w-prose text-xs text-gray-500">Répond aux messages reçus : semences, produits phytosanitaires, photo de plante malade, suivi de commande, météo du village. Il se tait 2 heures dès que votre équipe écrit depuis le téléphone, sauf si la personne demande la météo. Si votre équipe ne répond pas en 10 minutes, il s’excuse, envoie le menu et reprend la conversation, entre 7 h et 20 h.</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="text-xs text-gray-600">{data.actif ? "Allumé" : "Éteint"}</span>
          {data.actif ? interrupteur : (
            <Popconfirm title="Allumer l'assistant ?" okText="Allumer" cancelText="Annuler" onConfirm={() => regler.mutate(true)} overlayStyle={{ maxWidth: 380 }}
              description={`Il répondra à toute personne qui écrit ${numero ? `au ${numero}` : "au numéro connecté"}. WhatsApp peut bloquer un numéro qui répond automatiquement, et ce numéro envoie aussi vos codes de connexion.`}>
              {interrupteur}
            </Popconfirm>
          )}
        </div>
      </div>

      {data.actif && !connecte && <Alert className="mt-3" type="warning" showIcon message="Le numéro WhatsApp n'est pas connecté : l'assistant ne reçoit rien." />}
      {!data.ia && (
        <p className="mt-3 text-xs text-gray-600">
          Sans clé Gemini, l&apos;assistant ne lit pas les photos et ne répond pas aux questions libres. <Link href="/hewagri-ai" className="font-medium text-green-700 underline">Ajouter la clé</Link>
        </p>
      )}

      <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 border-t pt-4 lg:grid-cols-4">
        {chiffres.map(([libelle, n]) => (
          <div key={libelle} className="flex flex-col-reverse justify-end"><dt className="text-xs text-gray-500">{libelle}</dt><dd className="text-xl font-semibold tabular-nums">{n.toLocaleString("fr-FR")}</dd></div>
        ))}
      </dl>

      {data.attente.length > 0 && (
        <div className="mt-4 border-t pt-4">
          <h5 className="text-sm font-semibold">{data.attente.length === 1 ? "1 personne attend votre réponse" : `${data.attente.length} personnes attendent votre réponse`}</h5>
          <ul className="mt-2 divide-y">
            {data.attente.map((d) => (
              <li key={d.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-medium">{d.nom || `+${d.telephone}`} <span className="font-normal text-gray-500">{d.nom ? `+${d.telephone} · ` : "· "}{quand(d.attend_humain_depuis)}</span></p>
                  <p className="break-words text-sm text-gray-600">{d.demande || "N'a pas encore écrit sa demande."}</p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <Button icon={<MessageCircle className="h-4 w-4" />} href={`https://wa.me/${d.telephone}`} target="_blank" rel="noreferrer">Répondre</Button>
                  <Button icon={<Check className="h-4 w-4" />} loading={traiter.isLoading && traiter.variables === d.id} onClick={() => traiter.mutate(d.id)}>Traité</Button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
};

export default AssistantWhatsApp;
