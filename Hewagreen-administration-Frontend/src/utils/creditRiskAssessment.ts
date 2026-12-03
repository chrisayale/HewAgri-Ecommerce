/**
 * Utilitaire d'évaluation du risque de crédit agricole
 * Calcule le ratio Crédit / CA * 100 et détermine le niveau de risque
 */

export interface CreditRiskAssessmentResult {
  ratio: number;                    // Ratio en pourcentage (Crédit / CA * 100)
  riskLevel: 'Faible' | 'Acceptable' | 'Élevé';  // Niveau de risque
  label: string;                    // Description courte
  analysis: string;                 // Analyse détaillée
  color: string;                    // Couleur pour l'affichage (hex ou classe CSS)
  badgeColor: 'success' | 'warning' | 'danger';  // Couleur du badge NextUI
}

export interface CreditRiskInput {
  totalCreditAmount: number;        // Montant total des crédits
  totalRevenue: number;             // Chiffre d'affaires total (CA)
}

/**
 * Calcule l'évaluation du risque de crédit basée sur le ratio Crédit/CA
 *
 * Grille d'évaluation :
 * - < 30% : Faible - "Très bon dossier. Le prêt pèse peu sur les recettes de la récolte."
 * - 30% - 50% : Acceptable - "Dossier équilibré, à condition que les autres dépenses du ménage soient maîtrisées."
 * - > 50% : Élevé - "Risque de défaut de paiement élevé : plus de la moitié des ventes part dans le remboursement du seul capital."
 *
 * @param input - Objet contenant totalCreditAmount et totalRevenue
 * @returns Résultat de l'évaluation avec ratio, niveau de risque et analyse
 */
export function assessCreditRisk(input: CreditRiskInput): CreditRiskAssessmentResult {
  const { totalCreditAmount, totalRevenue } = input;

  // Protection contre les valeurs nulles, undefined, NaN ou CA <= 0
  const safeCreditAmount = Number.isFinite(totalCreditAmount) ? Math.max(0, totalCreditAmount) : 0;
  const safeRevenue = Number.isFinite(totalRevenue) ? Math.max(0, totalRevenue) : 0;

  // Si CA <= 0, on ne peut pas calculer le ratio (retourne un état par défaut sécurisé)
  if (safeRevenue <= 0) {
    return {
      ratio: 0,
      riskLevel: 'Faible',
      label: 'Non calculable (CA ≤ 0)',
      analysis: 'Impossible d\'évaluer le risque : le chiffre d\'affaires est nul ou négatif.',
      color: '#6B7280', // gris
      badgeColor: 'success', // Utiliser 'success' comme défaut pour le type
    };
  }

  // Calcul du ratio : Crédit / CA * 100
  const ratio = (safeCreditAmount / safeRevenue) * 100;

  // Détermination du niveau de risque selon la grille
  if (ratio < 30) {
    return {
      ratio,
      riskLevel: 'Faible',
      label: 'Faible (< 30%)',
      analysis: 'Très bon dossier. Le prêt pèse peu sur les recettes de la récolte.',
      color: '#16A34A', // vert
      badgeColor: 'success',
    };
  } else if (ratio <= 50) {
    return {
      ratio,
      riskLevel: 'Acceptable',
      label: 'Acceptable (30% - 50%)',
      analysis: 'Dossier équilibré, à condition que les autres dépenses du ménage soient maîtrisées.',
      color: '#F59E0B', // orange/jaune
      badgeColor: 'warning',
    };
  } else {
    return {
      ratio,
      riskLevel: 'Élevé',
      label: 'Élevé (> 50%)',
      analysis: 'Risque de défaut de paiement élevé : plus de la moitié des ventes part dans le remboursement du seul capital.',
      color: '#DC2626', // rouge
      badgeColor: 'danger',
    };
  }
}

/**
 * Version simplifiée qui accepte directement les deux nombres
 */
export function calculateCreditRiskRatio(totalCreditAmount: number, totalRevenue: number): CreditRiskAssessmentResult {
  return assessCreditRisk({ totalCreditAmount, totalRevenue });
}

/**
 * Formate le ratio pour l'affichage (avec 1 décimale)
 */
export function formatCreditRiskRatio(ratio: number): string {
  if (!Number.isFinite(ratio)) return '0.0%';
  return `${ratio.toFixed(1)}%`;
}