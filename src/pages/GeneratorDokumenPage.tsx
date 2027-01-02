import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Cloud,
  Download,
  FileBadge,
  Files,
  FileSearch,
  FileSignature,
  FileText,
  FolderCheck,
  MapPin,
  PlaneTakeoff,
  X,
} from 'lucide-react';
import { useApipStore } from '../store/useApipStore';
import { DocumentTemplateConfig, KmDocumentRequirement, KmDocumentStage } from '../types';
import {
  getRequirementCategoryName,
  isRequirementApplicable,
  KM_STAGE_LABELS,
  KM_STAGE_OPTIONS,
} from '../modules/kendali-mutu/kmSeeds';
import { downloadKmSampleTemplate } from '../modules/kendali-mutu/fileSessionCache';
import { filterListByIrban } from '../utils/irbanFilter';

export const GeneratorDokumenPage: React.FC = () => {
  const {
    assignments,
    documents,
    docTemplates,
    kmRequirements,
    selectedAssignmentId,
    setSelectedAssignmentId,
    generatorInitialTab,
    setGeneratorInitialTab,
    setActiveRoute,
    openMasterDokumenTab,
    canAccessRoute,
    settings,
    generateDocument,
    generateAllDocuments,
    generateKmDocx,
    generateAllKmDocx,
    downloadDocument,
    activeUser,
    driveConnected,
    driveLoading,
    uploadGeneratedDocToDrive,
    showToast,
  } = useApipStore();

  const [activeTab, setActiveTab] = useState<'usulan' | 'km24'>(generatorInitialTab || 'usulan');
  const [kmStageFilter, setKmStageFilter] = useState<'ALL' | KmDocumentStage>('ALL');
  const [kmMatchTypeOnly, setKmMatchTypeOnly] = useState<boolean>(false);

  useEffect(() => {
    setActiveTab(generatorInitialTab || 'usulan');
  }, [generatorInitialTab]);

  const handleSwitchTab = (tab: 'usulan' | 'km24') => {
    setActiveTab(tab);
    setGeneratorInitialTab(tab);
  };

  const scopedAssignments = useMemo(
    () => filterListByIrban(assignments, activeUser),
    [assignments, activeUser]
  );

  const activeTemplates = useMemo(
    () => docTemplates.filter((t) => t.enabled),
    [docTemplates]
  );

  const activeKmRequirements = useMemo(() => {
    return [...kmRequirements]
      .filter((r) => r.isActive)
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [kmRequirements]);

  const eligibleAssignments = useMemo(
    () =>
      scopedAssignments.filter((a) =>
        ['Diterbitkan', 'Disetujui', 'Selesai', 'Menunggu Persetujuan', 'Menunggu Persetujuan Irban', 'Menunggu Verifikasi'].includes(
          a.status
        )
      ),
    [scopedAssignments]
  );

  const activeAssignment = useMemo(() => {
    if (selectedAssignmentId) {
      const found = scopedAssignments.find((a) => a.id === selectedAssignmentId);
      if (found) return found;
    }
    return (
      eligibleAssignments.find((a) => a.nomorSp) ||
      eligibleAssignments[0] ||
      scopedAssignments[0] ||
      null
    );
  }, [scopedAssignments, eligibleAssignments, selectedAssignmentId]);

  const filteredKmRequirements = useMemo(() => {
    return activeKmRequirements.filter((r) => {
      if (kmStageFilter !== 'ALL' && r.stage !== kmStageFilter) return false;
      if (kmMatchTypeOnly && activeAssignment?.jenisPenugasan) {
        return isRequirementApplicable(r, activeAssignment.jenisPenugasan);
      }
      return true;
    });
  }, [activeKmRequirements, kmStageFilter, kmMatchTypeOnly, activeAssignment?.jenisPenugasan]);

  const [reviewMode, setReviewMode] = useState<'Satu Halaman per OPD' | 'Gabungan Seluruh OPD'>(
    activeAssignment?.modeReviewSheet || 'Satu Halaman per OPD'
  );
  useEffect(() => {
    if (activeAssignment?.modeReviewSheet) {
      setReviewMode(activeAssignment.modeReviewSheet);
    }
  }, [activeAssignment?.id, activeAssignment?.modeReviewSheet]);

  const [busyIndex, setBusyIndex] = useState<number | 'all' | 'km-all' | string | null>(null);
  const [alertMsg, setAlertMsg] = useState<string | null>(null);

  const docsForActive = useMemo(() => {
    if (!activeAssignment) return [];
    return documents.filter((d) => d.assignmentId === activeAssignment.id);
  }, [documents, activeAssignment]);

  const getTemplateIcon = (idx: number) => {
    switch (idx) {
      case 1:
        return FileText;
      case 2:
        return FileSignature;
      case 3:
        return PlaneTakeoff;
      case 4:
        return MapPin;
      case 8:
        return FileBadge;
      case 9:
        return FileSearch;
      case 10:
        return ClipboardList;
      default:
        return ClipboardCheck;
    }
  };

  const handleGenerateOne = async (idx: number, name: string) => {
    if (!activeAssignment) return;
    setBusyIndex(idx);
    await generateDocument(activeAssignment.id, idx, true, reviewMode);
    setBusyIndex(null);
    setAlertMsg(
      `${name} berhasil digenerate dalam format .docx untuk ${activeAssignment.nomorRegister} dan diunduh ke perangkat Anda.`
    );
  };

  const handleGenerateAll = async () => {
    if (!activeAssignment) return;
    setBusyIndex('all');
    const count = await generateAllDocuments(activeAssignment.id, reviewMode);
    setBusyIndex(null);
    setAlertMsg(
      `Seluruh ${count} Dokumen DOCX sesuai Master Dokumen berhasil digenerate dan dikemas ke ZIP untuk ${activeAssignment.nomorRegister}.`
    );
  };

  const handleGenerateKmOne = async (req: KmDocumentRequirement) => {
    if (!activeAssignment) return;
    setBusyIndex(req.id);
    await generateKmDocx(activeAssignment.id, req);
    setBusyIndex(null);
    setAlertMsg(
      `Dokumen Kendali Mutu ${req.code} (${req.name}) berhasil digenerate dalam format .docx untuk ${activeAssignment.nomorRegister}.`
    );
  };

  const handleGenerateAllKm = async () => {
    if (!activeAssignment || filteredKmRequirements.length === 0) return;
    setBusyIndex('km-all');
    const count = await generateAllKmDocx(activeAssignment.id, filteredKmRequirements);
    setBusyIndex(null);
    setAlertMsg(
      `Seluruh ${count} Dokumen Kendali Mutu (KM) sesuai Master Dokumen berhasil digenerate dan dikemas ke ZIP untuk ${activeAssignment.nomorRegister}.`
    );
  };

  const handleDownloadCustomUsulan = (tpl: DocumentTemplateConfig) => {
    if (!tpl.customFileDataUrl || !tpl.customFileName) return;
    const anchor = document.createElement('a');
    anchor.href = tpl.customFileDataUrl;
    anchor.download = tpl.customFileName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    showToast(`Mengunduh template acuan ${tpl.customFileName}`, 'success');
  };

  const folderDisplay = activeAssignment
    ? `${settings.autoArchiveDrivePath}/${activeAssignment.tahunAnggaran}/${activeAssignment.nomorRegister}/`
    : settings.autoArchiveDrivePath;

  const assignmentOptions =
    eligibleAssignments.length > 0 ? eligibleAssignments : scopedAssignments;

  return (
    <div className="flex flex-col gap-section">
      {/* Notifikasi Generator */}
      {alertMsg && (
        <div
          role="status"
          className="rounded-lg border border-success bg-success-container text-on-success-container px-gutter-md py-3 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden={true} />
            <span className="font-body text-body-md">{alertMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setAlertMsg(null)}
            aria-label="Tutup notifikasi"
            className="p-1 rounded hover:bg-surface/50"
          >
            <X className="w-4 h-4" aria-hidden={true} />
          </button>
        </div>
      )}

      {/* Sub-Navigasi Generator Dokumen */}
      <div className="bg-surface rounded-lg border border-outline px-4 pt-3 flex flex-wrap items-center justify-between gap-2 shadow-sm">
        <div className="flex items-center gap-1 overflow-x-auto">
          <button
            type="button"
            onClick={() => handleSwitchTab('usulan')}
            className={`inline-flex items-center gap-2 px-3.5 py-2.5 border-b-2 font-label text-label-sm whitespace-nowrap transition-colors ${
              activeTab === 'usulan'
                ? 'border-primary text-primary'
                : 'border-transparent text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <FileText className="w-4 h-4" aria-hidden={true} />
            <span>Dokumen Usulan & SP</span>
            <span className="px-1.5 py-0.5 rounded-full text-[10px] tabular-nums bg-primary-container text-on-primary-container">
              {activeTemplates.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => handleSwitchTab('km24')}
            className={`inline-flex items-center gap-2 px-3.5 py-2.5 border-b-2 font-label text-label-sm whitespace-nowrap transition-colors ${
              activeTab === 'km24'
                ? 'border-primary text-primary'
                : 'border-transparent text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <FolderCheck className="w-4 h-4" aria-hidden={true} />
            <span>Dokumen Kendali Mutu ({activeKmRequirements.length} Dokumen)</span>
            <span className="px-1.5 py-0.5 rounded-full text-[10px] tabular-nums bg-accent-cyan-container text-on-accent-cyan-container">
              {activeKmRequirements.length}
            </span>
          </button>
        </div>
        <button
          type="button"
          onClick={() => setActiveRoute('kendali-mutu')}
          className="mb-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-outline bg-background text-on-surface hover:bg-hover-tint font-label text-label-sm whitespace-nowrap"
        >
          <FolderCheck className="w-3.5 h-3.5 text-primary" aria-hidden={true} />
          <span>Kembali ke Kendali Mutu</span>
        </button>
      </div>

      {/* Panel Pilihan Penugasan & Aksi Generate Massal */}
      <section
        aria-label="Pilih penugasan sumber data dokumen"
        className="bg-surface rounded-lg border border-outline p-gutter-lg shadow-sm flex flex-col lg:flex-row lg:items-end justify-between gap-gutter-md"
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md flex-1">
          <label className="flex flex-col gap-1.5 md:col-span-2">
            <span className="font-label text-label-lg text-on-surface">
              Pilih Penugasan ({activeUser.role === 'Admin' || activeUser.role === 'Inspektur' ? 'Seluruh Irban' : activeUser.irban})
            </span>
            <select
              value={activeAssignment?.id || ''}
              onChange={(e) => setSelectedAssignmentId(e.target.value)}
              className="w-full h-11 px-3.5 rounded border border-outline bg-surface text-on-surface font-body text-body-md focus:border-primary"
            >
              {assignmentOptions.length === 0 ? (
                <option value="">Belum ada penugasan untuk {activeUser.irban}</option>
              ) : (
                assignmentOptions.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.nomorRegister} — {a.namaPenugasan} ({a.nomorSp || a.status})
                  </option>
                ))
              )}
            </select>
          </label>

          {activeTab === 'usulan' ? (
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-lg text-on-surface">Mode Review Sheet</span>
              <select
                value={reviewMode}
                onChange={(e) =>
                  setReviewMode(e.target.value as 'Satu Halaman per OPD' | 'Gabungan Seluruh OPD')
                }
                className="w-full h-11 px-3.5 rounded border border-outline bg-surface text-on-surface font-body text-body-md focus:border-primary"
              >
                <option value="Satu Halaman per OPD">Satu Halaman per OPD</option>
                <option value="Gabungan Seluruh OPD">Gabungan Seluruh OPD</option>
              </select>
            </label>
          ) : (
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-lg text-on-surface">Tahapan Kendali Mutu</span>
              <select
                value={kmStageFilter}
                onChange={(e) => setKmStageFilter(e.target.value as 'ALL' | KmDocumentStage)}
                className="w-full h-11 px-3.5 rounded border border-outline bg-surface text-on-surface font-body text-body-md focus:border-primary"
              >
                <option value="ALL">Semua Tahapan ({activeKmRequirements.length})</option>
                {KM_STAGE_OPTIONS.map((stage) => (
                  <option key={stage} value={stage}>
                    {KM_STAGE_LABELS[stage]}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {activeTab === 'km24' && activeAssignment?.jenisPenugasan && (
            <button
              type="button"
              onClick={() => setKmMatchTypeOnly((prev) => !prev)}
              aria-pressed={kmMatchTypeOnly}
              className={`inline-flex items-center justify-center gap-1.5 px-3 h-11 rounded border font-label text-label-sm whitespace-nowrap transition-colors ${
                kmMatchTypeOnly
                  ? 'border-primary bg-primary-container text-on-primary-container'
                  : 'border-outline bg-surface text-on-surface-variant hover:bg-hover-tint'
              }`}
              title="Filter dokumen KM yang berlaku untuk jenis penugasan aktif"
            >
              <span>Sesuai Jenis ({activeAssignment.jenisPenugasan})</span>
            </button>
          )}

          {canAccessRoute('master-dokumen') && (
            <button
              type="button"
              onClick={() => openMasterDokumenTab(activeTab === 'km24' ? 'km' : 'usulan')}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 h-11 rounded border border-outline bg-surface text-on-surface hover:bg-hover-tint font-label text-label-sm whitespace-nowrap"
            >
              <FileText className="w-4 h-4 text-primary" aria-hidden={true} />
              <span>Atur Template</span>
            </button>
          )}

          {activeTab === 'usulan' ? (
            <button
              type="button"
              disabled={!activeAssignment || busyIndex === 'all' || activeTemplates.length === 0}
              onClick={handleGenerateAll}
              className="inline-flex items-center justify-center gap-2 px-gutter-lg py-2.5 h-11 rounded bg-primary text-on-primary hover:opacity-95 disabled:opacity-60 font-label text-label-lg shadow-sm whitespace-nowrap"
            >
              <Files className="w-4 h-4" aria-hidden={true} />
              <span>
                {busyIndex === 'all'
                  ? 'Memproses...'
                  : `Generate Semua (${activeTemplates.length} DOCX)`}
              </span>
            </button>
          ) : (
            <button
              type="button"
              disabled={!activeAssignment || busyIndex === 'km-all' || filteredKmRequirements.length === 0}
              onClick={handleGenerateAllKm}
              className="inline-flex items-center justify-center gap-2 px-gutter-lg py-2.5 h-11 rounded bg-primary text-on-primary hover:opacity-95 disabled:opacity-60 font-label text-label-lg shadow-sm whitespace-nowrap"
            >
              <Files className="w-4 h-4" aria-hidden={true} />
              <span>
                {busyIndex === 'km-all'
                  ? 'Memproses...'
                  : `Generate Semua (${filteredKmRequirements.length} DOCX)`}
              </span>
            </button>
          )}
        </div>
      </section>

      {/* TAB 1: Grid Dokumen Resmi Usulan & SP */}
      {activeTab === 'usulan' && (
        <div className="flex flex-col gap-3">
          {docTemplates.length > activeTemplates.length && (
            <div className="rounded-md border border-outline bg-background px-4 py-2 text-xs text-on-surface-variant flex flex-wrap items-center justify-between gap-2">
              <span>
                Menampilkan <strong>{activeTemplates.length}</strong> dari{' '}
                <strong>{docTemplates.length}</strong> template aktif di Master Dokumen (
                {docTemplates.length - activeTemplates.length} template dinonaktifkan).
              </span>
              {canAccessRoute('master-dokumen') && (
                <button
                  type="button"
                  onClick={() => openMasterDokumenTab('usulan')}
                  className="text-primary font-semibold hover:underline"
                >
                  Kelola di Master Dokumen
                </button>
              )}
            </div>
          )}

          <section
            aria-label="Daftar dokumen keluaran resmi"
            className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md"
          >
            {activeTemplates.map((tpl) => {
              const Icon = getTemplateIcon(tpl.index);
              const latestDoc = docsForActive.find((d) => d.docTypeIndex === tpl.index);
              const isBusy = busyIndex === tpl.index;

              const iconContainerClass =
                tpl.group === 'purple'
                  ? 'bg-accent-purple-container text-on-accent-purple-container'
                  : tpl.group === 'cyan'
                  ? 'bg-accent-cyan-container text-on-accent-cyan-container'
                  : 'bg-primary-container text-on-primary-container';

              const subtitleText =
                tpl.index === 2 && activeAssignment?.nomorSp
                  ? `Format .docx • ${activeAssignment.nomorSp}`
                  : tpl.subtitle;

              return (
                <article
                  key={tpl.index}
                  className="bg-surface rounded-lg border border-outline p-5 shadow-sm flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div
                      className={`w-10 h-10 rounded-md flex items-center justify-center shrink-0 ${iconContainerClass}`}
                    >
                      <Icon className="w-5 h-5" aria-hidden={true} />
                    </div>
                    {latestDoc ? (
                      <span className="px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm whitespace-nowrap">
                        Tersedia {latestDoc.version}
                      </span>
                    ) : (
                      <span className="px-2.5 py-0.5 rounded-full bg-draft-surface text-on-draft-surface font-label text-label-sm whitespace-nowrap">
                        Belum Dibuat
                      </span>
                    )}
                  </div>

                  <div>
                    <h2 className="font-title text-title-md text-on-surface">
                      {tpl.index}. {tpl.name}
                    </h2>
                    <p className="font-body text-body-sm text-on-surface-variant mt-0.5 tabular-nums flex items-center gap-1.5">
                      {tpl.index === 5 && (
                        <span
                          className="w-2.5 h-2.5 rounded-full bg-amber-400 border border-amber-500/70 shrink-0"
                          title="Header Review Sheet Kuning"
                        />
                      )}
                      {tpl.index === 6 && (
                        <span
                          className="w-2.5 h-2.5 rounded-full bg-slate-200 border border-slate-400 shrink-0"
                          title="Header Review Sheet Putih/Abu"
                        />
                      )}
                      {tpl.index === 7 && (
                        <span
                          className="w-2.5 h-2.5 rounded-full bg-green-600 border border-green-700/70 shrink-0"
                          title="Header Review Sheet Hijau"
                        />
                      )}
                      <span>{subtitleText}</span>
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] font-mono text-primary">
                      <span>{tpl.templateVersion}</span>
                      {tpl.customFileName && (
                        <span
                          className="px-1.5 py-0.5 rounded bg-success-container/50 text-on-success-container font-sans text-[10px] font-medium truncate max-w-[180px]"
                          title={`Menggunakan acuan template: ${tpl.customFileName}`}
                        >
                          Custom: {tpl.customFileName}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-outline">
                    {latestDoc ? (
                      <>
                        <button
                          type="button"
                          disabled={isBusy || !activeAssignment}
                          onClick={() => handleGenerateOne(tpl.index, tpl.name)}
                          className="flex-1 py-2 px-3 rounded border border-outline bg-surface text-on-surface hover:bg-hover-tint font-label text-label-sm disabled:opacity-60"
                        >
                          {isBusy ? 'Memproses...' : 'Generate Ulang'}
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadDocument(latestDoc)}
                          aria-label={`Unduh DOCX ${tpl.name}`}
                          className="inline-flex items-center justify-center w-9 h-9 rounded bg-primary text-on-primary hover:opacity-95 shrink-0"
                        >
                          <Download className="w-4 h-4" aria-hidden={true} />
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy || !activeAssignment}
                        onClick={() => handleGenerateOne(tpl.index, tpl.name)}
                        className="flex-1 py-2 px-3 rounded bg-primary text-on-primary hover:opacity-95 font-label text-label-sm disabled:opacity-60"
                      >
                        {isBusy ? 'Memproses...' : 'Generate DOCX'}
                      </button>
                    )}

                    {tpl.customFileName && tpl.customFileDataUrl && (
                      <button
                        type="button"
                        onClick={() => handleDownloadCustomUsulan(tpl)}
                        title={`Unduh template acuan: ${tpl.customFileName}`}
                        aria-label={`Unduh template acuan ${tpl.customFileName}`}
                        className="inline-flex items-center justify-center w-9 h-9 rounded border border-outline bg-background text-primary hover:bg-hover-tint shrink-0"
                      >
                        <FileText className="w-4 h-4" aria-hidden={true} />
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </section>
        </div>
      )}

      {/* TAB 2: Grid 24 Dokumen Kendali Mutu */}
      {activeTab === 'km24' && (
        <section
          aria-label="Daftar generator 24 dokumen kendali mutu"
          className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-gutter-md"
        >
          {filteredKmRequirements.map((req) => {
            const kmIndex = 100 + (req.sortOrder || 1);
            const docTypeName = `${req.code} — ${req.name}`;
            const latestDoc = docsForActive.find(
              (d) => d.docTypeIndex === kmIndex || d.docTypeName === docTypeName
            );
            const isBusy = busyIndex === req.id;

            const stageBadgeClass =
              req.stage === 'PERENCANAAN'
                ? 'bg-primary-container text-on-primary-container'
                : req.stage === 'PELAKSANAAN'
                ? 'bg-accent-purple-container text-on-accent-purple-container'
                : 'bg-accent-cyan-container text-on-accent-cyan-container';

            return (
              <article
                key={req.id}
                className="bg-surface rounded-lg border border-outline p-4 shadow-sm flex flex-col justify-between gap-3.5"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-xs font-bold text-primary bg-primary/10 px-2 py-0.5 rounded">
                        {req.code}
                      </span>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${stageBadgeClass}`}>
                        {KM_STAGE_LABELS[req.stage]}
                      </span>
                    </div>
                    {latestDoc ? (
                      <span className="px-2 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-[10px] whitespace-nowrap">
                        Tersedia {latestDoc.version}
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-draft-surface text-on-draft-surface font-label text-[10px] whitespace-nowrap">
                        {req.isMandatory ? 'Wajib' : 'Opsional'}
                      </span>
                    )}
                  </div>

                  <div>
                    <h2 className="font-title text-sm font-bold text-on-surface leading-snug">
                      {req.sortOrder}. {req.name}
                    </h2>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-on-surface-variant">
                      <span className="font-medium text-on-surface">
                        {getRequirementCategoryName(req)}
                      </span>
                      {req.inspectionType && req.inspectionType !== 'ALL' && (
                        <>
                          <span>•</span>
                          <span className="px-1.5 py-0.5 rounded bg-background border border-outline font-medium">
                            {req.inspectionType}
                          </span>
                        </>
                      )}
                      {req.sampleTemplateFileName && (
                        <>
                          <span>•</span>
                          <span
                            className="px-1.5 py-0.5 rounded bg-success-container/50 text-on-success-container font-medium truncate max-w-[160px]"
                            title={`Acuan template: ${req.sampleTemplateFileName}`}
                          >
                            Acuan: {req.sampleTemplateFileName}
                          </span>
                        </>
                      )}
                    </div>
                    <p className="font-body text-xs text-on-surface-variant mt-1 line-clamp-2">
                      {req.description || 'Format standar dokumen Kendali Mutu pengawasan APIP.'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-outline">
                  {latestDoc ? (
                    <>
                      <button
                        type="button"
                        disabled={isBusy || !activeAssignment}
                        onClick={() => handleGenerateKmOne(req)}
                        className="flex-1 py-2 px-3 rounded border border-outline bg-surface text-on-surface hover:bg-hover-tint font-label text-label-sm disabled:opacity-60"
                      >
                        {isBusy ? 'Memproses...' : 'Generate Ulang'}
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadDocument(latestDoc)}
                        aria-label={`Unduh DOCX ${req.name}`}
                        className="inline-flex items-center justify-center w-9 h-9 rounded bg-primary text-on-primary hover:opacity-95 shrink-0"
                      >
                        <Download className="w-4 h-4" aria-hidden={true} />
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy || !activeAssignment}
                      onClick={() => handleGenerateKmOne(req)}
                      className="flex-1 py-2 px-3 rounded bg-primary text-on-primary hover:opacity-95 font-label text-label-sm disabled:opacity-60"
                    >
                      {isBusy ? 'Memproses...' : 'Generate DOCX'}
                    </button>
                  )}

                  {req.sampleTemplateFileName && req.sampleTemplateDataUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        const ok = downloadKmSampleTemplate(req);
                        if (ok) {
                          showToast(`Mengunduh contoh ${req.sampleTemplateFileName}`, 'success');
                        }
                      }}
                      title={`Unduh contoh template: ${req.sampleTemplateFileName}`}
                      className="inline-flex items-center gap-1 px-2.5 py-2 rounded border border-outline bg-background text-xs font-medium text-on-surface hover:bg-hover-tint"
                    >
                      <Download className="w-3.5 h-3.5 text-primary" aria-hidden={true} />
                      <span>Contoh</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      )}

      {/* Riwayat Arsip Dokumen */}
      <section
        aria-label="Riwayat dokumen tersimpan"
        className="bg-surface rounded-lg border border-outline p-gutter-lg shadow-sm flex flex-col gap-gutter-md"
      >
        <header className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-headline text-headline-md text-on-surface">
              ARSIP DOKUMEN TERBARU ({activeAssignment?.nomorRegister || 'SEMUA'})
            </h2>
            <p className="font-body text-body-sm text-on-surface-variant break-all">
              Folder: {folderDisplay} • Akses Terbatas
            </p>
          </div>
          <span className="font-label text-label-sm text-on-surface-variant tabular-nums">
            {docsForActive.length} file tersimpan
          </span>
        </header>

        <div className="overflow-x-auto rounded-md border border-outline">
          <table className="w-full text-left border-collapse min-w-[760px]">
            <thead className="bg-navy-header text-on-navy-header">
              <tr>
                <th scope="col" className="px-4 py-3 font-label text-label-sm uppercase">
                  Nama File
                </th>
                <th scope="col" className="px-4 py-3 font-label text-label-sm uppercase">
                  Jenis Dokumen
                </th>
                <th scope="col" className="px-4 py-3 font-label text-label-sm uppercase">
                  Template
                </th>
                <th scope="col" className="px-4 py-3 font-label text-label-sm uppercase">
                  Waktu Generate
                </th>
                <th scope="col" className="px-4 py-3 font-label text-label-sm uppercase text-right">
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline bg-surface">
              {docsForActive.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-8 text-center font-body text-body-sm text-on-surface-variant"
                  >
                    Belum ada dokumen yang digenerate untuk penugasan ini. Klik tombol &ldquo;Generate
                    DOCX&rdquo; di atas.
                  </td>
                </tr>
              ) : (
                docsForActive.map((doc) => (
                  <tr key={doc.id} className="hover:bg-hover-tint">
                    <td className="px-4 py-3 font-mono text-mono-sm text-primary">
                      {doc.fileName}
                    </td>
                    <td className="px-4 py-3 font-body text-body-sm text-on-surface">
                      {doc.docTypeName}
                    </td>
                    <td className="px-4 py-3 font-body text-body-sm text-on-surface-variant">
                      {doc.templateVersion}
                    </td>
                    <td className="px-4 py-3 font-body text-body-sm text-on-surface-variant tabular-nums">
                      {doc.generatedAt}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {driveConnected && (
                          <button
                            type="button"
                            disabled={driveLoading}
                            onClick={() => uploadGeneratedDocToDrive(doc)}
                            title="Unggah ke Google Drive"
                            aria-label={`Unggah ${doc.fileName} ke Google Drive`}
                            className="inline-flex items-center justify-center w-8 h-8 rounded border border-outline text-primary hover:bg-primary-container disabled:opacity-50"
                          >
                            <Cloud className="w-4 h-4" aria-hidden={true} />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => downloadDocument(doc)}
                          aria-label={`Unduh ${doc.fileName}`}
                          className="inline-flex items-center justify-center w-8 h-8 rounded border border-outline text-primary hover:bg-primary-container"
                        >
                          <Download className="w-4 h-4" aria-hidden={true} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
