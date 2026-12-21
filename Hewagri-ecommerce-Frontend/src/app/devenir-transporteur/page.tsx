import { redirect } from "next/navigation";

/**
 * L'ancienne page « Devenir transporteur » renvoie vers le formulaire de
 * l'espace transporteur (trajets et prix par kg ou par sac), seule version
 * maintenue : les liens existants vers cette adresse continuent de marcher.
 */
export default function Page() {
  redirect("/espace-transporteur#demande");
}
