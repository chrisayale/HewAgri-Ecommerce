"use client";
import useAuth from "@/controller/hooks/useAuth";
import { _abonnesNewsletter, _supprimerAbonne, AbonneNewsletter } from "@/controller/tanstack/contact/contact.service";
import { useToast } from "@/components/ui/use-toast";
import { Button, Input, Popconfirm, Table } from "antd";
import { Copy, Download, Trash2 } from "lucide-react";
import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "react-query";

const QUERY_KEY = "abonnes-newsletter";
const date = (d: string) => new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });

/**
 * Abonnés à la newsletter de kivugreen.cd : recherche, export CSV (pour un
 * outil d'emailing) et copie des adresses ; retrait à la demande d'un abonné.
 */
const AbonnesNewsletterPage = () => {
  const { token } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [q, setQ] = useState("");

  const { data = [], isLoading } = useQuery([QUERY_KEY], () => _abonnesNewsletter(token!), { enabled: Boolean(token) });
  const rows = useMemo(() => data.filter((a) => a.email.includes(q.trim().toLowerCase())), [data, q]);

  const supprimer = useMutation((id: number) => _supprimerAbonne(id, token!), {
    onSuccess: () => { toast({ description: "Abonné retiré." }); qc.invalidateQueries(QUERY_KEY); },
    onError: (e: any) => { toast({ variant: "destructive", description: e?.message }); },
  });

  const exporter = () => {
    const lignes = [["email", "inscrit_le", "source"], ...rows.map((a) => [a.email, a.createdAt?.slice(0, 10) ?? "", a.description ?? ""])];
    const csv = lignes.map((l) => l.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `abonnes-newsletter-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const copier = async () => {
    try {
      await navigator.clipboard.writeText(rows.map((a) => a.email).join(", "));
      toast({ description: `${rows.length} adresse(s) copiée(s).` });
    } catch {
      toast({ variant: "destructive", description: "Copie impossible dans ce navigateur." });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold">Abonnés newsletter</h3>
          <p className="text-xs text-gray-500">
            {data.length} adresse(s) inscrite(s) depuis le pied de page de kivugreen.cd.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Input.Search placeholder="Rechercher une adresse" allowClear onChange={(e) => setQ(e.target.value)} style={{ width: 240 }} />
          <Button icon={<Copy className="h-4 w-4" />} onClick={copier} disabled={!rows.length}>Copier les adresses</Button>
          <Button type="primary" icon={<Download className="h-4 w-4" />} onClick={exporter} disabled={!rows.length}>Exporter CSV</Button>
        </div>
      </div>

      <Table
        loading={isLoading}
        dataSource={rows}
        rowKey="id"
        size="middle"
        pagination={{ pageSize: 50, hideOnSinglePage: true }}
        locale={{ emptyText: "Aucun abonné pour le moment." }}
        columns={[
          { title: "Email", dataIndex: "email", render: (v: string) => <a href={`mailto:${v}`} className="font-medium">{v}</a> },
          { title: "Inscrit le", width: 160, render: (_, a: AbonneNewsletter) => <span className="text-xs text-gray-600">{a.createdAt ? date(a.createdAt) : "—"}</span> },
          { title: "Source", width: 160, render: (_, a: AbonneNewsletter) => <span className="text-xs text-gray-500">{a.description || "site"}</span> },
          {
            title: "",
            width: 60,
            render: (_, a: AbonneNewsletter) => (
              <Popconfirm title="Retirer cet abonné ?" onConfirm={() => supprimer.mutate(a.id)} okText="Retirer" cancelText="Annuler">
                <button className="rounded p-1.5 text-red-600 hover:bg-red-50" aria-label="Retirer"><Trash2 className="h-4 w-4" /></button>
              </Popconfirm>
            ),
          },
        ]}
      />
    </div>
  );
};

export default AbonnesNewsletterPage;
