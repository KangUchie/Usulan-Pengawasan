import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Download,
  FileText,
  FolderCheck,
  Lock,
  Pencil,
  Plus,
  Power,
  Search,
  Settings,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { KmDocumentRequirement, KmDocumentStage } from '../../types';
import {
  formatFileSize,
  getRequirementCategoryName,
  KM_ALLOWED_EXTENSIONS_DEFAULT,
  KM_APPLIES_TO_OPTIONS,
  KM_CATEGORY_DEFAULTS,
  KM_STAGE_LABELS,
  KM_STAGE_OPTIONS,
} from './kmSeeds';
import { downloadKmSampleTemplate, readFileAsDataUrl } from './fileSessionCache';

const MAX_SAMPLE_TEMPLATE_MB = 5;
const MAX_SAMPLE_TEMPLATE_BYTES = MAX_SAMPLE_TEMPLATE_MB * 1024 * 1024;
const FALLBACK_SAMPLE_EXTENSIONS = [
  'pdf',
  'doc',
  'docx',
  'xls',
  'xlsx',
  'ppt',
  'pptx',
  'png',
  'jpg',
  'jpeg',
  'zip',
];

function validateSampleTemplateFile(file: File, allowedExtensions: string[]): string | null {
  if (file.size > MAX_SAMPLE_TEMPLATE_BYTES) {
    return `Ukuran contoh template melebihi batas maksimal ${MAX_SAMPLE_TEMPLATE_MB} MB.`;
  }
  const normalizedAllowed = Array.from(
    new Set(
      (allowedExtensions.length > 0 ? allowedExtensions : FALLBACK_SAMPLE_EXTENSIONS)
        .map((ext) => ext.trim().replace(/^\./, '').toLowerCase())
        .filter(Boolean)
    )
  );
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  if (!ext || (normalizedAllowed.length > 0 && !normalizedAllowed.includes(ext))) {
    return `Ekstensi .${ext || '?'} tidak diizinkan. Gunakan: ${normalizedAllowed
      .map((item) => item.toUpperCase())
      .join(', ')}.`;
  }
  return null;
}

export interface InspectionTypeOption {
  id: string;
  nama: string;
  kode?: string;
}

interface DocumentRequirementsManagerProps {
  requirements: KmDocumentRequirement[];
  canManage: boolean;
  inspectionTypes?: InspectionTypeOption[];
  usageCountByReqId?: Map<string, number>;
  title?: string;
  subtitle?: string;
  onCreate: (req: Omit<KmDocumentRequirement, 'id' | 'updatedAt'>) => void;
  onUpdate: (id: string, partial: Partial<Omit<KmDocumentRequirement, 'id'>>) => void;
  onToggleActive: (id: string) => void;
  onDelete?: (id: string) => void;
  onExportExcel?: () => void;
  onOpenKm?: () => void;
  onOpenGenerator?: () => void;
  onNotify?: (message: string, type?: 'success' | 'info' | 'danger') => void;
  uploadedByLabel?: string;
}

interface RequirementFormState {
  code: string;
  name: string;
  stage: KmDocumentStage;
  categoryName: string;
  inspectionType: string;
  appliesTo: string;
  isMandatory: boolean;
  requiresReview: boolean;
  requiresApproval: boolean;
  sortOrder: number;
  description: string;
  allowedExtensionsText: string;
  maxFileSizeMb: number;
  isActive: boolean;
  sampleTemplateFileName?: string;
  sampleTemplateMimeType?: string;
  sampleTemplateSizeBytes?: number;
  sampleTemplateDataUrl?: string;
  sampleTemplateUploadedAt?: string;
  sampleTemplateUploadedBy?: string;
}

export const DocumentRequirementsManager: React.FC<DocumentRequirementsManagerProps> = ({
  requirements,
  canManage,
  inspectionTypes = [],
  usageCountByReqId,
  title = 'Master Template Dokumen Pengawasan',
  subtitle = 'Konfigurasi daftar dokumen wajib dan ketentuan kendali mutu per jenis pengawasan yang tersinkronisasi langsung dengan Modul Kendali Mutu (KM).',
  onCreate,
  onUpdate,
  onToggleActive,
  onDelete,
  onExportExcel,
  onOpenKm,
  onOpenGenerator,
  onNotify,
  uploadedByLabel,
}) => {
  const [selectedTypeFilter, setSelectedTypeFilter] = useState('ALL');
  const [stageFilter, setStageFilter] = useState<'ALL' | KmDocumentStage>('ALL');
  const [mandatoryFilter, setMandatoryFilter] = useState<'ALL' | 'MANDATORY' | 'OPTIONAL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingReq, setEditingReq] = useState<KmDocumentRequirement | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<KmDocumentRequirement | null>(null);
  const [formError, setFormError] = useState('');
  const [uploadingReqId, setUploadingReqId] = useState<string | null>(null);
  const [modalUploadingSample, setModalUploadingSample] = useState(false);

  const inlineFileInputRef = useRef<HTMLInputElement | null>(null);
  const inlineUploadTargetRef = useRef<KmDocumentRequirement | null>(null);

  const [form, setForm] = useState<RequirementFormState>({
    code: '',
    name: '',
    stage: 'PERENCANAAN',
    categoryName: KM_CATEGORY_DEFAULTS.PERENCANAAN,
    inspectionType: 'ALL',
    appliesTo: 'SEMUA',
    isMandatory: true,
    requiresReview: true,
    requiresApproval: true,
    sortOrder: requirements.length + 1,
    description: '',
    allowedExtensionsText: KM_ALLOWED_EXTENSIONS_DEFAULT.join(', '),
    maxFileSizeMb: 15,
    isActive: true,
    sampleTemplateFileName: undefined,
    sampleTemplateMimeType: undefined,
    sampleTemplateSizeBytes: undefined,
    sampleTemplateDataUrl: undefined,
    sampleTemplateUploadedAt: undefined,
    sampleTemplateUploadedBy: undefined,
  });

  useEffect(() => {
    if (!modalOpen && !deleteTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setModalOpen(false);
        setDeleteTarget(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen, deleteTarget]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...requirements]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .filter((r) => {
        if (selectedTypeFilter === 'ALL') return true;
        const reqType = (r.inspectionType || 'ALL').trim();
        return (
          reqType.toUpperCase() === 'ALL' ||
          reqType.toLowerCase() === selectedTypeFilter.toLowerCase()
        );
      })
      .filter((r) => (stageFilter === 'ALL' ? true : r.stage === stageFilter))
      .filter((r) => {
        if (mandatoryFilter === 'MANDATORY') return r.isMandatory;
        if (mandatoryFilter === 'OPTIONAL') return !r.isMandatory;
        return true;
      })
      .filter((r) => {
        if (statusFilter === 'ACTIVE') return r.isActive;
        if (statusFilter === 'INACTIVE') return !r.isActive;
        return true;
      })
      .filter((r) => {
        if (!q) return true;
        const cat = getRequirementCategoryName(r).toLowerCase();
        const typeLabel = (r.inspectionType || 'ALL').toLowerCase();
        return (
          r.code.toLowerCase().includes(q) ||
          r.name.toLowerCase().includes(q) ||
          r.description.toLowerCase().includes(q) ||
          cat.includes(q) ||
          typeLabel.includes(q)
        );
      });
  }, [requirements, selectedTypeFilter, stageFilter, mandatoryFilter, statusFilter, search]);

  const counts = useMemo(() => {
    const active = requirements.filter((r) => r.isActive).length;
    const mandatory = requirements.filter((r) => r.isActive && r.isMandatory).length;
    return { total: requirements.length, active, mandatory, shown: filtered.length };
  }, [requirements, filtered.length]);

  const openCreateModal = () => {
    const defaultStage: KmDocumentStage = stageFilter === 'ALL' ? 'PERENCANAAN' : stageFilter;
    const nextOrder =
      requirements.length > 0 ? Math.max(...requirements.map((r) => r.sortOrder)) + 1 : 1;
    setEditingReq(null);
    setFormError('');
    setForm({
      code: `KM-DOC-${String(nextOrder).padStart(2, '0')}`,
      name: '',
      stage: defaultStage,
      categoryName: KM_CATEGORY_DEFAULTS[defaultStage],
      inspectionType: selectedTypeFilter,
      appliesTo: 'SEMUA',
      isMandatory: true,
      requiresReview: true,
      requiresApproval: true,
      sortOrder: nextOrder,
      description: '',
      allowedExtensionsText: KM_ALLOWED_EXTENSIONS_DEFAULT.join(', '),
      maxFileSizeMb: 20,
      isActive: true,
      sampleTemplateFileName: undefined,
      sampleTemplateMimeType: undefined,
      sampleTemplateSizeBytes: undefined,
      sampleTemplateDataUrl: undefined,
      sampleTemplateUploadedAt: undefined,
      sampleTemplateUploadedBy: undefined,
    });
    setModalOpen(true);
  };

  const openEditModal = (req: KmDocumentRequirement) => {
    setEditingReq(req);
    setFormError('');
    setForm({
      code: req.code,
      name: req.name,
      stage: req.stage,
      categoryName: getRequirementCategoryName(req),
      inspectionType: req.inspectionType || 'ALL',
      appliesTo: req.appliesTo || 'SEMUA',
      isMandatory: req.isMandatory,
      requiresReview: req.requiresReview ?? true,
      requiresApproval: req.requiresApproval ?? true,
      sortOrder: req.sortOrder,
      description: req.description,
      allowedExtensionsText: req.allowedExtensions.join(', '),
      maxFileSizeMb: req.maxFileSizeMb,
      isActive: req.isActive,
      sampleTemplateFileName: req.sampleTemplateFileName,
      sampleTemplateMimeType: req.sampleTemplateMimeType,
      sampleTemplateSizeBytes: req.sampleTemplateSizeBytes,
      sampleTemplateDataUrl: req.sampleTemplateDataUrl,
      sampleTemplateUploadedAt: req.sampleTemplateUploadedAt,
      sampleTemplateUploadedBy: req.sampleTemplateUploadedBy,
    });
    setModalOpen(true);
  };

  const handleStageChange = (nextStage: KmDocumentStage) => {
    setForm((prev) => {
      const currentIsDefault = Object.values(KM_CATEGORY_DEFAULTS).includes(
        prev.categoryName.trim()
      );
      return {
        ...prev,
        stage: nextStage,
        categoryName:
          currentIsDefault || !prev.categoryName.trim()
            ? KM_CATEGORY_DEFAULTS[nextStage]
            : prev.categoryName,
      };
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const code = form.code.trim().toUpperCase();
    const name = form.name.trim();
    if (!code) {
      setFormError('Kode dokumen wajib diisi.');
      return;
    }
    if (!name) {
      setFormError('Nama dokumen wajib diisi.');
      return;
    }
    const duplicate = requirements.some(
      (r) => r.code.toUpperCase() === code && r.id !== editingReq?.id
    );
    if (duplicate) {
      setFormError(`Kode dokumen ${code} sudah digunakan.`);
      return;
    }
    const allowedExtensions = form.allowedExtensionsText
      .split(',')
      .map((s) => s.trim().replace(/^\./, '').toLowerCase())
      .filter(Boolean);
    const maxFileSizeMb = Math.max(1, Number(form.maxFileSizeMb) || 15);
    const sortOrder = Math.max(1, Number(form.sortOrder) || 1);
    const payload = {
      code,
      name,
      stage: form.stage,
      categoryName: form.categoryName.trim() || KM_CATEGORY_DEFAULTS[form.stage],
      inspectionType: form.inspectionType || 'ALL',
      appliesTo: form.appliesTo || 'SEMUA',
      isMandatory: form.isMandatory,
      requiresReview: form.requiresReview,
      requiresApproval: form.requiresApproval,
      sortOrder,
      description: form.description.trim(),
      allowedExtensions: allowedExtensions.length
        ? allowedExtensions
        : KM_ALLOWED_EXTENSIONS_DEFAULT,
      maxFileSizeMb,
      isActive: form.isActive,
      sampleTemplateFileName: form.sampleTemplateFileName,
      sampleTemplateMimeType: form.sampleTemplateMimeType,
      sampleTemplateSizeBytes: form.sampleTemplateSizeBytes,
      sampleTemplateDataUrl: form.sampleTemplateDataUrl,
      sampleTemplateUploadedAt: form.sampleTemplateUploadedAt,
      sampleTemplateUploadedBy: form.sampleTemplateUploadedBy,
    };

    if (editingReq) {
      onUpdate(editingReq.id, payload);
    } else {
      onCreate(payload);
    }
    setModalOpen(false);
  };

  const triggerInlineUpload = (req: KmDocumentRequirement) => {
    inlineUploadTargetRef.current = req;
    if (inlineFileInputRef.current) {
      inlineFileInputRef.current.value = '';
      inlineFileInputRef.current.click();
    }
  };

  const handleInlineFileInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const target = inlineUploadTargetRef.current;
    e.target.value = '';
    inlineUploadTargetRef.current = null;
    if (!file || !target) return;

    const validationError = validateSampleTemplateFile(file, target.allowedExtensions || []);
    if (validationError) {
      onNotify?.(validationError, 'danger');
      return;
    }

    setUploadingReqId(target.id);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      onUpdate(target.id, {
        sampleTemplateFileName: file.name,
        sampleTemplateMimeType: file.type || 'application/octet-stream',
        sampleTemplateSizeBytes: file.size,
        sampleTemplateDataUrl: dataUrl,
        sampleTemplateUploadedAt: new Date().toISOString(),
        sampleTemplateUploadedBy: uploadedByLabel || 'Admin',
      });
      onNotify?.(`Contoh file template untuk ${target.code} berhasil diunggah.`, 'success');
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Gagal membaca file contoh template.';
      onNotify?.(message, 'danger');
    } finally {
      setUploadingReqId(null);
    }
  };

  const handleSampleDownload = (target: {
    code?: string;
    sampleTemplateFileName?: string;
    sampleTemplateMimeType?: string;
    sampleTemplateDataUrl?: string;
  }) => {
    const ok = downloadKmSampleTemplate(target);
    if (!ok) {
      onNotify?.(
        'File contoh template belum tersedia atau masih disinkronkan dari cloud.',
        'danger'
      );
      return;
    }
    onNotify?.(`Mengunduh contoh template ${target.sampleTemplateFileName || target.code || ''}.`, 'success');
  };

  const handleInlineSampleRemove = (req: KmDocumentRequirement) => {
    onUpdate(req.id, {
      sampleTemplateFileName: undefined,
      sampleTemplateMimeType: undefined,
      sampleTemplateSizeBytes: undefined,
      sampleTemplateDataUrl: undefined,
      sampleTemplateUploadedAt: undefined,
      sampleTemplateUploadedBy: undefined,
    });
    onNotify?.(`Contoh file template untuk ${req.code} berhasil dihapus.`, 'info');
  };

  const handleModalSampleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFormError('');

    const allowedExts = form.allowedExtensionsText
      .split(',')
      .map((s) => s.trim().replace(/^\./, '').toLowerCase())
      .filter(Boolean);
    const validationError = validateSampleTemplateFile(file, allowedExts);
    if (validationError) {
      setFormError(validationError);
      return;
    }

    setModalUploadingSample(true);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setForm((prev) => ({
        ...prev,
        sampleTemplateFileName: file.name,
        sampleTemplateMimeType: file.type || 'application/octet-stream',
        sampleTemplateSizeBytes: file.size,
        sampleTemplateDataUrl: dataUrl,
        sampleTemplateUploadedAt: new Date().toISOString(),
        sampleTemplateUploadedBy: uploadedByLabel || 'Admin',
      }));
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal membaca file contoh template.'
      );
    } finally {
      setModalUploadingSample(false);
    }
  };

  const handleModalSampleRemove = () => {
    setForm((prev) => ({
      ...prev,
      sampleTemplateFileName: undefined,
      sampleTemplateMimeType: undefined,
      sampleTemplateSizeBytes: undefined,
      sampleTemplateDataUrl: undefined,
      sampleTemplateUploadedAt: undefined,
      sampleTemplateUploadedBy: undefined,
    }));
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget || !onDelete) return;
    onDelete(deleteTarget.id);
    setDeleteTarget(null);
  };

  const hasActiveFilter =
    selectedTypeFilter !== 'ALL' ||
    stageFilter !== 'ALL' ||
    mandatoryFilter !== 'ALL' ||
    statusFilter !== 'ALL' ||
    search.trim().length > 0;

  return (
    <div className="space-y-4">
      <input
        ref={inlineFileInputRef}
        type="file"
        className="sr-only"
        onChange={handleInlineFileInputChange}
        aria-label="Pilih file contoh template"
      />
      {!canManage && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
          <Lock className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold">Mode Baca Saja.</span> Penambahan, perubahan,
            penonaktifan, dan penghapusan master template dokumen pengawasan hanya dapat dilakukan
            oleh peran <span className="font-semibold">Admin</span> atau{' '}
            <span className="font-semibold">Inspektur</span>.
          </div>
        </div>
      )}

      {/* Header & Toolbar */}
      <div className="rounded-xl border border-outline bg-surface p-4 space-y-3.5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-on-surface flex items-center gap-2">
              <Settings className="w-4 h-4 text-primary shrink-0" />
              <span>{title}</span>
            </h2>
            <p className="text-xs text-on-surface-variant mt-0.5 leading-relaxed">
              {subtitle}
            </p>
            <p className="text-[11px] text-on-surface-variant mt-1 tabular-nums">
              Menampilkan <span className="font-semibold text-on-surface">{counts.shown}</span> dari{' '}
              <span className="font-semibold text-on-surface">{counts.total}</span> template •{' '}
              {counts.active} aktif • {counts.mandatory} wajib
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onOpenGenerator && (
              <button
                type="button"
                onClick={onOpenGenerator}
                className="inline-flex items-center gap-1.5 rounded-lg border border-primary/40 bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary/20 whitespace-nowrap transition-colors"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Generator (24 Dokumen)</span>
              </button>
            )}
            {onOpenKm && (
              <button
                type="button"
                onClick={onOpenKm}
                className="inline-flex items-center gap-1.5 rounded-lg border border-outline bg-background px-3 py-1.5 text-xs font-semibold text-on-surface hover:bg-surface-container whitespace-nowrap transition-colors"
              >
                <FolderCheck className="w-3.5 h-3.5 text-primary" />
                <span>Buka Kendali Mutu (KM)</span>
              </button>
            )}
            {onExportExcel && (
              <button
                type="button"
                onClick={onExportExcel}
                className="inline-flex items-center gap-1.5 rounded-lg border border-outline bg-background px-3 py-1.5 text-xs font-semibold text-on-surface hover:bg-surface-container whitespace-nowrap transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Ekspor Excel</span>
              </button>
            )}
            {canManage && (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary hover:opacity-90 whitespace-nowrap transition-opacity"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Persyaratan</span>
              </button>
            )}
          </div>
        </div>

        {/* Filter Row */}
        <div className="pt-3 border-t border-outline flex flex-wrap items-center gap-2">
          <select
            value={selectedTypeFilter}
            onChange={(e) => setSelectedTypeFilter(e.target.value)}
            aria-label="Filter jenis pengawasan"
            className="rounded-lg border border-outline bg-background px-2.5 py-1.5 text-xs font-medium text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30 max-w-xs"
          >
            <option value="ALL">Semua Jenis Pengawasan (Default Standar)</option>
            {inspectionTypes.map((t) => (
              <option key={t.id} value={t.nama}>
                {t.nama}
                {t.kode ? ` (${t.kode})` : ''}
              </option>
            ))}
          </select>

          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value as 'ALL' | KmDocumentStage)}
            aria-label="Filter tahapan"
            className="rounded-lg border border-outline bg-background px-2.5 py-1.5 text-xs font-medium text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
          >
            <option value="ALL">Semua Tahapan</option>
            {KM_STAGE_OPTIONS.map((stage) => (
              <option key={stage} value={stage}>
                {KM_STAGE_LABELS[stage]}
              </option>
            ))}
          </select>

          <select
            value={mandatoryFilter}
            onChange={(e) =>
              setMandatoryFilter(e.target.value as 'ALL' | 'MANDATORY' | 'OPTIONAL')
            }
            aria-label="Filter sifat dokumen"
            className="rounded-lg border border-outline bg-background px-2.5 py-1.5 text-xs font-medium text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
          >
            <option value="ALL">Semua Sifat</option>
            <option value="MANDATORY">Wajib</option>
            <option value="OPTIONAL">Opsional</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'ACTIVE' | 'INACTIVE')}
            aria-label="Filter status aktif"
            className="rounded-lg border border-outline bg-background px-2.5 py-1.5 text-xs font-medium text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
          >
            <option value="ALL">Semua Status</option>
            <option value="ACTIVE">Aktif</option>
            <option value="INACTIVE">Nonaktif</option>
          </select>

          <div className="relative flex-1 min-w-[200px] sm:max-w-xs ml-auto">
            <Search className="w-3.5 h-3.5 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari kode, nama, kategori..."
              className="w-full rounded-lg border border-outline bg-background pl-8 pr-3 py-1.5 text-xs text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>

          {hasActiveFilter && (
            <button
              type="button"
              onClick={() => {
                setSelectedTypeFilter('ALL');
                setStageFilter('ALL');
                setMandatoryFilter('ALL');
                setStatusFilter('ALL');
                setSearch('');
              }}
              className="rounded-lg border border-outline bg-background px-2.5 py-1.5 text-xs font-medium text-on-surface-variant hover:text-on-surface hover:bg-surface-container whitespace-nowrap"
            >
              Reset Filter
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-outline bg-surface overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-outline bg-surface-container text-on-surface-variant uppercase tracking-wide text-[11px]">
                <th className="py-3 px-4 font-semibold text-center whitespace-nowrap">Urutan</th>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">Tahapan & Kategori</th>
                <th className="py-3 px-4 font-semibold">Kode & Nama Dokumen</th>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">Jenis Pengawasan</th>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">Wajib / Opsional</th>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">Kendali Mutu</th>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">Ketentuan Berkas</th>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">Contoh File Template</th>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">Status</th>
                {canManage && (
                  <th className="py-3 px-4 font-semibold text-right whitespace-nowrap">Aksi</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-outline">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={canManage ? 10 : 9}
                    className="py-10 px-4 text-center text-xs text-on-surface-variant"
                  >
                    Tidak ada persyaratan dokumen yang sesuai kriteria filter.
                  </td>
                </tr>
              ) : (
                filtered.map((req, idx) => {
                  const categoryLabel = getRequirementCategoryName(req);
                  const inspectionLabel =
                    !req.inspectionType || req.inspectionType.toUpperCase() === 'ALL'
                      ? 'Semua Jenis (Standar)'
                      : req.inspectionType;
                  const requiresReview = req.requiresReview ?? true;
                  const requiresApproval = req.requiresApproval ?? true;
                  const usedCount = usageCountByReqId?.get(req.id) || 0;

                  return (
                    <tr
                      key={req.id}
                      className={`hover:bg-surface-container/60 transition-colors ${
                        req.isActive ? '' : 'opacity-60'
                      }`}
                    >
                      <td className="py-3 px-4 align-top text-center font-mono font-semibold tabular-nums text-on-surface-variant">
                        {req.sortOrder || idx + 1}
                      </td>
                      <td className="py-3 px-4 align-top whitespace-nowrap">
                        <div className="font-semibold text-on-surface">{categoryLabel}</div>
                        <div className="text-[10px] font-mono text-on-surface-variant uppercase mt-0.5">
                          {req.stage}
                        </div>
                      </td>
                      <td className="py-3 px-4 align-top min-w-[260px] max-w-md">
                        <div className="font-semibold text-on-surface leading-snug">
                          {req.name}
                        </div>
                        <div className="mt-0.5 text-[11px] text-on-surface-variant leading-relaxed">
                          <span className="font-mono font-semibold text-primary mr-1">
                            {req.code}
                          </span>
                          {req.description ? `· ${req.description}` : ''}
                        </div>
                        {usedCount > 0 && (
                          <div className="mt-1 text-[10px] text-on-surface-variant tabular-nums">
                            Digunakan pada <span className="font-semibold text-on-surface">{usedCount}</span> dokumen penugasan KM
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 align-top whitespace-nowrap">
                        <span className="inline-flex items-center rounded border border-outline bg-background px-2 py-0.5 text-[11px] font-medium text-on-surface-variant">
                          {inspectionLabel}
                        </span>
                      </td>
                      <td className="py-3 px-4 align-top whitespace-nowrap">
                        {req.isMandatory ? (
                          <span className="inline-flex items-center rounded border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300">
                            Wajib
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded border border-outline bg-background px-2 py-0.5 text-[11px] font-medium text-on-surface-variant">
                            Opsional
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 align-top whitespace-nowrap text-[11px] text-on-surface">
                        <div>Reviu: {requiresReview ? 'Ya (Dalnis)' : 'Tidak'}</div>
                        <div className="text-[10px] text-on-surface-variant mt-0.5">
                          Persetujuan: {requiresApproval ? 'Ya (Pimpinan)' : 'Tidak'}
                        </div>
                      </td>
                      <td className="py-3 px-4 align-top whitespace-nowrap font-mono text-[11px] text-on-surface">
                        <div>
                          {req.allowedExtensions.length
                            ? req.allowedExtensions.map((ext) => ext.toUpperCase()).join(', ')
                            : 'PDF, DOCX'}
                        </div>
                        <div className="text-[10px] font-sans text-on-surface-variant tabular-nums mt-0.5">
                          Maks. {req.maxFileSizeMb || 20} MB
                        </div>
                      </td>
                      <td className="py-3 px-4 align-top min-w-[200px]">
                        {req.sampleTemplateFileName ? (
                          <div className="space-y-1.5">
                            <div className="flex items-start gap-1.5">
                              <FileText className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
                              <div className="min-w-0">
                                <div
                                  className="max-w-[170px] truncate font-medium text-on-surface"
                                  title={req.sampleTemplateFileName}
                                >
                                  {req.sampleTemplateFileName}
                                </div>
                                <div className="text-[10px] text-on-surface-variant tabular-nums">
                                  {formatFileSize(req.sampleTemplateSizeBytes)}
                                  {!req.sampleTemplateDataUrl ? ' · Menunggu sinkron' : ''}
                                </div>
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleSampleDownload(req)}
                                disabled={!req.sampleTemplateDataUrl}
                                title={
                                  req.sampleTemplateDataUrl
                                    ? `Unduh ${req.sampleTemplateFileName}`
                                    : 'Berkas contoh belum tersedia di sesi ini'
                                }
                                className="inline-flex items-center gap-1 rounded border border-outline bg-background px-2 py-1 text-[10px] font-semibold text-on-surface hover:bg-surface-container disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap transition-colors"
                              >
                                <Download className="w-3 h-3 text-primary" />
                                <span>Unduh</span>
                              </button>
                              {canManage && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => triggerInlineUpload(req)}
                                    disabled={uploadingReqId === req.id}
                                    title="Ganti file contoh template"
                                    className="inline-flex items-center gap-1 rounded border border-outline bg-background px-2 py-1 text-[10px] font-medium text-on-surface hover:bg-surface-container disabled:opacity-50 whitespace-nowrap transition-colors"
                                  >
                                    <Upload className="w-3 h-3" />
                                    <span>{uploadingReqId === req.id ? 'Mengunggah...' : 'Ganti'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleInlineSampleRemove(req)}
                                    title="Hapus file contoh template"
                                    aria-label={`Hapus contoh template ${req.code}`}
                                    className="inline-flex items-center justify-center rounded border border-rose-200 bg-rose-50 p-1 text-rose-700 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300 transition-colors"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-1.5">
                            <span className="text-[11px] text-on-surface-variant">
                              Belum ada contoh
                            </span>
                            {canManage && (
                              <div>
                                <button
                                  type="button"
                                  onClick={() => triggerInlineUpload(req)}
                                  disabled={uploadingReqId === req.id}
                                  className="inline-flex items-center gap-1 rounded border border-outline bg-background px-2 py-1 text-[10px] font-semibold text-primary hover:bg-surface-container disabled:opacity-50 whitespace-nowrap transition-colors"
                                >
                                  <Upload className="w-3 h-3" />
                                  <span>{uploadingReqId === req.id ? 'Mengunggah...' : 'Upload'}</span>
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 align-top whitespace-nowrap">
                        {req.isActive ? (
                          <span className="inline-flex items-center rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300">
                            Aktif
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded border border-outline bg-surface-container px-2 py-0.5 text-[11px] font-medium text-on-surface-variant">
                            Nonaktif
                          </span>
                        )}
                      </td>
                      {canManage && (
                        <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(req)}
                              title="Ubah Persyaratan"
                              className="inline-flex items-center gap-1 rounded-lg border border-outline bg-background px-2.5 py-1.5 text-[11px] font-medium text-on-surface hover:bg-surface-container transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onToggleActive(req.id)}
                              title={req.isActive ? 'Nonaktifkan Template' : 'Aktifkan Template'}
                              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                                req.isActive
                                  ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-300'
                                  : 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300'
                              }`}
                            >
                              <Power className="w-3.5 h-3.5" />
                              <span>{req.isActive ? 'Nonaktifkan' : 'Aktifkan'}</span>
                            </button>
                            {onDelete && (
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(req)}
                                title="Hapus Template"
                                aria-label={`Hapus ${req.code}`}
                                className="inline-flex items-center justify-center rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300 transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Tambah / Edit */}
      {modalOpen && canManage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="km-req-modal-title"
        >
          <div className="w-full max-w-xl rounded-xl border border-outline bg-surface shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between border-b border-outline px-5 py-4 bg-surface-container/60">
              <div>
                <h3 id="km-req-modal-title" className="text-sm font-bold text-on-surface">
                  {editingReq ? 'Ubah Persyaratan Dokumen' : 'Tambah Persyaratan Dokumen Baru'}
                </h3>
                <p className="text-[11px] text-on-surface-variant mt-0.5">
                  Perubahan otomatis diterapkan ke checklist Modul Kendali Mutu (KM).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-on-surface-variant hover:bg-surface-container"
                aria-label="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="overflow-y-auto px-5 py-4 space-y-3.5 text-xs">
              {formError && (
                <div className="flex items-start gap-2 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-on-surface mb-1">
                    Kode Dokumen <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    value={form.code}
                    onChange={(e) => setForm((p) => ({ ...p, code: e.target.value }))}
                    placeholder="Contoh: KM-PEL-13"
                    className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-mono text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                </div>
                <div>
                  <label className="block font-medium text-on-surface mb-1">No. Urut</label>
                  <input
                    type="number"
                    min={1}
                    value={form.sortOrder}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, sortOrder: Number(e.target.value) || 1 }))
                    }
                    className="w-full rounded-lg border border-outline bg-background px-3 py-2 tabular-nums text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-on-surface mb-1">
                  Nama Dokumen <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Misal: Kertas Kerja Uji Petik Kas"
                  className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-semibold text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-on-surface mb-1">
                    Tahap Pengawasan
                  </label>
                  <select
                    value={form.stage}
                    onChange={(e) => handleStageChange(e.target.value as KmDocumentStage)}
                    className="w-full rounded-lg border border-outline bg-background px-3 py-2 text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
                  >
                    {KM_STAGE_OPTIONS.map((stage) => (
                      <option key={stage} value={stage}>
                        {KM_STAGE_LABELS[stage]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-on-surface mb-1">
                    Kategori Dokumen
                  </label>
                  <input
                    type="text"
                    value={form.categoryName}
                    onChange={(e) => setForm((p) => ({ ...p, categoryName: e.target.value }))}
                    placeholder="Contoh: Pelaksanaan Pengawasan"
                    className="w-full rounded-lg border border-outline bg-background px-3 py-2 text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-on-surface mb-1">
                    Jenis Pengawasan
                  </label>
                  <select
                    value={form.inspectionType}
                    onChange={(e) => setForm((p) => ({ ...p, inspectionType: e.target.value }))}
                    className="w-full rounded-lg border border-outline bg-background px-3 py-2 text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
                  >
                    <option value="ALL">Semua Jenis Pengawasan (Default Standar)</option>
                    {inspectionTypes.map((t) => (
                      <option key={t.id} value={t.nama}>
                        {t.nama}
                        {t.kode ? ` (${t.kode})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-on-surface mb-1">
                    Cakupan Pengawasan
                  </label>
                  <select
                    value={form.appliesTo}
                    onChange={(e) => setForm((p) => ({ ...p, appliesTo: e.target.value }))}
                    className="w-full rounded-lg border border-outline bg-background px-3 py-2 text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
                  >
                    {KM_APPLIES_TO_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-medium text-on-surface mb-1">
                    Ekstensi Diizinkan (pisahkan koma)
                  </label>
                  <input
                    type="text"
                    value={form.allowedExtensionsText}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, allowedExtensionsText: e.target.value }))
                    }
                    placeholder="pdf, doc, docx, xls, xlsx"
                    className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-mono text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                </div>
                <div>
                  <label className="block font-medium text-on-surface mb-1">
                    Batas Ukuran (MB)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={form.maxFileSizeMb}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, maxFileSizeMb: Number(e.target.value) || 15 }))
                    }
                    className="w-full rounded-lg border border-outline bg-background px-3 py-2 tabular-nums text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-on-surface mb-1">
                  Deskripsi & Standar Pengujian
                </label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Kriteria isi dokumen sesuai standar pengawasan..."
                  className="w-full rounded-lg border border-outline bg-background px-3 py-2 text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>

              <div className="rounded-lg border border-outline bg-surface-container/40 p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-on-surface">
                      Contoh File Template (Acuan Kendali Mutu)
                    </div>
                    <p className="text-[11px] text-on-surface-variant mt-0.5">
                      Maks. {MAX_SAMPLE_TEMPLATE_MB} MB • Tersinkronisasi ke Modul Kendali Mutu
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-1.5 rounded-lg border border-outline bg-background px-3 py-1.5 text-[11px] font-semibold text-primary hover:bg-surface-container cursor-pointer whitespace-nowrap transition-colors">
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {modalUploadingSample
                        ? 'Membaca berkas...'
                        : form.sampleTemplateFileName
                          ? 'Ganti Contoh File'
                          : 'Upload Contoh File'}
                    </span>
                    <input
                      type="file"
                      className="sr-only"
                      disabled={modalUploadingSample}
                      onChange={handleModalSampleUpload}
                    />
                  </label>
                </div>

                {form.sampleTemplateFileName ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-outline bg-background px-3 py-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="w-4 h-4 text-primary shrink-0" />
                      <div className="min-w-0">
                        <div
                          className="truncate font-medium text-on-surface"
                          title={form.sampleTemplateFileName}
                        >
                          {form.sampleTemplateFileName}
                        </div>
                        <div className="text-[10px] text-on-surface-variant tabular-nums">
                          {formatFileSize(form.sampleTemplateSizeBytes)}
                          {!form.sampleTemplateDataUrl ? ' · Menunggu sinkron cloud' : ''}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          handleSampleDownload({
                            code: form.code,
                            sampleTemplateFileName: form.sampleTemplateFileName,
                            sampleTemplateMimeType: form.sampleTemplateMimeType,
                            sampleTemplateDataUrl: form.sampleTemplateDataUrl,
                          })
                        }
                        disabled={!form.sampleTemplateDataUrl}
                        className="inline-flex items-center gap-1 rounded-lg border border-outline bg-surface px-2.5 py-1 text-[11px] font-semibold text-on-surface hover:bg-surface-container disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap transition-colors"
                      >
                        <Download className="w-3 h-3 text-primary" />
                        <span>Unduh</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleModalSampleRemove}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300 whitespace-nowrap transition-colors"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Hapus</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-[11px] text-on-surface-variant">
                    Belum ada contoh file template yang dilampirkan.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <label className="flex items-center gap-2 font-medium text-on-surface p-2.5 rounded-lg border border-outline bg-background cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isMandatory}
                    onChange={(e) => setForm((p) => ({ ...p, isMandatory: e.target.checked }))}
                    className="rounded border-outline text-primary focus:ring-primary"
                  />
                  <span>Dokumen Wajib (Mandatory)</span>
                </label>
                <label className="flex items-center gap-2 font-medium text-on-surface p-2.5 rounded-lg border border-outline bg-background cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.requiresReview}
                    onChange={(e) => setForm((p) => ({ ...p, requiresReview: e.target.checked }))}
                    className="rounded border-outline text-primary focus:ring-primary"
                  />
                  <span>Perlu Reviu Dalnis / PT</span>
                </label>
                <label className="flex items-center gap-2 font-medium text-on-surface p-2.5 rounded-lg border border-outline bg-background cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.requiresApproval}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, requiresApproval: e.target.checked }))
                    }
                    className="rounded border-outline text-primary focus:ring-primary"
                  />
                  <span>Perlu Persetujuan Pimpinan</span>
                </label>
                <label className="flex items-center gap-2 font-medium text-on-surface p-2.5 rounded-lg border border-outline bg-background cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) => setForm((p) => ({ ...p, isActive: e.target.checked }))}
                    className="rounded border-outline text-primary focus:ring-primary"
                  />
                  <span>Aktif dalam Checklist KM</span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-outline pt-4 mt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-outline bg-background px-4 py-2 font-medium text-on-surface hover:bg-surface-container"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-primary px-4 py-2 font-semibold text-on-primary hover:opacity-90"
                >
                  {editingReq ? 'Simpan Perubahan' : 'Simpan Persyaratan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Inline Delete Confirmation Modal */}
      {deleteTarget && canManage && onDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="km-req-delete-title"
        >
          <div className="w-full max-w-md rounded-xl border border-outline bg-surface shadow-xl overflow-hidden">
            <div className="flex items-start justify-between gap-3 border-b border-outline px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300 flex items-center justify-center shrink-0">
                  <Trash2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 id="km-req-delete-title" className="text-sm font-bold text-on-surface">
                    Hapus Template Dokumen
                  </h3>
                  <p className="text-[11px] font-mono text-primary font-semibold">
                    {deleteTarget.code}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg p-1 text-on-surface-variant hover:bg-surface-container"
                aria-label="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="px-5 py-4 space-y-3 text-xs text-on-surface">
              <p className="font-semibold">{deleteTarget.name}</p>
              <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  {(usageCountByReqId?.get(deleteTarget.id) || 0) > 0 ? (
                    <>
                      Template ini sudah memiliki{' '}
                      <span className="font-semibold">
                        {usageCountByReqId?.get(deleteTarget.id)}
                      </span>{' '}
                      dokumen penugasan pada Kendali Mutu. Disarankan menggunakan tombol{' '}
                      <span className="font-semibold">Nonaktifkan</span> agar riwayat checklist
                      tetap utuh.
                    </>
                  ) : (
                    <>
                      Template ini akan dihapus dari Master Dokumen dan tidak lagi muncul pada
                      checklist Modul Kendali Mutu (KM).
                    </>
                  )}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-outline px-5 py-3.5 bg-surface-container/40">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-outline bg-background px-4 py-2 text-xs font-medium text-on-surface hover:bg-surface-container"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-800"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Ya, Hapus</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
