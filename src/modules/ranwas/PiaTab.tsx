import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FilePlus2,
  FileText,
  Loader2,
  Paperclip,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useApipStore } from '../../store/useApipStore';
import { RanwasPiaAttachment, RanwasPiaData, RanwasPlan } from '../../types';
import { formatRupiah } from '../../utils/dateUtils';
import { exportRanwasDocx } from './planningTemplates';
import { AiPiaFormSuggestion, requestAiDocDraft } from '../../utils/aiDraftClient';

interface PiaTabProps {
  plan: RanwasPlan;
  onNextTab: () => void;
}

export const PiaTab: React.FC<PiaTabProps> = ({ plan, onNextTab }) => {
  const {
    activeUser,
    settings,
    docTemplates,
    masterPenanggungJawab,
    updateRanwasItem,
    showToast,
  } = useApipStore();

  const [form, setForm] = useState<RanwasPiaData>(plan.pia);
  const [attName, setAttName] = useState('');
  const [attNote, setAttNote] = useState('');
  const [reviewComment, setReviewComment] = useState(plan.pia.catatanReviuPia || '');
  const [exporting, setExporting] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setForm(plan.pia);
    setReviewComment(plan.pia.catatanReviuPia || '');
  }, [plan.id, plan.pia]);

  const canReviewPia =
    activeUser.role === 'Admin' ||
    activeUser.role === 'Inspektur' ||
    activeUser.role === 'Irban' ||
    activeUser.role === 'Pengendali Teknis';

  const isLockedAfterSpt = plan.status === 'TERBIT_SPT';

  const appendAudit = (aksi: string, detail: string) => [
    ...plan.auditTrail,
    {
      id: `aud-rw-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      timestamp: new Date().toISOString(),
      actor: activeUser.name,
      role: activeUser.roleLabel,
      aksi,
      detail,
    },
  ];

  const handleSaveDraft = () => {
    const nextStatusPia = form.dikecualikan ? 'Dikecualikan' : form.statusPia;
    const nextPlanStatus =
      form.dikecualikan && plan.status === 'DRAFT' ? 'PIA_DISETUJUI' : plan.status;

    updateRanwasItem(plan.id, {
      pia: {
        ...form,
        statusPia: nextStatusPia,
      },
      status: nextPlanStatus,
      auditTrail: appendAudit(
        'Simpan Draft PIA',
        form.dikecualikan
          ? `Menyimpan PIA dengan pengecualian: ${form.alasanPengecualian || '-'}`
          : `Menyimpan substansi PIA (Skor Risiko ${form.skorRisiko}/100 - ${form.profilRisiko}).`
      ),
    });
    showToast('Dokumen PIA berhasil disimpan.', 'success');
  };

  const handleSubmitPia = () => {
    if (form.dikecualikan) {
      if (!form.alasanPengecualian.trim()) {
        showToast('Isi alasan pengecualian PIA terlebih dahulu.', 'danger');
        return;
      }
      updateRanwasItem(plan.id, {
        pia: { ...form, statusPia: 'Dikecualikan' },
        status: 'PIA_DISETUJUI',
        auditTrail: appendAudit(
          'Pengecualian PIA Dicatat',
          `PIA dikecualikan dengan alasan: ${form.alasanPengecualian}`
        ),
      });
      showToast('Pengecualian PIA tercatat. Anda dapat langsung menyusun DPP.', 'success');
      onNextTab();
      return;
    }

    if (!form.sasaranStrategis.trim() || !form.ruangLingkup.trim() || !form.kriteriaEvaluasi.trim()) {
      showToast('Lengkapi Sasaran Strategis, Ruang Lingkup, dan Kriteria Evaluasi PIA.', 'danger');
      return;
    }

    updateRanwasItem(plan.id, {
      pia: { ...form, statusPia: 'Diajukan' },
      status: 'PIA_DIAJUKAN',
      auditTrail: appendAudit(
        'Pengajuan PIA',
        `Mengajukan PIA (Profil Risiko ${form.profilRisiko}, Skor ${form.skorRisiko}) untuk reviu pimpinan.`
      ),
    });
    showToast('PIA berhasil diajukan untuk reviu Irban / Pengendali Teknis.', 'success');
  };

  const handleReviewDecision = (decision: 'Setujui' | 'Revisi') => {
    if (decision === 'Revisi' && !reviewComment.trim()) {
      showToast('Berikan catatan revisi agar penyusun dapat memperbaiki PIA.', 'danger');
      return;
    }

    const nowIso = new Date().toISOString();
    updateRanwasItem(plan.id, {
      pia: {
        ...form,
        statusPia: decision === 'Setujui' ? 'Disetujui' : 'Revisi',
        catatanReviuPia: reviewComment.trim(),
      },
      status: decision === 'Setujui' ? 'PIA_DISETUJUI' : 'REVISI',
      reviewNotes: [
        ...plan.reviewNotes,
        {
          id: `rev-${Date.now()}`,
          timestamp: nowIso,
          reviewer: activeUser.name,
          role: activeUser.roleLabel,
          tahap: 'PIA',
          keputusan: decision,
          komentar:
            reviewComment.trim() ||
            (decision === 'Setujui' ? 'PIA disetujui untuk lanjut ke penyusunan DPP.' : ''),
        },
      ],
      auditTrail: appendAudit(
        decision === 'Setujui' ? 'Persetujuan PIA' : 'Pengembalian Revisi PIA',
        reviewComment.trim() || `Keputusan reviu PIA: ${decision}.`
      ),
    });

    showToast(
      decision === 'Setujui'
        ? 'PIA disetujui. Tahap DPP kini terbuka penuh.'
        : 'PIA dikembalikan untuk revisi.',
      decision === 'Setujui' ? 'success' : 'info'
    );
    if (decision === 'Setujui') onNextTab();
  };

  const handleAddAttachmentManual = () => {
    if (!attName.trim()) {
      showToast('Masukkan nama berkas lampiran.', 'danger');
      return;
    }
    const newAtt: RanwasPiaAttachment = {
      id: `att-${Date.now()}`,
      namaFile: attName.trim(),
      keterangan: attNote.trim() || 'Dokumen pendukung analisis risiko PIA',
      ukuran: '-',
      tanggal: new Date().toISOString().slice(0, 10),
    };
    setForm((prev) => ({ ...prev, lampiran: [...prev.lampiran, newAtt] }));
    setAttName('');
    setAttNote('');
  };

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const sizeKb = file.size >= 1024 * 1024
      ? `${(file.size / (1024 * 1024)).toFixed(1)} MB`
      : `${Math.max(1, Math.round(file.size / 1024))} KB`;
    const newAtt: RanwasPiaAttachment = {
      id: `att-${Date.now()}`,
      namaFile: file.name,
      keterangan: attNote.trim() || 'Lampiran dokumen kajian awal PIA',
      ukuran: sizeKb,
      tanggal: new Date().toISOString().slice(0, 10),
    };
    setForm((prev) => ({ ...prev, lampiran: [...prev.lampiran, newAtt] }));
    setAttNote('');
    e.target.value = '';
    showToast(`Metadata lampiran "${file.name}" ditambahkan.`, 'info');
  };

  const handleRemoveAttachment = (attId: string) => {
    setForm((prev) => ({
      ...prev,
      lampiran: prev.lampiran.filter((item) => item.id !== attId),
    }));
  };

  const handleExportDocx = async () => {
    setExporting(true);
    try {
      const piaTemplate = docTemplates.find((t) => t.index === 9);
      const fileName = await exportRanwasDocx(
        { ...plan, pia: form },
        'PIA',
        settings,
        masterPenanggungJawab,
        piaTemplate
      );
      showToast(`Dokumen PIA (${fileName}) berhasil diunduh.`, 'success');
    } catch {
      showToast('Gagal mengekspor dokumen PIA.', 'danger');
    } finally {
      setExporting(false);
    }
  };

  const handleGenerateAi = async () => {
    setAiLoading(true);
    try {
      const result = await requestAiDocDraft({
        docType: 'PIA',
        judul: plan.judul,
        opdNama: plan.opdNama,
        jenisPenugasan: plan.jenisPenugasan,
        tahun: plan.tahun,
        instruksiTambahan: `Profil risiko saat ini: ${form.profilRisiko} (Skor ${form.skorRisiko}/100).`,
      });
      const sug = result.formSuggestion as AiPiaFormSuggestion | undefined;
      const nextForm: RanwasPiaData = {
        ...form,
        sasaranStrategis: sug?.sasaranStrategis?.trim() || form.sasaranStrategis,
        areaFokus: sug?.areaFokus?.trim() || form.areaFokus,
        ruangLingkup: sug?.ruangLingkup?.trim() || form.ruangLingkup,
        kriteriaEvaluasi: sug?.kriteriaEvaluasi?.trim() || form.kriteriaEvaluasi,
        metodologi: sug?.metodologi?.trim() || form.metodologi,
        kebutuhanSumberDaya: sug?.kebutuhanSumberDaya?.trim() || form.kebutuhanSumberDaya,
        aiDraftSections: result.sections,
      };
      setForm(nextForm);
      updateRanwasItem(plan.id, {
        pia: nextForm,
        auditTrail: appendAudit(
          'Generate Materi PIA dengan AI',
          `Menyusun ulang isi formulir dan ${result.sections.length} bagian Nota Dinas & LHT PIA berbantuan AI.`
        ),
      });
      showToast('Materi PIA berhasil diisi dan disinkronkan dengan format resmi.', 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Gagal menghasilkan materi PIA dengan AI.',
        'danger'
      );
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Status & Action Header */}
      <div className="bg-surface border border-outline rounded-xl p-5 shadow-sm flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-headline text-title-lg text-on-surface">
              Pengkajian &amp; Identifikasi Awal (PIA)
            </h3>
            <span className="font-body text-body-xs text-on-surface-variant">
              · Status:{' '}
              <strong
                className={
                  form.statusPia === 'Disetujui' || form.dikecualikan
                    ? 'text-success'
                    : form.statusPia === 'Diajukan'
                    ? 'text-warning'
                    : form.statusPia === 'Revisi'
                    ? 'text-danger'
                    : 'text-on-surface'
                }
              >
                {form.dikecualikan ? 'Dikecualikan' : form.statusPia}
              </strong>
            </span>
          </div>
          <p className="font-body text-body-sm text-on-surface-variant">
            Identifikasi profil risiko awal, ruang lingkup, kriteria, dan kebutuhan sumber daya sebelum penyusunan DPP.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isLockedAfterSpt && (
            <button
              type="button"
              onClick={handleGenerateAi}
              disabled={aiLoading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-primary/40 bg-primary-container/30 hover:bg-primary-container/50 font-label text-label-sm text-primary whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {aiLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden={true} />
              ) : (
                <Sparkles className="w-4 h-4" aria-hidden={true} />
              )}
              {aiLoading ? 'Menyusun AI...' : 'Bantu Isi AI'}
            </button>
          )}
          <button
            type="button"
            onClick={handleExportDocx}
            disabled={exporting}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-outline bg-background hover:bg-hover-tint font-label text-label-sm text-on-surface whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <Download className="w-4 h-4" aria-hidden={true} />
            Ekspor PIA (.docx)
          </button>
          {!isLockedAfterSpt && (
            <>
              <button
                type="button"
                onClick={handleSaveDraft}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-outline bg-surface hover:bg-hover-tint font-label text-label-sm text-on-surface whitespace-nowrap shrink-0"
              >
                <FileText className="w-4 h-4" aria-hidden={true} />
                Simpan Draft PIA
              </button>
              <button
                type="button"
                onClick={handleSubmitPia}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-on-primary font-label text-label-sm hover:opacity-95 whitespace-nowrap shrink-0"
              >
                <Send className="w-4 h-4" aria-hidden={true} />
                {form.dikecualikan ? 'Catat Pengecualian & Lanjut DPP' : 'Ajukan PIA'}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Exemption Toggle */}
      <div className="bg-surface border border-outline rounded-xl p-5 shadow-sm space-y-3">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="w-5 h-5 text-warning mt-0.5 shrink-0" aria-hidden={true} />
            <div>
              <p className="font-label text-label-md text-on-surface">
                Pengecualian Pengkajian Awal (PIA)
              </p>
              <p className="font-body text-body-xs text-on-surface-variant">
                Aktifkan hanya untuk penugasan mendesak, mandat khusus pimpinan, atau tindak lanjut audit berulang yang telah memiliki kajian risiko sebelumnya.
              </p>
            </div>
          </div>
          <label className="inline-flex items-center gap-2 cursor-pointer shrink-0">
            <input
              type="checkbox"
              disabled={isLockedAfterSpt}
              checked={form.dikecualikan}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  dikecualikan: e.target.checked,
                  statusPia: e.target.checked ? 'Dikecualikan' : 'Belum Diajukan',
                }))
              }
              className="w-4 h-4 rounded border-outline text-primary"
            />
            <span className="font-label text-label-sm text-on-surface">Kecualikan PIA</span>
          </label>
        </div>

        {form.dikecualikan && (
          <div>
            <label className="block font-label text-label-sm text-on-surface mb-1">
              Alasan Pengecualian PIA <span className="text-danger">*</span>
            </label>
            <textarea
              rows={2}
              disabled={isLockedAfterSpt}
              value={form.alasanPengecualian}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, alasanPengecualian: e.target.value }))
              }
              placeholder="Contoh: Penugasan khusus atas instruksi Bupati / tindak lanjut mendesak LHP BPK..."
              className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>
        )}
      </div>

      {/* Main PIA Form */}
      <div className="bg-surface border border-outline rounded-xl p-5 shadow-sm space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block font-label text-label-sm text-on-surface mb-1">
              Profil Risiko Awal
            </label>
            <select
              disabled={isLockedAfterSpt}
              value={form.profilRisiko}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  profilRisiko: e.target.value as RanwasPiaData['profilRisiko'],
                }))
              }
              className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface"
            >
              <option value="Tinggi">Tinggi (High Risk)</option>
              <option value="Sedang">Sedang (Medium Risk)</option>
              <option value="Rendah">Rendah (Low Risk)</option>
            </select>
          </div>

          <div>
            <label className="block font-label text-label-sm text-on-surface mb-1">
              Skor Risiko (0 - 100)
            </label>
            <div className="flex items-center gap-3">
              <input
                type="number"
                min={0}
                max={100}
                disabled={isLockedAfterSpt}
                value={form.skorRisiko}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    skorRisiko: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                  }))
                }
                className="w-28 rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface tabular-nums"
              />
              <div className="flex-1 h-2.5 rounded-full bg-surface-variant overflow-hidden">
                <div
                  className={`h-full ${
                    form.skorRisiko >= 75
                      ? 'bg-danger'
                      : form.skorRisiko >= 45
                      ? 'bg-warning'
                      : 'bg-success'
                  }`}
                  style={{ width: `${form.skorRisiko}%` }}
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block font-label text-label-sm text-on-surface mb-1">
              Estimasi Hari &amp; Anggaran
            </label>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min={1}
                disabled={isLockedAfterSpt}
                value={form.estimasiHari}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    estimasiHari: Math.max(1, Number(e.target.value) || 1),
                  }))
                }
                placeholder="Hari"
                className="rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface tabular-nums"
              />
              <input
                type="number"
                min={0}
                disabled={isLockedAfterSpt}
                value={form.estimasiAnggaran}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    estimasiAnggaran: Math.max(0, Number(e.target.value) || 0),
                  }))
                }
                placeholder="Rp"
                className="rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface tabular-nums"
              />
            </div>
            <p className="mt-1 font-body text-body-xs text-on-surface-variant tabular-nums">
              {form.estimasiHari} hari kerja · {formatRupiah(form.estimasiAnggaran)}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block font-label text-label-sm text-on-surface mb-1">
              Sasaran Strategis Pengawasan <span className="text-danger">*</span>
            </label>
            <textarea
              rows={3}
              disabled={isLockedAfterSpt}
              value={form.sasaranStrategis}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, sasaranStrategis: e.target.value }))
              }
              placeholder="Uraikan sasaran strategis yang hendak dicapai dari pengawasan ini..."
              className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface"
            />
          </div>

          <div>
            <label className="block font-label text-label-sm text-on-surface mb-1">
              Area Fokus &amp; Titik Risiko Utama
            </label>
            <textarea
              rows={3}
              disabled={isLockedAfterSpt}
              value={form.areaFokus}
              onChange={(e) => setForm((prev) => ({ ...prev, areaFokus: e.target.value }))}
              placeholder="Contoh: Pengadaan barang/jasa, pengendalian persediaan, atau penyaluran dana..."
              className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface"
            />
          </div>

          <div>
            <label className="block font-label text-label-sm text-on-surface mb-1">
              Ruang Lingkup Pengawasan <span className="text-danger">*</span>
            </label>
            <textarea
              rows={3}
              disabled={isLockedAfterSpt}
              value={form.ruangLingkup}
              onChange={(e) => setForm((prev) => ({ ...prev, ruangLingkup: e.target.value }))}
              placeholder="Batasan periode, unit kerja, akun/kegiatan yang diperiksa..."
              className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface"
            />
          </div>

          <div>
            <label className="block font-label text-label-sm text-on-surface mb-1">
              Kriteria &amp; Regulasi Evaluasi <span className="text-danger">*</span>
            </label>
            <textarea
              rows={3}
              disabled={isLockedAfterSpt}
              value={form.kriteriaEvaluasi}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, kriteriaEvaluasi: e.target.value }))
              }
              placeholder="Contoh: PP No. 12/2019, Permendagri No. 77/2020, Perpres No. 16/2018..."
              className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface"
            />
          </div>

          <div>
            <label className="block font-label text-label-sm text-on-surface mb-1">
              Metodologi Pengujian
            </label>
            <textarea
              rows={2}
              disabled={isLockedAfterSpt}
              value={form.metodologi}
              onChange={(e) => setForm((prev) => ({ ...prev, metodologi: e.target.value }))}
              placeholder="Contoh: Analisis data SIPD, wawancara, uji petik fisik, dan konfirmasi..."
              className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface"
            />
          </div>

          <div>
            <label className="block font-label text-label-sm text-on-surface mb-1">
              Kebutuhan Sumber Daya Tim
            </label>
            <textarea
              rows={2}
              disabled={isLockedAfterSpt}
              value={form.kebutuhanSumberDaya}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, kebutuhanSumberDaya: e.target.value }))
              }
              placeholder="Contoh: 1 PT, 1 KT, 2 AT dengan sertifikasi PBJ/Auditor..."
              className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface"
            />
          </div>
        </div>
      </div>

      {/* Attachments Metadata */}
      <div className="bg-surface border border-outline rounded-xl p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Paperclip className="w-4 h-4 text-primary" aria-hidden={true} />
            <h4 className="font-headline text-title-md text-on-surface">
              Lampiran Pendukung PIA ({form.lampiran.length})
            </h4>
          </div>
          {!isLockedAfterSpt && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                onChange={handleFilePick}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-outline bg-background hover:bg-hover-tint font-label text-label-sm text-on-surface whitespace-nowrap shrink-0"
              >
                <FilePlus2 className="w-4 h-4" aria-hidden={true} />
                Pilih Berkas dari Perangkat
              </button>
            </>
          )}
        </div>

        {!isLockedAfterSpt && (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
            <input
              type="text"
              value={attName}
              onChange={(e) => setAttName(e.target.value)}
              placeholder="Nama file lampiran (mis. Peta_Risiko.pdf)"
              className="md:col-span-5 rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface"
            />
            <input
              type="text"
              value={attNote}
              onChange={(e) => setAttNote(e.target.value)}
              placeholder="Keterangan singkat lampiran"
              className="md:col-span-5 rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface"
            />
            <button
              type="button"
              onClick={handleAddAttachmentManual}
              className="md:col-span-2 rounded-lg bg-primary-container text-on-primary-container font-label text-label-sm px-3 py-2 hover:opacity-90 whitespace-nowrap"
            >
              Tambah Lampiran
            </button>
          </div>
        )}

        {form.lampiran.length === 0 ? (
          <p className="font-body text-body-sm text-on-surface-variant py-2">
            Belum ada lampiran metadata PIA yang dicatat.
          </p>
        ) : (
          <div className="divide-y divide-outline border border-outline rounded-lg overflow-hidden">
            {form.lampiran.map((att) => (
              <div
                key={att.id}
                className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-background"
              >
                <div className="min-w-0">
                  <p className="font-label text-label-sm text-on-surface truncate">
                    {att.namaFile}
                  </p>
                  <p className="font-body text-body-xs text-on-surface-variant truncate">
                    {att.keterangan} {att.ukuran ? `· ${att.ukuran}` : ''} · {att.tanggal}
                  </p>
                </div>
                {!isLockedAfterSpt && (
                  <button
                    type="button"
                    onClick={() => handleRemoveAttachment(att.id)}
                    aria-label={`Hapus lampiran ${att.namaFile}`}
                    className="p-1.5 rounded-md text-danger hover:bg-danger-container/50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* PIA Review Panel */}
      <div className="bg-surface border border-outline rounded-xl p-5 shadow-sm space-y-3">
        <div className="flex items-center gap-2">
          {form.statusPia === 'Disetujui' ? (
            <CheckCircle2 className="w-5 h-5 text-success" aria-hidden={true} />
          ) : (
            <AlertTriangle className="w-5 h-5 text-warning" aria-hidden={true} />
          )}
          <h4 className="font-headline text-title-md text-on-surface">
            Reviu &amp; Persetujuan PIA
          </h4>
        </div>

        <textarea
          rows={2}
          disabled={!canReviewPia || isLockedAfterSpt}
          value={reviewComment}
          onChange={(e) => setReviewComment(e.target.value)}
          placeholder={
            canReviewPia
              ? 'Tambahkan catatan reviu PIA (wajib diisi jika meminta revisi)...'
              : 'Menunggu reviu dari Irban / Pengendali Teknis / Inspektur.'
          }
          className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface disabled:opacity-70"
        />

        {canReviewPia && !isLockedAfterSpt && (
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => handleReviewDecision('Revisi')}
              className="px-4 py-2 rounded-lg border border-danger text-danger hover:bg-danger-container/40 font-label text-label-sm whitespace-nowrap shrink-0"
            >
              Kembalikan Revisi PIA
            </button>
            <button
              type="button"
              onClick={() => handleReviewDecision('Setujui')}
              className="px-4 py-2 rounded-lg bg-success text-on-success hover:opacity-95 font-label text-label-sm whitespace-nowrap shrink-0"
            >
              Setujui PIA &amp; Lanjut ke DPP
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
