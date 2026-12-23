"use client";
import useAuth from "@/controller/hooks/useAuth";
import { _taux } from "@/controller/tanstack/taux/getTaux.service";
import useUpdateTaux from "@/controller/tanstack/taux/useUpdateTaux";
import { frenchFormattedDate } from "@/lib/dates";
import { Form, InputNumber, Modal, Spin } from "antd";
import { AlertTriangle, ArrowLeftRight, BadgePercent, Building2, CreditCard, Home, Info, MapPin, Pencil, Truck, Warehouse } from "lucide-react";
import Link from "next/link";
import React, { useState } from "react";
import { useQuery } from "react-query";

const fmt = (n: number, d = 0) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: d, minimumFractionDigits: 0 }).format(Number(n) || 0);
const cdf = (n: number) => `${fmt(n)} CDF`;
const usd = (n: number) => `${fmt(n, 2)} USD`;

/**
 * Réglages monétaires de la plateforme (Configs) : taux de change, commission
 * KivuGreen-HewAgri, prix des cartes et prix de livraison par défaut.
 * Devise principale CDF, secondaire USD - jamais une 3e devise.
 * ATTENTION : commission_price est stockée en FRACTION (0.05 = 5 %), voir
 * helper.marketplacepricing.ts ; on saisit et affiche des pourcentages.
 */
const HomeTaux = () => {
  const { token } = useAuth();
  const { data, isLoading } = useQuery("auth-taux", () => _taux(token!), {
    enabled: Boolean(token), retry: (n, e: any) => e?.response?.status !== 401 && n < 2,
  });
  const { mutateAsync: enregistrer, isLoading: enCours } = useUpdateTaux();
  const [edition, setEdition] = useState(false);
  const [montantCdf, setMontantCdf] = useState<number | null>(10000);
  const [form] = Form.useForm();

  const c: any = (data as any)?.data ?? {};
  const taux = Number(c.taux_change) || 0;
  const commission = Number(c.commission_price) || 0;
  const pct = commission * 100;
  const suspecte = commission >= 1;
  const versUsd = (n: number) => (taux ? n / taux : 0);
  const vals = Form.useWatch([], form) ?? {};

  const ouvrir = () => {
    form.setFieldsValue({
      taux_change: taux || undefined, commission_pct: commission ? +(commission * 100).toFixed(4) : undefined,
      prix_carte_membre: c.prix_carte_membre ?? 0, prix_carte_cooperative: c.prix_carte_cooperative ?? 0,
      prix_livraison_entrepot: c.prix_livraison_entrepot ?? 0, prix_livraison_proximite: c.prix_livraison_proximite ?? 0, prix_livraison_domicile: c.prix_livraison_domicile ?? 0,
    });
    setEdition(true);
  };
  const valider = async () => {
    const v = await form.validateFields();
    try {
      await enregistrer({
        credentials: {
          taux_change: Number(v.taux_change),
          commission_price: +(Number(v.commission_pct) / 100).toFixed(6),
          prix_carte_membre: v.prix_carte_membre ?? 0, prix_carte_cooperative: v.prix_carte_cooperative ?? 0,
          prix_livraison_entrepot: v.prix_livraison_entrepot ?? 0, prix_livraison_proximite: v.prix_livraison_proximite ?? 0, prix_livraison_domicile: v.prix_livraison_domicile ?? 0,
        },
        token: token!,
      } as any);
      setEdition(false);
    } catch (e) { console.error(e); }
  };

  const Section = ({ titre, aide, children }: { titre: string; aide?: string; children: React.ReactNode }) => (
    <section>
      <div className="mb-2"><h3 className="text-[15px] font-bold text-slate-900">{titre}</h3>{aide && <p className="text-[12px] text-slate-500">{aide}</p>}</div>
      {children}
    </section>
  );
  const Tuile = ({ Icone, l, v, sous, alerte }: { Icone: any; l: string; v: string; sous?: string; alerte?: boolean }) => (
    <div className={`rounded-xl border px-4 py-3 ${alerte ? "border-amber-200 bg-amber-50/60" : "border-slate-200/80 bg-white"}`}>
      <p className="flex items-center gap-1.5 text-[12px] text-slate-500"><Icone className={`h-3.5 w-3.5 ${alerte ? "text-amber-600" : "text-emerald-700"}`} />{l}</p>
      <p className="mt-0.5 text-[19px] font-extrabold text-slate-900">{v}</p>
      {sous && <p className="text-[11.5px] text-slate-500">{sous}</p>}
    </div>
  );

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[20px] font-bold text-slate-900">Taux de change & commissions</h2>
          <p className="max-w-3xl text-[13px] text-slate-500">Les réglages monétaires appliqués partout sur la plateforme : conversion CDF ⇄ USD, commission prélevée sur les ventes, prix des cartes et de la livraison par défaut.</p>
        </div>
        <div className="flex items-center gap-3">
          {c.updatedAt && <span className="text-[12px] text-slate-500">Modifié le {frenchFormattedDate(c.updatedAt)}</span>}
          <button onClick={ouvrir} disabled={isLoading} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-40"><Pencil className="h-4 w-4" />Modifier les réglages</button>
        </div>
      </div>

      {isLoading ? <div className="flex justify-center py-16"><Spin /></div> : (
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.3fr),minmax(0,1fr)]">
            {/* ----------------------------- Taux de change ----------------------------- */}
            <div className="rounded-2xl bg-gradient-to-br from-emerald-800 to-emerald-600 p-5 text-white">
              <p className="flex items-center gap-1.5 text-[12.5px] text-emerald-100"><ArrowLeftRight className="h-4 w-4" />Taux de change</p>
              <p className="mt-1 text-[30px] font-extrabold leading-tight sm:text-[36px]">1 USD = {taux ? cdf(taux) : "—"}</p>
              <p className="text-[13px] text-emerald-100">{taux ? `1 000 CDF = ${usd(versUsd(1000))} · 10 000 CDF = ${usd(versUsd(10000))}` : "Taux non configuré"}</p>
              <div className="mt-4 grid grid-cols-[minmax(0,1fr),auto,minmax(0,1fr)] items-center gap-2 rounded-xl bg-white/10 p-3 ring-1 ring-white/20">
                <label className="min-w-0"><span className="block text-[11px] text-emerald-100">Montant en CDF</span>
                  <InputNumber value={montantCdf} onChange={(v) => setMontantCdf(v)} min={0} className="!w-full" formatter={(v) => `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, " ")} parser={(v) => Number(String(v).replace(/\s/g, "")) as any} aria-label="Montant en CDF" /></label>
                <ArrowLeftRight className="mt-4 h-4 w-4 text-emerald-100" />
                <div className="min-w-0"><span className="block text-[11px] text-emerald-100">Équivalent en USD</span><p className="truncate pt-1 text-[18px] font-bold">{taux ? usd(versUsd(montantCdf ?? 0)) : "—"}</p></div>
              </div>
            </div>

            {/* ------------------------------- Commission ------------------------------- */}
            <div className={`rounded-2xl border p-5 ${suspecte ? "border-rose-200 bg-rose-50/60" : "border-slate-200/80 bg-white"}`}>
              <p className="flex items-center gap-1.5 text-[12.5px] text-slate-500"><BadgePercent className="h-4 w-4 text-emerald-700" />Commission KivuGreen-HewAgri</p>
              <p className="mt-1 text-[30px] font-extrabold leading-tight text-slate-900 sm:text-[36px]">{fmt(pct, 2)} %</p>
              <p className="text-[13px] text-slate-500">prélevée sur chaque vente de la marketplace</p>
              {suspecte ? (
                <p className="mt-3 flex items-start gap-1.5 rounded-lg bg-rose-100 px-3 py-2 text-[12.5px] text-rose-800"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />Valeur anormale : la commission est stockée en fraction (0,05 = 5 %). Corrigez-la avec « Modifier les réglages ».</p>
              ) : (
                <ul className="mt-3 space-y-1.5 text-[12.5px]">
                  {[10000, 50000, 100000].map((m) => (
                    <li key={m} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-1.5 ring-1 ring-slate-200">
                      <span className="text-slate-600">Vente de {cdf(m)}</span><b className="text-slate-900">{cdf(m * commission)} pour HewAgri</b>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-2 text-[11.5px] text-slate-400">S&apos;ajoute à la commission propre à chaque coopérative.</p>
            </div>
          </div>

          <Section titre="Cartes" aide="Prix payés pour obtenir une carte, convertis en USD au taux du jour pour le paiement.">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Tuile Icone={CreditCard} l="Carte membre" v={cdf(c.prix_carte_membre ?? 0)} sous={taux ? `≈ ${usd(versUsd(c.prix_carte_membre ?? 0))}` : undefined} />
              <Tuile Icone={Building2} l="Carte coopérative" v={cdf(c.prix_carte_cooperative ?? 0)} sous={taux ? `≈ ${usd(versUsd(c.prix_carte_cooperative ?? 0))}` : undefined} />
            </div>
          </Section>

          <Section titre="Livraison par défaut" aide="Prix appliqué selon le mode choisi quand aucun prix n'est saisi au moment de la commande. 0 = livraison gratuite par défaut.">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {[
                { Icone: Warehouse, l: "Retrait à l'entrepôt", v: c.prix_livraison_entrepot },
                { Icone: MapPin, l: "Point de proximité", v: c.prix_livraison_proximite },
                { Icone: Home, l: "Livraison à domicile", v: c.prix_livraison_domicile },
              ].map(({ Icone, l, v }) => (
                <Tuile key={l} Icone={Icone} l={l} v={Number(v) ? cdf(v) : "Gratuit"} sous={Number(v) && taux ? `≈ ${usd(versUsd(v))}` : "aucun frais par défaut"} />
              ))}
            </div>
            <p className="mt-2 flex items-center gap-1.5 text-[12px] text-slate-500"><Truck className="h-3.5 w-3.5" />Les tarifs par zone se règlent dans <Link href="/parameters/configuration/zoneslivraison" className="font-semibold text-emerald-700 hover:underline">Zones de livraison</Link> et <Link href="/parameters/configuration/typelivraison" className="font-semibold text-emerald-700 hover:underline">Types de livraison</Link>.</p>
          </Section>
        </>
      )}

      {/* ------------------------------- Formulaire ------------------------------- */}
      <Modal open={edition} onCancel={() => setEdition(false)} onOk={valider} okText="Enregistrer" cancelText="Annuler" confirmLoading={enCours} title="Modifier les réglages monétaires" width={620}>
        <Form form={form} layout="vertical" requiredMark={false} className="pt-2">
          <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
            <Form.Item name="taux_change" label="Taux de change (CDF pour 1 USD)" rules={[{ required: true, message: "Le taux est obligatoire." }, { type: "number", min: 1, message: "Doit être positif." }]}
              extra={vals.taux_change ? `1 000 CDF = ${usd(1000 / vals.taux_change)}` : undefined}>
              <InputNumber className="!w-full" min={1} placeholder="2800" addonAfter="CDF" />
            </Form.Item>
            <Form.Item name="commission_pct" label="Commission KivuGreen-HewAgri" rules={[{ required: true, message: "La commission est obligatoire." }, { type: "number", min: 0, max: 50, message: "Entre 0 et 50 %." }]}
              extra={vals.commission_pct != null ? `Sur 10 000 CDF : ${cdf(100 * vals.commission_pct)} pour HewAgri` : "En pourcentage, ex. 5 pour 5 %."}>
              <InputNumber className="!w-full" min={0} max={50} step={1} placeholder="5" addonAfter="%" />
            </Form.Item>
            <Form.Item name="prix_carte_membre" label="Prix de la carte membre" extra={vals.taux_change && vals.prix_carte_membre ? `≈ ${usd(vals.prix_carte_membre / vals.taux_change)}` : undefined}><InputNumber className="!w-full" min={0} step={500} addonAfter="CDF" /></Form.Item>
            <Form.Item name="prix_carte_cooperative" label="Prix de la carte coopérative" extra={vals.taux_change && vals.prix_carte_cooperative ? `≈ ${usd(vals.prix_carte_cooperative / vals.taux_change)}` : undefined}><InputNumber className="!w-full" min={0} step={500} addonAfter="CDF" /></Form.Item>
          </div>
          <p className="mb-2 mt-1 text-[12px] font-semibold uppercase tracking-wide text-slate-400">Livraison par défaut (0 = gratuit)</p>
          <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-3">
            <Form.Item name="prix_livraison_entrepot" label="Entrepôt"><InputNumber className="!w-full" min={0} step={500} addonAfter="CDF" /></Form.Item>
            <Form.Item name="prix_livraison_proximite" label="Proximité"><InputNumber className="!w-full" min={0} step={500} addonAfter="CDF" /></Form.Item>
            <Form.Item name="prix_livraison_domicile" label="Domicile"><InputNumber className="!w-full" min={0} step={500} addonAfter="CDF" /></Form.Item>
          </div>
          <p className="flex items-start gap-1.5 rounded-lg bg-amber-50 px-3 py-2 text-[12px] text-amber-800"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />Ces valeurs s&apos;appliquent immédiatement aux nouveaux prix, paiements de cartes et commandes.</p>
        </Form>
      </Modal>
    </div>
  );
};

export default HomeTaux;
