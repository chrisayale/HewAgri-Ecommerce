"use client";
import useAuth from "@/controller/hooks/useAuth";
import {
  _messagesContact,
  _statutMessage,
  _supprimerMessage,
  MessageContact,
} from "@/controller/tanstack/contact/contact.service";
import { useToast } from "@/components/ui/use-toast";
import { Alert, Popconfirm, Segmented, Table, Tag, Tooltip } from "antd";
import { Check, Mail, MessageCircle, RotateCcw, Trash2 } from "lucide-react";
import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "react-query";

const QUERY_KEY = "messages-contact";
const dateHeure = (d: string) =>
  new Date(d).toLocaleString("fr-FR", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const whatsapp = (tel: string) => `https://wa.me/${tel.replace(/\D/g, "")}`;

/**
 * Boîte de réception du formulaire « Nous contacter » de kivugreen.cd.
 * Chaque message est enregistré ici, que la notification par email soit
 * partie ou non : marquez-le « traité » une fois la réponse envoyée.
 */
const MessagesContactPage = () => {
  const { token } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [filtre, setFiltre] = useState<string>("nouveau");

  const { data, isLoading } = useQuery([QUERY_KEY], () => _messagesContact(token!), { enabled: Boolean(token), refetchInterval: 60000 });
  const tous = data?.rows ?? [];
  const rows = tous.filter((m) => filtre === "tous" || m.statut === filtre);
  const nb = (s: string) => tous.filter((m) => m.statut === s).length;

  const statut = useMutation((v: { id: number; statut: "nouveau" | "traite" }) => _statutMessage(v.id, v.statut, token!), {
    onSuccess: () => { qc.invalidateQueries(QUERY_KEY); },
    onError: (e: any) => { toast({ variant: "destructive", description: e?.message }); },
  });
  const supprimer = useMutation((id: number) => _supprimerMessage(id, token!), {
    onSuccess: () => { toast({ description: "Message supprimé." }); qc.invalidateQueries(QUERY_KEY); },
    onError: (e: any) => { toast({ variant: "destructive", description: e?.message }); },
  });

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-base font-semibold">Messages de contact</h3>
        <p className="text-xs text-gray-500">Messages envoyés depuis la page « Nous contacter » de kivugreen.cd. Répondez par email ou WhatsApp, puis marquez le message comme traité.</p>
      </div>

      {data && !data.notification_active && (
        <Alert
          type="warning"
          showIcon
          message="Notification par email désactivée"
          description="Les messages arrivent bien ici, mais aucun email n'est envoyé à kivugreencorp@gmail.com tant que CONTACT_SMTP_USER et CONTACT_SMTP_PASS (mot de passe d'application Gmail) ne sont pas renseignés dans le .env du backend."
        />
      )}

      <Segmented
        value={filtre}
        onChange={(v) => setFiltre(String(v))}
        options={[
          { value: "nouveau", label: `À traiter (${nb("nouveau")})` },
          { value: "traite", label: `Traités (${nb("traite")})` },
          { value: "tous", label: `Tous (${tous.length})` },
        ]}
      />

      <Table
        loading={isLoading}
        dataSource={rows}
        rowKey="id"
        size="middle"
        pagination={{ pageSize: 20, hideOnSinglePage: true }}
        scroll={{ x: 900 }}
        locale={{ emptyText: filtre === "nouveau" ? "Aucun message à traiter." : "Aucun message." }}
        expandable={{
          expandedRowRender: (m: MessageContact) => <p className="whitespace-pre-wrap text-sm leading-relaxed text-gray-700">{m.message}</p>,
          expandRowByClick: true,
        }}
        columns={[
          { title: "Reçu le", width: 160, render: (_, m: MessageContact) => <span className="text-xs text-gray-600">{dateHeure(m.createdAt)}</span> },
          {
            title: "Expéditeur",
            render: (_, m: MessageContact) => (
              <div>
                <div className="font-semibold">{m.nom}</div>
                <div className="text-xs text-gray-500">{m.email}{m.telephone ? ` · ${m.telephone}` : ""}</div>
              </div>
            ),
          },
          { title: "Sujet", width: 200, render: (_, m: MessageContact) => <Tag color="green">{m.sujet_libelle ?? m.sujet}</Tag> },
          { title: "Message", render: (_, m: MessageContact) => <span className="line-clamp-2 max-w-md text-sm text-gray-600">{m.message}</span> },
          {
            title: "Statut",
            width: 110,
            render: (_, m: MessageContact) => (m.statut === "traite" ? <Tag color="success">Traité</Tag> : <Tag color="orange">À traiter</Tag>),
          },
          {
            title: "",
            width: 170,
            render: (_, m: MessageContact) => (
              <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                <Tooltip title="Répondre par email">
                  <a href={`mailto:${m.email}?subject=${encodeURIComponent(`Re : votre message à HewAgri (${m.sujet_libelle ?? m.sujet})`)}`} className="rounded p-1.5 hover:bg-gray-100"><Mail className="h-4 w-4" /></a>
                </Tooltip>
                {m.telephone && (
                  <Tooltip title="Répondre sur WhatsApp">
                    <a href={whatsapp(m.telephone)} target="_blank" rel="noreferrer" className="rounded p-1.5 text-green-700 hover:bg-green-50"><MessageCircle className="h-4 w-4" /></a>
                  </Tooltip>
                )}
                {m.statut === "nouveau" ? (
                  <Tooltip title="Marquer comme traité">
                    <button onClick={() => statut.mutate({ id: m.id, statut: "traite" })} className="rounded p-1.5 text-green-700 hover:bg-green-50"><Check className="h-4 w-4" /></button>
                  </Tooltip>
                ) : (
                  <Tooltip title="Remettre à traiter">
                    <button onClick={() => statut.mutate({ id: m.id, statut: "nouveau" })} className="rounded p-1.5 hover:bg-gray-100"><RotateCcw className="h-4 w-4" /></button>
                  </Tooltip>
                )}
                <Popconfirm title="Supprimer ce message ?" onConfirm={() => supprimer.mutate(m.id)} okText="Supprimer" cancelText="Annuler">
                  <button className="rounded p-1.5 text-red-600 hover:bg-red-50" aria-label="Supprimer"><Trash2 className="h-4 w-4" /></button>
                </Popconfirm>
              </div>
            ),
          },
        ]}
      />
    </div>
  );
};

export default MessagesContactPage;
