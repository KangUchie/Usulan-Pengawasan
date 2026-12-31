import React, { useState, useEffect } from 'react';
import {
  FolderArchive,
  CheckCircle2,
  Clock,
  AlertTriangle,
  FileText,
  Upload,
  MessageSquare,
  History,
  ShieldCheck,
  Search,
  Filter,
  Eye,
  Lock,
  ChevronDown,
  ArrowLeft,
  Calendar,
  Building,
  UserCheck,
  RefreshCw,
  FileCheck,
  Download,
  Package,
  X,
} from 'lucide-react';
import {
  Assignment,
  AssignmentDocument,
  DocumentKPI,
  DocumentRequirement,
  DocumentStatus,
  DocumentStage,
} from '../../types/index.ts';
import { api } from '../../lib/api.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';
import { UploadDocumentModal } from './UploadDocumentModal.tsx';
import { ReviewDocumentModal } from './ReviewDocumentModal.tsx';
import { VersionHistoryModal } from './VersionHistoryModal.tsx';
import { DocumentPreviewModal } from './DocumentPreviewModal.tsx';
import { ReviewQueueView } from './ReviewQueueView.tsx';

interface DocumentControlCenterProps {
  initialAssignmentId?: string;
  onBackToAssignments?: () => void;
}

export const DocumentControlCenter: React.FC<DocumentControlCenterProps> = ({
  initialAssignmentId,
  onBackToAssignments,
}) => {
  const { user, role, hasPermission } = useAuth();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<'control' | 'queue'>('control');

  // Assignment selection
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [selectedAssignmentId, setSelectedAssignmentId] = useState<string>(
    initialAssignmentId || 'asg-01'
  );

  // Active assignment details & documents
  const [assignmentDetail, setAssignmentDetail] = useState<any>(null);
  const [documents, setDocuments] = useState<AssignmentDocument[]>([]);
  const [kpi, setKpi] = useState<DocumentKPI | null>(null);
  const [loading, setLoading] = useState(true);

  // Filtering
  const [stageFilter, setStageFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [mandatoryOnly, setMandatoryOnly] = useState<boolean>(false);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [docNameFilter, setDocNameFilter] = useState<string>('');

  const STAGE_DOCUMENTS = {
    PERENCANAAN: [
      'Pedoman Pengawasan',
      'Surat Pemberitahuan ke Auditi',
      'PIA (Pengembangan Informasi Awal)',
      'Kartu Penugasan',
      'Surat Perintah Tugas (SPT)',
      'Pernyataan Independensi',
      'Alokasi Anggaran dan Waktu',
      'PKA (Program Kerja Audit)',
    ],
    PELAKSANAAN: [
      'Entry Meeting',
      'Kertas Kerja',
      'Lembar Reviu',
      'Supervisi',
      'Checklist Penyelesaian Pengujian dan Evaluasi',
      'Map Biru / Routing Slip',
      'Konsep Temuan dan Rencana Tindak Lanjut',
      'Laporan Tindak Lanjut',
      'Dokumen Temuan',
      'Exit Meeting',
      'NHP',
      'Berita Acara NHP',
    ],
    PELAPORAN: [
      'Laporan Hasil Pengawasan (LHP)',
      'Rencana Aksi Penyelesaian Rekomendasi Temuan',
      'Resume LHP',
    ],
  };

  // Modals state
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [uploadTargetRequirement, setUploadTargetRequirement] = useState<DocumentRequirement | undefined>();
  const [uploadTargetDoc, setUploadTargetDoc] = useState<AssignmentDocument | undefined>();

  const [showReviewModal, setShowReviewModal] = useState(false);
  const [reviewTargetDoc, setReviewTargetDoc] = useState<AssignmentDocument | null>(null);

  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [historyTargetDoc, setHistoryTargetDoc] = useState<AssignmentDocument | null>(null);

  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [previewTargetDoc, setPreviewTargetDoc] = useState<AssignmentDocument | null>(null);

  // Load all assignments for switcher
  useEffect(() => {
    const fetchAssignments = async () => {
      try {
        const res = await api.getAssignments();
        setAssignments(res.assignments || []);
        if (!selectedAssignmentId && res.assignments?.length > 0) {
          setSelectedAssignmentId(res.assignments[0].id);
        }
      } catch (e) {
        console.error('Failed loading assignments list:', e);
      }
    };
    fetchAssignments();
  }, []);

  // Load selected assignment's documents & KPI
  const loadAssignmentDocuments = async (asgId: string) => {
    if (!asgId) return;
    setLoading(true);
    try {
      const res = await api.getAssignmentDocuments(asgId);
      setAssignmentDetail(res.assignment);
      setDocuments(res.documents || []);
      setKpi(res.kpi);
    } catch (e: any) {
      console.error('Failed loading assignment documents:', e);
      showToast(e.message || 'Gagal memuat dokumen penugasan', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedAssignmentId) {
      loadAssignmentDocuments(selectedAssignmentId);
    }
  }, [selectedAssignmentId]);

  // Handler for formal approval
  const handleApproveDocument = async (doc: AssignmentDocument) => {
    try {
      await api.approveDocument(doc.id, 'Disetujui secara berjenjang oleh pengendali mutu APIP');
      showToast(`Dokumen "${doc.title}" berhasil disetujui`, 'success');
      loadAssignmentDocuments(selectedAssignmentId);
    } catch (e: any) {
      showToast(e.message || 'Gagal menyetujui dokumen', 'error');
    }
  };

  // Handler for finalization (Lock)
  const handleFinalizeDocument = async (doc: AssignmentDocument) => {
    if (!window.confirm(`Yakin menetapkan dokumen "${doc.title}" sebagai FINAL? Dokumen ini akan dikunci dan diarsipkan.`)) {
      return;
    }
    try {
      await api.finalizeDocument(doc.id);
      showToast(`Dokumen "${doc.title}" ditetapkan sebagai status FINAL`, 'success');
      loadAssignmentDocuments(selectedAssignmentId);
    } catch (e: any) {
      showToast(e.message || 'Gagal menetapkan dokumen final', 'error');
    }
  };

  // @standalone-exclude-start
  const handleDownloadStandaloneZip = async () => {
    try {
      const res = await fetch('/api/documents/export/standalone-zip');
      if (!res.ok) {
        throw new Error('Gagal mengunduh paket modul Kendali Mutu (KM) Pengawasan.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'kendali-mutu-km-pengawasan-mandiri.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('Paket Kendali Mutu (KM) Pengawasan (Mandiri) berhasil diunduh.', 'success');
    } catch (err: any) {
      showToast(err.message || 'Gagal mengunduh paket modul mandiri.', 'error');
    }
  };
  // @standalone-exclude-end

  // Status Badge Styling (Consistent 9 statuses workflow)
  const renderStatusBadge = (status: DocumentStatus) => {
    switch (status) {
      case 'BELUM_ADA':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-semibold bg-slate-100 text-slate-600 border border-slate-200">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
            BELUM ADA
          </span>
        );
      case 'DRAFT':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-semibold bg-slate-200 text-slate-800 border border-slate-300">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-500"></span>
            DRAFT
          </span>
        );
      case 'DIUPLOAD':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-semibold bg-blue-100 text-blue-800 border border-blue-200">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-600 animate-pulse"></span>
            DIUPLOAD
          </span>
        );
      case 'DIREVIEW':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-semibold bg-indigo-100 text-indigo-800 border border-indigo-200">
            <span className="w-1.5 h-1.5 rounded-full bg-indigo-600"></span>
            DIREVIEW
          </span>
        );
      case 'PERLU_PERBAIKAN':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-semibold bg-amber-100 text-amber-900 border border-amber-300">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-600"></span>
            PERLU PERBAIKAN
          </span>
        );
      case 'REVISI':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-semibold bg-orange-100 text-orange-900 border border-orange-300">
            <span className="w-1.5 h-1.5 rounded-full bg-orange-600"></span>
            REVISI
          </span>
        );
      case 'REVIEW_ULANG':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-semibold bg-violet-100 text-violet-900 border border-violet-300">
            <span className="w-1.5 h-1.5 rounded-full bg-violet-600"></span>
            REVIEW ULANG
          </span>
        );
      case 'DISETUJUI':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-semibold bg-teal-100 text-teal-900 border border-teal-300">
            <span className="w-1.5 h-1.5 rounded-full bg-teal-600"></span>
            DISETUJUI
          </span>
        );
      case 'FINAL':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-semibold bg-emerald-100 text-emerald-900 border border-emerald-300">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            FINAL
          </span>
        );
      default:
        return <span className="text-slate-600 text-xs">{status}</span>;
    }
  };

  // Filter documents
  const filteredDocuments = documents.filter((doc) => {
    if (stageFilter !== 'ALL' && doc.category?.stage !== stageFilter) return false;
    if (statusFilter !== 'ALL' && doc.status !== statusFilter) return false;
    if (mandatoryOnly && !doc.requirement?.is_mandatory) return false;
    if (docNameFilter && doc.requirement?.document_name !== docNameFilter) return false;
    if (searchTerm) {
      const q = searchTerm.toLowerCase();
      return (
        doc.title.toLowerCase().includes(q) ||
        doc.requirement?.code?.toLowerCase().includes(q) ||
        doc.requirement?.document_name?.toLowerCase().includes(q) ||
        doc.document_number?.toLowerCase().includes(q) ||
        doc.file_name?.toLowerCase().includes(q) ||
        doc.reviewer_name?.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* View Header with Assignment Switcher */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
            {onBackToAssignments && (
              <button
                onClick={onBackToAssignments}
                className="hover:text-blue-600 flex items-center gap-1 font-semibold"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Daftar Penugasan</span>
              </button>
            )}
            {onBackToAssignments && <span>·</span>}
            <span className="font-semibold text-blue-600 uppercase tracking-wide">Kendali Mutu</span>
            <span>·</span>
            <span>Inspektorat Daerah Kabupaten Sumedang</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2.5">
            <FolderArchive className="w-7 h-7 text-blue-600" />
            <span>Document Control Center</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Pusat kendali kelengkapan dokumen, version control, reviu berjenjang, dan penetapan status final naskah pengawasan.
          </p>
        </div>

        {/* Assignment Switcher Dropdown & Download Standalone Button */}
        <div className="flex flex-wrap items-center gap-3">
          {/* @standalone-exclude-start */}
          <button
            type="button"
            onClick={handleDownloadStandaloneZip}
            title="Unduh paket ZIP versi mandiri Kendali Mutu (KM) Pengawasan untuk dipasang di aplikasi lain"
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs transition-colors whitespace-nowrap"
          >
            <Package className="w-4 h-4" />
            <span>Unduh Modul Mandiri (.zip)</span>
          </button>
          {/* @standalone-exclude-end */}
          <div className="text-right hidden sm:block">
            <div className="text-[11px] text-slate-400 font-medium uppercase">Pilih Penugasan (SPT)</div>
            <div className="text-xs font-semibold text-slate-700">Ganti Objek Pemeriksaan</div>
          </div>
          <select
            value={selectedAssignmentId}
            onChange={(e) => setSelectedAssignmentId(e.target.value)}
            className="px-3.5 py-2.5 bg-slate-50 hover:bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-xs min-w-[260px] max-w-md truncate"
          >
            {assignments.map((asg) => (
              <option key={asg.id} value={asg.id}>
                {asg.assignment_code} · {asg.object_name} ({asg.title})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Navigation Sub-Tabs */}
      <div className="flex border-b border-slate-200 gap-6 text-xs font-medium">
        <button
          onClick={() => setActiveTab('control')}
          className={`pb-3 flex items-center gap-2 border-b-2 font-semibold transition-all ${
            activeTab === 'control'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <FolderArchive className="w-4 h-4" />
          <span>Kendali Dokumen Penugasan</span>
        </button>

        <button
          onClick={() => setActiveTab('queue')}
          className={`pb-3 flex items-center gap-2 border-b-2 font-semibold transition-all ${
            activeTab === 'queue'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Clock className="w-4 h-4" />
          <span>Antrean Reviu (Quality Control Queue)</span>
          {kpi && kpi.reviewQueueCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-blue-100 text-blue-700 font-bold">
              {kpi.reviewQueueCount}
            </span>
          )}
        </button>

      </div>

      {activeTab === 'queue' && (
        <ReviewQueueView
          onSelectAssignment={(asgId) => {
            setSelectedAssignmentId(asgId);
            setActiveTab('control');
          }}
        />
      )}

      {activeTab === 'control' && (
        <>
          {/* Header Metadata Penugasan Section */}
          {assignmentDetail && (
            <div className="bg-slate-900 text-white rounded-2xl p-6 shadow-sm border border-slate-800">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-800">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-blue-300 font-mono mb-1">
                    <span className="font-bold">{assignmentDetail.assignment_code}</span>
                    <span>·</span>
                    <span>SPT: {assignmentDetail.assignment_letter_number || '-'}</span>
                    <span>·</span>
                    <span className="text-slate-400">Tgl: {assignmentDetail.assignment_letter_date || '-'}</span>
                  </div>
                  <h2 className="text-xl font-bold text-white tracking-tight leading-snug">
                    {assignmentDetail.title}
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <span className="px-3 py-1 bg-blue-600/30 border border-blue-400/40 text-blue-300 font-semibold rounded-lg text-xs">
                    {assignmentDetail.inspection_type_name} ({assignmentDetail.inspection_type_category || 'AUDIT'})
                  </span>
                  <span className="px-3 py-1 bg-slate-800 border border-slate-700 text-slate-300 font-semibold rounded-lg text-xs">
                    Status: {assignmentDetail.status}
                  </span>
                </div>
              </div>

              {/* Grid Metadata Aparatur & Objek */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-4 text-xs">
                <div>
                  <div className="text-slate-400 text-[11px]">Objek Pengawasan / Perangkat Daerah</div>
                  <div className="font-bold text-slate-100 mt-0.5 truncate" title={assignmentDetail.object_name}>
                    {assignmentDetail.object_name}
                  </div>
                </div>

                <div>
                  <div className="text-slate-400 text-[11px]">Ketua Tim Pemeriksa</div>
                  <div className="font-semibold text-slate-200 mt-0.5">
                    {assignmentDetail.ketua_tim_name || '-'}
                  </div>
                </div>

                <div>
                  <div className="text-slate-400 text-[11px]">Pengendali Teknis (Dalnis)</div>
                  <div className="font-semibold text-slate-200 mt-0.5">
                    {assignmentDetail.dalnis_name || '-'}
                  </div>
                </div>

                <div>
                  <div className="text-slate-400 text-[11px]">Jadwal & Alokasi Hari</div>
                  <div className="font-mono text-slate-200 mt-0.5">
                    {assignmentDetail.start_date} s/d {assignmentDetail.end_date} ({assignmentDetail.allocated_days} HK)
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Section KPI Kelengkapan Dokumen */}
          {kpi && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
              {/* Card 1: Kelengkapan Dokumen (%) */}
              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
                    <span>Kelengkapan Dokumen</span>
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                        kpi.statusCategory === 'LENGKAP'
                          ? 'bg-emerald-100 text-emerald-800'
                          : kpi.statusCategory === 'HAMPIR_LENGKAP'
                          ? 'bg-blue-100 text-blue-800'
                          : kpi.statusCategory === 'BELUM_LENGKAP'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {kpi.statusCategory}
                    </span>
                  </div>
                  <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                    {kpi.completenessRate}%
                  </div>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-2 mt-3">
                  <div
                    className={`h-2 rounded-full transition-all duration-500 ${
                      kpi.completenessRate >= 90
                        ? 'bg-emerald-600'
                        : kpi.completenessRate >= 70
                        ? 'bg-blue-600'
                        : 'bg-amber-500'
                    }`}
                    style={{ width: `${kpi.completenessRate}%` }}
                  />
                </div>
                <div className="text-[10px] text-slate-400 mt-1">
                  Berdasarkan pemenuhan status FINAL
                </div>
              </div>

              {/* Card 2: Dokumen Wajib Tersedia */}
              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
                <div className="text-xs text-slate-500 font-medium">Dokumen Wajib Tersedia</div>
                <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums flex items-baseline gap-1.5">
                  <span>{kpi.mandatoryAvailable}</span>
                  <span className="text-sm text-slate-400 font-normal">/ {kpi.mandatoryRequired} Dok</span>
                </div>
                <div className="text-[11px] text-slate-500 mt-2">
                  Tersedia: <strong>{kpi.availabilityRate}%</strong> (Diunggah)
                </div>
              </div>

              {/* Card 3: Sudah Final */}
              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
                <div className="text-xs text-slate-500 font-medium flex items-center justify-between">
                  <span>Sudah Final</span>
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                </div>
                <div className="text-2xl font-bold text-emerald-700 mt-1 tabular-nums">
                  {kpi.finalCount}
                </div>
                <div className="text-[11px] text-slate-500 mt-2">
                  Dokumen terkunci & disahkan
                </div>
              </div>

              {/* Card 4: Perlu Perbaikan */}
              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
                <div className="text-xs text-slate-500 font-medium flex items-center justify-between">
                  <span>Perlu Perbaikan</span>
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                </div>
                <div className="text-2xl font-bold text-amber-600 mt-1 tabular-nums">
                  {kpi.needsRevisionCount}
                </div>
                <div className="text-[11px] text-slate-500 mt-2">
                  Catatan dari reviewer APIP
                </div>
              </div>

              {/* Card 5: Belum Ada */}
              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
                <div className="text-xs text-slate-500 font-medium flex items-center justify-between">
                  <span>Belum Ada</span>
                  <Clock className="w-4 h-4 text-rose-500" />
                </div>
                <div className="text-2xl font-bold text-rose-600 mt-1 tabular-nums">
                  {kpi.notYetAvailableCount}
                </div>
                <div className="text-[11px] text-slate-500 mt-2">
                  Dokumen wajib belum diunggah
                </div>
              </div>
            </div>
          )}

          {/* Filter Bar */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
            {/* Filter Tabs by Stage */}
            <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-lg overflow-x-auto">
              <button
                onClick={() => setStageFilter('ALL')}
                className={`px-3 py-1.5 font-semibold rounded-md transition-all ${
                  stageFilter === 'ALL'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Semua Tahap ({documents.length})
              </button>
              <button
                onClick={() => setStageFilter('PERENCANAAN')}
                className={`px-3 py-1.5 font-semibold rounded-md transition-all ${
                  stageFilter === 'PERENCANAAN'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                1. Perencanaan ({documents.filter((d) => d.category?.stage === 'PERENCANAAN').length})
              </button>
              <button
                onClick={() => setStageFilter('PELAKSANAAN')}
                className={`px-3 py-1.5 font-semibold rounded-md transition-all ${
                  stageFilter === 'PELAKSANAAN'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                2. Pelaksanaan ({documents.filter((d) => d.category?.stage === 'PELAKSANAAN').length})
              </button>
              <button
                onClick={() => setStageFilter('PELAPORAN')}
                className={`px-3 py-1.5 font-semibold rounded-md transition-all ${
                  stageFilter === 'PELAPORAN'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                3. Pelaporan ({documents.filter((d) => d.category?.stage === 'PELAPORAN').length})
              </button>
            </div>

            {/* Other Filters */}
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg font-medium text-slate-800 focus:outline-none"
              >
                <option value="ALL">Semua Status</option>
                <option value="BELUM_ADA">Belum Ada</option>
                <option value="DRAFT">Draft</option>
                <option value="DIUPLOAD">Diupload</option>
                <option value="DIREVIEW">Direview</option>
                <option value="PERLU_PERBAIKAN">Perlu Perbaikan</option>
                <option value="REVISI">Revisi</option>
                <option value="REVIEW_ULANG">Review Ulang</option>
                <option value="DISETUJUI">Disetujui</option>
                <option value="FINAL">Final</option>
              </select>

              <label className="flex items-center gap-1.5 font-medium text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={mandatoryOnly}
                  onChange={(e) => setMandatoryOnly(e.target.checked)}
                  className="rounded text-blue-600 w-3.5 h-3.5"
                />
                <span>Hanya Dokumen Wajib</span>
              </label>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                <input
                  type="text"
                  placeholder="Cari nama dokumen / nomor..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:bg-white focus:ring-1 focus:ring-blue-500 w-48 sm:w-56"
                />
              </div>

              <button
                onClick={() => loadAssignmentDocuments(selectedAssignmentId)}
                className="p-1.5 text-slate-500 hover:text-slate-800 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors"
                title="Segarkan data dokumen"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Dynamic Document Name Navigator Strip */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs text-xs space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-600"></span>
                <span className="font-bold text-slate-900 text-xs">
                  {stageFilter === 'PERENCANAAN'
                    ? 'Daftar Dokumen Tahap Perencanaan (8 Dokumen Wajib)'
                    : stageFilter === 'PELAKSANAAN'
                    ? 'Daftar Dokumen Tahap Pelaksanaan (12 Dokumen)'
                    : stageFilter === 'PELAPORAN'
                    ? 'Daftar Dokumen Tahap Pelaporan (3 Dokumen Wajib)'
                    : 'Katalog Dokumen Pengawasan APIP Kabupaten Sumedang'}
                </span>
                <span className="text-[11px] text-slate-500">
                  (Klik nama dokumen untuk filter cepat)
                </span>
              </div>
              {docNameFilter && (
                <button
                  onClick={() => setDocNameFilter('')}
                  className="text-xs text-rose-600 hover:text-rose-700 font-semibold flex items-center gap-1 self-start sm:self-auto bg-rose-50 px-2 py-0.5 rounded border border-rose-200"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Reset Filter ({docNameFilter})</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5 pt-1">
              {(stageFilter === 'ALL'
                ? [
                    ...STAGE_DOCUMENTS.PERENCANAAN,
                    ...STAGE_DOCUMENTS.PELAKSANAAN,
                    ...STAGE_DOCUMENTS.PELAPORAN,
                  ]
                : STAGE_DOCUMENTS[stageFilter as keyof typeof STAGE_DOCUMENTS] || []
              ).map((name) => {
                const isSelected = docNameFilter === name;
                const matchDoc = documents.find((d) => d.requirement?.document_name === name);
                const hasUploaded = matchDoc && matchDoc.status !== 'BELUM_ADA';
                const isFinal = matchDoc?.status === 'FINAL' || matchDoc?.status === 'DISETUJUI';

                return (
                  <button
                    key={name}
                    onClick={() => setDocNameFilter(isSelected ? '' : name)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] transition-all flex items-center gap-1.5 border ${
                      isSelected
                        ? 'bg-blue-600 text-white border-blue-600 font-semibold shadow-xs'
                        : hasUploaded
                        ? 'bg-slate-50 text-slate-800 border-slate-200 hover:border-blue-400 hover:bg-white font-medium'
                        : 'bg-white text-slate-600 border-dashed border-slate-300 hover:border-slate-400'
                    }`}
                    title={matchDoc ? `Status: ${matchDoc.status}` : 'Belum diunggah'}
                  >
                    <span>{name}</span>
                    <span
                      className={`w-2 h-2 rounded-full ${
                        isFinal
                          ? 'bg-emerald-500'
                          : hasUploaded
                          ? 'bg-blue-500'
                          : 'bg-slate-300'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Checklist Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-600 font-semibold">
                    <th className="py-3 px-4 w-12 text-center">No</th>
                    <th className="py-3 px-4">Nama Dokumen Pengawasan</th>
                    <th className="py-3 px-4">Judul Berkas & Nomor Surat</th>
                    <th className="py-3 px-4 text-center">Wajib</th>
                    <th className="py-3 px-4">Status Dokumen</th>
                    <th className="py-3 px-4">Versi & Berkas</th>
                    <th className="py-3 px-4">Pengendali / Reviewer</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400">
                        <div className="flex flex-col items-center gap-2">
                          <div className="w-5 h-5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
                          <span>Memuat dokumen checklist penugasan...</span>
                        </div>
                      </td>
                    </tr>
                  ) : filteredDocuments.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-400">
                        Tidak ada dokumen yang memenuhi kriteria filter.
                      </td>
                    </tr>
                  ) : (
                    filteredDocuments.map((doc, idx) => {
                      const isMandatory = doc.requirement?.is_mandatory ?? true;
                      const hasFile = doc.status !== 'BELUM_ADA' && !!doc.file_name;
                      const canReview = hasPermission('review_assignment');
                      const canApprove = hasPermission('approve_program') || role === 'DALMU' || role === 'INSPEKTUR';

                      const stageName =
                        doc.category?.stage === 'PERENCANAAN'
                          ? 'Tahap Perencanaan'
                          : doc.category?.stage === 'PELAKSANAAN'
                          ? 'Tahap Pelaksanaan'
                          : 'Tahap Pelaporan';

                      return (
                        <tr key={doc.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3.5 px-4 text-center font-mono font-semibold text-slate-500">
                            {idx + 1}
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="font-bold text-slate-900 text-xs">
                              {doc.requirement?.document_name || doc.title}
                            </div>
                            <div className="text-[10px] text-slate-500 font-medium mt-0.5 flex items-center gap-1.5">
                              <span className="font-semibold text-slate-600">{stageName}</span>
                              <span>·</span>
                              <span className="font-mono text-blue-700 font-semibold">{doc.requirement?.code}</span>
                            </div>
                          </td>

                          <td className="py-3.5 px-4 max-w-sm">
                            <div className="font-medium text-slate-800 leading-snug">
                              {doc.title}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-1.5">
                              {doc.document_number && (
                                <>
                                  <span className="font-mono text-slate-700 font-semibold">No: {doc.document_number}</span>
                                  {doc.document_date && <span>·</span>}
                                </>
                              )}
                              {doc.document_date && (
                                <span>Tgl: {doc.document_date}</span>
                              )}
                              {!doc.document_number && !doc.document_date && doc.requirement?.description && (
                                <span className="text-[10px] text-slate-400 italic line-clamp-1">{doc.requirement.description}</span>
                              )}
                            </div>
                          </td>

                          <td className="py-3.5 px-4 text-center whitespace-nowrap">
                            {isMandatory ? (
                              <span className="font-semibold text-rose-700 bg-rose-50 px-2 py-0.5 rounded text-[11px] border border-rose-200">
                                Ya
                              </span>
                            ) : (
                              <span className="text-slate-500 bg-slate-100 px-2 py-0.5 rounded text-[11px]">
                                Tidak
                              </span>
                            )}
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap">
                            {renderStatusBadge(doc.status)}
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap">
                            {hasFile ? (
                              <div>
                                <div className="flex items-center gap-1.5 font-mono text-xs font-semibold text-blue-700">
                                  <span>V{doc.current_version || 1}</span>
                                  <span className="text-slate-400 font-normal">·</span>
                                  <span className="text-slate-800 text-[11px] font-normal truncate max-w-[130px]" title={doc.file_name}>
                                    {doc.file_name}
                                  </span>
                                </div>
                                <div className="text-[10px] text-slate-400 mt-0.5">
                                  {((doc.file_size || 1024000) / 1024).toFixed(0)} KB · {doc.uploader_name?.split(',')[0] || 'Auditor'}
                                </div>
                              </div>
                            ) : (
                              <span className="text-slate-400 font-mono text-xs">-</span>
                            )}
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap">
                            {doc.reviewer_name ? (
                              <div>
                                <div className="font-semibold text-slate-800 text-[11px]">
                                  {doc.reviewer_name}
                                </div>
                                <div className="text-[10px] text-slate-400 mt-0.5">
                                  {doc.reviewed_at ? new Date(doc.reviewed_at).toLocaleDateString('id-ID') : '-'}
                                </div>
                              </div>
                            ) : doc.reviewed_by ? (
                              <span className="text-slate-700 text-[11px]">Telah direview</span>
                            ) : (
                              <span className="text-slate-400 text-xs">-</span>
                            )}
                          </td>

                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1.5">
                              {/* Lihat Dokumen Preview */}
                              {hasFile && (
                                <button
                                  onClick={() => {
                                    setPreviewTargetDoc(doc);
                                    setShowPreviewModal(true);
                                  }}
                                  className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-xs font-medium flex items-center gap-1 transition-colors"
                                  title="Pratinjau / Unduh Berkas"
                                >
                                  <Eye className="w-3.5 h-3.5 text-blue-600" />
                                  <span>Lihat</span>
                                </button>
                              )}

                              {/* Upload / Unggah Revisi */}
                              {doc.status !== 'FINAL' && (
                                <button
                                  onClick={() => {
                                    setUploadTargetRequirement(doc.requirement);
                                    setUploadTargetDoc(doc);
                                    setShowUploadModal(true);
                                  }}
                                  className={`px-2.5 py-1 rounded text-xs font-semibold flex items-center gap-1 transition-colors ${
                                    hasFile
                                      ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200'
                                      : 'bg-blue-600 hover:bg-blue-700 text-white shadow-xs'
                                  }`}
                                  title={hasFile ? 'Unggah Versi Revisi' : 'Unggah Dokumen'}
                                >
                                  <Upload className="w-3.5 h-3.5" />
                                  <span>{hasFile ? 'Revisi' : 'Upload'}</span>
                                </button>
                              )}

                              {/* Reviu Dokumen (Dalnis/Daltu) */}
                              {hasFile && doc.status !== 'FINAL' && canReview && (
                                <button
                                  onClick={() => {
                                    setReviewTargetDoc(doc);
                                    setShowReviewModal(true);
                                  }}
                                  className="px-2 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded text-xs font-semibold flex items-center gap-1 transition-colors"
                                  title="Beri Catatan Reviu"
                                >
                                  <MessageSquare className="w-3.5 h-3.5" />
                                  <span>Review</span>
                                </button>
                              )}

                              {/* Version History Modal */}
                              {hasFile && (
                                <button
                                  onClick={() => {
                                    setHistoryTargetDoc(doc);
                                    setShowHistoryModal(true);
                                  }}
                                  className="p-1 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded transition-colors"
                                  title="Riwayat Versi Dokumen"
                                >
                                  <History className="w-3.5 h-3.5" />
                                </button>
                              )}

                              {/* Setujui & Finalisasi */}
                              {hasFile && doc.status === 'DISETUJUI' && canApprove && (
                                <button
                                  onClick={() => handleFinalizeDocument(doc)}
                                  className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-xs font-semibold flex items-center gap-1 transition-colors shadow-xs"
                                  title="Kunci dan Tetapkan Dokumen sebagai Versi FINAL"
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
        </>
      )}

      {/* Upload Document Modal */}
      {showUploadModal && uploadTargetRequirement && (
        <UploadDocumentModal
          isOpen={showUploadModal}
          onClose={() => {
            setShowUploadModal(false);
            setUploadTargetRequirement(undefined);
            setUploadTargetDoc(undefined);
          }}
          assignmentId={selectedAssignmentId}
          requirement={uploadTargetRequirement}
          existingDoc={uploadTargetDoc}
          onSuccess={(data) => {
            showToast(data.message || 'Dokumen berhasil diunggah', 'success');
            loadAssignmentDocuments(selectedAssignmentId);
          }}
        />
      )}

      {/* Review Modal */}
      {showReviewModal && reviewTargetDoc && (
        <ReviewDocumentModal
          isOpen={showReviewModal}
          onClose={() => {
            setShowReviewModal(false);
            setReviewTargetDoc(null);
          }}
          document={reviewTargetDoc}
          onSuccess={(data) => {
            showToast(data.message || 'Catatan reviu berhasil disimpan', 'success');
            loadAssignmentDocuments(selectedAssignmentId);
          }}
        />
      )}

      {/* Version History Modal */}
      {showHistoryModal && historyTargetDoc && (
        <VersionHistoryModal
          isOpen={showHistoryModal}
          onClose={() => {
            setShowHistoryModal(false);
            setHistoryTargetDoc(null);
          }}
          document={historyTargetDoc}
          onPreviewVersion={(ver) => {
            setPreviewTargetDoc({
              ...historyTargetDoc,
              file_name: ver.file_name,
              current_version: ver.version_number,
              file_size: ver.file_size,
              uploader_name: ver.uploader_name,
            });
            setShowPreviewModal(true);
          }}
        />
      )}

      {/* Preview Modal */}
      {showPreviewModal && previewTargetDoc && (
        <DocumentPreviewModal
          isOpen={showPreviewModal}
          onClose={() => {
            setShowPreviewModal(false);
            setPreviewTargetDoc(null);
          }}
          document={previewTargetDoc}
        />
      )}
    </div>
  );
};
