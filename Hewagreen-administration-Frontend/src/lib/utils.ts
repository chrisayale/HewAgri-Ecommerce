import { type ClassValue, clsx } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Adresse d'une image produit : une URL complète (photo libre du catalogue,
 * Unsplash…) est utilisée telle quelle ; un nom de fichier envoyé sur l'API
 * est préfixé par l'adresse de l'API, comme avant.
 */
export function urlImage(image: string | null | undefined, baseURL: string | undefined): string {
  const chemin = String(image ?? '').trim()
  if (/^(https?:)?\/\//i.test(chemin) || chemin.startsWith('data:')) return chemin
  return `${baseURL}/${chemin}`
}
