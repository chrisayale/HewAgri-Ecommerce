"use client";

import { useToast } from "@/context";
import { useAppDispatch, useAppSelector } from "@/lib/hook";
import {
  demanderCooperative,
  setCooperativeRequestStatus,
} from "@/lib/redux/slices/cooperativeRequestSlice";
import React, { useEffect, useState } from "react";
import TextInput from "@/components/Register/TextInput";

interface FormData {
  cooperative: string;
  sigle: string;
  phone: string;
  email: string;
  adresse: string;
  description: string;
  date_creation: string;
  nombre_membres_declares: string;
  pin: string;
  confirmPin: string;
}

const initialForm: FormData = {
  cooperative: "",
  sigle: "",
  phone: "",
  email: "",
  adresse: "",
  description: "",
  date_creation: "",
  nombre_membres_declares: "",
  pin: "",
  confirmPin: "",
};

// Mêmes règles que controller.cooperatives.ts validerMoyensPaiement() :
// Mobile Money 1 à 4 entrées obligatoires, comptes bancaires 0 à 4 facultatifs.
const OPERATEURS_MOBILE_MONEY = ["Airtel Money", "M-Pesa", "Orange Money", "Afrimoney"];

// Formes juridiques et pièces - Acte uniforme OHADA sur les sociétés
// coopératives et Manuel des procédures du SNCOOP (Registre des Sociétés
// Coopératives). Mêmes clés que le backend (helper.formalisation.ts).
const FORMES_JURIDIQUES = [
  { id: "scoops", label: "Société coopérative simplifiée (SCOOPS) - 5 membres min.", min: 5 },
  { id: "scoop_ca", label: "Société coopérative avec conseil d'administration (SCOOP-CA) - 15 membres min.", min: 15 },
  { id: "faitiere", label: "Société coopérative faîtière (union, fédération)", min: 0 },
  { id: "societe", label: "Société (SARL / SA) - ancien cadre", min: 0 },
  { id: "gie", label: "Groupement d'intérêt économique - ancien cadre", min: 0 },
  { id: "asbl_ong", label: "ASBL / ONG - ancien cadre", min: 0 },
];
const DOCUMENTS_LEGAUX: Record<string, string> = {
  certificat_rscoop: "Certificat d'immatriculation (RSCOOP / SNCOOP)",
  statuts: "Statuts",
  pv_ag_constitutive: "PV de l'assemblée générale constitutive",
  recepisse_depot_rscoop: "Récépissé de dépôt SNCOOP",
  attestation_reconnaissance: "Attestation de reconnaissance (autorité locale)",
  agrement_tutelle: "Agrément de tutelle",
  rccm: "RCCM",
  attestation_enregistrement: "Attestation d'enregistrement",
  arrete_ministeriel: "Arrêté ministériel",
  id_nat: "Id. Nat.",
};
const BANQUES_CONNUES = ["Equity BCDC", "Rawbank", "Trust Merchant Bank (TMB)", "FIBANK", "Ecobank"];

type MobileMoneyEntry = { operateur: string; numero: string; nom_compte: string };
type CompteBancaireEntry = { nom_compte: string; numero_compte: string; banque: string };

// Mêmes règles que validerComiteGestion/validerCulturesCultivees/
// validerParcellesCommunautaires côté backend.
const ROLES_COMITE = ["Président/Coordonnateur", "Vice-président/Vice-coordonnateur", "Secrétaire général", "Comptable/Trésorerie", "Conseiller/Conseillère", "Opérateur POS/Informaticien", "Autre"];
const CULTURES_CONNUES = ["Manioc", "Maïs", "Haricot", "Riz", "Café", "Cacao", "Banane", "Arachide", "Palmier à huile", "Légumes maraîchers"];
type ComiteEntry = { nom: string; role: string; autre_role?: string };
type ParcelleEntry = { code_parcelle: string; superficie_ha: string; adresse?: string; culture?: string };

const Page = () => {
  const notify = useToast();
  const dispatch = useAppDispatch();
  const { loading, status, message } = useAppSelector(
    (state) => state.cooperativeRequest
  );

  const [formData, setFormData] = useState<FormData>(initialForm);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [mobileMoney, setMobileMoney] = useState<MobileMoneyEntry[]>([{ operateur: "", numero: "", nom_compte: "" }]);
  const [comptesBancaires, setComptesBancaires] = useState<CompteBancaireEntry[]>([]);
  const [bankCustom, setBankCustom] = useState<Record<number, boolean>>({});
  const [comiteGestion, setComiteGestion] = useState<ComiteEntry[]>([]);
  const [culturesCultivees, setCulturesCultivees] = useState<string[]>([]);
  const [cultureLibre, setCultureLibre] = useState("");
  const [aParcellesCommunautaires, setAParcellesCommunautaires] = useState(false);
  const [parcellesCommunautaires, setParcellesCommunautaires] = useState<ParcelleEntry[]>([]);
  const [logo, setLogo] = useState<File | null>(null);
  const [isFormel, setIsFormel] = useState(false);
  const [formeJuridique, setFormeJuridique] = useState("");
  const [documentCategorie, setDocumentCategorie] = useState("");
  const [documentLegal, setDocumentLegal] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string>("");

  const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    setLogo(file);
    setLogoPreview(file ? URL.createObjectURL(file) : "");
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData({ ...formData, [name]: value });
    setErrors({ ...errors, [name]: "" });
  };

  const updateMobileMoney = (i: number, field: keyof MobileMoneyEntry, value: string) =>
    setMobileMoney((prev) => prev.map((m, idx) => (idx === i ? { ...m, [field]: value } : m)));
  const addMobileMoney = () => setMobileMoney((prev) => (prev.length < 4 ? [...prev, { operateur: "", numero: "", nom_compte: "" }] : prev));
  const removeMobileMoney = (i: number) => setMobileMoney((prev) => (prev.length > 1 ? prev.filter((_, idx) => idx !== i) : prev));

  const updateCompteBancaire = (i: number, field: keyof CompteBancaireEntry, value: string) =>
    setComptesBancaires((prev) => prev.map((c, idx) => (idx === i ? { ...c, [field]: value } : c)));
  const addCompteBancaire = () => setComptesBancaires((prev) => (prev.length < 4 ? [...prev, { nom_compte: "", numero_compte: "", banque: "" }] : prev));
  const removeCompteBancaire = (i: number) => setComptesBancaires((prev) => prev.filter((_, idx) => idx !== i));

  const updateComite = (i: number, field: keyof ComiteEntry, value: string) =>
    setComiteGestion((prev) => prev.map((m, idx) => (idx === i ? { ...m, [field]: value } : m)));
  const addComite = () => setComiteGestion((prev) => [...prev, { nom: "", role: "" }]);
  const removeComite = (i: number) => setComiteGestion((prev) => prev.filter((_, idx) => idx !== i));

  const toggleCulture = (culture: string) =>
    setCulturesCultivees((prev) => (prev.includes(culture) ? prev.filter((c) => c !== culture) : [...prev, culture]));
  const addCultureLibre = () => {
    if (cultureLibre.trim() && !culturesCultivees.includes(cultureLibre.trim())) {
      setCulturesCultivees((prev) => [...prev, cultureLibre.trim()]);
    }
    setCultureLibre("");
  };

  const updateParcelle = (i: number, field: keyof ParcelleEntry, value: string) =>
    setParcellesCommunautaires((prev) => prev.map((p, idx) => (idx === i ? { ...p, [field]: value } : p)));
  const addParcelle = () => setParcellesCommunautaires((prev) => [...prev, { code_parcelle: "", superficie_ha: "", adresse: "", culture: "" }]);
  const removeParcelle = (i: number) => setParcellesCommunautaires((prev) => prev.filter((_, idx) => idx !== i));

  const validate = () => {
    const e: Record<string, string> = {};
    if (!formData.cooperative) e.cooperative = "Le nom de la coopérative est requis";
    if (!formData.phone) e.phone = "Le téléphone est requis";
    if (!formData.adresse) e.adresse = "L'adresse est requise";
    // Code PIN optionnel - mais s'il est renseigné, il doit être valide et
    // confirmé (même règle que le backend : exactement 4 chiffres, voir
    // helper.passwords.ts isValidPin4).
    if (formData.pin || formData.confirmPin) {
      if (!/^\d{4}$/.test(formData.pin)) e.pin = "Le code PIN doit comporter exactement 4 chiffres";
      if (formData.pin !== formData.confirmPin) e.confirmPin = "Les codes PIN ne correspondent pas";
    }
    const forme = FORMES_JURIDIQUES.find((f) => f.id === formeJuridique);
    if (isFormel && !forme) e.forme_juridique = "Choisissez la forme juridique";
    else if (isFormel && forme && forme.min && formData.nombre_membres_declares && parseInt(formData.nombre_membres_declares) < forme.min) {
      e.forme_juridique = `Cette forme exige au moins ${forme.min} membres`;
    }
    if (!documentCategorie) e.document_legal = "Choisissez le type de document légal joint";
    else if (!documentLegal) e.document_legal = "Joignez au moins un document légal (PDF ou image)";
    else if (documentLegal.size > 10 * 1024 * 1024) e.document_legal = "Le document dépasse 10 Mo";
    if (mobileMoney.length < 1 || mobileMoney.length > 4 || mobileMoney.some((m) => !m.operateur || !m.numero || !m.nom_compte)) {
      e.mobile_money = "Au moins 1 moyen Mobile Money complet (opérateur, numéro, nom du compte) est requis (max 4)";
    }
    if (comptesBancaires.length > 4 || comptesBancaires.some((c) => !c.nom_compte || !c.numero_compte || !c.banque)) {
      e.comptes_bancaires = "Chaque compte bancaire doit être complet (nom, numéro, banque), maximum 4";
    }
    if (comiteGestion.some((m) => !m.nom || !m.role || (m.role === "Autre" && !m.autre_role))) {
      e.comite_gestion = "Chaque membre du comité doit avoir un nom et un rôle (préciser si 'Autre')";
    }
    if (culturesCultivees.some((c) => !c.trim())) {
      e.cultures_cultivees = "Les cultures renseignées ne doivent pas être vides";
    }
    if (aParcellesCommunautaires && (parcellesCommunautaires.length < 1 || parcellesCommunautaires.some((p) => !p.code_parcelle || !p.superficie_ha || isNaN(parseFloat(p.superficie_ha))))) {
      e.parcelles_communautaires = "Renseignez au moins une parcelle communautaire complète (code/nom, superficie en ha)";
    }
    return e;
  };

  const handleSubmit = (ev: React.FormEvent) => {
    ev.preventDefault();
    const validationErrors = validate();
    if (Object.keys(validationErrors).some((k) => validationErrors[k])) {
      setErrors(validationErrors);
      return;
    }
    const { confirmPin, ...payload } = formData;
    const champs = {
      ...payload,
      mobile_money: mobileMoney,
      comptes_bancaires: comptesBancaires,
      comite_gestion: comiteGestion,
      cultures_cultivees: culturesCultivees,
      a_parcelles_communautaires: aParcellesCommunautaires,
      parcelles_communautaires: aParcellesCommunautaires ? parcellesCommunautaires : [],
      isformel: isFormel ? 1 : 0,
      ...(isFormel ? { forme_juridique: formeJuridique } : {}),
      document_categorie: documentCategorie,
    };

    // Toujours en multipart : le document légal est obligatoire (logo
    // facultatif) - les champs objets/tableaux sont JSON-stringifiés, lus
    // côté backend via parseJSONField().
    const formDataToSend = new FormData();
    Object.entries(champs).forEach(([key, value]) => {
      formDataToSend.append(key, typeof value === "object" ? JSON.stringify(value) : String(value ?? ""));
    });
    if (documentLegal) formDataToSend.append("document", documentLegal);
    if (logo) formDataToSend.append("logo", logo);
    dispatch(demanderCooperative(formDataToSend));
  };

  useEffect(() => {
    if (status === 200 && !loading) {
      notify(
        "Demande envoyée ! Elle sera activée après validation par un administrateur.",
        "success"
      );
      setFormData(initialForm);
      setMobileMoney([{ operateur: "", numero: "", nom_compte: "" }]);
      setComptesBancaires([]);
      setComiteGestion([]);
      setCulturesCultivees([]);
      setAParcellesCommunautaires(false);
      setParcellesCommunautaires([]);
      setLogo(null);
      setLogoPreview("");
      setIsFormel(false);
      setFormeJuridique("");
      setDocumentCategorie("");
      setDocumentLegal(null);
      dispatch(setCooperativeRequestStatus(null));
    } else if (status && status !== 200 && !loading) {
      notify(message || "Une erreur est survenue lors de l'envoi de la demande.", "error");
      dispatch(setCooperativeRequestStatus(null));
    }
  }, [status, loading, message, notify, dispatch]);

  return (
    <main className="relative w-full mx-auto">
      <div className="w-full max-w-xl mx-auto p-8 rounded-lg">
        <h1 className="text-[22px] font-semibold mb-2 text-dark">
          Devenir une coopérative
        </h1>
        <p className="text-sm text-gray-500 mb-6">
          Cette demande ne crée pas immédiatement une coopérative active :
          elle sera examinée et validée par un administrateur avant toute
          activation.
        </p>

        <form className="space-y-5" onSubmit={handleSubmit}>
          <div className="flex flex-col items-center gap-2">
            {logoPreview && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logoPreview} alt="Logo" className="w-20 h-20 rounded-full object-cover border" />
            )}
            <label className="text-sm font-medium text-secondary-green cursor-pointer">
              {logo ? "Changer le logo" : "Ajouter un logo (facultatif)"}
              <input type="file" accept="image/*" className="hidden" onChange={handleLogoChange} />
            </label>
          </div>
          <TextInput
            type="text"
            error={errors.cooperative}
            required
            name="cooperative"
            id="cooperative"
            value={formData.cooperative}
            onChange={handleChange}
            label="Nom de la coopérative"
            placeholder="Ex: Coopérative des Agriculteurs de Goma"
          />
          <TextInput
            type="text"
            error={errors.sigle}
            name="sigle"
            id="sigle"
            value={formData.sigle}
            onChange={handleChange}
            label="Sigle"
            placeholder="Ex: CAG"
          />
          <TextInput
            type="text"
            error={errors.phone}
            required
            name="phone"
            id="phone"
            value={formData.phone}
            onChange={handleChange}
            label="Téléphone"
            placeholder="Entrer le numéro de téléphone"
          />
          <TextInput
            type="email"
            error={errors.email}
            name="email"
            id="email"
            value={formData.email}
            onChange={handleChange}
            label="Email"
            placeholder="Entrer l'email"
          />
          <TextInput
            type="text"
            error={errors.adresse}
            required
            name="adresse"
            id="adresse"
            value={formData.adresse}
            onChange={handleChange}
            label="Adresse"
            placeholder="Entrer l'adresse"
          />
          <TextInput
            type="text"
            error={errors.description}
            name="description"
            id="description"
            value={formData.description}
            onChange={handleChange}
            label="Description"
            placeholder="Activité, produits, zone couverte..."
          />
          <TextInput
            type="date"
            error={errors.date_creation}
            name="date_creation"
            id="date_creation"
            value={formData.date_creation}
            onChange={handleChange}
            label="Date de création réelle de la coopérative"
          />
          <TextInput
            type="number"
            error={errors.nombre_membres_declares}
            name="nombre_membres_declares"
            id="nombre_membres_declares"
            value={formData.nombre_membres_declares}
            onChange={handleChange}
            label="Nombre de membres déclarés"
            placeholder="Ex: 42"
          />
          <TextInput
            type="password"
            error={errors.pin}
            name="pin"
            id="pin"
            value={formData.pin}
            onChange={handleChange}
            label="Code PIN (4 chiffres, optionnel)"
            placeholder="1234"
            maxLength={4}
          />
          <TextInput
            type="password"
            error={errors.confirmPin}
            name="confirmPin"
            id="confirmPin"
            value={formData.confirmPin}
            onChange={handleChange}
            label="Confirmer le code PIN"
            placeholder="1234"
            maxLength={4}
          />

          {/* Statut juridique + document légal OBLIGATOIRE (au moins un ; les
              autres pièces s'ajoutent ensuite depuis l'espace coopérative). */}
          <div className="border-t pt-5">
            <h2 className="text-[16px] font-semibold text-dark mb-2">
              Statut juridique et document légal <span className="text-red-600">*</span>
            </h2>
            <label className="flex items-center gap-2 text-sm mb-3">
              <input type="checkbox" checked={isFormel} onChange={(e) => { setIsFormel(e.target.checked); if (!e.target.checked) setFormeJuridique(""); }} />
              La coopérative est immatriculée (ou en cours) au Registre des Sociétés Coopératives
            </label>
            {isFormel && (
              <select className="border rounded p-2 w-full mb-2" value={formeJuridique} onChange={(e) => setFormeJuridique(e.target.value)}>
                <option value="">Forme juridique</option>
                {FORMES_JURIDIQUES.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
              </select>
            )}
            {errors.forme_juridique && <p className="text-red-600 text-sm mb-2">{errors.forme_juridique}</p>}
            <select className="border rounded p-2 w-full mb-2" value={documentCategorie} onChange={(e) => setDocumentCategorie(e.target.value)}>
              <option value="">Type du document joint</option>
              {Object.entries(DOCUMENTS_LEGAUX)
                .filter(([k]) => isFormel || ["attestation_reconnaissance", "pv_ag_constitutive", "statuts", "recepisse_depot_rscoop"].includes(k))
                .map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <label className="flex items-center justify-between gap-3 border border-dashed rounded p-3 cursor-pointer text-sm">
              <span className="truncate">{documentLegal ? documentLegal.name : "Joindre le document (PDF, JPG, PNG, WEBP - 10 Mo max.)"}</span>
              <span className="text-primary-green font-medium shrink-0">{documentLegal ? "Changer" : "Parcourir"}</span>
              <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => setDocumentLegal(e.target.files?.[0] || null)} />
            </label>
            {errors.document_legal && <p className="text-red-600 text-sm mt-2">{errors.document_legal}</p>}
            <p className="text-xs text-gray-500 mt-2">
              Un document suffit pour déposer la demande. Les autres pièces (statuts, PV de l&apos;AG constitutive, liste des coopérateurs,
              certificat SNCOOP…) s&apos;ajoutent ensuite et améliorent la cote de formalisation.
            </p>
          </div>

          {/* Moyens de paiement Mobile Money - obligatoire, 1 à 4 entrées */}
          <div className="border-t pt-5">
            <div className="flex justify-between items-center mb-2">
              <h2 className="text-[16px] font-semibold text-dark">
                Moyens de paiement Mobile Money <span className="text-red-600">*</span>
              </h2>
              {mobileMoney.length < 4 && (
                <button type="button" onClick={addMobileMoney} className="text-sm text-primary-green underline">
                  + Ajouter
                </button>
              )}
            </div>
            {errors.mobile_money && <p className="text-red-600 text-sm mb-2">{errors.mobile_money}</p>}
            {mobileMoney.map((m, i) => (
              <div key={i} className="flex flex-col sm:flex-row gap-2 mb-2">
                <select
                  className="border rounded p-2 flex-1"
                  value={m.operateur}
                  onChange={(e) => updateMobileMoney(i, "operateur", e.target.value)}
                >
                  <option value="">Opérateur...</option>
                  {OPERATEURS_MOBILE_MONEY.map((op) => (
                    <option key={op} value={op}>{op}</option>
                  ))}
                </select>
                <input
                  className="border rounded p-2 flex-1"
                  placeholder="Numéro Mobile Money"
                  value={m.numero}
                  onChange={(e) => updateMobileMoney(i, "numero", e.target.value)}
                />
                <input
                  className="border rounded p-2 flex-1"
                  placeholder="Nom du compte"
                  value={m.nom_compte}
                  onChange={(e) => updateMobileMoney(i, "nom_compte", e.target.value)}
                />
                {mobileMoney.length > 1 && (
                  <button type="button" onClick={() => removeMobileMoney(i)} className="text-red-600 text-sm">Retirer</button>
                )}
              </div>
            ))}
          </div>

          {/* Comptes bancaires - facultatif, 0 à 4 entrées */}
          <div className="border-t pt-5">
            <div className="flex justify-between items-center mb-2">
              <h2 className="text-[16px] font-semibold text-dark">Comptes bancaires (facultatif)</h2>
              {comptesBancaires.length < 4 && (
                <button type="button" onClick={addCompteBancaire} className="text-sm text-primary-green underline">
                  + Ajouter
                </button>
              )}
            </div>
            {errors.comptes_bancaires && <p className="text-red-600 text-sm mb-2">{errors.comptes_bancaires}</p>}
            {comptesBancaires.map((c, i) => (
              <div key={i} className="flex flex-col sm:flex-row gap-2 mb-2">
                <input
                  className="border rounded p-2 flex-1"
                  placeholder="Nom du compte"
                  value={c.nom_compte}
                  onChange={(e) => updateCompteBancaire(i, "nom_compte", e.target.value)}
                />
                <input
                  className="border rounded p-2 flex-1"
                  placeholder="Numéro de compte"
                  value={c.numero_compte}
                  onChange={(e) => updateCompteBancaire(i, "numero_compte", e.target.value)}
                />
                {!bankCustom[i] ? (
                  <select
                    className="border rounded p-2 flex-1"
                    value={BANQUES_CONNUES.includes(c.banque) ? c.banque : ""}
                    onChange={(e) => {
                      if (e.target.value === "__autre__") setBankCustom((p) => ({ ...p, [i]: true }));
                      else updateCompteBancaire(i, "banque", e.target.value);
                    }}
                  >
                    <option value="">Banque...</option>
                    {BANQUES_CONNUES.map((b) => (
                      <option key={b} value={b}>{b}</option>
                    ))}
                    <option value="__autre__">Autre (saisir)...</option>
                  </select>
                ) : (
                  <input
                    className="border rounded p-2 flex-1"
                    placeholder="Nom de la banque"
                    value={c.banque}
                    onChange={(e) => updateCompteBancaire(i, "banque", e.target.value)}
                  />
                )}
                <button type="button" onClick={() => removeCompteBancaire(i)} className="text-red-600 text-sm">Retirer</button>
              </div>
            ))}
          </div>

          {/* Comité de gestion */}
          <div className="border-t pt-5">
            <div className="flex justify-between items-center mb-2">
              <h2 className="text-[16px] font-semibold text-dark">Comité de gestion</h2>
              <button type="button" onClick={addComite} className="text-sm text-primary-green underline">+ Ajouter un membre</button>
            </div>
            {errors.comite_gestion && <p className="text-red-600 text-sm mb-2">{errors.comite_gestion}</p>}
            {comiteGestion.map((m, i) => (
              <div key={i} className="flex flex-col sm:flex-row gap-2 mb-2">
                <input
                  className="border rounded p-2 flex-1"
                  placeholder="Nom"
                  value={m.nom}
                  onChange={(e) => updateComite(i, "nom", e.target.value)}
                />
                <select
                  className="border rounded p-2 flex-1"
                  value={m.role}
                  onChange={(e) => updateComite(i, "role", e.target.value)}
                >
                  <option value="">Rôle...</option>
                  {ROLES_COMITE.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
                {m.role === "Autre" && (
                  <input
                    className="border rounded p-2 flex-1"
                    placeholder="Préciser le rôle"
                    value={m.autre_role || ""}
                    onChange={(e) => updateComite(i, "autre_role", e.target.value)}
                  />
                )}
                <button type="button" onClick={() => removeComite(i)} className="text-red-600 text-sm">Retirer</button>
              </div>
            ))}
          </div>

          {/* Cultures cultivées par les membres */}
          <div className="border-t pt-5">
            <h2 className="text-[16px] font-semibold text-dark mb-2">Cultures cultivées par les membres</h2>
            {errors.cultures_cultivees && <p className="text-red-600 text-sm mb-2">{errors.cultures_cultivees}</p>}
            <div className="flex gap-2 flex-wrap mb-3">
              {CULTURES_CONNUES.map((c) => (
                <button
                  type="button"
                  key={c}
                  onClick={() => toggleCulture(c)}
                  className={`text-sm px-3 py-1 rounded-full border ${culturesCultivees.includes(c) ? "bg-green-600 text-white border-green-600" : "border-gray-300 text-gray-700"}`}
                >
                  {c}
                </button>
              ))}
              {culturesCultivees.filter((c) => !CULTURES_CONNUES.includes(c)).map((c) => (
                <span key={c} className="text-sm px-3 py-1 rounded-full bg-green-600 text-white flex items-center gap-1">
                  {c}
                  <button type="button" onClick={() => toggleCulture(c)}>&times;</button>
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                className="border rounded p-2 flex-1"
                placeholder="Autre culture..."
                value={cultureLibre}
                onChange={(e) => setCultureLibre(e.target.value)}
              />
              <button type="button" onClick={addCultureLibre} className="text-sm text-primary-green underline">+ Ajouter</button>
            </div>
          </div>

          {/* Parcelles/champs communautaires */}
          <div className="border-t pt-5">
            <h2 className="text-[16px] font-semibold text-dark mb-2">
              La coopérative possède-t-elle des parcelles/champs communautaires (achetés par la coopérative) ?
            </h2>
            <div className="flex gap-4 mb-3">
              <label className="flex items-center gap-1">
                <input type="radio" checked={aParcellesCommunautaires} onChange={() => setAParcellesCommunautaires(true)} /> Oui
              </label>
              <label className="flex items-center gap-1">
                <input
                  type="radio"
                  checked={!aParcellesCommunautaires}
                  onChange={() => { setAParcellesCommunautaires(false); setParcellesCommunautaires([]); }}
                /> Non
              </label>
            </div>
            {errors.parcelles_communautaires && <p className="text-red-600 text-sm mb-2">{errors.parcelles_communautaires}</p>}
            {aParcellesCommunautaires && (
              <>
                <div className="flex justify-end mb-2">
                  <button type="button" onClick={addParcelle} className="text-sm text-primary-green underline">+ Ajouter une parcelle</button>
                </div>
                {parcellesCommunautaires.map((p, i) => (
                  <div key={i} className="flex flex-col sm:flex-row gap-2 mb-2">
                    <input
                      className="border rounded p-2 flex-1"
                      placeholder="Code/nom de la parcelle"
                      value={p.code_parcelle}
                      onChange={(e) => updateParcelle(i, "code_parcelle", e.target.value)}
                    />
                    <input
                      className="border rounded p-2 flex-1"
                      placeholder="Superficie (ha)"
                      type="number"
                      value={p.superficie_ha}
                      onChange={(e) => updateParcelle(i, "superficie_ha", e.target.value)}
                    />
                    <input
                      className="border rounded p-2 flex-1"
                      placeholder="Adresse/localisation"
                      value={p.adresse}
                      onChange={(e) => updateParcelle(i, "adresse", e.target.value)}
                    />
                    <input
                      className="border rounded p-2 flex-1"
                      placeholder="Culture"
                      value={p.culture}
                      onChange={(e) => updateParcelle(i, "culture", e.target.value)}
                    />
                    <button type="button" onClick={() => removeParcelle(i)} className="text-red-600 text-sm">Retirer</button>
                  </div>
                ))}
              </>
            )}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-green-500 hover:bg-green-600 text-white py-2 px-4 rounded disabled:opacity-50"
          >
            {loading ? "Envoi en cours..." : "Soumettre la demande"}
          </button>
        </form>
      </div>
    </main>
  );
};

export default Page;
