import React, { useState } from 'react';
import { Plus, Trash2, Edit2, CheckCircle2, FileText, Calendar } from 'lucide-react';
import { useApipStore, getTahunAnggaranOptions } from '../../store/useApipStore';
import { DasarSpItem } from '../../types';

export const DasarSpPanel: React.FC = () => {
  const { settings, updateSettings, tahunAnggaran: globalTahun, showToast } = useApipStore();

  const yearOptions = getTahunAnggaranOptions(settings, globalTahun);
  const [selectedYear, setSelectedYear] = useState<number>(globalTahun);

  const dasarSpList = settings.dasarSpList || [];
  const filteredList = dasarSpList.filter((item) => item.tahunAnggaran === selectedYear);

  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [uraianInput, setUraianInput] = useState('');
  const [nomorUrutInput, setNomorUrutInput] = useState(1);

  const handleSaveNew = (e: React.FormEvent) => {
    e.preventDefault();
    if (!uraianInput.trim()) {
      showToast('Uraian Dasar SP tidak boleh kosong.', 'danger');
      return;
    }

    const newItem: DasarSpItem = {
      id: `dsp-${selectedYear}-${Date.now()}`,
      tahunAnggaran: selectedYear,
      nomorUrut: Number(nomorUrutInput) || (filteredList.length + 1),
      uraian: uraianInput.trim(),
      aktif: true,
    };

    const nextList = [...dasarSpList, newItem];
    updateSettings({ dasarSpList: nextList });
    showToast('Dasar Surat Perintah berhasil ditambahkan.', 'success');
    setUraianInput('');
    setIsAdding(false);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId || !uraianInput.trim()) return;

    const nextList = dasarSpList.map((item) =>
      item.id === editingId ? { ...item, uraian: uraianInput.trim() } : item
    );
    updateSettings({ dasarSpList: nextList });
    showToast('Dasar Surat Perintah berhasil diperbarui.', 'success');
    setEditingId(null);
    setUraianInput('');
  };

  const handleDelete = (id: string) => {
    const nextList = dasarSpList.filter((item) => item.id !== id);
    updateSettings({ dasarSpList: nextList });
    showToast('Dasar Surat Perintah berhasil dihapus.', 'success');
  };

  const handleToggleActive = (id: string) => {
    const nextList = dasarSpList.map((item) =>
      item.id === id ? { ...item, aktif: !item.aktif } : item
    );
    updateSettings({ dasarSpList: nextList });
    showToast('Status Dasar SP diperbarui.', 'success');
  };

  return (
    <div className="bg-surface rounded-lg border border-outline p-gutter-lg shadow-sm flex flex-col gap-gutter-lg">
      <header className="pb-gutter-md border-b border-outline flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-md bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5" aria-hidden={true} />
          </div>
          <div>
            <h2 className="font-headline text-headline-md text-on-surface">
              PENGATURAN DASAR SURAT PERINTAH (SP)
            </h2>
            <p className="font-body text-body-sm text-on-surface-variant">
              Kelola daftar dasar hukum / surat perintah yang dapat dipilih langsung saat menyusun usulan penugasan per Tahun Anggaran.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 rounded border border-outline bg-background px-3 h-10">
            <Calendar className="w-4 h-4 text-primary shrink-0" />
            <span className="font-label text-label-sm text-on-surface-variant whitespace-nowrap">
              Tahun:
            </span>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              aria-label="Filter Tahun Anggaran Dasar SP"
              className="border-0 bg-transparent p-0 pr-1 font-label text-label-lg text-on-surface focus:outline-none focus:ring-0 tabular-nums cursor-pointer"
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  TA {y}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            onClick={() => {
              setIsAdding(true);
              setEditingId(null);
              setUraianInput('');
              setNomorUrutInput(filteredList.length + 1);
            }}
            className="inline-flex items-center gap-2 px-4 h-10 rounded bg-primary text-on-primary hover:opacity-95 font-label text-label-lg shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Dasar SP</span>
          </button>
        </div>
      </header>

      {/* Form Tambah / Edit Modal Inline */}
      {(isAdding || editingId) && (
        <form
          onSubmit={editingId ? handleSaveEdit : handleSaveNew}
          className="rounded-lg border border-primary/40 bg-primary-container/15 p-gutter-md flex flex-col gap-3"
        >
          <h3 className="font-title text-title-md text-on-surface">
            {editingId ? 'Edit Dasar Surat Perintah' : `Tambah Dasar Surat Perintah (TA ${selectedYear})`}
          </h3>
          <div className="flex flex-col gap-1.5">
            <label className="font-label text-label-sm text-on-surface">
              Uraian Dasar Hukum / Surat Perintah <span className="text-on-danger-container">*</span>
            </label>
            <textarea
              rows={3}
              value={uraianInput}
              onChange={(e) => setUraianInput(e.target.value)}
              placeholder="Contoh: Program Kerja Pengawasan Tahunan (PKPT) Inspektorat Daerah Kabupaten Sumedang Tahun 2027..."
              required
              className="w-full p-3 rounded border border-outline bg-surface font-body text-body-md focus:border-primary"
            />
          </div>
          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setIsAdding(false);
                setEditingId(null);
                setUraianInput('');
              }}
              className="px-4 py-2 rounded border border-outline bg-surface text-on-surface font-label text-label-sm hover:bg-hover-tint"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded bg-primary text-on-primary font-label text-label-sm hover:opacity-95"
            >
              Simpan Dasar SP
            </button>
          </div>
        </form>
      )}

      {/* Daftar Dasar SP */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <span className="font-label text-label-sm text-on-surface-variant">
            Daftar Dasar SP untuk Tahun Anggaran <strong className="text-on-surface">{selectedYear}</strong> ({filteredList.length} item)
          </span>
        </div>

        {filteredList.length === 0 ? (
          <div className="py-8 text-center font-body text-body-sm text-on-surface-variant rounded border border-dashed border-outline bg-background">
            Belum ada Dasar Surat Perintah yang dikonfigurasi untuk Tahun Anggaran {selectedYear}. Klik &ldquo;Tambah Dasar SP&rdquo; untuk mulai menambahkan.
          </div>
        ) : (
          <div className="divide-y divide-outline border border-outline rounded-lg bg-background overflow-hidden">
            {filteredList.map((item, idx) => (
              <div
                key={item.id}
                className="p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 hover:bg-hover-tint"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <span className="w-7 h-7 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center font-label text-label-sm shrink-0 tabular-nums mt-0.5">
                    {idx + 1}
                  </span>
                  <div className="flex flex-col gap-1">
                    <p className="font-body text-body-md text-on-surface leading-relaxed">
                      {item.uraian}
                    </p>
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 font-label text-[11px] px-2 py-0.5 rounded ${
                          item.aktif
                            ? 'bg-success-container text-on-success-container'
                            : 'bg-draft-surface text-on-draft-surface'
                        }`}
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        {item.aktif ? 'Aktif' : 'Nonaktif'}
                      </span>
                      <span className="font-mono text-[11px] text-on-surface-variant">
                        TA {item.tahunAnggaran}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                  <button
                    type="button"
                    onClick={() => handleToggleActive(item.id)}
                    title={item.aktif ? 'Nonaktifkan' : 'Aktifkan'}
                    className={`px-3 py-1.5 rounded border border-outline font-label text-[11px] ${
                      item.aktif ? 'bg-surface text-on-surface' : 'bg-success-container text-on-success-container'
                    }`}
                  >
                    {item.aktif ? 'Nonaktifkan' : 'Aktifkan'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(item.id);
                      setUraianInput(item.uraian);
                      setIsAdding(false);
                    }}
                    aria-label="Edit Dasar SP"
                    className="inline-flex items-center justify-center w-8 h-8 rounded border border-outline text-primary hover:bg-primary-container"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(item.id)}
                    aria-label="Hapus Dasar SP"
                    className="inline-flex items-center justify-center w-8 h-8 rounded border border-outline text-on-danger-container hover:bg-danger-container"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
