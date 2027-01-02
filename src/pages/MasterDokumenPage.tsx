import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  CheckCircle2,
  ClipboardCheck,
  FileCog,
  FileText,
  FolderCheck,
  ShieldAlert,
} from 'lucide-react';
import { useApipStore } from '../store/useApipStore';
import {
  getKmRoleCapabilities,
  getRequirementCategoryName,
  KM_APPLIES_TO_OPTIONS,
  KM_STAGE_LABELS,
} from '../modules/kendali-mutu/kmSeeds';
import { DocumentRequirementsManager } from '../modules/kendali-mutu/DocumentRequirementsManager';
import { DocumentTemplatePanel } from '../components/settings/DocumentTemplatePanel';

type MasterDokumenTab = 'km' | 'usulan';

export const MasterDokumenPage: React.FC = () => {
  const {
    kmRequirements,
    kmDocuments,
    docTemplates,
    masterJenisPengawasan,
    activeUser,
    hasPermission,
    createKmRequirement,
    updateKmRequirement,
    toggleKmRequirementActive,
    deleteKmRequirement,
    setActiveRoute,
    masterDokumenInitialTab,
    setMasterDokumenInitialTab,
    setGeneratorInitialTab,
    openKmGenerator,
    showToast,
  } = useApipStore();

  const [activeTab, setActiveTab] = useState<MasterDokumenTab>(masterDokumenInitialTab || 'km');

  useEffect(() => {
    if (masterDokumenInitialTab) {
      setActiveTab(masterDokumenInitialTab);
    }
  }, [masterDokumenInitialTab]);

  const handleSelectTab = (tab: MasterDokumenTab) => {
    setActiveTab(tab);
    setMasterDokumenInitialTab(tab);
  };

  const roleCaps = useMemo(
    () => getKmRoleCapabilities(activeUser.role, hasPermission),
    [activeUser.role, hasPermission]
  );

  const activeDocTemplateCount = useMemo(
    () => docTemplates.filter((t) => t.enabled).length,
    [docTemplates]
  );

  const activeInspectionTypes = useMemo(
    () =>
      masterJenisPengawasan
        .filter((j) => j.aktif !== false)
        .map((j) => ({ id: j.id, nama: j.nama, kode: j.kode })),
    [masterJenisPengawasan]
  );

  const usageCountByReqId = useMemo(() => {
    const map = new Map<string, number>();
    kmDocuments.forEach((doc) => {
      if (doc.currentVersion > 0) {
        map.set(doc.requirementId, (map.get(doc.requirementId) || 0) + 1);
      }
    });
    return map;
  }, [kmDocuments]);

  const stats = useMemo(() => {
    const total = kmRequirements.length;
    const active = kmRequirements.filter((r) => r.isActive).length;
    const mandatory = kmRequirements.filter((r) => r.isActive && r.isMandatory).length;
    const requiresReview = kmRequirements.filter(
      (r) => r.isActive && (r.requiresReview ?? true)
    ).length;
    const perencanaan = kmRequirements.filter((r) => r.stage === 'PERENCANAAN').length;
    const pelaksanaan = kmRequirements.filter((r) => r.stage === 'PELAKSANAAN').length;
    const pelaporan = kmRequirements.filter((r) => r.stage === 'PELAPORAN').length;
    const withSampleTemplate = kmRequirements.filter((r) =>
      Boolean(r.sampleTemplateFileName)
    ).length;
    const totalLinkedDocs = Array.from(usageCountByReqId.values()).reduce(
      (sum, val) => sum + val,
      0
    );
    return {
      total,
      active,
      mandatory,
      requiresReview,
      perencanaan,
      pelaksanaan,
      pelaporan,
      withSampleTemplate,
      totalLinkedDocs,
    };
  }, [kmRequirements, usageCountByReqId]);

  const appliesToLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    KM_APPLIES_TO_OPTIONS.forEach((opt) => map.set(opt.value, opt.label));
    return map;
  }, []);

  const handleExportExcel = () => {
    if (kmRequirements.length === 0) {
      showToast('Belum ada template persyaratan dokumen untuk diekspor.', 'info');
      return;
    }

    const sorted = [...kmRequirements].sort((a, b) => a.sortOrder - b.sortOrder);
    const rows = sorted.map((req, index) => ({
      No: index + 1,
      Urutan: req.sortOrder,
      Kode: req.code,
      'Nama Dokumen': req.name,
      Tahap: KM_STAGE_LABELS[req.stage],
      Kategori: getRequirementCategoryName(req),
      'Jenis Pengawasan':
        !req.inspectionType || req.inspectionType === 'ALL'
          ? 'Semua Jenis Pengawasan'
          : req.inspectionType,
      Cakupan: appliesToLabelMap.get(req.appliesTo || 'SEMUA') || req.appliesTo || 'Semua',
      Sifat: req.isMandatory ? 'Wajib' : 'Opsional',
      'Perlu Reviu': (req.requiresReview ?? true) ? 'Ya (Dalnis / PT)' : 'Tidak',
      'Perlu Persetujuan': (req.requiresApproval ?? true) ? 'Ya (Pimpinan)' : 'Tidak',
      Ekstensi: (req.allowedExtensions || []).join(', '),
      'Batas Ukuran (MB)': req.maxFileSizeMb,
      'Contoh File Template': req.sampleTemplateFileName || '-',
      Status: req.isActive ? 'Aktif' : 'Nonaktif',
      'Jumlah Dokumen KM': usageCountByReqId.get(req.id) || 0,
      Deskripsi: req.description || '',
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [
      { wch: 5 },
      { wch: 8 },
      { wch: 16 },
      { wch: 36 },
      { wch: 14 },
      { wch: 24 },
      { wch: 24 },
      { wch: 20 },
      { wch: 12 },
      { wch: 18 },
      { wch: 18 },
      { wch: 22 },
      { wch: 16 },
      { wch: 28 },
      { wch: 12 },
      { wch: 18 },
      { wch: 44 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Master Dokumen');
    const dateStamp = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, `Master_Template_Dokumen_APIP_${dateStamp}.xlsx`);
    showToast('Daftar Master Dokumen berhasil diekspor ke Excel.', 'success');
  };

  return (
    <div className="space-y-5">
      {/* Header Banner + Tab Navigasi */}
      <div className="rounded-xl border border-outline bg-surface overflow-hidden">
        <div className="p-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <FileCog className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-bold text-on-surface tracking-tight">
                Master Template Dokumen Pengawasan
              </h1>
              <p className="text-xs text-on-surface-variant mt-0.5">
                Kelola template persyaratan dokumen Kendali Mutu (KM) serta format Dokumen Usulan
                Pengawasan yang digunakan pada Generator Dokumen dan perencanaan penugasan.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (activeTab === 'km') {
                setActiveRoute('kendali-mutu');
              } else {
                setGeneratorInitialTab('usulan');
                setActiveRoute('generator');
              }
            }}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-outline bg-background px-3.5 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container whitespace-nowrap transition-colors self-start lg:self-auto"
          >
            {activeTab === 'km' ? (
              <>
                <FolderCheck className="w-3.5 h-3.5 text-primary" />
                <span>Buka Kendali Mutu (KM)</span>
              </>
            ) : (
              <>
                <FileText className="w-3.5 h-3.5 text-primary" />
                <span>Buka Generator Dokumen</span>
              </>
            )}
          </button>
        </div>

        {/* Navigation Tabs */}
        <nav
          aria-label="Navigasi tab master dokumen"
          className="px-4 border-t border-outline flex items-center gap-1 overflow-x-auto bg-background/60"
        >
          <button
            type="button"
            onClick={() => handleSelectTab('km')}
            className={`inline-flex items-center gap-2 px-3.5 py-3 border-b-2 font-label text-label-sm whitespace-nowrap transition-colors ${
              activeTab === 'km'
                ? 'border-primary text-primary bg-surface'
                : 'border-transparent text-on-surface-variant hover:text-on-surface hover:bg-hover-tint'
            }`}
          >
            <FolderCheck className="w-4 h-4" />
            <span>Dokumen Kendali Mutu (KM)</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] tabular-nums ${
                activeTab === 'km'
                  ? 'bg-primary-container text-on-primary-container'
                  : 'bg-outline/30 text-on-surface-variant'
              }`}
            >
              {kmRequirements.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleSelectTab('usulan')}
            className={`inline-flex items-center gap-2 px-3.5 py-3 border-b-2 font-label text-label-sm whitespace-nowrap transition-colors ${
              activeTab === 'usulan'
                ? 'border-primary text-primary bg-surface'
                : 'border-transparent text-on-surface-variant hover:text-on-surface hover:bg-hover-tint'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>Dokumen Usulan Pengawasan</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] tabular-nums ${
                activeTab === 'usulan'
                  ? 'bg-primary-container text-on-primary-container'
                  : 'bg-outline/30 text-on-surface-variant'
              }`}
            >
              {activeDocTemplateCount}
            </span>
          </button>
        </nav>

        {/* Summary KPI Strip (KM Tab) */}
        {activeTab === 'km' && (
        <div className="p-4 border-t border-outline">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-lg border border-outline bg-background p-3">
            <div className="flex items-center justify-between text-[11px] font-medium text-on-surface-variant">
              <span>Total Template</span>
              <FileText className="w-3.5 h-3.5 text-primary" />
            </div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-xl font-bold text-on-surface tabular-nums">
                {stats.total}
              </span>
              <span className="text-[11px] text-on-surface-variant tabular-nums">
                {stats.totalLinkedDocs} berkas KM
              </span>
            </div>
          </div>

          <div className="rounded-lg border border-outline bg-background p-3">
            <div className="flex items-center justify-between text-[11px] font-medium text-on-surface-variant">
              <span>Template Aktif</span>
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-xl font-bold text-on-surface tabular-nums">
                {stats.active}
              </span>
              <span className="text-[11px] text-on-surface-variant tabular-nums">
                {stats.total - stats.active} nonaktif
              </span>
            </div>
          </div>

          <div className="rounded-lg border border-outline bg-background p-3">
            <div className="flex items-center justify-between text-[11px] font-medium text-on-surface-variant">
              <span>Dokumen Wajib</span>
              <ShieldAlert className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            </div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-xl font-bold text-on-surface tabular-nums">
                {stats.mandatory}
              </span>
              <span className="text-[11px] text-on-surface-variant tabular-nums">
                {stats.active - stats.mandatory} opsional
              </span>
            </div>
          </div>

          <div className="rounded-lg border border-outline bg-background p-3">
            <div className="flex items-center justify-between text-[11px] font-medium text-on-surface-variant">
              <span>Perlu Reviu Dalnis</span>
              <ClipboardCheck className="w-3.5 h-3.5 text-primary" />
            </div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-xl font-bold text-on-surface tabular-nums">
                {stats.requiresReview}
              </span>
              <span className="text-[11px] text-on-surface-variant tabular-nums">
                dari {stats.active} aktif
              </span>
            </div>
          </div>
        </div>

        {/* Stage Breakdown Row */}
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-on-surface-variant">
          <span className="font-semibold text-on-surface">Distribusi Tahap:</span>
          <span className="tabular-nums">
            Perencanaan: <strong className="text-on-surface">{stats.perencanaan}</strong> template
          </span>
          <span className="text-outline">•</span>
          <span className="tabular-nums">
            Pelaksanaan: <strong className="text-on-surface">{stats.pelaksanaan}</strong> template
          </span>
          <span className="text-outline">•</span>
          <span className="tabular-nums">
            Pelaporan: <strong className="text-on-surface">{stats.pelaporan}</strong> template
          </span>
          <span className="text-outline">•</span>
          <span className="tabular-nums">
            Contoh Template:{' '}
            <strong className="text-on-surface">
              {stats.withSampleTemplate}/{stats.total}
            </strong>{' '}
            tersedia
          </span>
        </div>
        </div>
        )}
      </div>

      {/* TAB: DOKUMEN KENDALI MUTU (KM) */}
      {activeTab === 'km' && (
        <DocumentRequirementsManager
          requirements={kmRequirements}
          canManage={roleCaps.canManageMaster}
          inspectionTypes={activeInspectionTypes}
          usageCountByReqId={usageCountByReqId}
          title="Daftar Template Persyaratan Dokumen"
          subtitle="Selaras langsung dengan Modul Kendali Mutu (KM) berdasarkan tahap, jenis pengawasan, dan ketentuan berkas."
          onCreate={createKmRequirement}
          onUpdate={updateKmRequirement}
          onToggleActive={toggleKmRequirementActive}
          onDelete={deleteKmRequirement}
          onExportExcel={handleExportExcel}
          onOpenKm={() => setActiveRoute('kendali-mutu')}
          onOpenGenerator={() => openKmGenerator()}
          onNotify={showToast}
          uploadedByLabel={activeUser.name || activeUser.role}
        />
      )}

      {/* TAB: DOKUMEN USULAN PENGAWASAN */}
      {activeTab === 'usulan' && (
        <DocumentTemplatePanel title="DOKUMEN USULAN PENGAWASAN" />
      )}
    </div>
  );
};
