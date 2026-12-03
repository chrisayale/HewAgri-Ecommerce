"use client";

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Button,
  Card,
  Tabs,
  Tab,
  Input,
  Avatar,
  Badge,
  Tooltip,
} from "@nextui-org/react";
import { Table } from "antd";
import {
  DownloadIcon,
  CalendarIcon,
  UserIcon,
  PackageIcon,
  DollarSignIcon,
  TrendingUpIcon,
  XIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CreditCardIcon,
  BarChartIcon,
} from "lucide-react";
import { toast as sonnerToast } from 'sonner';
import { format, parseISO, startOfMonth, endOfMonth, subMonths, addMonths, startOfWeek, endOfWeek, subWeeks, addWeeks, startOfYear, endOfYear, subYears, addYears } from 'date-fns';
import { fr } from 'date-fns/locale';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import 'jspdf-autotable';
import { _loadStatistiqueByMember, _loadApprovisionnementByMember } from '@/controller/tanstack/statistiquebanque/statistiquebanque.service';
import { _loadAllCreditsByMember } from '@/controller/tanstack/credibank/getCreditBank.service';
import { _taux } from '@/controller/tanstack/taux/getTaux.service';
import useAuth from '@/controller/hooks/useAuth';
import { useToast } from '@/components/ui/use-toast';
import { ResponseAgriculteur, UIApprovisionnement, ResponseCredits, ResponseTaux } from '@/types';
import { assessCreditRisk, CreditRiskAssessmentResult } from '@/utils/creditRiskAssessment';

interface SalesHistoryItem {
  id: number;
  transaction: string;
  qte: number;
  prix_total: number;
  currency: string;
  createdAt: string;
  __tbl_ecom_produit: {
    produit: string;
    image: string;
  };
  __tbl_ecom_unitesmesure: {
    unity: string;
  };
  __tbl_ecom_typelivraison: {
    type: string;
  };
}

interface ProductionHistoryItem {
  id: number;
  date_production: string;
  qte: number;
  TblEcomProduitId: number;
  TblEcomCategoryId: number;
  TblEcomUnitesmesureId: number;
  TblEcomCooperativeId: number;
  createdAt: string;
  __tbl_ecom_cooperative: {
    cooperative: string;
    phone: string;
  };
  __tbl_ecom_produit: {
    produit: string;
  };
  __tbl_ecom_category: {
    category: string;
  };
  __tbl_ecom_unitesmesure: {
    unity: string;
    equival_kgs: number;
  };
}

interface CreditItem {
  id: number;
  montant: number;
  currency: string;
  motif: string;
  status: number;
  periode_remboursement: number;
  createdAt: string;
  __tbl_ecom_bank?: {
    bank: string;
  };
}

interface KPIData {
  totalSalesRevenue: number;
  totalSalesRevenueCDF: number;
  totalSalesRevenueUSD: number;
  salesCount: number;
  productionVolume: number;
  averageBasket: number;
  totalCreditsAmount: number;
  totalCreditsCDF: number;
  totalCreditsUSD: number;
  creditsCount: number;
  revenueToCreditRatio: number; // Ratio Crédit / CA * 100 (consolidé en CDF)
  creditRiskAssessment: CreditRiskAssessmentResult | null;
  exchangeRate: number; // 1 USD = X CDF
}

interface DateRange {
  start: Date | null;
  end: Date | null;
}

type PeriodPreset = 'week' | 'month' | '3months' | '6months' | 'quarter' | 'year' | 'all' | 'custom';
type CurrencyFilter = 'all' | 'CDF' | 'USD';

const GREEN_THEME = {
  primary: '#1E4620',
  secondary: '#2E6B31',
  light: '#E8F5E9',
  accent: '#4CAF50',
};

/**
 * Safely parse ISO date string and format it.
 * Returns "—" if the input is undefined, null, or empty.
 */
const safeFormatDate = (dateString: string | undefined | null, formatStr: string = 'dd/MM/yyyy HH:mm'): string => {
  if (!dateString) return '—';
  try {
    return format(parseISO(dateString), formatStr, { locale: fr });
  } catch {
    return '—';
  }
};

/**
 * Safely parse ISO date string for date-fns comparison.
 * Returns null if the input is undefined, null, or empty.
 */
const safeParseISO = (dateString: string | undefined | null): Date | null => {
  if (!dateString) return null;
  try {
    return parseISO(dateString);
  } catch {
    return null;
  }
};

const periodLabels: Record<PeriodPreset, string> = {
  week: 'Cette semaine',
  month: 'Ce mois',
  '3months': '3 derniers mois',
  '6months': '6 derniers mois',
  quarter: 'Ce trimestre',
  year: 'Cette année',
  all: 'Tout l\'historique',
  custom: 'Période personnalisée',
};

export interface MemberHistoryDrawerProps {
  memberId: string;
  memberName: string;
  memberAvatar?: string;
  isOpen: boolean;
  onClose: () => void;
}

const MemberHistoryDrawer: React.FC<MemberHistoryDrawerProps> = ({
  memberId,
  memberName,
  memberAvatar,
  isOpen,
  onClose,
}) => {
  const { token } = useAuth();
  const [activeTab, setActiveTab] = useState<'sales' | 'productions' | 'credits'>('sales');
  const [dateRange, setDateRange] = useState<DateRange>({ start: null, end: null });
  const [periodPreset, setPeriodPreset] = useState<PeriodPreset>('month');
  const [salesData, setSalesData] = useState<SalesHistoryItem[]>([]);
  const [productionData, setProductionData] = useState<ProductionHistoryItem[]>([]);
  const [creditsData, setCreditsData] = useState<CreditItem[]>([]);
  const [isLoadingSales, setIsLoadingSales] = useState(false);
  const [isLoadingProductions, setIsLoadingProductions] = useState(false);
  const [isLoadingCredits, setIsLoadingCredits] = useState(false);
  const [exchangeRate, setExchangeRate] = useState<number>(2800); // Fallback 1 USD = 2800 CDF
  const [isLoadingExchangeRate, setIsLoadingExchangeRate] = useState(true);
  const [currencyFilter, setCurrencyFilter] = useState<CurrencyFilter>('all');
  const [kpiData, setKpiData] = useState<KPIData>({
    totalSalesRevenue: 0,
    totalSalesRevenueCDF: 0,
    totalSalesRevenueUSD: 0,
    salesCount: 0,
    productionVolume: 0,
    averageBasket: 0,
    totalCreditsAmount: 0,
    totalCreditsCDF: 0,
    totalCreditsUSD: 0,
    creditsCount: 0,
    revenueToCreditRatio: 0,
    creditRiskAssessment: null,
    exchangeRate: 2800,
  });
  const [isOpenState, setIsOpenState] = useState(isOpen);

  useEffect(() => {
    setIsOpenState(isOpen);
  }, [isOpen]);

  const fetchData = useCallback(async () => {
    if (!token || !memberId) return;

    setIsLoadingSales(true);
    setIsLoadingProductions(true);
    setIsLoadingCredits(true);
    setIsLoadingExchangeRate(true);

    try {
      const [salesResponse, productionResponse, creditsResponse, tauxResponse] = await Promise.all([
        _loadStatistiqueByMember(token, memberId),
        _loadApprovisionnementByMember(token, memberId),
        _loadAllCreditsByMember(token, memberId),
        _taux(token),
      ]);

      if (salesResponse?.data?.rows) {
        const sales = salesResponse.data.rows as unknown as SalesHistoryItem[];
        setSalesData(sales);
      }

      if (productionResponse?.data?.rows) {
        const productions = productionResponse.data.rows as unknown as ProductionHistoryItem[];
        setProductionData(productions);
      }

      if (creditsResponse?.data?.rows) {
        const credits = creditsResponse.data.rows as unknown as CreditItem[];
        setCreditsData(credits);
      }

      // Récupérer le taux de change
      if (tauxResponse?.data?.taux_change) {
        const rate = Number(tauxResponse.data.taux_change);
        if (!isNaN(rate) && rate > 0) {
          setExchangeRate(rate);
        }
      }
    } catch (error) {
      console.error('Error fetching member history:', error);
      sonnerToast.error('Impossible de charger l\'historique du membre');
    } finally {
      setIsLoadingSales(false);
      setIsLoadingProductions(false);
      setIsLoadingCredits(false);
      setIsLoadingExchangeRate(false);
    }
  }, [token, memberId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Filtrer les ventes par devise
  const filteredSalesByCurrency = useMemo(() => {
    let result = salesData;
    if (dateRange.start || dateRange.end) {
      result = result.filter(item => {
        const itemDate = safeParseISO(item.createdAt);
        if (!itemDate) return false;
        if (dateRange.start && itemDate < dateRange.start) return false;
        if (dateRange.end && itemDate > dateRange.end) return false;
        return true;
      });
    }
    if (currencyFilter !== 'all') {
      result = result.filter(item => item.currency === currencyFilter);
    }
    return result;
  }, [salesData, dateRange, currencyFilter]);

  // Filtrer les crédits par devise
  const filteredCreditsByCurrency = useMemo(() => {
    let result = creditsData;
    if (currencyFilter !== 'all') {
      result = result.filter(item => item.currency === currencyFilter);
    }
    return result;
  }, [creditsData, currencyFilter]);

  const filteredProductions = useMemo(() => {
    if (!dateRange.start && !dateRange.end) return productionData;
    return productionData.filter(item => {
      const itemDate = safeParseISO(item.date_production);
      if (!itemDate) return false;
      if (dateRange.start && itemDate < dateRange.start) return false;
      if (dateRange.end && itemDate > dateRange.end) return false;
      return true;
    });
  }, [productionData, dateRange]);

  useEffect(() => {
    // Calculer le CA total par devise
    const totalSalesRevenueCDF = filteredSalesByCurrency
      .filter(item => item.currency === 'CDF')
      .reduce((sum, item) => sum + (item.prix_total || 0), 0);
    const totalSalesRevenueUSD = filteredSalesByCurrency
      .filter(item => item.currency === 'USD')
      .reduce((sum, item) => sum + (item.prix_total || 0), 0);

    // CA consolidé en CDF (CDF + USD * taux)
    const totalSalesRevenueConsolidated = totalSalesRevenueCDF + (totalSalesRevenueUSD * exchangeRate);
    const salesCount = filteredSalesByCurrency.length;
    const productionVolume = filteredProductions.reduce((sum, item) => sum + (item.qte || 0), 0);
    const averageBasket = salesCount > 0 ? totalSalesRevenueConsolidated / salesCount : 0;

    // Calculer le total des crédits séparément par devise (tous les crédits, pas filtrés par période)
    const totalCreditsCDF = creditsData
      .filter(credit => credit.currency === 'CDF')
      .reduce((sum, credit) => sum + (credit.montant || 0), 0);
    const totalCreditsUSD = creditsData
      .filter(credit => credit.currency === 'USD')
      .reduce((sum, credit) => sum + (credit.montant || 0), 0);

    // Crédits consolidés en CDF
    const totalCreditsConsolidated = totalCreditsCDF + (totalCreditsUSD * exchangeRate);
    const creditsCount = creditsData.length;

    // Vrai ratio de décision : Ratio Crédit / CA * 100 (tous consolidés en CDF)
    const creditToRevenueRatio = totalSalesRevenueConsolidated > 0 ? (totalCreditsConsolidated / totalSalesRevenueConsolidated) * 100 : 0;

    // Évaluation du risque de crédit : Ratio Crédit / CA * 100
    const creditRiskAssessment = assessCreditRisk({
      totalCreditAmount: totalCreditsConsolidated,
      totalRevenue: totalSalesRevenueConsolidated,
    });

    setKpiData({
      totalSalesRevenue: totalSalesRevenueConsolidated,
      totalSalesRevenueCDF,
      totalSalesRevenueUSD,
      salesCount,
      productionVolume,
      averageBasket,
      totalCreditsAmount: totalCreditsConsolidated,
      totalCreditsCDF,
      totalCreditsUSD,
      creditsCount,
      revenueToCreditRatio: creditToRevenueRatio,
      creditRiskAssessment,
      exchangeRate,
    });
  }, [filteredSalesByCurrency, filteredProductions, creditsData, exchangeRate, currencyFilter]);

  const handlePeriodPreset = (preset: PeriodPreset) => {
    setPeriodPreset(preset);
    const now = new Date();
    let start: Date | null = null;
    let end: Date | null = null;

    switch (preset) {
      case 'week':
        start = startOfWeek(now, { weekStartsOn: 1 });
        end = endOfWeek(now, { weekStartsOn: 1 });
        break;
      case 'month':
        start = startOfMonth(now);
        end = endOfMonth(now);
        break;
      case '3months':
        start = startOfMonth(subMonths(now, 2));
        end = endOfMonth(now);
        break;
      case '6months':
        start = startOfMonth(subMonths(now, 5));
        end = endOfMonth(now);
        break;
      case 'quarter':
        const quarter = Math.floor(now.getMonth() / 3);
        start = new Date(now.getFullYear(), quarter * 3, 1);
        end = new Date(now.getFullYear(), quarter * 3 + 3, 0);
        break;
      case 'year':
        start = startOfYear(now);
        end = endOfYear(now);
        break;
      case 'all':
        start = null;
        end = null;
        break;
      case 'custom':
        return; // Ne pas modifier la plage pour custom
    }

    setDateRange({ start, end });
  };

  const navigatePeriod = (direction: 'prev' | 'next') => {
    if (periodPreset === 'all' || periodPreset === '3months' || periodPreset === '6months') return;

    const { start, end } = dateRange;
    if (!start || !end) return;

    let newStart: Date;
    let newEnd: Date;

    switch (periodPreset) {
      case 'week':
        newStart = direction === 'prev' ? subWeeks(start, 1) : addWeeks(start, 1);
        newEnd = direction === 'prev' ? subWeeks(end, 1) : addWeeks(end, 1);
        break;
      case 'month':
        newStart = direction === 'prev' ? subMonths(start, 1) : addMonths(start, 1);
        newEnd = direction === 'prev' ? subMonths(end, 1) : addMonths(end, 1);
        break;
      case 'quarter':
        newStart = direction === 'prev' ? subMonths(start, 3) : addMonths(start, 3);
        newEnd = direction === 'prev' ? subMonths(end, 3) : addMonths(end, 3);
        break;
      case 'year':
        newStart = direction === 'prev' ? subYears(start, 1) : addYears(start, 1);
        newEnd = direction === 'prev' ? subYears(end, 1) : addYears(end, 1);
        break;
      default:
        return;
    }

    setDateRange({ start: newStart, end: newEnd });
    setPeriodPreset('custom' as PeriodPreset);
  };

  const exportToExcel = () => {
    const wb = XLSX.utils.book_new();

    // Use filtered data based on currency filter for exports
    const salesForExport = filteredSalesByCurrency;
    const creditsForExport = filteredCreditsByCurrency;

    const salesRows = salesForExport.map((item, index) => ({
      'N°': index + 1,
      'Date': safeFormatDate(item.createdAt, 'dd/MM/yyyy HH:mm'),
      'Transaction': item.transaction,
      'Produit': item.__tbl_ecom_produit?.produit || '',
      'Quantité': item.qte,
      'Unité': item.__tbl_ecom_unitesmesure?.unity || '',
      'Type Livraison': item.__tbl_ecom_typelivraison?.type || '',
      'Total': item.prix_total,
      'Devise': item.currency,
    }));

    const salesWs = XLSX.utils.json_to_sheet(salesRows);
    XLSX.utils.book_append_sheet(wb, salesWs, 'Historique Ventes');

    const prodRows = filteredProductions.map((item, index) => ({
      'N°': index + 1,
      'Date Production': safeFormatDate(item.date_production, 'dd/MM/yyyy'),
      'Coopérative': item.__tbl_ecom_cooperative?.cooperative || '',
      'Produit': item.__tbl_ecom_produit?.produit || '',
      'Catégorie': item.__tbl_ecom_category?.category || '',
      'Quantité': item.qte,
      'Unité': item.__tbl_ecom_unitesmesure?.unity || '',
      'Équivalent (kg)': item.__tbl_ecom_unitesmesure?.equival_kgs ? item.qte * item.__tbl_ecom_unitesmesure.equival_kgs : '',
    }));

    const prodWs = XLSX.utils.json_to_sheet(prodRows);
    XLSX.utils.book_append_sheet(wb, prodWs, 'Historique Productions');

    const creditRows = creditsForExport.map((item, index) => ({
      'N°': index + 1,
      'Date': safeFormatDate(item.createdAt, 'dd/MM/yyyy HH:mm'),
      'Montant': item.montant,
      'Devise': item.currency,
      'Motif': item.motif,
      'Statut': item.status === 0 ? 'En attente' : item.status === 1 ? 'Validé' : item.status === 2 ? 'Rejeté' : 'En cours',
      'Période Remboursement (mois)': item.periode_remboursement,
      'Banque': item.__tbl_ecom_bank?.bank || '',
    }));

    const creditWs = XLSX.utils.json_to_sheet(creditRows);
    XLSX.utils.book_append_sheet(wb, creditWs, 'Détail Crédits');

    const kpiRows = [
      { 'Indicateur': 'Chiffre d\'affaires total', 'Valeur': kpiData.totalSalesRevenue.toLocaleString('fr-FR'), 'Devise': 'CDF' },
      { 'Indicateur': 'CA CDF', 'Valeur': kpiData.totalSalesRevenueCDF.toLocaleString('fr-FR'), 'Devise': 'CDF' },
      { 'Indicateur': 'CA USD', 'Valeur': kpiData.totalSalesRevenueUSD.toLocaleString('fr-FR'), 'Devise': 'USD' },
      { 'Indicateur': 'Taux de change (1 USD = CDF)', 'Valeur': kpiData.exchangeRate.toLocaleString('fr-FR'), 'Devise': 'CDF' },
      { 'Indicateur': 'Nombre de ventes', 'Valeur': kpiData.salesCount },
      { 'Indicateur': 'Volume production (total)', 'Valeur': kpiData.productionVolume.toLocaleString('fr-FR') },
      { 'Indicateur': 'Panier moyen', 'Valeur': kpiData.averageBasket.toLocaleString('fr-FR'), 'Devise': 'CDF' },
      { 'Indicateur': 'Total Crédits CDF', 'Valeur': kpiData.totalCreditsCDF.toLocaleString('fr-FR'), 'Devise': 'CDF' },
      { 'Indicateur': 'Total Crédits USD', 'Valeur': kpiData.totalCreditsUSD.toLocaleString('fr-FR'), 'Devise': 'USD' },
      { 'Indicateur': 'Total Crédits (comb.)', 'Valeur': kpiData.totalCreditsAmount.toLocaleString('fr-FR'), 'Devise': 'CDF' },
      { 'Indicateur': 'Nombre de crédits', 'Valeur': kpiData.creditsCount },
      { 'Indicateur': 'Ratio Crédit / CA (%)', 'Valeur': kpiData.revenueToCreditRatio.toFixed(2) },
      { 'Indicateur': 'Niveau de risque', 'Valeur': kpiData.creditRiskAssessment?.riskLevel || 'Non calculable' },
      { 'Indicateur': 'Période', 'Valeur': dateRange.start ? format(dateRange.start, 'dd/MM/yyyy', { locale: fr }) + ' - ' + format(dateRange.end || new Date(), 'dd/MM/yyyy', { locale: fr }) : 'Tout l\'historique' },
      { 'Indicateur': 'Filtre devise', 'Valeur': currencyFilter === 'all' ? 'Toutes' : currencyFilter },
    ];

    const kpiWs = XLSX.utils.json_to_sheet(kpiRows);
    XLSX.utils.book_append_sheet(wb, kpiWs, 'KPIs');

    const displayName = memberName && memberName !== 'undefined' ? memberName : 'Membre_inconnu';
    XLSX.writeFile(wb, `historique_${displayName.replace(/\s+/g, '_')}_${format(new Date(), 'yyyyMMdd')}.xlsx`);
    sonnerToast.success('Export Excel effectué avec succès');
  };

  const exportToPDF = () => {
    const doc = new jsPDF('landscape');
    const pageWidth = doc.internal.pageSize.getWidth();

    // KYC Header - Institutional branding
    doc.setFontSize(16);
    doc.setTextColor(30, 70, 33);
    doc.setFont('helvetica', 'bold');
    doc.text('KIVUGREEN CORPORATION', 14, 16);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100);
    doc.text('HEWAGRI - Gestion des Crédits Agricoles', 14, 22);

    const displayName = memberName && memberName !== 'undefined' ? memberName : 'Membre inconnu';

    doc.setFontSize(14);
    doc.setTextColor(30, 70, 33);
    doc.setFont('helvetica', 'bold');
    doc.text(`Historique de ${displayName}`, 14, 32);

    doc.setFontSize(9);
    doc.setTextColor(100);
    doc.setFont('helvetica', 'normal');
    doc.text(`Exporté le ${format(new Date(), 'dd/MM/yyyy HH:mm', { locale: fr })}`, 14, 39);
    doc.text(`Période: ${dateRange.start ? format(dateRange.start, 'dd/MM/yyyy', { locale: fr }) + ' - ' + format(dateRange.end || new Date(), 'dd/MM/yyyy', { locale: fr }) : 'Tout l\'historique'}`, 14, 45);
    doc.text(`Filtre devise: ${currencyFilter === 'all' ? 'Toutes' : currencyFilter}`, 14, 51);

    // Exchange rate info
    doc.setFontSize(9);
    doc.setTextColor(30, 70, 33);
    doc.text(`Taux de change: 1 USD = ${kpiData.exchangeRate.toLocaleString('fr-FR')} CDF`, 14, 57);

    // KPIs Section
    doc.setFontSize(11);
    doc.setTextColor(30, 70, 33);
    doc.setFont('helvetica', 'bold');
    doc.text('Indicateurs Clés (KPIs)', 14, 66);

    doc.setFontSize(8);
    doc.setTextColor(50);
    doc.setFont('helvetica', 'normal');
    const kpiDataRows = [
      ['Chiffre d\'affaires total', kpiData.totalSalesRevenue.toLocaleString('fr-FR') + ' CDF'],
      ['  - CA CDF', kpiData.totalSalesRevenueCDF.toLocaleString('fr-FR') + ' CDF'],
      ['  - CA USD', kpiData.totalSalesRevenueUSD.toLocaleString('fr-FR') + ' USD'],
      ['Taux de change (1 USD = CDF)', kpiData.exchangeRate.toLocaleString('fr-FR')],
      ['Nombre de ventes', kpiData.salesCount.toString()],
      ['Volume production', kpiData.productionVolume.toLocaleString('fr-FR')],
      ['Panier moyen', kpiData.averageBasket.toLocaleString('fr-FR') + ' CDF'],
      ['Total Crédits CDF', kpiData.totalCreditsCDF.toLocaleString('fr-FR') + ' CDF'],
      ['Total Crédits USD', kpiData.totalCreditsUSD.toLocaleString('fr-FR') + ' USD'],
      ['Total Crédits (comb.)', kpiData.totalCreditsAmount.toLocaleString('fr-FR') + ' CDF'],
      ['Nombre de crédits', kpiData.creditsCount.toString()],
      ['Ratio Crédit / CA (%)', kpiData.revenueToCreditRatio.toFixed(2)],
    ];

    (doc as any).autoTable({
      startY: 69,
      head: [['Indicateur', 'Valeur']],
      body: kpiDataRows,
      theme: 'grid',
      headStyles: { fillColor: [30, 70, 33], fontSize: 8 },
      styles: { fontSize: 8 },
      columnStyles: { 0: { cellWidth: 80 }, 1: { cellWidth: 60, halign: 'right' } },
    });

    // Risk Assessment / Decision Section
    const finalY = (doc as any).lastAutoTable.finalY + 8;
    doc.setFontSize(11);
    doc.setTextColor(30, 70, 33);
    doc.setFont('helvetica', 'bold');
    doc.text('Évaluation du Risque de Crédit & Décision', 14, finalY);

    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    const riskAssessment = kpiData.creditRiskAssessment;
    const riskLevel = riskAssessment?.riskLevel || 'Non calculable';
    const riskLabel = riskAssessment?.label || 'Non calculable';
    const riskColor = riskAssessment?.color || '#9CA3AF';

    // Determine risk badge color
    let riskBadgeRgb: [number, number, number] = [156, 163, 175]; // gray default
    if (riskAssessment) {
      if (riskAssessment.badgeColor === 'success') riskBadgeRgb = [34, 197, 94];
      else if (riskAssessment.badgeColor === 'warning') riskBadgeRgb = [234, 179, 8];
      else if (riskAssessment.badgeColor === 'danger') riskBadgeRgb = [239, 68, 68];
      else riskBadgeRgb = [156, 163, 175];
    }

    const riskRows = [
      ['Ratio Crédit / CA', kpiData.revenueToCreditRatio.toFixed(2) + '%'],
      ['Niveau de risque', riskLevel],
      ['Appréciation', riskLabel],
    ];

    (doc as any).autoTable({
      startY: finalY + 3,
      head: [['Critère', 'Résultat']],
      body: riskRows,
      theme: 'grid',
      headStyles: { fillColor: [30, 70, 33], fontSize: 8 },
      styles: { fontSize: 8 },
      columnStyles: { 0: { cellWidth: 80 }, 1: { cellWidth: 60, halign: 'right' } },
      didDrawCell: (data: any) => {
        if (data.row.index === 1 && data.column.index === 1 && riskAssessment) {
          // Draw risk badge as a pill
          const cellRect = data.cell;
          const badgeWidth = 50;
          const badgeHeight = cellRect.height - 4;
          const badgeX = cellRect.x + cellRect.width - badgeWidth - 4;
          const badgeY = cellRect.y + 2;

          doc.setFillColor(...riskBadgeRgb);
          // Draw rounded rectangle (pill)
          doc.roundedRect(badgeX, badgeY, badgeWidth, badgeHeight, 3, 3, 'F');
          doc.setTextColor(255, 255, 255);
          doc.setFontSize(7);
          doc.setFont('helvetica', 'bold');
          doc.text(riskLevel, badgeX + badgeWidth / 2, badgeY + badgeHeight / 2 + 1, { align: 'center' });
        }
      },
    });

    // Sales History Section
    const finalY2 = (doc as any).lastAutoTable.finalY + 12;
    if (finalY2 > 170) {
      doc.addPage();
    }
    doc.setFontSize(11);
    doc.setTextColor(30, 70, 33);
    doc.setFont('helvetica', 'bold');
    const salesForExport = filteredSalesByCurrency;
    doc.text(`Historique des Ventes (${salesForExport.length} entrées)`, 14, finalY2 > 170 ? 20 : finalY2);

    const salesRows = salesForExport.slice(0, 50).map((item, index) => [
      (index + 1).toString(),
      safeFormatDate(item.createdAt, 'dd/MM/yyyy HH:mm'),
      item.transaction,
      item.__tbl_ecom_produit?.produit || '',
      item.qte.toString(),
      item.__tbl_ecom_unitesmesure?.unity || '',
      item.__tbl_ecom_typelivraison?.type || '',
      item.prix_total.toLocaleString('fr-FR'),
      item.currency,
    ]);

    (doc as any).autoTable({
      startY: finalY2 > 170 ? 24 : finalY2 + 4,
      head: [['N°', 'Date', 'Transaction', 'Produit', 'Qté', 'Unité', 'Livraison', 'Total', 'Devise']],
      body: salesRows,
      theme: 'grid',
      headStyles: { fillColor: [30, 70, 33], fontSize: 7 },
      styles: { fontSize: 7 },
      columnStyles: { 2: { cellWidth: 30 }, 3: { cellWidth: 25 } },
    });

    // Productions History Section
    const finalY3 = (doc as any).lastAutoTable.finalY + 12;
    if (finalY3 > 170) {
      doc.addPage();
    }
    doc.setFontSize(11);
    doc.setTextColor(30, 70, 33);
    doc.setFont('helvetica', 'bold');
    doc.text(`Historique des Productions (${filteredProductions.length} entrées)`, 14, finalY3 > 170 ? 20 : finalY3);

    const prodRows = filteredProductions.slice(0, 50).map((item, index) => [
      (index + 1).toString(),
      safeFormatDate(item.date_production, 'dd/MM/yyyy'),
      item.__tbl_ecom_cooperative?.cooperative || '',
      item.__tbl_ecom_produit?.produit || '',
      item.__tbl_ecom_category?.category || '',
      item.qte.toString(),
      item.__tbl_ecom_unitesmesure?.unity || '',
      item.__tbl_ecom_unitesmesure?.equival_kgs ? (item.qte * item.__tbl_ecom_unitesmesure.equival_kgs).toFixed(2) + ' kg' : '',
    ]);

    (doc as any).autoTable({
      startY: finalY3 > 170 ? 24 : finalY3 + 4,
      head: [['N°', 'Date', 'Coopérative', 'Produit', 'Catégorie', 'Qté', 'Unité', 'Éq. (kg)']],
      body: prodRows,
      theme: 'grid',
      headStyles: { fillColor: [30, 70, 33], fontSize: 7 },
      styles: { fontSize: 7 },
    });

    // Credits Detail Section
    const finalY4 = (doc as any).lastAutoTable.finalY + 12;
    if (finalY4 > 170) {
      doc.addPage();
    }
    doc.setFontSize(11);
    doc.setTextColor(30, 70, 33);
    doc.setFont('helvetica', 'bold');
    const creditsForExport = filteredCreditsByCurrency;
    doc.text(`Détail des Crédits (${creditsForExport.length} entrées)`, 14, finalY4 > 170 ? 20 : finalY4);

    const creditRows = creditsForExport.slice(0, 50).map((item, index) => [
      (index + 1).toString(),
      safeFormatDate(item.createdAt, 'dd/MM/yyyy HH:mm'),
      item.montant.toLocaleString('fr-FR'),
      item.currency,
      item.motif,
      item.status === 0 ? 'En attente' : item.status === 1 ? 'Validé' : item.status === 2 ? 'Rejeté' : 'En cours',
      item.periode_remboursement.toString() + ' mois',
      item.__tbl_ecom_bank?.bank || '',
    ]);

    (doc as any).autoTable({
      startY: finalY4 > 170 ? 24 : finalY4 + 4,
      head: [['N°', 'Date', 'Montant', 'Devise', 'Motif', 'Statut', 'Période Remb.', 'Banque']],
      body: creditRows,
      theme: 'grid',
      headStyles: { fillColor: [30, 70, 33], fontSize: 7 },
      styles: { fontSize: 7 },
    });

    doc.save(`historique_${displayName.replace(/\s+/g, '_')}_${format(new Date(), 'yyyyMMdd')}.pdf`);
    sonnerToast.success('Export PDF effectué avec succès');
  };

  const formatCurrency = (amount: number, currency: string = 'CDF') => {
    return new Intl.NumberFormat('fr-FR', {
      style: 'currency',
      currency: currency === 'USD' ? 'USD' : 'CDF',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount);
  };

  const formatNumber = (num: number) => {
    return new Intl.NumberFormat('fr-FR').format(num);
  };

  if (!isOpenState) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/30" role="dialog" aria-modal="true">
      <div className="relative w-full max-w-[1200px] max-h-full bg-white shadow-xl rounded-t-lg sm:rounded-lg sm:max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b bg-white" style={{ borderColor: '#E8F5E9' }}>
          <div className="flex items-center gap-3 flex-1">
            <Avatar
              src={memberAvatar ? `${process.env.NEXT_PUBLIC_BASE_URL || ''}/${memberAvatar}` : undefined}
              name={memberName}
              size="lg"
              className="bg-green-100"
            />
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg font-semibold" style={{ color: GREEN_THEME.primary }}>
                  {(() => {
                    const cleanName = memberName?.replace('Platform Admin ', '').replace('undefined', '').trim();
                    return cleanName || 'Membre inconnu';
                  })()}
                </h2>
                {/* Badge d'état du dossier - Pill style */}
                {kpiData.creditRiskAssessment ? (
                  <span
                    className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium whitespace-nowrap flex-shrink-0"
                    style={{
                      backgroundColor: kpiData.creditRiskAssessment.color + '20',
                      color: kpiData.creditRiskAssessment.color,
                      border: `1px solid ${kpiData.creditRiskAssessment.color}40`
                    }}
                  >
                    {kpiData.creditRiskAssessment.riskLevel}
                  </span>
                ) : (
                  <span
                    className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium whitespace-nowrap flex-shrink-0"
                    style={{
                      backgroundColor: '#9CA3AF20',
                      color: '#9CA3AF',
                      border: '1px solid #9CA3AF40'
                    }}
                  >
                    Non calculable
                  </span>
                )}
              </div>
              <p className="text-sm text-gray-500">
                Historique complet des ventes et productions
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Tooltip content="Exporter en Excel">
              <Button
                variant="light"
                color="success"
                startContent={<DownloadIcon size={18} />}
                onPress={exportToExcel}
                className="h-10 px-4"
              >
                Excel
              </Button>
            </Tooltip>
            <Tooltip content="Exporter en PDF">
              <Button
                variant="light"
                color="success"
                startContent={<DownloadIcon size={18} />}
                onPress={exportToPDF}
                className="h-10 px-4"
              >
                PDF
              </Button>
            </Tooltip>
            <button
              className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
              onClick={onClose}
              aria-label="Fermer"
            >
              <XIcon size={20} />
            </button>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="p-4 bg-gray-50 border-b grid grid-cols-2 md:grid-cols-7 gap-4" style={{ borderColor: '#E8F5E9' }}>
          <Card className="h-full border-success-200 p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm text-gray-500 font-medium">
                Chiffre d&apos;affaires total
              </span>
              <Badge color="success" variant="flat">
                <DollarSignIcon size={14} />
              </Badge>
            </div>
            <div className="space-y-1.5">
              <div className="flex justify-between text-sm">
                <span className="text-gray-500">CDF</span>
                <span className="font-bold text-right" style={{ color: GREEN_THEME.primary, maxWidth: '120px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {formatCurrency(kpiData.totalSalesRevenueCDF, 'CDF')}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-500">USD</span>
                <span className="font-bold text-right" style={{ color: GREEN_THEME.primary, maxWidth: '120px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {formatCurrency(kpiData.totalSalesRevenueUSD, 'USD')}
                </span>
              </div>
              <div className="flex justify-between text-xs text-gray-400 border-t pt-1.5">
                <span>Consolidé (CDF)</span>
                <span className="font-bold">{formatCurrency(kpiData.totalSalesRevenue)}</span>
              </div>
            </div>
          </Card>
          <Card className="h-full border-success-200 p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm text-gray-500 font-medium">
                Nombre de ventes
              </span>
              <Badge color="success" variant="flat">
                <TrendingUpIcon size={14} />
              </Badge>
            </div>
            <h3 className="text-2xl font-bold" style={{ color: GREEN_THEME.primary }}>
              {formatNumber(kpiData.salesCount)}
            </h3>
          </Card>
          <Card className="h-full border-success-200 p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm text-gray-500 font-medium">
                Volume production
              </span>
              <Badge color="success" variant="flat">
                <PackageIcon size={14} />
              </Badge>
            </div>
            <h3 className="text-2xl font-bold" style={{ color: GREEN_THEME.primary }}>
              {formatNumber(kpiData.productionVolume)}
            </h3>
          </Card>
          <Card className="h-full border-success-200 p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm text-gray-500 font-medium">
                Panier moyen
              </span>
              <Badge color="success" variant="flat">
                <UserIcon size={14} />
              </Badge>
            </div>
            <h3 className="text-2xl font-bold" style={{ color: GREEN_THEME.primary }}>
              {formatCurrency(kpiData.averageBasket)}
            </h3>
          </Card>
          {/* Taux de change */}
          <Card className="h-full border-info-200 p-4" style={{ borderColor: '#0EA5E9' }}>
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm text-gray-500 font-medium">
                Taux de change
              </span>
              <Badge color="primary" variant="flat">
                <BarChartIcon size={14} />
              </Badge>
            </div>
            <div className="text-center space-y-1">
              {isLoadingExchangeRate ? (
                <div className="text-sm text-gray-500">Chargement...</div>
              ) : (
                <>
                  <div className="text-xl font-bold" style={{ color: '#0369A1', wordBreak: 'break-word' }}>
                    1 USD = {formatNumber(exchangeRate)} CDF
                  </div>
                  <div className="text-xs text-gray-500">Taux actif</div>
                </>
              )}
            </div>
          </Card>
          <Card className="h-full border-primary-200 p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm text-gray-500 font-medium">
                Total Crédits
              </span>
              <Badge color="primary" variant="flat">
                <DollarSignIcon size={14} />
              </Badge>
            </div>
            <div className="space-y-1.5">
              <div className="flex justify-between text-sm">
                <span className="text-gray-500">CDF</span>
                <span className="font-bold text-right" style={{ color: '#1E3A8A', maxWidth: '120px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {formatCurrency(kpiData.totalCreditsCDF, 'CDF')}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-500">USD</span>
                <span className="font-bold text-right" style={{ color: '#1E3A8A', maxWidth: '120px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {formatCurrency(kpiData.totalCreditsUSD, 'USD')}
                </span>
              </div>
              <div className="flex justify-between text-xs text-gray-400 border-t pt-1.5">
                <span>Consolidé (CDF)</span>
                <span className="font-bold">{formatCurrency(kpiData.totalCreditsAmount)}</span>
              </div>
            </div>
            <p className="text-xs text-gray-500 mt-1">{kpiData.creditsCount} crédit(s)</p>
          </Card>
          <Card className="h-full border-warning-200 p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm text-gray-500 font-medium">
                Ratio Crédit / CA
              </span>
              {kpiData.creditRiskAssessment && (
                <Badge
                  color={kpiData.creditRiskAssessment.badgeColor}
                  variant="flat"
                >
                  <TrendingUpIcon size={14} />
                </Badge>
              )}
              {!kpiData.creditRiskAssessment && (
                <Badge color="default" variant="flat">
                  <TrendingUpIcon size={14} />
                </Badge>
              )}
            </div>
            <h3 className="text-2xl font-bold" style={{
              color: kpiData.creditRiskAssessment?.color || '#B45309'
            }}>
              {kpiData.revenueToCreditRatio.toFixed(1)}%
            </h3>
            <p className="text-xs text-gray-500 mt-1">
              {kpiData.creditRiskAssessment?.label || 'Non calculable'}
            </p>
            {/* Pill badge for risk level in KPI card */}
            <div className="mt-2">
              {kpiData.creditRiskAssessment ? (
                <span
                  className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium"
                  style={{
                    backgroundColor: kpiData.creditRiskAssessment.color + '20',
                    color: kpiData.creditRiskAssessment.color,
                    border: `1px solid ${kpiData.creditRiskAssessment.color}40`
                  }}
                >
                  {kpiData.creditRiskAssessment.riskLevel}
                </span>
              ) : (
                <span
                  className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium"
                  style={{
                    backgroundColor: '#9CA3AF20',
                    color: '#9CA3AF',
                    border: '1px solid #9CA3AF40'
                  }}
                >
                  Non calculable
                </span>
              )}
            </div>
          </Card>
        </div>

        {/* Period Filters */}
        <div className="p-4 bg-white border-b space-y-4" style={{ borderColor: '#E8F5E9' }}>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-gray-500 font-medium">Période rapide :</span>
            {(['week', 'month', '3months', '6months', 'quarter', 'year', 'all'] as PeriodPreset[]).map((preset) => (
              <Button
                key={preset}
                variant={periodPreset === preset ? 'solid' : 'flat'}
                color={periodPreset === preset ? 'success' : 'default'}
                size="sm"
                onPress={() => handlePeriodPreset(preset)}
                className="whitespace-nowrap"
              >
                {periodLabels[preset]}
              </Button>
            ))}
          </div>

          <hr className="border-gray-200" />

          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm text-gray-500 font-medium">Période personnalisée :</span>
            <div className="flex items-center gap-2">
              <Input
                type="date"
                value={dateRange.start ? format(dateRange.start, 'yyyy-MM-dd') : ''}
                onChange={(e) => setDateRange(prev => ({ ...prev, start: e.target.value ? safeParseISO(e.target.value) : null }))}
                placeholder="Date début"
                className="w-40"
                startContent={<CalendarIcon size={16} className="text-gray-400" />}
              />
              <span className="text-sm text-gray-500">au</span>
              <Input
                type="date"
                value={dateRange.end ? format(dateRange.end, 'yyyy-MM-dd') : ''}
                onChange={(e) => setDateRange(prev => ({ ...prev, end: e.target.value ? safeParseISO(e.target.value) : null }))}
                placeholder="Date fin"
                className="w-40"
                startContent={<CalendarIcon size={16} className="text-gray-400" />}
              />
            </div>
            <div className="flex-1" />
            <div className="flex items-center gap-1">
              <button
                className="p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                onClick={() => navigatePeriod('prev')}
                disabled={periodPreset === 'all' || !dateRange.start}
                aria-label="Période précédente"
              >
                <ChevronLeftIcon size={16} />
              </button>
              <span className="text-sm text-gray-500">
                {dateRange.start && dateRange.end && periodPreset !== 'all'
                  ? `${format(dateRange.start, 'MMM yyyy', { locale: fr })}`
                  : 'Sélectionnez une période'}
              </span>
              <button
                className="p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                onClick={() => navigatePeriod('next')}
                disabled={periodPreset === 'all' || !dateRange.start}
                aria-label="Période suivante"
              >
                <ChevronRightIcon size={16} />
              </button>
            </div>
          </div>
        </div>

        {/* Filtre devise */}
        <div className="p-4 bg-white border-b space-y-4" style={{ borderColor: '#E8F5E9' }}>
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm text-gray-500 font-medium">Filtrer par devise :</span>
            <div className="flex items-center gap-2 border rounded-lg overflow-hidden" style={{ borderColor: '#E8F5E9' }}>
              {(['all', 'CDF', 'USD'] as CurrencyFilter[]).map((filter) => (
                <Button
                  key={filter}
                  variant={currencyFilter === filter ? 'solid' : 'ghost'}
                  color={currencyFilter === filter ? 'success' : 'default'}
                  size="sm"
                  onPress={() => setCurrencyFilter(filter)}
                  className="whitespace-nowrap px-4 py-2"
                >
                  {filter === 'all' ? 'Toutes' : filter}
                </Button>
              ))}
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex-1 overflow-hidden flex flex-col">
          <Tabs
            selectedKey={activeTab}
            onSelectionChange={(key) => setActiveTab(key as 'sales' | 'productions' | 'credits')}
            className="w-full border-b"
            style={{ borderColor: '#E8F5E9' }}
          >
            <Tab
              key="sales"
              className="px-4 py-2"
              style={{ color: activeTab === 'sales' ? GREEN_THEME.primary : '#666' }}
            >
              <div className="flex items-center gap-2">
                <DollarSignIcon size={18} />
                <span className="font-medium">Historique des Ventes</span>
                <Badge
                  color="success"
                  variant={activeTab === 'sales' ? 'solid' : 'flat'}
                  className="ml-1"
                >
                  {filteredSalesByCurrency.length}
                </Badge>
              </div>
            </Tab>
            <Tab
              key="productions"
              className="px-4 py-2"
              style={{ color: activeTab === 'productions' ? GREEN_THEME.primary : '#666' }}
            >
              <div className="flex items-center gap-2">
                <PackageIcon size={18} />
                <span className="font-medium">Historique des Productions</span>
                <Badge
                  color="success"
                  variant={activeTab === 'productions' ? 'solid' : 'flat'}
                  className="ml-1"
                >
                  {filteredProductions.length}
                </Badge>
              </div>
            </Tab>
            <Tab
              key="credits"
              className="px-4 py-2"
              style={{ color: activeTab === 'credits' ? GREEN_THEME.primary : '#666' }}
            >
              <div className="flex items-center gap-2">
                <CreditCardIcon size={18} />
                <span className="font-medium">Détail des Crédits</span>
                <Badge
                  color="primary"
                  variant={activeTab === 'credits' ? 'solid' : 'flat'}
                  className="ml-1"
                >
                  {filteredCreditsByCurrency.length}
                </Badge>
              </div>
            </Tab>
          </Tabs>

          <div className="flex-1 overflow-auto p-4">
              {activeTab === 'sales' ? (
                isLoadingSales ? (
                  <div className="h-64 flex items-center justify-center">
                    <p className="text-gray-500">Chargement des ventes...</p>
                  </div>
                ) : filteredSalesByCurrency.length === 0 ? (
                  <div className="h-64 flex flex-col items-center justify-center">
                    <PackageIcon size={48} className="text-gray-400" />
                    <p className="text-gray-500 mt-3">Aucune vente trouvée pour cette période</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <Table
                      dataSource={filteredSalesByCurrency}
                      className="w-full"
                      rowKey="id"
                      columns={[
                        { title: 'N°', key: 'index', width: '3rem', render: (_, __, index) => index + 1 },
                        {
                          title: 'Date',
                          key: 'date',
                          render: (_, item) => safeFormatDate(item.createdAt, 'dd/MM/yyyy HH:mm')
                        },
                        {
                          title: 'Transaction',
                          key: 'transaction',
                          render: (_, item) => <span className="font-medium text-sm">{item.transaction}</span>
                        },
                        {
                          title: 'Produit',
                          key: 'produit',
                          render: (_, item) => item.__tbl_ecom_produit?.produit || '-'
                        },
                        {
                          title: 'Quantité',
                          key: 'qte',
                          width: '4rem',
                          render: (_, item) => <span className="text-center">{item.qte}</span>
                        },
                        {
                          title: 'Unité',
                          key: 'unite',
                          width: '4rem',
                          render: (_, item) => item.__tbl_ecom_unitesmesure?.unity || '-'
                        },
                        {
                          title: 'Livraison',
                          key: 'livraison',
                          render: (_, item) => item.__tbl_ecom_typelivraison?.type || '-'
                        },
                        {
                          title: 'Total',
                          key: 'total',
                          width: '6rem',
                          render: (_, item) => (
                            <span className="font-medium" style={{ color: GREEN_THEME.primary, textAlign: 'right', display: 'block' }}>
                              {formatCurrency(item.prix_total, item.currency)}
                            </span>
                          )
                        },
                        {
                          title: 'Devise',
                          key: 'devise',
                          width: '4rem',
                          render: (_, item) => (
                            <span className="text-center">
                              <Badge variant="flat" color={item.currency === 'USD' ? 'primary' : 'success'}>
                                {item.currency}
                              </Badge>
                            </span>
                          )
                        },
                      ]}
                      footer={() => {
                        const salesCDF = filteredSalesByCurrency.filter(s => s.currency === 'CDF').reduce((sum, s) => sum + (s.prix_total || 0), 0);
                        const salesUSD = filteredSalesByCurrency.filter(s => s.currency === 'USD').reduce((sum, s) => sum + (s.prix_total || 0), 0);
                        const consolidatedTotal = salesCDF + (salesUSD * exchangeRate);
                        return (
                          <div style={{ backgroundColor: '#F1F8E9', display: 'flex', flexDirection: 'column', gap: '4px', padding: '8px 16px' }}>
                            <span className="text-right font-medium">Total ({filteredSalesByCurrency.length} ventes)</span>
                            <span className="text-right font-bold" style={{ color: GREEN_THEME.primary }}>
                              CDF: {formatCurrency(salesCDF, 'CDF')}
                            </span>
                            <span className="text-right font-bold" style={{ color: GREEN_THEME.primary }}>
                              USD: {formatCurrency(salesUSD, 'USD')}
                            </span>
                            {currencyFilter === 'all' && (
                              <span className="text-right font-bold text-xs text-gray-500 border-t pt-1" style={{ color: GREEN_THEME.primary }}>
                                Consolidé: {formatCurrency(consolidatedTotal, 'CDF')}
                              </span>
                            )}
                          </div>
                        );
                      }}
                      scroll={{ x: 800 }}
                    />
                  </div>
                )
              ) : activeTab === 'productions' ? (
                isLoadingProductions ? (
                  <div className="h-64 flex items-center justify-center">
                    <p className="text-gray-500">Chargement des productions...</p>
                  </div>
                ) : filteredProductions.length === 0 ? (
                  <div className="h-64 flex flex-col items-center justify-center">
                    <PackageIcon size={48} className="text-gray-400" />
                    <p className="text-gray-500 mt-3">Aucune production trouvée pour cette période</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <Table
                      dataSource={filteredProductions}
                      className="w-full"
                      rowKey="id"
                      columns={[
                        { title: 'N°', key: 'index', width: '3rem', render: (_, __, index) => index + 1 },
                        {
                          title: 'Date Production',
                          key: 'date',
                          render: (_, item) => safeFormatDate(item.date_production, 'dd/MM/yyyy')
                        },
                        {
                          title: 'Coopérative',
                          key: 'cooperative',
                          render: (_, item) => <span className="font-medium text-sm">{item.__tbl_ecom_cooperative?.cooperative || '-'}</span>
                        },
                        {
                          title: 'Produit',
                          key: 'produit',
                          render: (_, item) => item.__tbl_ecom_produit?.produit || '-'
                        },
                        {
                          title: 'Catégorie',
                          key: 'categorie',
                          render: (_, item) => item.__tbl_ecom_category?.category || '-'
                        },
                        {
                          title: 'Quantité',
                          key: 'qte',
                          width: '4rem',
                          render: (_, item) => <span className="text-center">{item.qte}</span>
                        },
                        {
                          title: 'Unité',
                          key: 'unite',
                          width: '4rem',
                          render: (_, item) => item.__tbl_ecom_unitesmesure?.unity || '-'
                        },
                        {
                          title: 'Éq. (kg)',
                          key: 'equiv',
                          width: '5rem',
                          render: (_, item) => (
                            <span className="font-medium" style={{ color: GREEN_THEME.secondary, textAlign: 'right', display: 'block' }}>
                              {item.__tbl_ecom_unitesmesure?.equival_kgs
                                ? (item.qte * item.__tbl_ecom_unitesmesure.equival_kgs).toFixed(2) + ' kg'
                                : '-'}
                            </span>
                          )
                        },
                      ]}
                      footer={() => {
                        const totalEquivKg = filteredProductions.reduce(
                          (sum, item) => sum + (item.__tbl_ecom_unitesmesure?.equival_kgs ? item.qte * item.__tbl_ecom_unitesmesure.equival_kgs : 0),
                          0
                        ).toFixed(2);
                        return (
                          <div style={{ backgroundColor: '#F1F8E9', display: 'flex', justifyContent: 'space-between', padding: '8px 16px' }}>
                            <span className="text-right font-medium">Total ({filteredProductions.length} productions)</span>
                            <span className="text-center font-bold" style={{ color: GREEN_THEME.secondary }}>
                              {formatNumber(kpiData.productionVolume)}
                            </span>
                            <span />
                            <span className="text-right font-bold" style={{ color: GREEN_THEME.secondary }}>
                              {totalEquivKg} kg
                            </span>
                          </div>
                        );
                      }}
                      scroll={{ x: 800 }}
                    />
                  </div>
                )
              ) : (
                isLoadingCredits ? (
                  <div className="h-64 flex items-center justify-center">
                    <p className="text-gray-500">Chargement des crédits...</p>
                  </div>
                ) : filteredCreditsByCurrency.length === 0 ? (
                  <div className="h-64 flex flex-col items-center justify-center">
                    <CreditCardIcon size={48} className="text-gray-400" />
                    <p className="text-gray-500 mt-3">Aucun crédit trouvé pour ce membre</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <Table
                      dataSource={filteredCreditsByCurrency}
                      className="w-full"
                      rowKey="id"
                      columns={[
                        { title: 'N°', key: 'index', width: '3rem', render: (_, __, index) => index + 1 },
                        {
                          title: 'Date',
                          key: 'date',
                          render: (_, item) => safeFormatDate(item.createdAt, 'dd/MM/yyyy HH:mm')
                        },
                        {
                          title: 'Montant',
                          key: 'montant',
                          width: '7rem',
                          render: (_, item) => (
                            <span className="font-bold" style={{ color: '#1E3A8A', textAlign: 'right', display: 'block' }}>
                              {formatCurrency(item.montant, item.currency)}
                            </span>
                          )
                        },
                        {
                          title: 'Motif',
                          key: 'motif',
                          render: (_, item) => <span className="text-sm">{item.motif}</span>
                        },
                        {
                          title: 'Statut',
                          key: 'status',
                          width: '6rem',
                          render: (_, item) => {
                            const statusColors: Record<number, 'default' | 'primary' | 'secondary' | 'success' | 'warning' | 'danger'> = {
                              0: 'default', 1: 'primary', 2: 'danger', 3: 'warning'
                            };
                            const statusLabels: Record<number, string> = { 0: 'En attente', 1: 'Validé', 2: 'Rejeté', 3: 'En cours' };
                            return (
                              <Badge color={statusColors[item.status] || 'default'} variant="solid">
                                {statusLabels[item.status] || 'Inconnu'}
                              </Badge>
                            );
                          }
                        },
                        {
                          title: 'Période Remb.',
                          key: 'periode',
                          width: '5rem',
                          render: (_, item) => <span className="text-center">{item.periode_remboursement} mois</span>
                        },
                        {
                          title: 'Banque',
                          key: 'bank',
                          render: (_, item) => item.__tbl_ecom_bank?.bank || '-'
                        },
                      ]}
                      footer={() => {
                        const creditsCDF = filteredCreditsByCurrency.filter(c => c.currency === 'CDF').reduce((sum, c) => sum + (c.montant || 0), 0);
                        const creditsUSD = filteredCreditsByCurrency.filter(c => c.currency === 'USD').reduce((sum, c) => sum + (c.montant || 0), 0);
                        const consolidatedTotal = creditsCDF + (creditsUSD * exchangeRate);
                        return (
                          <div style={{ backgroundColor: '#EFF6FF', display: 'flex', flexDirection: 'column', gap: '4px', padding: '8px 16px' }}>
                            <span className="text-right font-medium">Total ({filteredCreditsByCurrency.length} crédits)</span>
                            <span className="text-right font-bold" style={{ color: '#1E3A8A' }}>
                              CDF: {formatCurrency(creditsCDF, 'CDF')}
                            </span>
                            <span className="text-right font-bold" style={{ color: '#1E3A8A' }}>
                              USD: {formatCurrency(creditsUSD, 'USD')}
                            </span>
                            {currencyFilter === 'all' && (
                              <span className="text-right font-bold text-xs text-gray-500 border-t pt-1" style={{ color: '#1E3A8A' }}>
                                Consolidé: {formatCurrency(consolidatedTotal, 'CDF')}
                              </span>
                            )}
                          </div>
                        );
                      }}
                      scroll={{ x: 800 }}
                    />
                  </div>
                )
              )}
            </div>
        </div>
      </div>
    </div>
  );
};

export default MemberHistoryDrawer;