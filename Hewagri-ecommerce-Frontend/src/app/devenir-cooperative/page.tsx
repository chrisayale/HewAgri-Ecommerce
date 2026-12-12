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

const Page = () => {
  const notify = useToast();
  const dispatch = useAppDispatch();
  const { loading, status, message } = useAppSelector(
    (state) => state.cooperativeRequest
  );

  const [formData, setFormData] = useState<FormData>(initialForm);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData({ ...formData, [name]: value });
    setErrors({ ...errors, [name]: "" });
  };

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
    dispatch(demanderCooperative(payload));
  };

  useEffect(() => {
    if (status === 200 && !loading) {
      notify(
        "Demande envoyée ! Elle sera activée après validation par un administrateur.",
        "success"
      );
      setFormData(initialForm);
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
