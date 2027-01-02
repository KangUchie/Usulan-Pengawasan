import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Download,
  ExternalLink,
  FileBadge,
  FileSearch,
  FileSignature,
  FileText,
  Loader2,
  MapPin,
  Pencil,
  PlaneTakeoff,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useApipStore } from '../../store/useApipStore';
import { DocumentTemplateConfig, TemplateSectionDraft } from '../../types';
import { generateAndDownloadDocx } from '../../utils/docxGenerator';
import { isDocxDataUrl } from '../../utils/docxTemplateFiller';
import { exportRanwasDocx } from '../../modules/ranwas/planningTemplates';
import { requestAiDocDraft } from '../../utils/aiDraftClient';

const MAX_REF_DOCX_BYTES = 1024 * 1024; // 1 MB untuk menjaga kapasitas penyimpanan lokal

interface DocumentTemplatePanelProps {
  title?: string;
  subtitle?: React.ReactNode;
}

export const DocumentTemplatePanel: React.FC<DocumentTemplatePanelProps> = ({
  title = 'TEMPLATE DOKUMEN GENERATOR',
  subtitle,
}) => {
  const {
    docTemplates,
    updateDocTemplate,
    resetDocTemplates,
    activeUser,
    setActiveRoute,
    setGeneratorInitialTab,
    assignments,
    ranwasItems,
    masterPegawai,
    masterPenanggungJawab,
    settings,
    tahunAnggaran,
    showToast,
  } = useApipStore();

  const canManage = activeUser.role === 'Admin';
  const [editingTpl, setEditingTpl] = useState<DocumentTemplateConfig | null>(null);
  const [formName, setFormName] = useState('');
  const [formShortName, setFormShortName] = useState('');
  const [formSubtitle, setFormSubtitle] = useState('');
  const [formVersion, setFormVersion] = useState('');
  const [formHeaderTitle, setFormHeaderTitle] = useState('');
  const [formOpeningText, setFormOpeningText] = useState('');
  const [formClosingNote, setFormClosingNote] = useState('');
  const [formSections, setFormSections] = useState<TemplateSectionDraft[]>([]);
  const [formEnabled, setFormEnabled] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [busyPreviewIdx, setBusyPreviewIdx] = useState<number | null>(null);

  // AI Draft Assistant state inside Edit Modal (for PIA #9 & DPP #10)
  const [aiJudul, setAiJudul] = useState('');
  const [aiOpd, setAiOpd] = useState('');
  const [aiJenis, setAiJenis] = useState('Audit');
  const [aiCatatan, setAiCatatan] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const uploadTargetIdxRef = useRef<number | null>(null);

  const activeCount = useMemo(
    () => docTemplates.filter((t) => t.enabled).length,
    [docTemplates]
  );

  const isRanwasStructured = editingTpl?.index === 9 || editingTpl?.index === 10;

  const getIcon = (idx: number) => {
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

  const openEdit = (tpl: DocumentTemplateConfig) => {
    setEditingTpl(tpl);
    setFormName(tpl.name);
    setFormShortName(tpl.shortName);
    setFormSubtitle(tpl.subtitle);
    setFormVersion(tpl.templateVersion);
    setFormHeaderTitle(tpl.headerTitle);
    setFormOpeningText(tpl.openingText);
    setFormClosingNote(tpl.closingNote);
    setFormSections(
      tpl.sectionsTemplate ? tpl.sectionsTemplate.map((s) => ({ ...s })) : []
    );
    setFormEnabled(tpl.enabled);
    setFormError(null);
    setAiJudul('');
    setAiOpd('');
    setAiJenis('Audit');
    setAiCatatan('');
    setAiError(null);
  };

  const handleUpdateSection = (key: string, value: string) => {
    setFormSections((prev) =>
      prev.map((sec) => (sec.key === key ? { ...sec, content: value } : sec))
    );
  };

  const handleGenerateAi = async () => {
    if (!editingTpl || (editingTpl.index !== 9 && editingTpl.index !== 10)) return;
    const docType = editingTpl.index === 9 ? 'PIA' : 'DPP';
    setAiBusy(true);
    setAiError(null);
    try {
      const result = await requestAiDocDraft({
        docType,
        judul: aiJudul.trim() || undefined,
        opdNama: aiOpd.trim() || undefined,
        jenisPenugasan: aiJenis,
        instruksiTambahan: aiCatatan.trim() || undefined,
        tahun: tahunAnggaran,
      });

      if (result.headerTitle?.trim()) setFormHeaderTitle(result.headerTitle.trim());
      if (result.openingText?.trim()) setFormOpeningText(result.openingText.trim());
      if (result.closingNote?.trim()) setFormClosingNote(result.closingNote.trim());
      if (Array.isArray(result.sections) && result.sections.length > 0) {
        setFormSections((prev) => {
          if (prev.length === 0) return result.sections;
          return prev.map((sec) => {
            const match = result.sections.find((item) => item.key === sec.key);
            return match && match.content?.trim()
              ? { ...sec, content: match.content.trim() }
              : sec;
          });
        });
      }
      showToast(`Materi template ${docType} berhasil disusun dengan bantuan AI.`, 'success');
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal menghasilkan materi dengan bantuan AI.';
      setAiError(msg);
      showToast(msg, 'danger');
    } finally {
      setAiBusy(false);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTpl) return;
    if (!formName.trim() || !formHeaderTitle.trim()) {
      setFormError('Nama Dokumen dan Judul Header Dokumen wajib diisi.');
      return;
    }
    updateDocTemplate(editingTpl.index, {
      name: formName.trim(),
      shortName: formShortName.trim() || editingTpl.shortName,
      subtitle: formSubtitle.trim() || editingTpl.subtitle,
      templateVersion: formVersion.trim() || editingTpl.templateVersion,
      headerTitle: formHeaderTitle.trim(),
      openingText: formOpeningText.trim(),
      closingNote: formClosingNote.trim(),
      sectionsTemplate: isRanwasStructured ? formSections : editingTpl.sectionsTemplate,
      enabled: formEnabled,
    });
    setEditingTpl(null);
  };

  const handleToggleEnabled = (tpl: DocumentTemplateConfig) => {
    if (!canManage) return;
    updateDocTemplate(tpl.index, { enabled: !tpl.enabled });
  };

  const triggerUploadRef = (idx: number) => {
    uploadTargetIdxRef.current = idx;
    uploadInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const targetIdx = uploadTargetIdxRef.current;
    e.target.value = '';
    if (!file || targetIdx === null) return;

    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!['docx', 'doc'].includes(ext)) {
      showToast('Format file acuan harus .docx atau .doc.', 'danger');
      return;
    }
    if (file.size > MAX_REF_DOCX_BYTES) {
      showToast('Ukuran file acuan maksimal 1 MB agar penyimpanan lokal tetap aman.', 'danger');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : undefined;
      if (!result) return;
      updateDocTemplate(targetIdx, {
        customFileName: file.name,
        customFileDataUrl: result,
      });
    };
    reader.readAsDataURL(file);
  };

  const handleDownloadCustomFile = (tpl: DocumentTemplateConfig) => {
    if (!tpl.customFileDataUrl || !tpl.customFileName) return;
    const anchor = document.createElement('a');
    anchor.href = tpl.customFileDataUrl;
    anchor.download = tpl.customFileName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  };

  const handleRemoveCustomFile = (tpl: DocumentTemplateConfig) => {
    updateDocTemplate(tpl.index, {
      customFileName: undefined,
      customFileDataUrl: undefined,
    });
  };

  const handleDownloadSample = async (tpl: DocumentTemplateConfig) => {
    if (
      (tpl.index === 9 || tpl.index === 10) &&
      !isDocxDataUrl(tpl.customFileDataUrl, tpl.customFileName)
    ) {
      const samplePlan = ranwasItems[0];
      if (samplePlan) {
        setBusyPreviewIdx(tpl.index);
        try {
          const kind = tpl.index === 9 ? 'PIA' : 'DPP';
          const fileName = await exportRanwasDocx(
            samplePlan,
            kind,
            settings,
            masterPenanggungJawab,
            tpl
          );
          showToast(`Contoh .docx untuk ${tpl.name} (${fileName}) berhasil diunduh.`, 'success');
        } catch {
          showToast('Gagal membuat contoh dokumen .docx.', 'danger');
        } finally {
          setBusyPreviewIdx(null);
        }
        return;
      }
    }

    const sampleAssignment = assignments[0];
    if (!sampleAssignment) {
      showToast('Belum ada data penugasan untuk membuat contoh dokumen.', 'info');
      return;
    }
    setBusyPreviewIdx(tpl.index);
    try {
      const safeSlug = tpl.shortName.replace(/\s+/g, '_');
      await generateAndDownloadDocx(
        sampleAssignment,
        tpl.name,
        `Contoh_Template_${safeSlug}_${tpl.templateVersion}.docx`,
        settings,
        tpl,
        {
          masterPegawai,
          masterPenanggungJawab,
          reviewMode: sampleAssignment.modeReviewSheet,
        }
      );
      showToast(`Contoh .docx untuk ${tpl.name} berhasil diunduh.`, 'success');
    } catch {
      showToast('Gagal membuat contoh dokumen .docx.', 'danger');
    } finally {
      setBusyPreviewIdx(null);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <input
        ref={uploadInputRef}
        type="file"
        accept=".docx,.doc"
        className="hidden"
        onChange={handleFileChange}
      />

      <section className="bg-surface rounded-lg border border-outline p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
        <header className="pb-gutter-md border-b border-outline flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-md bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5" aria-hidden={true} />
            </div>
            <div>
              <h2 className="font-headline text-headline-md text-on-surface">
                {title}
              </h2>
              <p className="font-body text-body-sm text-on-surface-variant">
                {subtitle ?? (
                  <>
                    Kelola ke-{docTemplates.length} format dokumen resmi Inspektorat Daerah Kabupaten
                    Sumedang. Template #1–#8 mengikuti format <strong>KMA 04</strong>,{' '}
                    <strong>SP UPG/BSrE</strong>, <strong>SPPD 10 Poin &amp; Visum I–VII</strong>,{' '}
                    <strong>Review Sheet (Kuning/Putih/Hijau)</strong>, dan <strong>SPTJMB</strong>;
                    sedangkan <strong>PIA &amp; DPP</strong> mendukung bantuan AI.
                  </>
                )}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-background border border-outline font-label text-label-sm text-on-surface tabular-nums whitespace-nowrap shrink-0">
              <CheckCircle2 className="w-3.5 h-3.5 text-success" />
              {activeCount}/{docTemplates.length} Aktif
            </span>
            <button
              type="button"
              onClick={() => {
                setGeneratorInitialTab('usulan');
                setActiveRoute('generator');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded border border-primary text-primary bg-surface hover:bg-primary-container/30 font-label text-label-sm whitespace-nowrap shrink-0"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Buka Generator Dokumen</span>
            </button>
            <button
              type="button"
              disabled={!canManage}
              onClick={resetDocTemplates}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded border border-outline bg-surface text-on-surface hover:bg-hover-tint font-label text-label-sm disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Default</span>
            </button>
          </div>
        </header>

        {!canManage && (
          <div className="rounded-md border border-warning bg-warning-container/60 text-on-warning-container px-4 py-2.5 font-body text-body-sm">
            Mode baca saja: hanya <strong>Admin</strong> yang dapat mengubah template dokumen.
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-gutter-md">
          {docTemplates.map((tpl) => {
            const Icon = getIcon(tpl.index);
            const hasAiSections = tpl.index === 9 || tpl.index === 10;
            const iconBg =
              tpl.group === 'purple'
                ? 'bg-accent-purple-container text-on-accent-purple-container'
                : tpl.group === 'cyan'
                ? 'bg-accent-cyan-container text-on-accent-cyan-container'
                : 'bg-primary-container text-on-primary-container';

            return (
              <article
                key={tpl.index}
                className={`rounded-lg border p-4 flex flex-col gap-3 transition-colors ${
                  tpl.enabled
                    ? 'border-outline bg-background/50'
                    : 'border-dashed border-outline bg-background opacity-75'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className={`w-9 h-9 rounded-md flex items-center justify-center shrink-0 ${iconBg}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <button
                    type="button"
                    disabled={!canManage}
                    onClick={() => handleToggleEnabled(tpl)}
                    title={tpl.enabled ? 'Nonaktifkan dari Generator' : 'Aktifkan di Generator'}
                    className={`px-2 py-0.5 rounded-full font-label text-[11px] transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 ${
                      tpl.enabled
                        ? 'bg-success-container text-on-success-container'
                        : 'bg-draft-surface text-on-draft-surface'
                    }`}
                  >
                    {tpl.enabled ? 'Aktif' : 'Nonaktif'}
                  </button>
                </div>

                <div className="min-w-0">
                  <h3 className="font-title text-sm text-on-surface leading-snug">
                    {tpl.index}. {tpl.name}
                  </h3>
                  <p className="font-body text-[12px] text-on-surface-variant mt-0.5">
                    {tpl.subtitle}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-on-surface-variant font-body">
                    <span className="font-mono text-primary">{tpl.templateVersion}</span>
                    {tpl.index === 5 && (
                      <>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1">
                          <span className="w-2.5 h-2.5 rounded-full bg-amber-400 border border-amber-500/70 shrink-0" />
                          <span>Kuning</span>
                        </span>
                      </>
                    )}
                    {tpl.index === 6 && (
                      <>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1">
                          <span className="w-2.5 h-2.5 rounded-full bg-slate-200 border border-slate-400 shrink-0" />
                          <span>Putih</span>
                        </span>
                      </>
                    )}
                    {tpl.index === 7 && (
                      <>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1">
                          <span className="w-2.5 h-2.5 rounded-full bg-green-600 border border-green-700/70 shrink-0" />
                          <span>Hijau</span>
                        </span>
                      </>
                    )}
                    {hasAiSections && (
                      <>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1 text-primary font-medium">
                          <Sparkles className="w-3 h-3" />
                          Bantuan AI ({tpl.sectionsTemplate?.length || 0} bagian)
                        </span>
                      </>
                    )}
                    {tpl.updatedAt && (
                      <>
                        <span>·</span>
                        <span className="text-[10px]">Diubah: {tpl.updatedAt}</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="rounded border border-outline/70 bg-surface px-2.5 py-2 text-[11px] font-body text-on-surface-variant flex-1">
                  <div className="font-label text-[10px] uppercase tracking-wider text-on-surface-variant mb-0.5">
                    Judul Header DOCX
                  </div>
                  <div className="text-on-surface font-medium line-clamp-1">{tpl.headerTitle}</div>
                </div>

                {tpl.customFileName ? (
                  <div className="rounded border border-success/40 bg-success-container/30 px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]">
                    <span className="truncate font-mono text-on-surface" title={tpl.customFileName}>
                      {tpl.customFileName}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleDownloadCustomFile(tpl)}
                        title="Unduh file acuan"
                        className="p-1 rounded hover:bg-surface text-primary"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => handleRemoveCustomFile(tpl)}
                          title="Hapus file acuan"
                          className="p-1 rounded hover:bg-surface text-on-danger-container"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={!canManage}
                    onClick={() => triggerUploadRef(tpl.index)}
                    className="inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded border border-dashed border-outline bg-surface text-on-surface-variant hover:border-primary hover:text-primary font-label text-[11px] disabled:opacity-40 whitespace-nowrap"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Unggah Acuan .docx (opsional)</span>
                  </button>
                )}

                <div className="pt-2 border-t border-outline flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={!canManage}
                    onClick={() => openEdit(tpl)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded bg-primary text-on-primary hover:opacity-95 font-label text-[11px] disabled:opacity-40 whitespace-nowrap"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>{hasAiSections ? 'Edit & AI' : 'Edit Template'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyPreviewIdx === tpl.index}
                    onClick={() => handleDownloadSample(tpl)}
                    title="Unduh contoh .docx dengan template ini"
                    className="inline-flex items-center justify-center gap-1 py-1.5 px-2.5 rounded border border-outline bg-surface text-on-surface hover:bg-hover-tint font-label text-[11px] disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{busyPreviewIdx === tpl.index ? '...' : 'Contoh'}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Modal Edit Template Dokumen */}
      {editingTpl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-sidebar/60 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          onClick={() => setEditingTpl(null)}
        >
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className={`bg-surface rounded-lg border border-outline shadow-xl w-full max-h-[92vh] flex flex-col overflow-hidden ${
              isRanwasStructured ? 'max-w-3xl' : 'max-w-xl'
            }`}
          >
            <div className="px-5 py-4 border-b border-outline flex items-center justify-between">
              <div>
                <h3 className="font-headline text-headline-sm text-on-surface">
                  Edit Template #{editingTpl.index} — {editingTpl.name}
                </h3>
                <p className="font-body text-[12px] text-on-surface-variant">
                  {isRanwasStructured
                    ? 'Sesuai format resmi PDF Inspektorat Daerah Kabupaten Sumedang. Gunakan bantuan AI untuk menyusun ulang isi materi setiap bagian.'
                    : 'Perubahan langsung diterapkan di Generator Dokumen dan hasil cetak .docx.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingTpl(null)}
                aria-label="Tutup dialog"
                className="p-1 rounded hover:bg-hover-tint"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex flex-col gap-4">
              {formError && (
                <div className="rounded border border-danger bg-danger-container/60 text-on-danger-container px-3 py-2 text-xs">
                  {formError}
                </div>
              )}

              {/* Panel Bantuan AI untuk Template PIA & DPP */}
              {isRanwasStructured && (
                <div className="rounded-lg border border-primary/35 bg-primary-container/20 p-4 flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-primary shrink-0" />
                      <div>
                        <div className="font-title text-sm text-on-surface">
                          Bantuan AI — Susun Isi Materi {editingTpl.index === 9 ? 'PIA' : 'DPP'}
                        </div>
                        <div className="font-body text-[11px] text-on-surface-variant">
                          Isi konteks di bawah (opsional), lalu klik tombol untuk mengisi paragraf
                          dan seluruh bagian resmi secara otomatis.
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={aiBusy}
                      onClick={handleGenerateAi}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-primary text-on-primary font-label text-label-sm hover:opacity-95 disabled:opacity-60 whitespace-nowrap shrink-0"
                    >
                      {aiBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      <span>{aiBusy ? 'Menyusun...' : 'Generate Materi AI'}</span>
                    </button>
                  </div>

                  {aiError && (
                    <div className="rounded border border-danger/50 bg-danger-container/60 text-on-danger-container px-3 py-2 text-[12px]">
                      {aiError}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <input
                      type="text"
                      value={aiJudul}
                      onChange={(e) => setAiJudul(e.target.value)}
                      placeholder="Topik / Judul (contoh: Audit Belanja Modal)"
                      className="h-9 px-3 rounded border border-outline bg-surface font-body text-xs sm:col-span-2"
                    />
                    <select
                      value={aiJenis}
                      onChange={(e) => setAiJenis(e.target.value)}
                      className="h-9 px-2.5 rounded border border-outline bg-surface font-body text-xs"
                    >
                      <option value="Audit">Audit</option>
                      <option value="Reviu">Reviu</option>
                      <option value="Evaluasi">Evaluasi</option>
                      <option value="Pemantauan">Pemantauan</option>
                      <option value="Konsultansi">Konsultansi</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      value={aiOpd}
                      onChange={(e) => setAiOpd(e.target.value)}
                      placeholder="Perangkat Daerah / Auditi (opsional)"
                      className="h-9 px-3 rounded border border-outline bg-surface font-body text-xs"
                    />
                    <input
                      type="text"
                      value={aiCatatan}
                      onChange={(e) => setAiCatatan(e.target.value)}
                      placeholder="Catatan / fokus khusus AI (opsional)"
                      className="h-9 px-3 rounded border border-outline bg-surface font-body text-xs"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    Nama Dokumen *
                  </span>
                  <input
                    type="text"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    className="h-10 px-3 rounded border border-outline bg-surface font-body text-body-sm"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    Nama Singkat File
                  </span>
                  <input
                    type="text"
                    value={formShortName}
                    onChange={(e) => setFormShortName(e.target.value)}
                    className="h-10 px-3 rounded border border-outline bg-surface font-body text-body-sm"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    Versi Template
                  </span>
                  <input
                    type="text"
                    value={formVersion}
                    onChange={(e) => setFormVersion(e.target.value)}
                    className="h-10 px-3 rounded border border-outline bg-surface font-mono text-mono-sm"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    Keterangan Singkat
                  </span>
                  <input
                    type="text"
                    value={formSubtitle}
                    onChange={(e) => setFormSubtitle(e.target.value)}
                    className="h-10 px-3 rounded border border-outline bg-surface font-body text-body-sm"
                  />
                </label>
              </div>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Judul Header pada File .docx *
                </span>
                <input
                  type="text"
                  value={formHeaderTitle}
                  onChange={(e) => setFormHeaderTitle(e.target.value)}
                  className="h-10 px-3 rounded border border-outline bg-surface font-body text-body-sm"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Kalimat Pembuka / Redaksi Awal
                </span>
                <textarea
                  rows={3}
                  value={formOpeningText}
                  onChange={(e) => setFormOpeningText(e.target.value)}
                  className="px-3 py-2 rounded border border-outline bg-surface font-body text-body-sm"
                />
              </label>

              {/* Structured Sections Editor for PIA & DPP */}
              {isRanwasStructured && formSections.length > 0 && (
                <div className="pt-2 border-t border-outline flex flex-col gap-3">
                  <div>
                    <h4 className="font-title text-sm text-on-surface">
                      Struktur Isi Materi Resmi ({formSections.length} Bagian)
                    </h4>
                    <p className="font-body text-[11px] text-on-surface-variant">
                      Setiap bagian di bawah langsung tercetak ke file Word (.docx){' '}
                      {editingTpl.index === 9
                        ? 'Nota Dinas & Laporan Hasil Telaah PIA.'
                        : 'Desain Penugasan Pengawasan (A–G).'}
                    </p>
                  </div>
                  <div className="grid grid-cols-1 gap-3">
                    {formSections.map((sec) => (
                      <label key={sec.key} className="flex flex-col gap-1">
                        <span className="font-label text-[11px] text-on-surface-variant">
                          {sec.label}
                        </span>
                        <textarea
                          rows={sec.key === 'dpp_risiko_mitigasi' || sec.key === 'dpp_batasan' || sec.key === 'lht_dasar' || sec.key === 'lht_kak_penjaminan' ? 3 : 2}
                          value={sec.content}
                          onChange={(e) => handleUpdateSection(sec.key, e.target.value)}
                          className="px-3 py-2 rounded border border-outline bg-surface font-body text-xs leading-relaxed"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Catatan Kaki / Penutup Dokumen
                </span>
                <textarea
                  rows={3}
                  value={formClosingNote}
                  onChange={(e) => setFormClosingNote(e.target.value)}
                  className="px-3 py-2 rounded border border-outline bg-surface font-body text-body-sm"
                />
              </label>

              <label className="inline-flex items-center gap-2 pt-1 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={formEnabled}
                  onChange={(e) => setFormEnabled(e.target.checked)}
                  className="w-4 h-4 accent-primary"
                />
                <span className="font-body text-body-sm text-on-surface">
                  Aktifkan dokumen ini di halaman Generator Dokumen
                </span>
              </label>
            </div>

            <div className="px-5 py-3.5 border-t border-outline bg-background flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingTpl(null)}
                className="px-4 py-2 rounded border border-outline bg-surface font-label text-label-sm hover:bg-hover-tint"
              >
                Batal
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-primary text-on-primary font-label text-label-sm hover:opacity-95"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Simpan Template</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
