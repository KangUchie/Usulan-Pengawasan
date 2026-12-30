import React, { useMemo, useState } from 'react';
import {
  CheckSquare,
  Download,
  ListChecks,
  Pencil,
  Plus,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { useApipStore } from '../../store/useApipStore';
import { RanwasPlan, RanwasWorkStep } from '../../types';
import { buildStandardPkpSteps, exportRanwasDocx } from './planningTemplates';

interface WorkProgramTabProps {
  plan: RanwasPlan;
}

const EMPTY_STEP = (order: number): Omit<RanwasWorkStep, 'id'> => ({
  urutan: order,
  tujuanAudit: '',
  langkahKerja: '',
  teknikPengujian: 'Inspeksi Dokumen & Vouching',
  kriteriaPembanding: '',
  pelaksana: 'Ketua Tim & Anggota Tim',
  estimasiJam: 8,
  selesai: false,
  referensiKertasKerja: `KKP-${String(order).padStart(2, '0')}`,
});

export const WorkProgramTab: React.FC<WorkProgramTabProps> = ({ plan }) => {
  const {
    activeUser,
    settings,
    masterPenanggungJawab,
    updateRanwasItem,
    showToast,
  } = useApipStore();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [stepForm, setStepForm] = useState<Omit<RanwasWorkStep, 'id'>>(() =>
    EMPTY_STEP(plan.programKerja.length + 1)
  );
  const [exporting, setExporting] = useState(false);

  const isLockedAfterSpt = plan.status === 'TERBIT_SPT';

  const stats = useMemo(() => {
    const total = plan.programKerja.length;
    const completed = plan.programKerja.filter((s) => s.selesai).length;
    const totalHours = plan.programKerja.reduce((sum, s) => sum + (s.estimasiJam || 0), 0);
    const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { total, completed, totalHours, pct };
  }, [plan.programKerja]);

  const saveSteps = (nextSteps: RanwasWorkStep[], aksi: string, detail: string) => {
    const normalized = nextSteps.map((s, idx) => ({ ...s, urutan: idx + 1 }));
    updateRanwasItem(plan.id, {
      programKerja: normalized,
      auditTrail: [
        ...plan.auditTrail,
        {
          id: `aud-rw-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          timestamp: new Date().toISOString(),
          actor: activeUser.name,
          role: activeUser.roleLabel,
          aksi,
          detail,
        },
      ],
    });
  };

  const handleOpenNew = () => {
    setEditingId(null);
    setStepForm(EMPTY_STEP(plan.programKerja.length + 1));
    setFormOpen(true);
  };

  const handleOpenEdit = (step: RanwasWorkStep) => {
    setEditingId(step.id);
    setStepForm({
      urutan: step.urutan,
      tujuanAudit: step.tujuanAudit,
      langkahKerja: step.langkahKerja,
      teknikPengujian: step.teknikPengujian,
      kriteriaPembanding: step.kriteriaPembanding,
      pelaksana: step.pelaksana,
      estimasiJam: step.estimasiJam,
      selesai: step.selesai,
      referensiKertasKerja: step.referensiKertasKerja || '',
    });
    setFormOpen(true);
  };

  const handleSaveStep = (e: React.FormEvent) => {
    e.preventDefault();
    if (!stepForm.tujuanAudit.trim() || !stepForm.langkahKerja.trim()) {
      showToast('Tujuan Audit dan Langkah Kerja wajib diisi.', 'danger');
      return;
    }

    if (editingId) {
      const nextSteps = plan.programKerja.map((s) =>
        s.id === editingId ? { ...stepForm, id: editingId } : s
      );
      saveSteps(
        nextSteps,
        'Ubah Langkah Kerja PKP',
        `Memperbarui langkah #${stepForm.urutan}: ${stepForm.tujuanAudit}`
      );
      showToast('Langkah kerja PKP diperbarui.', 'success');
    } else {
      const created: RanwasWorkStep = {
        ...stepForm,
        id: `pkp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      };
      saveSteps(
        [...plan.programKerja, created],
        'Tambah Langkah Kerja PKP',
        `Menambahkan langkah kerja "${created.tujuanAudit}".`
      );
      showToast('Langkah kerja PKP ditambahkan.', 'success');
    }
    setFormOpen(false);
    setEditingId(null);
  };

  const handleDeleteStep = (step: RanwasWorkStep) => {
    const nextSteps = plan.programKerja.filter((s) => s.id !== step.id);
    saveSteps(
      nextSteps,
      'Hapus Langkah Kerja PKP',
      `Menghapus langkah kerja "${step.tujuanAudit}".`
    );
    showToast('Langkah kerja PKP dihapus.', 'info');
  };

  const handleToggleDone = (step: RanwasWorkStep) => {
    const nextSteps = plan.programKerja.map((s) =>
      s.id === step.id ? { ...s, selesai: !s.selesai } : s
    );
    saveSteps(
      nextSteps,
      'Update Progres PKP',
      `Langkah #${step.urutan} (${step.referensiKertasKerja || '-'}) ditandai ${!step.selesai ? 'Selesai' : 'Belum Selesai'}.`
    );
  };

  const handleAddStandardPreset = () => {
    const generated = buildStandardPkpSteps(
      plan.jenisPenugasan,
      plan.opdNama,
      plan.programKerja.length + 1
    );
    saveSteps(
      [...plan.programKerja, ...generated],
      'Terapkan Preset PKP Standar APIP',
      `Menambahkan ${generated.length} langkah kerja standar (${plan.jenisPenugasan}).`
    );
    showToast(`${generated.length} langkah kerja standar PKP ditambahkan.`, 'success');
  };

  const handleExportDocx = async () => {
    setExporting(true);
    try {
      const fileName = await exportRanwasDocx(plan, 'PKP', settings, masterPenanggungJawab);
      showToast(`Dokumen PKP (${fileName}) berhasil diunduh.`, 'success');
    } catch {
      showToast('Gagal mengekspor dokumen PKP.', 'danger');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & KPI Strip */}
      <div className="bg-surface border border-outline rounded-xl p-5 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h3 className="font-headline text-title-lg text-on-surface">
              Program Kerja Pengawasan (PKP)
            </h3>
            <p className="font-body text-body-sm text-on-surface-variant">
              Matriks prosedur pengujian terstruktur, teknik audit, kriteria pembanding, dan referensi kertas kerja (KKP).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportDocx}
              disabled={exporting}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-outline bg-background hover:bg-hover-tint font-label text-label-sm text-on-surface whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <Download className="w-4 h-4" aria-hidden={true} />
              Ekspor PKP (.docx)
            </button>
            {!isLockedAfterSpt && (
              <>
                <button
                  type="button"
                  onClick={handleAddStandardPreset}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-outline bg-surface hover:bg-hover-tint font-label text-label-sm text-on-surface whitespace-nowrap shrink-0"
                >
                  <Sparkles className="w-4 h-4 text-primary" aria-hidden={true} />
                  Paket Langkah Standar
                </button>
                <button
                  type="button"
                  onClick={handleOpenNew}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-on-primary font-label text-label-sm hover:opacity-95 whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4" aria-hidden={true} />
                  Tambah Langkah Kerja
                </button>
              </>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-3 border-t border-outline">
          <div>
            <p className="font-body text-body-xs text-on-surface-variant">Total Prosedur</p>
            <p className="font-headline text-title-md text-on-surface tabular-nums">
              {stats.total} Langkah
            </p>
          </div>
          <div>
            <p className="font-body text-body-xs text-on-surface-variant">Selesai Direviu</p>
            <p className="font-headline text-title-md text-success tabular-nums">
              {stats.completed} Langkah
            </p>
          </div>
          <div>
            <p className="font-body text-body-xs text-on-surface-variant">Total Estimasi Jam</p>
            <p className="font-headline text-title-md text-on-surface tabular-nums">
              {stats.totalHours} Jam
            </p>
          </div>
          <div>
            <p className="font-body text-body-xs text-on-surface-variant">Progres PKP</p>
            <p className="font-headline text-title-md text-primary tabular-nums">{stats.pct}%</p>
          </div>
        </div>
      </div>

      {/* Add / Edit Inline Panel */}
      {formOpen && !isLockedAfterSpt && (
        <form
          onSubmit={handleSaveStep}
          className="bg-surface border border-primary/40 rounded-xl p-5 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between">
            <h4 className="font-headline text-title-md text-on-surface">
              {editingId ? 'Edit Langkah Kerja PKP' : 'Tambah Langkah Kerja PKP'}
            </h4>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="p-1.5 rounded-lg hover:bg-hover-tint text-on-surface-variant"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block font-label text-label-sm text-on-surface mb-1">
                Tujuan Audit <span className="text-danger">*</span>
              </label>
              <input
                type="text"
                value={stepForm.tujuanAudit}
                onChange={(e) =>
                  setStepForm((prev) => ({ ...prev, tujuanAudit: e.target.value }))
                }
                placeholder="Contoh: Menguji keabsahan dokumen kontrak & BAST..."
                className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface"
              />
            </div>

            <div>
              <label className="block font-label text-label-sm text-on-surface mb-1">
                Teknik Pengujian
              </label>
              <input
                type="text"
                value={stepForm.teknikPengujian}
                onChange={(e) =>
                  setStepForm((prev) => ({ ...prev, teknikPengujian: e.target.value }))
                }
                placeholder="Inspeksi Dokumen / Cek Fisik / Wawancara / Rekalkulasi"
                className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block font-label text-label-sm text-on-surface mb-1">
                Uraian Langkah Kerja Pengujian <span className="text-danger">*</span>
              </label>
              <textarea
                rows={3}
                value={stepForm.langkahKerja}
                onChange={(e) =>
                  setStepForm((prev) => ({ ...prev, langkahKerja: e.target.value }))
                }
                placeholder="Jelaskan prosedur rinci langkah demi langkah yang harus dilakukan tim..."
                className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface"
              />
            </div>

            <div>
              <label className="block font-label text-label-sm text-on-surface mb-1">
                Kriteria Pembanding
              </label>
              <input
                type="text"
                value={stepForm.kriteriaPembanding}
                onChange={(e) =>
                  setStepForm((prev) => ({ ...prev, kriteriaPembanding: e.target.value }))
                }
                placeholder="Contoh: Perpres 16/2018 Pasal 26"
                className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block font-label text-label-sm text-on-surface mb-1">
                  Pelaksana
                </label>
                <input
                  type="text"
                  value={stepForm.pelaksana}
                  onChange={(e) =>
                    setStepForm((prev) => ({ ...prev, pelaksana: e.target.value }))
                  }
                  className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface"
                />
              </div>
              <div>
                <label className="block font-label text-label-sm text-on-surface mb-1">
                  Jam
                </label>
                <input
                  type="number"
                  min={1}
                  value={stepForm.estimasiJam}
                  onChange={(e) =>
                    setStepForm((prev) => ({
                      ...prev,
                      estimasiJam: Math.max(1, Number(e.target.value) || 1),
                    }))
                  }
                  className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface tabular-nums"
                />
              </div>
              <div>
                <label className="block font-label text-label-sm text-on-surface mb-1">
                  Ref KKP
                </label>
                <input
                  type="text"
                  value={stepForm.referensiKertasKerja || ''}
                  onChange={(e) =>
                    setStepForm((prev) => ({ ...prev, referensiKertasKerja: e.target.value }))
                  }
                  placeholder="KKP-01"
                  className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-4 py-2 rounded-lg border border-outline bg-background font-label text-label-sm text-on-surface"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-primary text-on-primary font-label text-label-sm hover:opacity-95"
            >
              {editingId ? 'Simpan Perubahan' : 'Tambahkan ke PKP'}
            </button>
          </div>
        </form>
      )}

      {/* Steps List */}
      {plan.programKerja.length === 0 ? (
        <div className="bg-surface border border-dashed border-outline rounded-xl p-10 text-center space-y-3">
          <ListChecks className="w-10 h-10 text-on-surface-variant mx-auto" aria-hidden={true} />
          <div className="space-y-1">
            <p className="font-headline text-title-md text-on-surface">
              Belum Ada Langkah Kerja Program Kerja Pengawasan (PKP)
            </p>
            <p className="font-body text-body-sm text-on-surface-variant max-w-md mx-auto">
              Tambahkan langkah pengujian secara manual atau gunakan tombol Paket Langkah Standar untuk mengisi template prosedur audit APIP.
            </p>
          </div>
        </div>
      ) : (
        <div className="bg-surface border border-outline rounded-xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-navy-header text-on-navy-header">
                  <th className="px-3.5 py-3 font-label text-label-xs uppercase tracking-wide w-12">
                    Status
                  </th>
                  <th className="px-3.5 py-3 font-label text-label-xs uppercase tracking-wide w-14">
                    No
                  </th>
                  <th className="px-3.5 py-3 font-label text-label-xs uppercase tracking-wide">
                    Tujuan &amp; Langkah Kerja Pengujian
                  </th>
                  <th className="px-3.5 py-3 font-label text-label-xs uppercase tracking-wide">
                    Teknik &amp; Kriteria
                  </th>
                  <th className="px-3.5 py-3 font-label text-label-xs uppercase tracking-wide">
                    Pelaksana / Jam / KKP
                  </th>
                  {!isLockedAfterSpt && (
                    <th className="px-3.5 py-3 font-label text-label-xs uppercase tracking-wide text-right">
                      Aksi
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {plan.programKerja.map((step, idx) => (
                  <tr key={step.id} className="hover:bg-hover-tint align-top">
                    <td className="px-3.5 py-3">
                      <button
                        type="button"
                        disabled={isLockedAfterSpt}
                        onClick={() => handleToggleDone(step)}
                        title={step.selesai ? 'Tandai belum selesai' : 'Tandai selesai'}
                        className="text-primary hover:opacity-80 disabled:opacity-50"
                      >
                        {step.selesai ? (
                          <CheckSquare className="w-5 h-5 text-success" />
                        ) : (
                          <Square className="w-5 h-5 text-on-surface-variant" />
                        )}
                      </button>
                    </td>
                    <td className="px-3.5 py-3 font-label text-label-sm text-on-surface tabular-nums">
                      #{step.urutan || idx + 1}
                    </td>
                    <td className="px-3.5 py-3 space-y-1 max-w-md">
                      <p className="font-label text-label-sm text-on-surface">
                        {step.tujuanAudit}
                      </p>
                      <p className="font-body text-body-xs text-on-surface-variant">
                        {step.langkahKerja}
                      </p>
                    </td>
                    <td className="px-3.5 py-3 space-y-1 max-w-xs">
                      <p className="font-label text-label-xs text-primary">
                        {step.teknikPengujian}
                      </p>
                      <p className="font-body text-body-xs text-on-surface-variant">
                        {step.kriteriaPembanding || '-'}
                      </p>
                    </td>
                    <td className="px-3.5 py-3 space-y-1 whitespace-nowrap">
                      <p className="font-body text-body-sm text-on-surface">{step.pelaksana}</p>
                      <p className="font-body text-body-xs text-on-surface-variant tabular-nums">
                        {step.estimasiJam} jam · Ref: {step.referensiKertasKerja || '-'}
                      </p>
                    </td>
                    {!isLockedAfterSpt && (
                      <td className="px-3.5 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(step)}
                            aria-label={`Edit langkah ${step.urutan}`}
                            className="p-1.5 rounded-md text-on-surface-variant hover:bg-background hover:text-primary"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteStep(step)}
                            aria-label={`Hapus langkah ${step.urutan}`}
                            className="p-1.5 rounded-md text-danger hover:bg-danger-container/50"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
