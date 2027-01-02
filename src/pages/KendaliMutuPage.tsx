import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Eye,
  FileCheck2,
  FolderCheck,
  History,
  Lock,
  Search,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { useApipStore } from '../store/useApipStore';
import {
  KmAssignmentDocument,
  KmDocumentRequirement,
  KmDocumentStage,
  KmDocumentStatus,
} from '../types';
import {
  buildChecklistForAssignment,
  calculateKmKpi,
  formatFileSize,
  formatKmDateTime,
  getKmRoleCapabilities,
  KM_STAGE_LABELS,
  KM_STAGE_OPTIONS,
  KM_STATUS_LABELS,
} from '../modules/kendali-mutu/kmSeeds';
import { KmStatusBadge } from '../modules/kendali-mutu/KmStatusBadge';
import { UploadDocumentModal } from '../modules/kendali-mutu/UploadDocumentModal';
import { ReviewDocumentModal } from '../modules/kendali-mutu/ReviewDocumentModal';
import { VersionHistoryModal } from '../modules/kendali-mutu/VersionHistoryModal';
import { DocumentPreviewModal } from '../modules/kendali-mutu/DocumentPreviewModal';
import { ReviewQueueView } from '../modules/kendali-mutu/ReviewQueueView';
import { DocumentRequirementsManager } from '../modules/kendali-mutu/DocumentRequirementsManager';
import { downloadKmSampleTemplate } from '../modules/kendali-mutu/fileSessionCache';
import { filterListByIrban } from '../utils/irbanFilter';

type KmTab = 'checklist' | 'queue' | 'master';

const KPI_CATEGORY_META: Record<
  'LENGKAP' | 'HAMPIR_LENGKAP' | 'BELUM_LENGKAP' | 'KRITIS',
  { label: string; className: string; barClass: string }
> = {
  LENGKAP: {
    label: 'Lengkap (100%)',
    className:
      'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300',
    barClass: 'bg-emerald-600',
  },
  HAMPIR_LENGKAP: {
    label: 'Hampir Lengkap',
    className:
      'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-blue-300',
    barClass: 'bg-blue-600',
  },
  BELUM_LENGKAP: {
    label: 'Belum Lengkap',
    className:
      'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300',
    barClass: 'bg-amber-500',
  },
  KRITIS: {
    label: 'Perlu Perhatian',
    className:
      'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300',
    barClass: 'bg-rose-600',
  },
};

export const KendaliMutuPage: React.FC = () => {
  const {
    assignments,
    tahunAnggaran,
    activeUser,
    hasPermission,
    showToast,
    kmRequirements,
    kmDocuments,
    masterJenisPengawasan,
    uploadKmDocument,
    submitKmReview,
    approveKmDocument,
    finalizeKmDocument,
    createKmRequirement,
    updateKmRequirement,
    toggleKmRequirementActive,
    deleteKmRequirement,
    openKmGenerator,
  } = useApipStore();

  const scopedAssignments = useMemo(
    () => filterListByIrban(assignments, activeUser),
    [assignments, activeUser]
  );

  const sortedAssignments = useMemo(() => {
    const activeYear = scopedAssignments.filter((a) => a.tahunAnggaran === tahunAnggaran);
    const otherYears = scopedAssignments.filter((a) => a.tahunAnggaran !== tahunAnggaran);
    return [...activeYear, ...otherYears];
  }, [scopedAssignments, tahunAnggaran]);

  const [activeTab, setActiveTab] = useState<KmTab>('checklist');
  const [selectedAssignmentId, setSelectedAssignmentId] = useState<string>(
    () => sortedAssignments[0]?.id || ''
  );

  useEffect(() => {
    if (!sortedAssignments.length) {
      if (selectedAssignmentId) setSelectedAssignmentId('');
      return;
    }
    const stillExists = sortedAssignments.some((a) => a.id === selectedAssignmentId);
    if (!stillExists) {
      setSelectedAssignmentId(sortedAssignments[0].id);
    }
  }, [sortedAssignments, selectedAssignmentId]);

  const [stageFilter, setStageFilter] = useState<'ALL' | KmDocumentStage>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | KmDocumentStatus>('ALL');
  const [mandatoryOnly, setMandatoryOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [focusedReqCode, setFocusedReqCode] = useState<string | null>(null);

  const [uploadTarget, setUploadTarget] = useState<{
    req: KmDocumentRequirement;
    doc: KmAssignmentDocument;
  } | null>(null);
  const [reviewTarget, setReviewTarget] = useState<{
    doc: KmAssignmentDocument;
    assignmentLabel: string;
  } | null>(null);
  const [historyTarget, setHistoryTarget] = useState<{
    doc: KmAssignmentDocument;
    assignmentLabel: string;
  } | null>(null);
  const [previewTarget, setPreviewTarget] = useState<{
    doc: KmAssignmentDocument;
    assignmentLabel: string;
  } | null>(null);
  const [finalizeConfirmDoc, setFinalizeConfirmDoc] =
    useState<KmAssignmentDocument | null>(null);

  const roleCaps = useMemo(
    () => getKmRoleCapabilities(activeUser.role, hasPermission),
    [activeUser.role, hasPermission]
  );

  const selectedAssignment = useMemo(
    () => sortedAssignments.find((a) => a.id === selectedAssignmentId) || null,
    [sortedAssignments, selectedAssignmentId]
  );

  const selectedAssignmentLabel = useMemo(() => {
    if (!selectedAssignment) return '-';
    const objek =
      selectedAssignment.opdTargets?.[0]?.opdName ||
      selectedAssignment.namaPenugasan ||
      selectedAssignment.nomorRegister;
    return `${selectedAssignment.nomorRegister} • ${objek}`;
  }, [selectedAssignment]);

  const reqById = useMemo(
    () => new Map(kmRequirements.map((r) => [r.id, r])),
    [kmRequirements]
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

  const checklistDocs = useMemo(() => {
    if (!selectedAssignmentId) return [];
    return buildChecklistForAssignment(
      selectedAssignmentId,
      kmRequirements,
      kmDocuments,
      selectedAssignment?.jenisPenugasan
    );
  }, [selectedAssignmentId, kmRequirements, kmDocuments, selectedAssignment?.jenisPenugasan]);

  const kpi = useMemo(
    () =>
      calculateKmKpi(
        kmRequirements,
        checklistDocs,
        selectedAssignment?.jenisPenugasan
      ),
    [kmRequirements, checklistDocs, selectedAssignment?.jenisPenugasan]
  );

  const scopedAssignmentIds = useMemo(
    () => new Set(scopedAssignments.map((a) => a.id)),
    [scopedAssignments]
  );

  const scopedKmDocuments = useMemo(
    () => kmDocuments.filter((d) => scopedAssignmentIds.has(d.assignmentId)),
    [kmDocuments, scopedAssignmentIds]
  );

  const globalQueueCount = useMemo(
    () =>
      scopedKmDocuments.filter(
        (d) =>
          d.status === 'DIUPLOAD' ||
          d.status === 'DIREVIEW' ||
          d.status === 'REVIEW_ULANG'
      ).length,
    [scopedKmDocuments]
  );

  const filteredChecklist = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return checklistDocs.filter((doc) => {
      if (stageFilter !== 'ALL' && doc.stage !== stageFilter) return false;
      if (statusFilter !== 'ALL' && doc.status !== statusFilter) return false;
      if (mandatoryOnly && !doc.isMandatory) return false;
      if (q) {
        const req = reqById.get(doc.requirementId);
        const hay = [
          doc.requirementCode,
          doc.requirementName,
          doc.currentFileName || '',
          doc.documentNumber || '',
          req?.description || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [checklistDocs, stageFilter, statusFilter, mandatoryOnly, searchQuery, reqById]);

  const getAssignmentLabelById = (assignmentId: string) => {
    const found = scopedAssignments.find((a) => a.id === assignmentId);
    if (!found) return assignmentId;
    const objek = found.opdTargets?.[0]?.opdName || found.namaPenugasan || found.nomorRegister;
    return `${found.nomorRegister} • ${objek}`;
  };

  const handleChipClick = (doc: KmAssignmentDocument) => {
    setStageFilter('ALL');
    setStatusFilter('ALL');
    setMandatoryOnly(false);
    setSearchQuery('');
    setFocusedReqCode(doc.requirementCode);
    const el = window.document.getElementById(`km-row-${doc.requirementCode}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    window.setTimeout(() => {
      setFocusedReqCode((prev) => (prev === doc.requirementCode ? null : prev));
    }, 2400);
  };

  const handleExportExcel = () => {
    if (!selectedAssignment) {
      showToast('Pilih penugasan terlebih dahulu sebelum mengekspor.', 'info');
      return;
    }
    const rows = checklistDocs.map((doc, idx) => ({
      No: idx + 1,
      'Nomor Register': selectedAssignment.nomorRegister,
      'Nomor SP': selectedAssignment.nomorSp || '-',
      'Tahun Anggaran': selectedAssignment.tahunAnggaran,
      Kode: doc.requirementCode,
      Tahap: KM_STAGE_LABELS[doc.stage],
      'Nama Dokumen': doc.requirementName,
      Sifat: doc.isMandatory ? 'Wajib' : 'Opsional',
      Status: KM_STATUS_LABELS[doc.status],
      Versi: doc.currentVersion > 0 ? `V${doc.currentVersion}` : '-',
      'Nama Berkas': doc.currentFileName || '-',
      'Ukuran Berkas': formatFileSize(doc.currentFileSizeBytes),
      'Nomor Dokumen': doc.documentNumber || '-',
      'Pengunggah Terakhir': doc.lastUploadedBy || '-',
      'Pereviu Terakhir': doc.lastReviewedBy || '-',
      'Catatan Reviu Terakhir': doc.lastReviewNotes || '-',
      Terkunci: doc.isLocked ? 'Ya (Final)' : 'Tidak',
      'Diperbarui Pada': formatKmDateTime(doc.updatedAt),
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Checklist KM');
    const safeReg = selectedAssignment.nomorRegister.replace(/[^a-zA-Z0-9_-]/g, '_');
    XLSX.writeFile(wb, `Kendali_Mutu_${safeReg}.xlsx`);
    showToast(`Checklist Kendali Mutu (${rows.length} dokumen) berhasil diekspor.`);
  };

  const handleApprove = (doc: KmAssignmentDocument) => {
    approveKmDocument(doc.assignmentId, doc.requirementId);
  };

  const handleConfirmFinalize = () => {
    if (!finalizeConfirmDoc) return;
    finalizeKmDocument(finalizeConfirmDoc.assignmentId, finalizeConfirmDoc.requirementId);
    setFinalizeConfirmDoc(null);
  };

  const kpiMeta = KPI_CATEGORY_META[kpi.statusCategory];
  const ketuaTimName =
    selectedAssignment?.team?.find((m) => m.role === 'Ketua Tim (KT)')?.name || '-';
  const primaryObjekName =
    selectedAssignment?.opdTargets?.[0]?.opdName ||
    selectedAssignment?.namaPenugasan ||
    '-';

  const getChipClass = (doc: KmAssignmentDocument) => {
    if (doc.status === 'FINAL') {
      return 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300';
    }
    if (doc.status === 'DISETUJUI') {
      return 'border-blue-300 bg-blue-50 text-blue-800 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300';
    }
    if (doc.status === 'DIUPLOAD' || doc.status === 'DIREVIEW' || doc.status === 'REVIEW_ULANG') {
      return 'border-violet-300 bg-violet-50 text-violet-800 dark:border-violet-800 dark:bg-violet-950/40 dark:text-violet-300';
    }
    if (doc.status === 'PERLU_PERBAIKAN' || doc.status === 'REVISI') {
      return 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300';
    }
    return 'border-outline bg-background text-on-surface-variant hover:bg-surface-container';
  };

  return (
    <div className="space-y-5">
      {/* Top Toolbar */}
      <div className="rounded-xl border border-outline bg-surface p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <FolderCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-bold text-on-surface tracking-tight">
                Pusat Kendali Mutu Pengawasan (KM)
              </h1>
              <p className="text-xs text-on-surface-variant mt-0.5">
                Pengendalian kelengkapan {kpi.totalRequired} dokumen standar pengawasan tahap
                Perencanaan, Pelaksanaan, dan Pelaporan sesuai konfigurasi Master Dokumen.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="min-w-[240px] flex-1 sm:flex-none">
              <label htmlFor="km-assignment-select" className="sr-only">
                Pilih Penugasan
              </label>
              <select
                id="km-assignment-select"
                value={selectedAssignmentId}
                onChange={(e) => setSelectedAssignmentId(e.target.value)}
                className="w-full rounded-lg border border-outline bg-background px-3 py-2 text-xs font-medium text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
              >
                {sortedAssignments.length === 0 ? (
                  <option value="">Belum ada data penugasan</option>
                ) : (
                  sortedAssignments.map((a) => {
                    const objek = a.opdTargets?.[0]?.opdName || a.namaPenugasan;
                    return (
                      <option key={a.id} value={a.id}>
                        [TA {a.tahunAnggaran}] {a.nomorRegister} — {objek}
                      </option>
                    );
                  })
                )}
              </select>
            </div>

            <button
              type="button"
              onClick={handleExportExcel}
              disabled={!selectedAssignment}
              className="inline-flex items-center gap-1.5 rounded-lg border border-outline bg-background px-3.5 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Ekspor Excel</span>
            </button>
          </div>
        </div>

        {/* Sub-Tabs */}
        <div className="mt-4 pt-3 border-t border-outline flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('checklist')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
              activeTab === 'checklist'
                ? 'bg-primary text-on-primary'
                : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
            }`}
          >
            <FileCheck2 className="w-3.5 h-3.5" />
            <span>Kendali Dokumen Penugasan</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('queue')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
              activeTab === 'queue'
                ? 'bg-primary text-on-primary'
                : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
            }`}
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            <span>Antrean Reviu</span>
            <span
              className={`ml-0.5 rounded px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                activeTab === 'queue'
                  ? 'bg-white/20 text-on-primary'
                  : 'bg-surface-container text-on-surface'
              }`}
            >
              {globalQueueCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('master')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
              activeTab === 'master'
                ? 'bg-primary text-on-primary'
                : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Master Persyaratan</span>
            <span
              className={`ml-0.5 rounded px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                activeTab === 'master'
                  ? 'bg-white/20 text-on-primary'
                  : 'bg-surface-container text-on-surface'
              }`}
            >
              {kmRequirements.length}
            </span>
          </button>
        </div>
      </div>

      {/* Tab Content */}
      {activeTab === 'queue' && (
        <ReviewQueueView
          documents={scopedKmDocuments}
          assignments={scopedAssignments}
          canReview={roleCaps.canReview}
          onReviewDocument={(doc) =>
            setReviewTarget({
              doc,
              assignmentLabel: getAssignmentLabelById(doc.assignmentId),
            })
          }
          onPreviewDocument={(doc) =>
            setPreviewTarget({
              doc,
              assignmentLabel: getAssignmentLabelById(doc.assignmentId),
            })
          }
          onOpenAssignment={(assignmentId) => {
            setSelectedAssignmentId(assignmentId);
            setActiveTab('checklist');
          }}
        />
      )}

      {activeTab === 'master' && (
        <DocumentRequirementsManager
          requirements={kmRequirements}
          canManage={roleCaps.canManageMaster}
          inspectionTypes={activeInspectionTypes}
          usageCountByReqId={usageCountByReqId}
          onCreate={createKmRequirement}
          onUpdate={updateKmRequirement}
          onToggleActive={toggleKmRequirementActive}
          onDelete={deleteKmRequirement}
          onOpenGenerator={() => openKmGenerator(selectedAssignmentId || undefined)}
          onNotify={showToast}
          uploadedByLabel={activeUser.name || activeUser.role}
        />
      )}

      {activeTab === 'checklist' && (
        <>
          {!selectedAssignment ? (
            <div className="rounded-xl border border-outline bg-surface px-6 py-12 text-center">
              <FolderCheck className="w-8 h-8 text-on-surface-variant/60 mx-auto mb-2" />
              <p className="text-sm font-semibold text-on-surface">
                Belum ada penugasan tersedia
              </p>
              <p className="text-xs text-on-surface-variant mt-1">
                Buat usulan penugasan terlebih dahulu agar checklist kendali mutu dapat dipantau.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Assignment Metadata Banner */}
              <div className="rounded-xl border border-outline bg-surface p-4">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                  <div>
                    <div className="text-[11px] text-on-surface-variant">Nomor Register / SP</div>
                    <div className="font-mono font-semibold text-on-surface mt-0.5">
                      {selectedAssignment.nomorRegister}
                    </div>
                    <div className="text-[11px] font-mono text-on-surface-variant">
                      {selectedAssignment.nomorSp || 'SP belum diterbitkan'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-on-surface-variant">Objek Pengawasan</div>
                    <div className="font-semibold text-on-surface mt-0.5 line-clamp-2">
                      {primaryObjekName}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-on-surface-variant">Jenis & Irban</div>
                    <div className="font-semibold text-on-surface mt-0.5">
                      {selectedAssignment.jenisPenugasan}
                    </div>
                    <div className="text-[11px] text-on-surface-variant">
                      {selectedAssignment.irban} • Ketua Tim: {ketuaTimName}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-on-surface-variant">Pelaksanaan & Status</div>
                    <div className="font-semibold text-on-surface mt-0.5 tabular-nums">
                      {selectedAssignment.tanggalMulai} s.d. {selectedAssignment.tanggalSelesai}
                    </div>
                    <div className="text-[11px] text-primary font-medium">
                      {selectedAssignment.status}
                    </div>
                  </div>
                </div>
              </div>

              {/* 5 KPI Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <div className="rounded-xl border border-outline bg-surface p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-on-surface-variant">
                      Kelengkapan Final
                    </span>
                    <span
                      className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap ${kpiMeta.className}`}
                    >
                      {kpiMeta.label}
                    </span>
                  </div>
                  <div className="mt-2 text-2xl font-bold text-on-surface tabular-nums">
                    {kpi.completenessRate}%
                  </div>
                  <div className="mt-2 h-1.5 w-full rounded-full bg-surface-container overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${kpiMeta.barClass}`}
                      style={{ width: `${Math.min(100, Math.max(0, kpi.completenessRate))}%` }}
                    />
                  </div>
                </div>

                <div className="rounded-xl border border-outline bg-surface p-4">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-on-surface-variant">
                    Ketersediaan Wajib
                  </div>
                  <div className="mt-2 text-2xl font-bold text-on-surface tabular-nums">
                    {kpi.mandatoryAvailable} / {kpi.mandatoryRequired}
                  </div>
                  <div className="mt-1 text-[11px] text-on-surface-variant tabular-nums">
                    {kpi.availabilityRate}% sudah diunggah
                  </div>
                </div>

                <div className="rounded-xl border border-outline bg-surface p-4">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-on-surface-variant">
                    Dokumen Final
                  </div>
                  <div className="mt-2 text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {kpi.finalCount}
                  </div>
                  <div className="mt-1 text-[11px] text-on-surface-variant tabular-nums">
                    Dari {kpi.totalRequired} dokumen aktif
                  </div>
                </div>

                <div className="rounded-xl border border-outline bg-surface p-4">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-on-surface-variant">
                    Perlu Perbaikan
                  </div>
                  <div className="mt-2 text-2xl font-bold text-amber-700 dark:text-amber-400 tabular-nums">
                    {kpi.needsRevisionCount}
                  </div>
                  <div className="mt-1 text-[11px] text-on-surface-variant tabular-nums">
                    {kpi.reviewQueueCount} sedang menunggu reviu
                  </div>
                </div>

                <div className="rounded-xl border border-outline bg-surface p-4">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-on-surface-variant">
                    Belum Ada (Wajib)
                  </div>
                  <div className="mt-2 text-2xl font-bold text-rose-700 dark:text-rose-400 tabular-nums">
                    {kpi.notYetAvailableCount}
                  </div>
                  <div className="mt-1 text-[11px] text-on-surface-variant">
                    Segera lengkapi dokumen wajib
                  </div>
                </div>
              </div>

              {/* Compact 23-Document Quick Navigator Strip */}
              <div className="rounded-xl border border-outline bg-surface p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-on-surface-variant">
                    Peta Cepat Kelengkapan ({checklistDocs.length} Dokumen)
                  </span>
                  <span className="text-[11px] text-on-surface-variant">
                    Klik kode untuk menuju baris dokumen
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {checklistDocs.map((doc) => (
                    <button
                      key={doc.requirementCode}
                      type="button"
                      onClick={() => handleChipClick(doc)}
                      title={`${doc.requirementCode} — ${doc.requirementName} (${KM_STATUS_LABELS[doc.status]})`}
                      className={`rounded border px-2 py-0.5 text-[10px] font-mono font-semibold whitespace-nowrap transition-colors ${getChipClass(
                        doc
                      )}`}
                    >
                      {doc.requirementCode.replace('KM-', '')}
                    </button>
                  ))}
                </div>
              </div>

              {/* Filter Bar */}
              <div className="rounded-xl border border-outline bg-surface p-3.5">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center rounded-lg border border-outline bg-background p-0.5">
                      {(['ALL', ...KM_STAGE_OPTIONS] as const).map((stage) => (
                        <button
                          key={stage}
                          type="button"
                          onClick={() => setStageFilter(stage)}
                          className={`rounded-md px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                            stageFilter === stage
                              ? 'bg-primary text-on-primary'
                              : 'text-on-surface-variant hover:text-on-surface'
                          }`}
                        >
                          {stage === 'ALL' ? 'Semua Tahap' : KM_STAGE_LABELS[stage]}
                        </button>
                      ))}
                    </div>

                    <select
                      value={statusFilter}
                      onChange={(e) =>
                        setStatusFilter(e.target.value as 'ALL' | KmDocumentStatus)
                      }
                      className="rounded-lg border border-outline bg-background px-2.5 py-1.5 text-xs text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
                    >
                      <option value="ALL">Semua Status</option>
                      {(Object.keys(KM_STATUS_LABELS) as KmDocumentStatus[]).map((st) => (
                        <option key={st} value={st}>
                          {KM_STATUS_LABELS[st]}
                        </option>
                      ))}
                    </select>

                    <label className="inline-flex items-center gap-1.5 text-xs text-on-surface cursor-pointer select-none px-1">
                      <input
                        type="checkbox"
                        checked={mandatoryOnly}
                        onChange={(e) => setMandatoryOnly(e.target.checked)}
                        className="rounded border-outline text-primary focus:ring-primary"
                      />
                      <span>Hanya Wajib</span>
                    </label>
                  </div>

                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Cari kode, nama dokumen, berkas..."
                      className="w-full sm:w-64 rounded-lg border border-outline bg-background pl-8 pr-3 py-1.5 text-xs text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
                    />
                  </div>
                </div>
              </div>

              {/* Checklist Table */}
              <div className="rounded-xl border border-outline bg-surface overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-outline bg-surface-container text-on-surface-variant uppercase tracking-wide text-[11px]">
                        <th className="py-3 px-4 font-semibold whitespace-nowrap">Kode & Tahap</th>
                        <th className="py-3 px-4 font-semibold">Nama Dokumen & Berkas</th>
                        <th className="py-3 px-4 font-semibold whitespace-nowrap">Sifat</th>
                        <th className="py-3 px-4 font-semibold whitespace-nowrap">Versi</th>
                        <th className="py-3 px-4 font-semibold whitespace-nowrap">Status</th>
                        <th className="py-3 px-4 font-semibold whitespace-nowrap">Diperbarui</th>
                        <th className="py-3 px-4 font-semibold text-right whitespace-nowrap">
                          Aksi
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline">
                      {filteredChecklist.length === 0 ? (
                        <tr>
                          <td
                            colSpan={7}
                            className="py-10 px-4 text-center text-xs text-on-surface-variant"
                          >
                            Tidak ada dokumen yang sesuai dengan filter saat ini.
                          </td>
                        </tr>
                      ) : (
                        filteredChecklist.map((doc) => {
                          const req = reqById.get(doc.requirementId);
                          const isLockedOrFinal = doc.isLocked || doc.status === 'FINAL';
                          const hasFile = doc.currentVersion > 0;
                          const isHighlighted = focusedReqCode === doc.requirementCode;

                          return (
                            <tr
                              key={doc.requirementId}
                              id={`km-row-${doc.requirementCode}`}
                              className={`transition-colors ${
                                isHighlighted
                                  ? 'bg-primary/10'
                                  : 'hover:bg-surface-container/60'
                              }`}
                            >
                              <td className="py-3 px-4 align-top whitespace-nowrap">
                                <div className="font-mono font-semibold text-primary">
                                  {doc.requirementCode}
                                </div>
                                <div className="text-[11px] text-on-surface-variant mt-0.5">
                                  {KM_STAGE_LABELS[doc.stage]}
                                </div>
                              </td>
                              <td className="py-3 px-4 align-top min-w-[260px]">
                                <div className="font-semibold text-on-surface flex items-center gap-1.5">
                                  <span>{doc.requirementName}</span>
                                  {isLockedOrFinal && (
                                    <Lock
                                      className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0"
                                      aria-label="Terkunci"
                                    />
                                  )}
                                </div>
                                {doc.currentFileName ? (
                                  <div className="mt-0.5 text-[11px] text-on-surface-variant">
                                    <span className="font-medium text-on-surface">
                                      {doc.currentFileName}
                                    </span>{' '}
                                    • {formatFileSize(doc.currentFileSizeBytes)}
                                    {doc.documentNumber ? ` • No. ${doc.documentNumber}` : ''}
                                  </div>
                                ) : (
                                  <div className="mt-0.5 text-[11px] text-on-surface-variant">
                                    {req?.description || 'Belum ada berkas yang diunggah.'}
                                  </div>
                                )}
                                {req?.sampleTemplateFileName && (
                                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const ok = downloadKmSampleTemplate(req);
                                        if (!ok) {
                                          showToast(
                                            'File contoh template belum tersedia atau masih disinkronkan dari cloud.',
                                            'danger'
                                          );
                                          return;
                                        }
                                        showToast(
                                          `Mengunduh contoh template ${req.sampleTemplateFileName}.`,
                                          'success'
                                        );
                                      }}
                                      disabled={!req.sampleTemplateDataUrl}
                                      title={
                                        req.sampleTemplateDataUrl
                                          ? `Unduh contoh template: ${req.sampleTemplateFileName}`
                                          : 'File contoh template sedang disinkronkan'
                                      }
                                      className="inline-flex items-center gap-1 rounded border border-outline bg-background px-2 py-0.5 text-[10px] font-semibold text-primary hover:bg-surface-container disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap transition-colors"
                                    >
                                      <Download className="w-3 h-3 shrink-0" />
                                      <span>Unduh Contoh</span>
                                    </button>
                                    <span
                                      className="max-w-[200px] truncate text-[10px] text-on-surface-variant"
                                      title={req.sampleTemplateFileName}
                                    >
                                      {req.sampleTemplateFileName}
                                    </span>
                                    <span className="text-[10px] text-on-surface-variant tabular-nums">
                                      ({formatFileSize(req.sampleTemplateSizeBytes)})
                                    </span>
                                  </div>
                                )}
                                {doc.lastReviewNotes && (
                                  <div className="mt-1 rounded border border-outline bg-background px-2 py-1 text-[11px] text-on-surface-variant">
                                    <span className="font-semibold text-on-surface">
                                      Catatan Reviu:
                                    </span>{' '}
                                    {doc.lastReviewNotes}
                                  </div>
                                )}
                              </td>
                              <td className="py-3 px-4 align-top whitespace-nowrap">
                                {doc.isMandatory ? (
                                  <span className="inline-flex items-center rounded border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300">
                                    Wajib
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center rounded border border-outline bg-background px-2 py-0.5 text-[11px] font-medium text-on-surface-variant">
                                    Opsional
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-4 align-top whitespace-nowrap font-mono tabular-nums text-on-surface">
                                {hasFile ? `V${doc.currentVersion}` : '-'}
                              </td>
                              <td className="py-3 px-4 align-top whitespace-nowrap">
                                <KmStatusBadge status={doc.status} />
                              </td>
                              <td className="py-3 px-4 align-top whitespace-nowrap text-on-surface-variant tabular-nums">
                                <div>{formatKmDateTime(doc.updatedAt)}</div>
                                {doc.lastUploadedBy && (
                                  <div className="text-[11px]">{doc.lastUploadedBy}</div>
                                )}
                              </td>
                              <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                                <div className="inline-flex flex-wrap justify-end items-center gap-1">
                                  {hasFile && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setPreviewTarget({
                                          doc,
                                          assignmentLabel: selectedAssignmentLabel,
                                        })
                                      }
                                      className="inline-flex items-center gap-1 rounded-lg border border-outline bg-background px-2 py-1 text-[11px] font-medium text-on-surface hover:bg-surface-container"
                                      title="Lihat Detail & Pratinjau"
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                      <span>Lihat</span>
                                    </button>
                                  )}

                                  {!isLockedOrFinal && req && roleCaps.canUpload && (
                                    <button
                                      type="button"
                                      onClick={() => setUploadTarget({ req, doc })}
                                      className="inline-flex items-center gap-1 rounded-lg bg-primary px-2 py-1 text-[11px] font-semibold text-on-primary hover:opacity-90"
                                    >
                                      <Upload className="w-3.5 h-3.5" />
                                      <span>{hasFile ? 'Revisi' : 'Unggah'}</span>
                                    </button>
                                  )}

                                  {hasFile && !isLockedOrFinal && roleCaps.canReview && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setReviewTarget({
                                          doc,
                                          assignmentLabel: selectedAssignmentLabel,
                                        })
                                      }
                                      className="inline-flex items-center gap-1 rounded-lg border border-violet-300 bg-violet-50 px-2 py-1 text-[11px] font-semibold text-violet-800 hover:bg-violet-100 dark:border-violet-800 dark:bg-violet-950/30 dark:text-violet-300"
                                    >
                                      <ClipboardCheck className="w-3.5 h-3.5" />
                                      <span>Reviu</span>
                                    </button>
                                  )}

                                  {hasFile && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setHistoryTarget({
                                          doc,
                                          assignmentLabel: selectedAssignmentLabel,
                                        })
                                      }
                                      className="inline-flex items-center gap-1 rounded-lg border border-outline bg-background px-2 py-1 text-[11px] font-medium text-on-surface hover:bg-surface-container"
                                      title="Riwayat Versi"
                                    >
                                      <History className="w-3.5 h-3.5" />
                                      <span>Riwayat</span>
                                    </button>
                                  )}

                                  {hasFile &&
                                    !isLockedOrFinal &&
                                    doc.status !== 'DISETUJUI' &&
                                    roleCaps.canApprove && (
                                      <button
                                        type="button"
                                        onClick={() => handleApprove(doc)}
                                        className="inline-flex items-center gap-1 rounded-lg border border-blue-300 bg-blue-50 px-2 py-1 text-[11px] font-semibold text-blue-800 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/30 dark:text-blue-300"
                                      >
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                        <span>Setujui</span>
                                      </button>
                                    )}

                                  {hasFile &&
                                    !isLockedOrFinal &&
                                    doc.status === 'DISETUJUI' &&
                                    roleCaps.canFinalize && (
                                      <button
                                        type="button"
                                        onClick={() => setFinalizeConfirmDoc(doc)}
                                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800"
                                      >
                                        <Lock className="w-3.5 h-3.5" />
                                        <span>Finalkan</span>
                                      </button>
                                    )}
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Existing KM Modals */}
      <UploadDocumentModal
        open={Boolean(uploadTarget)}
        onClose={() => setUploadTarget(null)}
        assignmentId={selectedAssignmentId}
        assignmentLabel={selectedAssignmentLabel}
        requirement={uploadTarget?.req || null}
        document={uploadTarget?.doc || null}
        onSubmit={(payload) => {
          uploadKmDocument(payload);
          setUploadTarget(null);
        }}
      />

      <ReviewDocumentModal
        open={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        document={reviewTarget?.doc || null}
        assignmentLabel={reviewTarget?.assignmentLabel || ''}
        onSubmit={(payload) => {
          submitKmReview(payload);
          setReviewTarget(null);
        }}
      />

      <VersionHistoryModal
        open={Boolean(historyTarget)}
        onClose={() => setHistoryTarget(null)}
        document={historyTarget?.doc || null}
        assignmentLabel={historyTarget?.assignmentLabel || ''}
        onNotify={(msg) => showToast(msg, 'info')}
      />

      <DocumentPreviewModal
        open={Boolean(previewTarget)}
        onClose={() => setPreviewTarget(null)}
        document={previewTarget?.doc || null}
        assignmentLabel={previewTarget?.assignmentLabel || ''}
        onOpenHistory={() => {
          if (!previewTarget) return;
          setHistoryTarget(previewTarget);
          setPreviewTarget(null);
        }}
      />

      {/* Inline Finalize / Lock Confirmation Modal */}
      {finalizeConfirmDoc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="km-finalize-title"
        >
          <div className="w-full max-w-md rounded-xl border border-outline bg-surface shadow-xl overflow-hidden">
            <div className="flex items-start justify-between gap-3 border-b border-outline px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 flex items-center justify-center shrink-0">
                  <Lock className="w-4 h-4" />
                </div>
                <div>
                  <h3 id="km-finalize-title" className="text-sm font-bold text-on-surface">
                    Finalisasi & Kunci Dokumen
                  </h3>
                  <p className="text-[11px] font-mono text-primary font-semibold">
                    {finalizeConfirmDoc.requirementCode}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setFinalizeConfirmDoc(null)}
                className="rounded-lg p-1 text-on-surface-variant hover:bg-surface-container"
                aria-label="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="px-5 py-4 space-y-3 text-xs text-on-surface">
              <p className="font-semibold">{finalizeConfirmDoc.requirementName}</p>
              <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  Setelah difinalisasi dan dikunci, dokumen berstatus{' '}
                  <span className="font-semibold">FINAL</span> dan tidak dapat diunggah ulang,
                  direvisi, maupun direviu lagi.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-outline px-5 py-3.5 bg-surface-container/40">
              <button
                type="button"
                onClick={() => setFinalizeConfirmDoc(null)}
                className="rounded-lg border border-outline bg-background px-4 py-2 text-xs font-medium text-on-surface hover:bg-surface-container"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmFinalize}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Ya, Finalkan & Kunci</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
