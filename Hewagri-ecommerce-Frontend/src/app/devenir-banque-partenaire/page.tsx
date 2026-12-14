"use client";

import { useEffect, useState } from "react";
import { useToast } from "@/context";
import { useAppDispatch, useAppSelector } from "@/lib/hook";
import { demanderBanque, resetDemandeStatus } from "@/lib/redux/slices/bankSlice";
import TextInput from "@/components/Register/TextInput";

interface FormData {
  bank: string;
  email: string;
  phone: string;
  description: string;
}

const initialForm: FormData = { bank: "", email: "", phone: "", description: "" };

/**
 * Demande (ou renvoi de demande) de partenariat bancaire - à valider par le
 * super_admin (voir controller.banks.ts demande()). Formulaire volontairement
 * simple (contrairement à devenir-cooperative) : la création du compte de
 * connexion (PIN + SMS) se fait séparément, côté admin, après validation.
 */
const Page = () => {
  const notify = useToast();
  const dispatch = useAppDispatch();
  const { demandeStatus, demandeMessage } = useAppSelector((state) => state.bank);
  const [formData, setFormData] = useState<FormData>(initialForm);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const validate = () => {
    const err: Record<string, string> = {};
    if (!formData.bank.trim()) err.bank = "Le nom de la banque est requis";
    if (!formData.email.trim()) err.email = "L'email est requis";
    if (!formData.phone.trim()) err.phone = "Le téléphone est requis";
    setErrors(err);
    return Object.keys(err).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    dispatch(demanderBanque(formData));
  };

  useEffect(() => {
    if (demandeStatus === "succeeded") {
      notify("Votre demande de partenariat a été envoyée, elle sera examinée par notre équipe.", "success");
      setFormData(initialForm);
      dispatch(resetDemandeStatus());
    } else if (demandeStatus === "failed") {
      notify(demandeMessage || "Erreur lors de l'envoi de la demande.", "error");
      dispatch(resetDemandeStatus());
    }
  }, [demandeStatus, demandeMessage, notify, dispatch]);

  return (
    <main className="section-container p-5 md:p-10 lg:px-20 max-w-xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Devenir banque partenaire</h1>
        <p className="text-black/60 mt-1">
          Soumettez une demande de partenariat ; vous serez notifié(e) une fois
          votre demande validée. Vous pouvez renvoyer une nouvelle demande si
          la précédente a été rejetée.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <TextInput
          type="text"
          name="bank"
          id="bank"
          label="Nom de la banque"
          placeholder="Ex: Rawbank"
          value={formData.bank}
          error={errors.bank}
          onChange={handleChange}
        />
        <TextInput
          type="email"
          name="email"
          id="email"
          label="Email de contact"
          placeholder="contact@banque.cd"
          value={formData.email}
          error={errors.email}
          onChange={handleChange}
        />
        <TextInput
          type="tel"
          name="phone"
          id="phone"
          label="Téléphone"
          placeholder="+243..."
          value={formData.phone}
          error={errors.phone}
          onChange={handleChange}
        />
        <div>
          <label htmlFor="description" className="block text-[14px] font-medium text-dark mb-1">
            Description (optionnel)
          </label>
          <textarea
            id="description"
            name="description"
            rows={4}
            value={formData.description}
            onChange={handleChange}
            className="outline-none block w-full rounded-md border-0 py-1.5 text-dark shadow-sm ring-1 ring-inset ring-gray-300 placeholder:text-gray-400 focus:ring-2 focus:ring-inset focus:ring-primary-green text-[14px] px-4"
          />
        </div>

        <button
          type="submit"
          disabled={demandeStatus === "loading"}
          className="w-full bg-primary-green text-white font-semibold py-2.5 rounded-lg hover:bg-secondary-green disabled:opacity-50"
        >
          {demandeStatus === "loading" ? "Envoi en cours..." : "Envoyer la demande"}
        </button>
      </form>
    </main>
  );
};

export default Page;
