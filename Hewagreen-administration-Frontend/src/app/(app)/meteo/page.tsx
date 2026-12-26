"use client";

import { Alert, Button, Drawer, Empty, Form, Input, InputNumber, Popconfirm, Select, Spin, message } from "antd";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "react-query";
import { CloudSun, Megaphone, Plus, SlidersHorizontal } from "lucide-react";
import useAuth from "@/controller/hooks/useAuth";
import { _arreterMessage, _essaiMeteo, _etatMeteo, _lieux, _messageMeteo, _ouvrirMeteo, _seuilsMeteo, CleSeuil, EtatMeteo, Lieu, MessageMeteo, Niveau, Seuils } from "@/controller/tanstack/meteo/meteo.service";

/* Météo agricole : état du service, messages aux agriculteurs, seuils d'alerte. */

const quand = (d?: string | number | null) => (d ? new Date(d).toLocaleString("fr-FR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "—");
const jour = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" });
/** Date au format attendu par <input type="datetime-local">, à l'heure de l'ordinateur. */
const saisie = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const NIVEAUX: Record<Niveau, { l: string; c: string }> = {
  info: { l: "Information", c: "bg-sky-50 text-sky-800 ring-sky-200" }, attention: { l: "Attention", c: "bg-amber-50 text-amber-800 ring-amber-200" }, danger: { l: "Danger", c: "bg-rose-50 text-rose-800 ring-rose-200" },
};
const STATUTS: Record<MessageMeteo["statut"], { l: string; c: string }> = {
  en_ligne: { l: "En ligne", c: "bg-emerald-50 text-emerald-700 ring-emerald-200" }, programme: { l: "Programmé", c: "bg-sky-50 text-sky-800 ring-sky-200" },
  termine: { l: "Terminé", c: "bg-slate-100 text-slate-600 ring-slate-200" }, arrete: { l: "Retiré", c: "bg-slate-100 text-slate-600 ring-slate-200" },
};
const Pastille = ({ s }: { s: { l: string; c: string } }) => <span className={`inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-[11.5px] font-semibold ring-1 ring-inset ${s.c}`}>{s.l}</span>;
const carte = "rounded-xl border border-slate-200 bg-white p-5";
const th = "px-4 py-2.5 text-left text-[12px] font-semibold text-slate-500";
const td = "px-4 py-3 align-top text-[13px] text-slate-700";
type Props = { e: EtatMeteo; token: string; admin: boolean; agir: (f: () => Promise<string>) => Promise<boolean> };

function OngletService({ e, token, admin, agir }: Props) {
  const qc = useQueryClient();
  const [q, setQ] = useState(""), [lieux, setLieux] = useState<Lieu[]>([]), [lieu, setLieu] = useState("ville-goma");
  useEffect(() => {
    if (q.trim().length < 2) return setLieux([]);
    let actif = true;
    const t = setTimeout(() => _lieux(q.trim(), token).then((l) => actif && setLieux(l)).catch(() => actif && setLieux([])), 350);
    return () => { actif = false; clearTimeout(t); };
  }, [q, token]);
  const { data: x, error, isLoading } = useQuery(["meteo-admin", "essai", lieu], () => _essaiMeteo(lieu, token), { retry: false, onSettled: () => { qc.invalidateQueries(["meteo-admin", "etat"]); } });
  const s = e.sante, enPanne = Boolean(s.dernier_echec && s.dernier_echec > (s.derniere_lecture || 0));
  const options = (lieux.length ? lieux : q.trim().length < 2 ? [{ id: "ville-goma", nom: "Goma", detail: "" }, ...(x && x.lieu.id !== "ville-goma" ? [x.lieu] : [])] : []).map((l) => ({ value: l.id, label: l.detail ? `${l.nom}, ${l.detail}` : l.nom }));
  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
      <section className={`${carte} space-y-4 text-[13.5px] text-slate-700`}>
        <Alert showIcon type={e.actif ? "success" : "warning"} message={e.actif ? "La météo est ouverte" : "La météo est fermée"} description={e.actif ? "Elle est visible sur kivugreen.cd/meteo et dans l'assistant WhatsApp." : "Le site et WhatsApp répondent que la météo est fermée pour le moment."} />
        {enPanne ? <Alert showIcon type="error" message="MET Norway n'a pas répondu à la dernière demande" description={`Le ${quand(s.dernier_echec)} (${s.motif}). Les prévisions gardées en mémoire restent affichées 24 heures au plus.`} /> : null}
        <dl className="divide-y divide-slate-100">
          {[["Source", "MET Norway, gratuite, sans clé"], ["Dernière lecture réussie", s.derniere_lecture ? quand(s.derniere_lecture) : "Aucune depuis le démarrage du serveur"], ["Lieux gardés en mémoire", String(s.lieux_en_memoire)]].map(([l, v]) => <div key={l} className="flex justify-between gap-4 py-2"><dt>{l}</dt><dd className="text-right font-semibold text-slate-900">{v}</dd></div>)}
        </dl>
        {admin ? (e.actif
          ? <Popconfirm title="Fermer la météo ?" description="Les agriculteurs n'auront plus de prévisions, ni sur le site ni sur WhatsApp." okText="Fermer" cancelText="Annuler" onConfirm={() => agir(() => _ouvrirMeteo(false, token))}><Button danger>Fermer la météo</Button></Popconfirm>
          : <Button type="primary" onClick={() => agir(() => _ouvrirMeteo(true, token))}>Ouvrir la météo</Button>) : <p className="text-slate-500">Seul un super-administrateur peut ouvrir ou fermer la météo.</p>}
      </section>
      <section className={carte}>
        <h2 className="text-[15px] font-bold text-slate-900">Voir la météo d&apos;un lieu</h2>
        <p className="mb-3 text-[13px] text-slate-500">C&apos;est ce que voit un agriculteur, avec vos seuils et vos messages.</p>
        <Select aria-label="Lieu" className="w-full" showSearch filterOption={false} value={lieu} onSearch={setQ} onChange={(v) => { setLieu(v); setQ(""); }} options={options} notFoundContent="Aucun lieu trouvé" placeholder="Ville, territoire ou village" />
        {isLoading ? <div className="grid h-40 place-items-center"><Spin /></div> : error ? <p className="mt-4 text-[13px] font-semibold text-rose-700">{(error as Error).message}</p> : x ? (
          <div className="mt-4 space-y-4 text-[13px] text-slate-700">
            {x.maintenant ? <p><b className="text-[20px] text-slate-900">{x.maintenant.temp} °C</b> {x.libelles[x.maintenant.ciel]}, vent {x.maintenant.vent} km/h, humidité {x.maintenant.hr} %</p> : null}
            {x.messages.map((m) => <div key={m.id} className={`rounded-lg p-3 ring-1 ring-inset ${NIVEAUX[m.niveau].c}`}><b>{m.titre}</b><p className="whitespace-pre-line">{m.message}</p></div>)}
            {x.alertes.length ? <ul className="space-y-2">{x.alertes.map((a) => <li key={a.cle} className={`rounded-lg p-3 ring-1 ring-inset ${NIVEAUX[a.niveau === "danger" ? "danger" : "attention"].c}`}><b>{a.titre}</b>{a.dates.length ? ` (${a.dates.map(jour).join(", ")})` : ""}<p>{a.conseil}</p></li>)}</ul> : <p>Aucune alerte avec les seuils actuels.</p>}
            <div className="overflow-x-auto"><table className="w-full min-w-[460px]"><thead className="border-b border-slate-200"><tr>{["Jour", "Ciel", "Températures", "Pluie", "Vent"].map((t) => <th key={t} className="py-2 pr-3 text-left text-[12px] font-semibold text-slate-500">{t}</th>)}</tr></thead>
              <tbody className="divide-y divide-slate-100">{x.jours.map((j) => <tr key={j.date}><td className="py-2 pr-3 font-semibold text-slate-900">{jour(j.date)}</td><td className="pr-3">{x.libelles[j.ciel]}</td><td className="pr-3 tabular-nums">{j.min} à {j.max} °C</td><td className="pr-3 tabular-nums">{j.pluie.toLocaleString("fr-FR")} mm</td><td className="tabular-nums">{j.vent} km/h</td></tr>)}</tbody></table></div>
            <ul className="space-y-1">{x.conseils.map((c) => <li key={c.cle}><b className="text-slate-900">{c.titre} :</b> {c.resume}</li>)}</ul>
          </div>
        ) : null}
      </section>
    </div>
  );
}

function OngletMessages({ e, token, agir }: Props) {
  const [ouvert, setOuvert] = useState<{ m: MessageMeteo | null } | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const requis = (texte: string) => [{ required: true, message: texte }];
  const enregistrer = async (v: any) => {
    setEnvoi(true);
    const corps = { ...v, provinces: v.provinces || [], debut: new Date(v.debut).toISOString(), fin: new Date(v.fin).toISOString() };
    if (await agir(() => _messageMeteo(corps, token, ouvert?.m?.id))) setOuvert(null);
    setEnvoi(false);
  };
  const m = ouvert?.m;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-2xl text-[13px] text-slate-600">Un message apparaît en haut de la météo du site et dans la réponse météo de WhatsApp. Il n&apos;est pas envoyé par SMS.</p>
        <Button type="primary" icon={<Plus className="h-4 w-4" />} className="inline-flex items-center gap-1" onClick={() => setOuvert({ m: null })}>Écrire un message</Button>
      </div>
      {!e.messages.length ? <div className="rounded-xl border border-slate-200 bg-white p-8"><Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Aucun message pour le moment." /></div> : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full min-w-[820px]">
            <thead className="border-b border-slate-200 bg-slate-50"><tr>{["Message", "Zone", "Période", "Statut", ""].map((t, i) => <th key={i} className={th}>{t}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">{e.messages.map((x) => (
              <tr key={x.id}>
                <td className={`${td} max-w-[380px]`}><Pastille s={NIVEAUX[x.niveau]} /><p className="mt-1 font-semibold text-slate-900">{x.titre}</p><p className="whitespace-pre-line break-words">{x.message}</p></td>
                <td className={`${td} max-w-[200px]`}>{x.provinces.length ? x.provinces.join(", ") : "Tout le pays"}</td>
                <td className={`${td} whitespace-nowrap`}>Du {quand(x.debut)}<br />au {quand(x.fin)}</td>
                <td className={td}><Pastille s={STATUTS[x.statut]} /></td>
                <td className={td}><div className="flex justify-end gap-2">
                  <Button size="small" onClick={() => setOuvert({ m: x })}>{x.statut === "termine" || x.statut === "arrete" ? "Republier" : "Modifier"}</Button>
                  {x.statut === "en_ligne" || x.statut === "programme" ? <Popconfirm title="Retirer ce message ?" okText="Retirer" cancelText="Annuler" onConfirm={() => agir(() => _arreterMessage(x.id, token))}><Button size="small" danger>Retirer</Button></Popconfirm> : null}
                </div></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      <Drawer title={m ? "Modifier le message" : "Écrire un message"} open={!!ouvert} onClose={() => setOuvert(null)} width={500} destroyOnClose>
        {ouvert ? (
          <Form key={m?.id ?? "neuf"} layout="vertical" requiredMark={false} onFinish={enregistrer} initialValues={m ? { ...m, debut: saisie(new Date(m.debut)), fin: saisie(new Date(m.fin)) } : { niveau: "attention", provinces: [], debut: saisie(new Date()), fin: saisie(new Date(Date.now() + 3 * 86400000)) }}>
            <Form.Item name="niveau" label="Importance" rules={requis("Choisissez l'importance.")}><Select options={Object.entries(NIVEAUX).map(([value, n]) => ({ value, label: n.l }))} /></Form.Item>
            <Form.Item name="titre" label="Titre" rules={requis("Écrivez un titre.")}><Input maxLength={120} placeholder="Risque d'inondation près du lac" /></Form.Item>
            <Form.Item name="message" label="Message" extra="Dites ce qui va arriver et ce qu'il faut faire." rules={requis("Écrivez le message.")}><Input.TextArea rows={5} maxLength={600} showCount /></Form.Item>
            <Form.Item name="provinces" label="Provinces" extra="Laissez vide pour tout le pays."><Select mode="multiple" allowClear optionFilterProp="label" placeholder="Tout le pays" options={e.provinces.map((p) => ({ value: p, label: p }))} /></Form.Item>
            <div className="grid gap-3 sm:grid-cols-2">
              <Form.Item name="debut" label="Début" rules={requis("Indiquez le début.")}><Input type="datetime-local" /></Form.Item>
              <Form.Item name="fin" label="Fin" rules={requis("Indiquez la fin.")}><Input type="datetime-local" /></Form.Item>
            </div>
            <Button type="primary" htmlType="submit" block loading={envoi} className="mt-3">Publier</Button>
          </Form>
        ) : null}
      </Drawer>
    </div>
  );
}

const GROUPES: { titre: string; aide: string; champs: [CleSeuil, string, string][] }[] = [
  { titre: "Alertes", aide: "Une alerte s'affiche dès que la prévision d'un jour atteint la valeur.", champs: [["pluie_attention", "Fortes pluies à partir de", "mm/jour"], ["pluie_danger", "Très fortes pluies (danger) à partir de", "mm/jour"], ["vent", "Vent fort à partir de", "km/h"], ["chaleur", "Forte chaleur à partir de", "°C"], ["froid", "Nuits froides à partir de (et en dessous)", "°C"]] },
  { titre: "Traitement des champs", aide: "Au-dessus de ces valeurs, la météo déconseille de pulvériser.", champs: [["traitement_vent", "Vent maximum", "km/h"], ["traitement_temp", "Température maximum", "°C"]] },
];
function OngletSeuils({ e, token, admin, agir }: Props) {
  const [s, setS] = useState<Seuils>(e.seuils);
  const [envoi, setEnvoi] = useState(false);
  const change = JSON.stringify(s) !== JSON.stringify(e.seuils), origine = GROUPES.every((g) => g.champs.every(([c]) => s[c] === e.seuils_origine[c]));
  return (
    <section className={`${carte} max-w-2xl space-y-6`}>
      {!admin ? <Alert showIcon type="info" message="Seul un super-administrateur peut changer les seuils." /> : null}
      {GROUPES.map((g) => (
        <fieldset key={g.titre} disabled={!admin}>
          <legend className="text-[15px] font-bold text-slate-900">{g.titre}</legend>
          <p className="mb-2 text-[13px] text-slate-500">{g.aide}</p>
          <div className="divide-y divide-slate-100">{g.champs.map(([c, libelle, unite]) => (
            <div key={c} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-[13.5px] text-slate-700">
              <label htmlFor={`seuil-${c}`}>{libelle}<span className="block text-[12px] text-slate-500">Entre {e.bornes[c][0]} et {e.bornes[c][1]}. Valeur d&apos;origine : {e.seuils_origine[c]}.</span></label>
              <InputNumber id={`seuil-${c}`} disabled={!admin} min={e.bornes[c][0]} max={e.bornes[c][1]} value={s[c]} onChange={(v) => v !== null && setS({ ...s, [c]: v })} addonAfter={unite} className="w-44" />
            </div>
          ))}</div>
        </fieldset>
      ))}
      {admin ? <div className="flex flex-wrap gap-2">
        <Button type="primary" disabled={!change} loading={envoi} onClick={async () => { setEnvoi(true); await agir(() => _seuilsMeteo(s, token)); setEnvoi(false); }}>Enregistrer les seuils</Button>
        <Button disabled={origine} onClick={() => setS(e.seuils_origine)}>Remettre les valeurs d&apos;origine</Button>
      </div> : null}
    </section>
  );
}

const ONGLETS = [{ cle: "service", libelle: "État et essai", Icone: CloudSun, C: OngletService }, { cle: "messages", libelle: "Messages aux agriculteurs", Icone: Megaphone, C: OngletMessages }, { cle: "seuils", libelle: "Seuils d'alerte", Icone: SlidersHorizontal, C: OngletSeuils }];

export default function PageMeteo() {
  const { token, isSuperAdmin } = useAuth();
  const qc = useQueryClient();
  const [onglet, setOnglet] = useState("service");
  const { data, error } = useQuery(["meteo-admin", "etat"], () => _etatMeteo(token as string), { enabled: Boolean(token) });
  const agir = async (f: () => Promise<string>) => {
    try { message.success(await f()); await qc.invalidateQueries("meteo-admin"); return true; } catch (e: any) { message.error(e.message, 6); return false; }
  };
  const Contenu = ONGLETS.find((o) => o.cle === onglet)!.C;
  return (
    <div className="space-y-5 p-1">
      <div>
        <h1 className="text-[22px] font-extrabold text-slate-900">Météo</h1>
        <p className="text-[13px] text-slate-500">Prévisions et conseils donnés aux agriculteurs sur kivugreen.cd/meteo et sur WhatsApp.</p>
      </div>
      <div className="flex gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1">
        {ONGLETS.map((o) => (
          <button key={o.cle} onClick={() => setOnglet(o.cle)} aria-pressed={onglet === o.cle} className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-[13px] font-semibold transition ${onglet === o.cle ? "bg-white text-emerald-800 shadow-sm" : "text-slate-600 hover:text-slate-900"}`}><o.Icone className="h-4 w-4" />{o.libelle}</button>
        ))}
      </div>
      {data && token ? <Contenu e={data} token={token} admin={Boolean(isSuperAdmin)} agir={agir} /> : error ? <p className="text-[13px] font-semibold text-rose-700">{(error as Error).message}</p> : <div className="grid h-48 place-items-center"><Spin /></div>}
    </div>
  );
}
