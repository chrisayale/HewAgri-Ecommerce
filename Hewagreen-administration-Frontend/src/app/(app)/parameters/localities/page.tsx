"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, Progress, Select, Tabs, Spin, Divider, Tooltip, Space, Badge, Alert, message } from "antd";
import type { ColumnType } from "antd/es/table";
import { DownloadOutlined, UploadOutlined, FileExcelOutlined, CheckCircleOutlined, CloseCircleOutlined, ExclamationCircleOutlined, SyncOutlined, EyeOutlined, FileTextOutlined } from "@ant-design/icons";
import { useState, useCallback, useEffect, useRef } from "react";
import * as XLSX from "xlsx";
import useAuth from "@/controller/hooks/useAuth";
import { useImportLocalities, useDownloadTemplate, useImportStatus, useHierarchy, useAsyncImportLocalities } from "@/controller/tanstack/localities/useImportLocalities";
import { LocalityRow, ImportResult, HierarchyData, ImportStatus, AsyncImportStatus } from "@/controller/tanstack/localities/getLocalities.service";
import Loader from "@/components/global/loader/Loader";
import { format } from "date-fns";

const REQUIRED_COLUMNS = [
  "province_nom",
  "territoire_nom",
  "village_nom",
];

interface ValidationError {
  row: number;
  field: string;
  message: string;
}

interface PreviewRow extends LocalityRow {
  _rowIndex: number;
  _isValid: boolean;
  _errors: ValidationError[];
}

const HIERARCHY_LEVELS = [
  { key: 'pays', label: 'Pays', icon: '🌍' },
  { key: 'provinces', label: 'Provinces', icon: '🏛️' },
  { key: 'territoires', label: 'Territoires', icon: '🏘️' },
  { key: 'chefferies', label: 'Chefferies/Secteurs', icon: '🏰' },
  { key: 'groupements', label: 'Groupements', icon: '🏘️' },
  { key: 'villages', label: 'Villages/Villes', icon: '🏠' },
];

const HomeLocalities = () => {
  const { token } = useAuth();
  const [file, setFile] = useState<File | null>(null);
  const [previewData, setPreviewData] = useState<PreviewRow[]>([]);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [showResult, setShowResult] = useState(false);
  const [activeTab, setActiveTab] = useState<string>('import');
  const [selectedHierarchy, setSelectedHierarchy] = useState<{
    idpays?: number;
    idprovince?: number;
    idterritoire?: number;
    idchefferie?: number;
    idgroupement?: number;
    [key: string]: number | undefined;
  }>({});
  const [asyncProgress, setAsyncProgress] = useState<AsyncImportStatus | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Use antd v5 static message API (works without App wrapper)
  // App.useApp() must be called inside component tree, so we use message directly
  const appMessage = message;
  const appNotification = message; // fallback, notification requires App wrapper too

  const { mutateAsync: importLocalities, isLoading: importLoading } = useImportLocalities();
  const { mutateAsync: downloadTemplate } = useDownloadTemplate();
  const { mutateAsync: asyncImportLocalities } = useAsyncImportLocalities();
  const { data: statusData, refetch: refetchStatus, isLoading: statusLoading } = useImportStatus(token || '');
  const { data: hierarchyData, refetch: refetchHierarchy, isLoading: hierarchyLoading } = useHierarchy(
    token || '',
    selectedHierarchy,
    activeTab === 'hierarchy'
  );

  // Refresh status when import completes
  useEffect(() => {
    if (showResult && importResult) {
      refetchStatus();
      refetchHierarchy();
    }
  }, [showResult, importResult, refetchStatus, refetchHierarchy]);

  const validateRow = useCallback((row: any, index: number): { data: LocalityRow; errors: ValidationError[] } => {
    const errors: ValidationError[] = [];
    const data: LocalityRow = {};

    // Check required fields
    REQUIRED_COLUMNS.forEach((col) => {
      const value = row[col];
      if (value === undefined || value === null || String(value).trim() === "") {
        errors.push({ row: index, field: col, message: `Champ requis manquant: ${col}` });
      } else {
        (data as any)[col] = String(value).trim();
      }
    });

    // Optional fields
    const optionalFields = [
      'pays_code', 'pays_nom', 'province_code', 'chefferie_secteur',
      'chefferie_type', 'groupement_nom', 'type_localite',
      'zone_de_sante', 'aire_de_sante'
    ];
    optionalFields.forEach(field => {
      const value = row[field];
      if (value !== undefined && value !== null && String(value).trim() !== "") {
        (data as any)[field] = String(value).trim();
      }
    });

    // Validate latitude
    const latValue = row.latitude;
    if (latValue !== undefined && latValue !== null && String(latValue).trim() !== "") {
      const lat = Number(latValue);
      if (isNaN(lat) || lat < -90 || lat > 90) {
        errors.push({ row: index, field: "latitude", message: "Latitude invalide (doit être entre -90 et 90)" });
      } else {
        data.latitude = lat;
      }
    }

    // Validate longitude
    const lngValue = row.longitude;
    if (lngValue !== undefined && lngValue !== null && String(lngValue).trim() !== "") {
      const lng = Number(lngValue);
      if (isNaN(lng) || lng < -180 || lng > 180) {
        errors.push({ row: index, field: "longitude", message: "Longitude invalide (doit être entre -180 et 180)" });
      } else {
        data.longitude = lng;
      }
    }

    // Validate chefferie_type
    if (data.chefferie_type && !['chefferie', 'secteur'].includes(data.chefferie_type)) {
      data.chefferie_type = 'chefferie';
    }

    // Validate type_localite
    if (data.type_localite && !['village', 'ville', 'quartier'].includes(data.type_localite)) {
      data.type_localite = 'village';
    }

    return { data, errors };
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (!selectedFile) return;

    const validTypes = [
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", // .xlsx
      "application/vnd.ms-excel", // .xls
      "text/csv", // .csv
    ];

    if (!validTypes.includes(selectedFile.type) && !selectedFile.name.match(/\.(xlsx|xls|csv)$/i)) {
      appMessage.error("Format de fichier non supporté. Utilisez .xlsx, .xls ou .csv");
      return;
    }

    setFile(selectedFile);
    setImportResult(null);
    setShowResult(false);
    setAsyncProgress(null);
    parseFile(selectedFile);
  };

  const parseFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: "array" });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const jsonData = XLSX.utils.sheet_to_json(worksheet, { defval: "" });

        const preview: PreviewRow[] = jsonData.map((row: any, index: number) => {
          const { data: validatedData, errors } = validateRow(row, index + 1);
          return {
            ...validatedData,
            _rowIndex: index + 1,
            _isValid: errors.length === 0,
            _errors: errors,
          };
        });

        setPreviewData(preview);
        setIsPreviewOpen(true);
      } catch (error) {
        appMessage.error("Erreur lors de la lecture du fichier: " + (error as Error).message);
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleDownloadTemplate = async () => {
    if (!token) return;
    try {
      const blob = await downloadTemplate({ token });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "modele-localites-rdc.xlsx";
      a.click();
      URL.revokeObjectURL(url);
      appMessage.success("Modèle téléchargé");
    } catch (error) {
      appMessage.error("Erreur lors du téléchargement: " + (error as Error).message);
    }
  };

  const handleAsyncImport = async () => {
    if (!file || !token) return;

    const validRows = previewData.filter((row) => row._isValid);
    if (validRows.length === 0) {
      appMessage.error("Aucune ligne valide à importer");
      return;
    }

    setImporting(true);
    setAsyncProgress({ progress: 0, status: 'pending', currentBatch: 0, totalBatches: 0, stats: importResult?.stats, elapsedMs: 0, elapsedSec: 0, jobId: '', success: true });

    try {
      const result = await asyncImportLocalities({
        token,
        file,
        onProgress: (status) => {
          setAsyncProgress(status);
        }
      });

      setAsyncProgress(result);
      setImportResult({
        success: result.status === 'completed',
        message: result.status === 'completed' ? 'Import terminé avec succès' : result.error || 'Import échoué',
        stats: result.stats
      });
      setShowResult(true);

      if (result.status === 'completed') {
        appMessage.success(`Import terminé: ${result.stats.processedRows} localités traitées`);
      } else {
        appMessage.error(result.error || "Import échoué");
      }
    } catch (error) {
      appMessage.error("Erreur lors de l'import: " + (error as Error).message);
    } finally {
      setImporting(false);
    }
  };

  const getValidCount = () => previewData.filter((r) => r._isValid).length;
  const getErrorCount = () => previewData.filter((r) => !r._isValid).length;

  const previewColumns: ColumnType<PreviewRow>[] = [
    {
      title: "N°",
      dataIndex: "_rowIndex",
      key: "_rowIndex",
      width: 60,
    },
    {
      title: "Statut",
      dataIndex: "_isValid",
      key: "_isValid",
      width: 70,
      render: (_, record) => (
        record._isValid ? (
          <CheckCircleOutlined style={{ color: "#52c41a", fontSize: 16 }} />
        ) : (
          <CloseCircleOutlined style={{ color: "#ff4d4f", fontSize: 16 }} />
        )
      ),
    },
    {
      title: "Pays",
      dataIndex: "pays_nom",
      key: "pays_nom",
      width: 120,
    },
    {
      title: "Province",
      dataIndex: "province_nom",
      key: "province_nom",
      width: 150,
    },
    {
      title: "Code Province",
      dataIndex: "province_code",
      key: "province_code",
      width: 100,
    },
    {
      title: "Territoire",
      dataIndex: "territoire_nom",
      key: "territoire_nom",
      width: 150,
    },
    {
      title: "Chefferie/Secteur",
      dataIndex: "chefferie_secteur",
      key: "chefferie_secteur",
      width: 150,
    },
    {
      title: "Type",
      dataIndex: "chefferie_type",
      key: "chefferie_type",
      width: 80,
      render: (value) => value ? <Badge>{value}</Badge> : '-',
    },
    {
      title: "Groupement",
      dataIndex: "groupement_nom",
      key: "groupement_nom",
      width: 150,
    },
    {
      title: "Village/Ville",
      dataIndex: "village_nom",
      key: "village_nom",
      width: 150,
    },
    {
      title: "Type Localité",
      dataIndex: "type_localite",
      key: "type_localite",
      width: 100,
      render: (value) => value ? <Badge color={value === 'ville' ? 'blue' : value === 'quartier' ? 'purple' : 'green'}>{value}</Badge> : '-',
    },
    {
      title: "Zone Santé",
      dataIndex: "zone_de_sante",
      key: "zone_de_sante",
      width: 120,
    },
    {
      title: "Aire Santé",
      dataIndex: "aire_de_sante",
      key: "aire_de_sante",
      width: 120,
    },
    {
      title: "Latitude",
      dataIndex: "latitude",
      key: "latitude",
      width: 100,
      render: (value, record) => record._isValid ? (value?.toFixed(6) || '-') : (
        <span style={{ color: "#ff4d4f" }}>{value}</span>
      ),
    },
    {
      title: "Longitude",
      dataIndex: "longitude",
      key: "longitude",
      width: 100,
      render: (value, record) => record._isValid ? (value?.toFixed(6) || '-') : (
        <span style={{ color: "#ff4d4f" }}>{value}</span>
      ),
    },
    {
      title: "Erreurs",
      dataIndex: "_errors",
      key: "_errors",
      width: 200,
      render: (_, record) => {
        if (record._errors.length === 0) return "-";
        return (
          <div style={{ maxWidth: 250 }}>
            {record._errors.map((err, i) => (
              <div key={i} style={{ color: "#ff4d4f", fontSize: 11 }}>
                {err.field}: {err.message}
              </div>
            ))}
          </div>
        );
      },
    },
  ];

  // Hierarchy view columns
  const getHierarchyColumns = (level: string): ColumnType<any>[] => {
    const baseColumns: ColumnType<any>[] = [
      { title: "ID", dataIndex: "id", key: "id", width: 70 },
    ];

    switch (level) {
      case 'pays':
        return [
          ...baseColumns,
          { title: "Code", dataIndex: "code", key: "code", width: 80 },
          { title: "Nom", dataIndex: "nom", key: "nom", width: 300 },
        ];
      case 'provinces':
        return [
          ...baseColumns,
          { title: "Code", dataIndex: "code", key: "code", width: 80 },
          { title: "Nom", dataIndex: "province", key: "province", width: 200 },
          { title: "Latitude", dataIndex: "latitude", key: "latitude", width: 100, render: v => v?.toFixed(6) || '-' },
          { title: "Longitude", dataIndex: "longitude", key: "longitude", width: 100, render: v => v?.toFixed(6) || '-' },
        ];
      case 'territoires':
        return [
          ...baseColumns,
          { title: "Nom", dataIndex: "territoire", key: "territoire", width: 250 },
          { title: "Latitude", dataIndex: "latitude", key: "latitude", width: 100, render: v => v?.toFixed(6) || '-' },
          { title: "Longitude", dataIndex: "longitude", key: "longitude", width: 100, render: v => v?.toFixed(6) || '-' },
        ];
      case 'chefferies':
        return [
          ...baseColumns,
          { title: "Nom", dataIndex: "chefferie_secteur", key: "chefferie_secteur", width: 250 },
          { title: "Type", dataIndex: "type", key: "type", width: 100, render: v => <Badge>{v}</Badge> },
          { title: "Latitude", dataIndex: "latitude", key: "latitude", width: 100, render: v => v?.toFixed(6) || '-' },
          { title: "Longitude", dataIndex: "longitude", key: "longitude", width: 100, render: v => v?.toFixed(6) || '-' },
        ];
      case 'groupements':
        return [
          ...baseColumns,
          { title: "Nom", dataIndex: "groupement", key: "groupement", width: 250 },
          { title: "Latitude", dataIndex: "latitude", key: "latitude", width: 100, render: v => v?.toFixed(6) || '-' },
          { title: "Longitude", dataIndex: "longitude", key: "longitude", width: 100, render: v => v?.toFixed(6) || '-' },
        ];
      case 'villages':
      case 'villagesDirect':
        return [
          ...baseColumns,
          { title: "Nom", dataIndex: "village", key: "village", width: 200 },
          { title: "Type", dataIndex: "type_localite", key: "type_localite", width: 100, render: v => v ? <Badge color={v === 'ville' ? 'blue' : v === 'quartier' ? 'purple' : 'green'}>{v}</Badge> : '-' },
          { title: "Zone Santé", dataIndex: "zone_de_sante", key: "zone_de_sante", width: 150 },
          { title: "Aire Santé", dataIndex: "aire_de_sante", key: "aire_de_sante", width: 150 },
          { title: "Latitude", dataIndex: "latitude", key: "latitude", width: 100, render: v => v?.toFixed(6) || '-' },
          { title: "Longitude", dataIndex: "longitude", key: "longitude", width: 100, render: v => v?.toFixed(6) || '-' },
        ];
      default:
        return baseColumns;
    }
  };

  const handleHierarchySelect = (level: string, id: number) => {
    const newSelection = { ...selectedHierarchy };
    // Clear deeper levels
    const levels = ['idpays', 'idprovince', 'idterritoire', 'idchefferie', 'idgroupement'];
    const currentIndex = levels.indexOf('id' + level.charAt(0).toUpperCase() + level.slice(1, -1));
    if (currentIndex >= 0) {
      levels.slice(currentIndex + 1).forEach(l => delete newSelection[l]);
      (newSelection as any)['id' + level.charAt(0).toUpperCase() + level.slice(1, -1)] = id;
    }
    setSelectedHierarchy(newSelection);
  };

  const renderHierarchyTab = () => {
    if (!hierarchyData) return <Spin tip="Chargement de la hiérarchie..." />;

    const items = HIERARCHY_LEVELS.map((level, index) => {
      const dataKey = level.key === 'villages' ? 'villages' : level.key;
      const data = hierarchyData[dataKey as keyof HierarchyData] ||
                   (level.key === 'villages' && hierarchyData.villagesDirect ? hierarchyData.villagesDirect : []);

      return {
        key: level.key,
        label: (
          <Space>
            <span>{level.icon}</span>
            <span>{level.label}</span>
            <Badge count={data?.length || 0} />
          </Space>
        ),
        children: data && data.length > 0 ? (
          <Table
            dataSource={data}
            columns={getHierarchyColumns(level.key)}
            rowKey="id"
            pagination={{ pageSize: 20, showSizeChanger: true, pageSizeOptions: ['10', '20', '50', '100'] }}
            loading={hierarchyLoading && index === 0}
          />
        ) : (
          <div className="text-center py-12 text-gray-500">
            <ExclamationCircleOutlined className="text-2xl mb-2" />
            <p>Aucune donnée trouvée pour ce niveau</p>
            {index > 0 && (
              <p className="text-sm mt-1">Sélectionnez un élément parent pour afficher les enfants</p>
            )}
          </div>
        ),
        disabled: !data && index > 0,
      };
    });

    return <Tabs defaultActiveKey="provinces" className="w-full" items={items} />;
  };

  const renderStatusTab = () => {
    if (!statusData) return <Spin tip="Chargement des statistiques..." />;

    const totalEntities = Object.values(statusData).reduce((sum, val) => sum + val, 0);

    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          {HIERARCHY_LEVELS.map((level) => {
            const key = level.key === 'territoires' ? 'territories' : level.key;
            const count = statusData[key as keyof ImportStatus] || 0;
            return (
              <Card key={level.key} className="hover:shadow-md transition-shadow">
                <CardContent className="p-6">
                  <div className="flex items-center gap-4">
                    <div className="text-4xl">{level.icon}</div>
                    <div>
                      <div className="text-3xl font-bold text-gray-900">{count.toLocaleString()}</div>
                      <div className="text-sm text-gray-500">{level.label}</div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Total: {totalEntities.toLocaleString()} entités géographiques</CardTitle>
            <CardDescription>Dernière mise à jour: {format(new Date(), 'dd/MM/yyyy HH:mm')}</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="text-sm text-gray-600">
              <p>Cette page affiche le nombre total d&apos;entités dans chaque niveau de la hiérarchie géographique de la RDC.</p>
              <p className="mt-2">Utilisez l&apos;onglet <strong>Hiérarchie</strong> pour explorer les données en détail, ou l&apos;onglet <strong>Import</strong> pour ajouter de nouvelles localités.</p>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  };

  // Build Tabs items for antd v5
  const tabsItems = [
    {
      key: 'import',
      label: <Space><FileTextOutlined /> Import Excel</Space>,
      children: (
        <div className="space-y-6 mt-4">
          {/* Step 1: File Selection */}
          <Card>
            <CardHeader>
              <CardTitle>Étape 1 : Sélectionner le fichier Excel</CardTitle>
              <CardDescription>
                Fichier Excel (.xlsx, .xls) ou CSV avec les colonnes requises : province_nom, territoire_nom, village_nom
                <br />
                Colonnes optionnelles : pays_code, pays_nom, province_code, chefferie_secteur, chefferie_type, groupement_nom, type_localite, zone_de_sante, aire_de_sante, latitude, longitude
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center">
                <FileExcelOutlined className="mx-auto text-4xl text-gray-400 mb-4" />
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleFileChange}
                  className="hidden"
                  id="file-upload"
                  ref={fileInputRef}
                />
                <Label htmlFor="file-upload" className="cursor-pointer">
                  <Button variant="outline" className="mb-2" onClick={() => fileInputRef.current?.click()}>
                    <UploadOutlined className="mr-2" />
                    Choisir un fichier
                  </Button>
                </Label>
                <p className="text-sm text-gray-500 mt-2">
                  {file ? `Fichier sélectionné: ${file.name} (${(file.size / 1024).toFixed(1)} KB)` : "Glissez-déposez ou cliquez pour sélectionner"}
                </p>
              </div>
            </CardContent>
          </Card>

          {/* Step 2: Preview & Validation */}
          {isPreviewOpen && previewData.length > 0 && (
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between flex-wrap gap-4">
                  <CardTitle>Étape 2 : Aperçu et validation ({previewData.length} lignes)</CardTitle>
                  <div className="flex items-center gap-4 text-sm flex-wrap">
                    <span className="text-green-600 flex items-center gap-1">
                      <CheckCircleOutlined /> Valides: {getValidCount()}
                    </span>
                    <span className="text-red-600 flex items-center gap-1">
                      <CloseCircleOutlined /> Erreurs: {getErrorCount()}
                    </span>
                    {getErrorCount() > 0 && (
                      <Badge status="warning" text={`${getErrorCount()} lignes ignorées`} />
                    )}
                  </div>
                </div>
                <CardDescription>
                  Les lignes en rouge contiennent des erreurs et ne seront pas importées. Corrigez le fichier source si nécessaire.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <Table
                    dataSource={previewData}
                    columns={previewColumns}
                    rowKey="_rowIndex"
                    pagination={{ pageSize: 15, showSizeChanger: true }}
                  />
                </div>
              </CardContent>
            </Card>
          )}

          {/* Step 3: Import with Progress */}
          {isPreviewOpen && previewData.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Étape 3 : Lancer l&apos;import</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center gap-4 flex-wrap">
                  <Button
                    variant="default"
                    size="lg"
                    onClick={handleAsyncImport}
                    disabled={importing || importLoading || getValidCount() === 0}
                    className="min-w-[200px]"
                  >
                    <UploadOutlined className="mr-2" />
                    {importing || importLoading ? <Loader /> : `Importer ${getValidCount()} localités (async)`}
                  </Button>
                  {getErrorCount() > 0 && (
                    <Alert
                      type="warning"
                      message={`${getErrorCount()} ligne(s) avec erreurs seront ignorées`}
                      showIcon
                      style={{ flex: 1, minWidth: 200 }}
                    />
                  )}
                  <Tooltip title="L&apos;import utilise des transactions par lots de 500 lignes pour garantir l&apos;idempotence">
                    <Button variant="link" className="text-primary hover:text-primary/80">
                      <SyncOutlined className="mr-1" />
                      Comment ça marche ?
                    </Button>
                  </Tooltip>
                </div>

                {/* Progress Bar */}
                {asyncProgress && (asyncProgress.status === 'processing' || asyncProgress.status === 'pending') && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-sm">
                      <span>Progression: {asyncProgress.progress}% ({asyncProgress.currentBatch}/{asyncProgress.totalBatches} lots)</span>
                      <span>{asyncProgress.elapsedSec}s écoulés</span>
                    </div>
                    <Progress
                      percent={asyncProgress.progress}
                      status={asyncProgress.status === 'failed' ? 'exception' : 'active'}
                      showInfo={true}
                      format={(percent) => `${percent}%`}
                      strokeWidth={8}
                    />
                    {asyncProgress.stats && (
                      <div className="text-xs text-gray-500 flex flex-wrap gap-4">
                        <span>Traitées: {asyncProgress.stats.processedRows}</span>
                        <span>Ignorées: {asyncProgress.stats.skippedRows}</span>
                        <span>Erreurs: {asyncProgress.stats.villages?.errors || 0}</span>
                      </div>
                    )}
                  </div>
                )}

                {/* Error detail for failed async import */}
                {asyncProgress && asyncProgress.status === 'failed' && (
                  <Alert type="error" message={`Import échoué: ${asyncProgress.error}`} showIcon />
                )}
              </CardContent>
            </Card>
          )}

          {/* Results */}
          {showResult && importResult && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <CheckCircleOutlined className={importResult.success ? "text-green-600" : "text-red-600"} />
                  Résultat de l&apos;import
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-4">
                  {HIERARCHY_LEVELS.map((level) => {
                    const key = level.key === 'territoires' ? 'territories' : level.key;
                    const stat = (importResult.stats[key as keyof typeof importResult.stats] as { created: number; updated: number; errors: number }) || { created: 0, updated: 0, errors: 0 };
                    return (
                      <div key={level.key} className="p-4 bg-gray-50 rounded-lg border">
                        <div className="flex items-center gap-2 mb-2">
                          <span className="text-xl">{level.icon}</span>
                          <span className="font-medium text-gray-700">{level.label}</span>
                        </div>
                        <div className="grid grid-cols-3 gap-2 text-sm">
                          <div className="text-center p-2 bg-green-100 rounded">
                            <div className="font-bold text-green-700">{stat.created}</div>
                            <div className="text-xs text-green-600">Créées</div>
                          </div>
                          <div className="text-center p-2 bg-blue-100 rounded">
                            <div className="font-bold text-blue-700">{stat.updated}</div>
                            <div className="text-xs text-blue-600">MAJ</div>
                          </div>
                          <div className="text-center p-2 bg-red-100 rounded">
                            <div className="font-bold text-red-700">{stat.errors}</div>
                            <div className="text-xs text-red-600">Erreurs</div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <Divider>Résumé global</Divider>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div className="p-4 bg-green-50 rounded-lg border border-green-200">
                    <div className="text-3xl font-bold text-green-700">{importResult.stats.totalRows}</div>
                    <div className="text-sm text-green-600">Lignes totales</div>
                  </div>
                  <div className="p-4 bg-blue-50 rounded-lg border border-blue-200">
                    <div className="text-3xl font-bold text-blue-700">{importResult.stats.processedRows}</div>
                    <div className="text-sm text-blue-600">Traitées</div>
                  </div>
                  <div className="p-4 bg-yellow-50 rounded-lg border border-yellow-200">
                    <div className="text-3xl font-bold text-yellow-700">{importResult.stats.skippedRows}</div>
                    <div className="text-sm text-yellow-600">Ignorées</div>
                  </div>
                  <div className="p-4 bg-gray-50 rounded-lg border border-gray-200">
                    <div className="text-3xl font-bold text-gray-700">{Math.round((importResult.stats.processedRows / Math.max(importResult.stats.totalRows, 1)) * 100)}%</div>
                    <div className="text-sm text-gray-600">Taux de succès</div>
                  </div>
                </div>

                {importResult.stats.pays.errors > 0 || importResult.stats.provinces.errors > 0 ||
                 importResult.stats.territoires.errors > 0 || importResult.stats.chefferies.errors > 0 ||
                 importResult.stats.groupements.errors > 0 || importResult.stats.villages.errors > 0 ? (
                  <Alert type="warning" message="Certaines entités ont rencontré des erreurs lors de l'import" showIcon />
                ) : (
                  <Alert type="success" message="Import terminé avec succès ! Toutes les entités ont été créées ou mises à jour." showIcon />
                )}

                <Button onClick={() => {
                  setShowResult(false);
                  setFile(null);
                  setPreviewData([]);
                  setIsPreviewOpen(false);
                  setImportResult(null);
                  setAsyncProgress(null);
                }}>
                  Nouvel import
                </Button>
              </CardContent>
            </Card>
          )}
        </div>
      ),
    },
    {
      key: 'hierarchy',
      label: <Space><EyeOutlined /> Hiérarchie</Space>,
      children: (
        <div className="mt-4">
          {renderHierarchyTab()}
        </div>
      ),
    },
    {
      key: 'status',
      label: <Space><FileTextOutlined /> Statut</Space>,
      children: (
        <div className="mt-4">
          {renderStatusTab()}
        </div>
      ),
    },
  ];

  return (
    <div className="p-4 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Localités & GPS</h1>
          <p className="text-gray-500 mt-1">
            Importer et gérer la hiérarchie géographique de la RDC avec coordonnées GPS
          </p>
        </div>
        <Button
          onClick={handleDownloadTemplate}
          disabled={!token}
          className="gap-2"
        >
          <DownloadOutlined className="mr-2" />
          Télécharger le modèle
        </Button>
      </div>

      <Tabs activeKey={activeTab} onChange={setActiveTab} items={tabsItems} className="w-full" />
    </div>
  );
};

export default HomeLocalities;