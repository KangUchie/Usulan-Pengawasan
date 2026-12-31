import React, { useState, useEffect } from 'react';
import { Plus, Edit2, CheckCircle2, Shield, Settings, Filter, Search, FileText } from 'lucide-react';
import { DocumentRequirement, DocumentCategory, InspectionType } from '../../types/index.ts';
import { api } from '../../lib/api.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';
// @standalone-exclude-start
import { Package } from 'lucide-react';
// @standalone-exclude-end

export const DocumentRequirementsManager: React.FC = () => {
  const { hasPermission } = useAuth();
  const { showToast } = useToast();
  const [requirements, setRequirements] = useState<DocumentRequirement[]>([]);
  const [categories, setCategories] = useState<DocumentCategory[]>([]);
  const [inspectionTypes, setInspectionTypes] = useState<InspectionType[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedTypeFilter, setSelectedTypeFilter] = useState('ALL');
  const [selectedStageFilter, setSelectedStageFilter] = useState('');
  const [searchTerm, setSearchTerm] = useState('');

  const [showEditModal, setShowEditModal] = useState(false);
  const [editingReq, setEditingReq] = useState<Partial<DocumentRequirement> | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [reqRes, catRes, typeRes] = await Promise.all([
        api.getDocumentRequirements(),
        api.getDocumentCategories(),
        api.getInspectionTypes(),
      ]);
      setRequirements(reqRes.requirements || []);
      setCategories(catRes.categories || []);
      setInspectionTypes(typeRes.inspection_types || []);
    } catch (e) {
      console.error(e);
      showToast('Gagal memuat master persyaratan dokumen', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSaveRequirement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingReq?.code || !editingReq?.document_name) {
      showToast('Kode dan Nama Dokumen wajib diisi', 'warning');
      return;
    }

    try {
      if (editingReq.id) {
        await api.updateDocumentRequirement(editingReq.id, editingReq);
        showToast('Persyaratan dokumen berhasil diperbarui', 'success');
      } else {
        await api.createDocumentRequirement(editingReq);
        showToast('Persyaratan dokumen baru berhasil ditambahkan', 'success');
      }
      setShowEditModal(false);
      setEditingReq(null);
      loadData();
    } catch (e: any) {
      showToast(e.message || 'Gagal menyimpan persyaratan dokumen', 'error');
    }
  };

  // @standalone-exclude-start
  const handleDownloadStandaloneZip = async () => {
    try {
      const res = await fetch('/api/documents/templates/export/standalone-zip');
      if (!res.ok) {
        throw new Error('Gagal mengunduh paket modul Master Tenplet Dokumen.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'master-tenplet-dokumen-mandiri.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('Paket Master Tenplet Dokumen (.zip) berhasil diunduh', 'success');
    } catch (e: any) {
      showToast(e.message || 'Gagal mengunduh paket modul mandiri', 'error');
    }
  };
  // @standalone-exclude-end

  const filteredRequirements = requirements.filter((r) => {
    if (selectedTypeFilter !== 'ALL' && r.inspection_type_id !== selectedTypeFilter && r.inspection_type_id !== 'ALL') {
      return false;
    }
    if (selectedStageFilter) {
      const cat = categories.find((c) => c.id === r.category_id);
      if (cat?.stage !== selectedStageFilter) return false;
    }
    if (searchTerm) {
      const q = searchTerm.toLowerCase();
      return (
        r.document_name.toLowerCase().includes(q) ||
        r.code.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-4">
      {/* Header and Filter */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
            <Settings className="w-4 h-4 text-blue-600" />
            <span>Master Template Dokumen Pengawasan (Document Requirements Config)</span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Konfigurasi daftar dokumen wajib per jenis pengawasan (Audit Kinerja, Reviu RAPBD/LKPD, Evaluasi SAKIP, Investigasi, dll).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Inspection Type Selector */}
          <select
            value={selectedTypeFilter}
            onChange={(e) => setSelectedTypeFilter(e.target.value)}
            className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 focus:outline-none max-w-xs"
          >
            <option value="ALL">Semua Jenis Pengawasan (Default Standar)</option>
            {inspectionTypes.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.category})
              </option>
            ))}
          </select>

          {/* Stage filter */}
          <select
            value={selectedStageFilter}
            onChange={(e) => setSelectedStageFilter(e.target.value)}
            className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 focus:outline-none"
          >
            <option value="">Semua Tahapan</option>
            <option value="PERENCANAAN">Perencanaan</option>
            <option value="PELAKSANAAN">Pelaksanaan</option>
            <option value="PELAPORAN">Pelaporan</option>
          </select>

          {/* @standalone-exclude-start */}
          <button
            type="button"
            onClick={handleDownloadStandaloneZip}
            title="Unduh paket ZIP versi mandiri Master Tenplet Dokumen untuk dipasang di aplikasi lain"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs transition-colors whitespace-nowrap"
          >
            <Package className="w-3.5 h-3.5" />
            <span>Unduh Modul Mandiri (.zip)</span>
          </button>
          {/* @standalone-exclude-end */}

          {hasPermission('create_program') && (
            <button
              onClick={() => {
                setEditingReq({
                  code: `DOC-CUSTOM-${Date.now().toString().slice(-4)}`,
                  document_name: '',
                  description: '',
                  category_id: categories[0]?.id || 'cat-pelaksanaan',
                  inspection_type_id: selectedTypeFilter,
                  is_mandatory: true,
                  applies_to: 'SEMUA',
                  requires_review: true,
                  requires_approval: true,
                  allowed_file_types: ['PDF', 'DOCX'],
                  max_file_size_mb: 20,
                  is_active: true,
                });
                setShowEditModal(true);
              }}
              className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Persyaratan</span>
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-600 font-semibold">
                <th className="py-3 px-4 w-12 text-center">Urutan</th>
                <th className="py-3 px-4">Tahapan & Kategori</th>
                <th className="py-3 px-4">Kode & Nama Dokumen</th>
                <th className="py-3 px-4">Wajib / Opsional</th>
                <th className="py-3 px-4">Kendali Mutu</th>
                <th className="py-3 px-4">Ketentuan Berkas</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    Memuat daftar persyaratan dokumen...
                  </td>
                </tr>
              ) : filteredRequirements.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    Tidak ada persyaratan dokumen yang sesuai kriteria.
                  </td>
                </tr>
              ) : (
                filteredRequirements.map((r, idx) => {
                  const cat = categories.find((c) => c.id === r.category_id);
                  return (
                    <tr key={r.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 text-center font-mono font-semibold text-slate-500">
                        {r.sequence || idx + 1}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-semibold text-slate-900">{cat?.name || 'Pelaksanaan'}</div>
                        <div className="text-[10px] text-slate-400 font-mono mt-0.5">{cat?.stage}</div>
                      </td>

                      <td className="py-3 px-4 max-w-sm">
                        <div className="font-semibold text-slate-900 leading-snug">
                          {r.document_name}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                          <span className="font-mono text-blue-700 font-semibold mr-1">{r.code}</span>
                          · {r.description}
                        </div>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        {r.is_mandatory ? (
                          <span className="font-semibold text-rose-700 bg-rose-50 px-2 py-0.5 rounded text-[11px] border border-rose-200">
                            Wajib
                          </span>
                        ) : (
                          <span className="text-slate-600 bg-slate-100 px-2 py-0.5 rounded text-[11px]">
                            Opsional
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap text-slate-700 text-[11px]">
                        <div>Reviu: {r.requires_review ? 'Ya (Dalnis)' : 'Tidak'}</div>
                        <div className="text-[10px] text-slate-400">Persetujuan: {r.requires_approval ? 'Ya (Pimpinan)' : 'Tidak'}</div>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap text-[11px] text-slate-600 font-mono">
                        <div>{r.allowed_file_types?.join(', ') || 'PDF, DOCX'}</div>
                        <div className="text-[10px] text-slate-400">Maks: {r.max_file_size_mb || 20} MB</div>
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          onClick={() => {
                            setEditingReq(r);
                            setShowEditModal(true);
                          }}
                          className="p-1.5 text-slate-600 hover:text-blue-700 hover:bg-slate-100 rounded-md transition-colors"
                          title="Ubah Persyaratan"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Edit/Create Requirement */}
      {showEditModal && editingReq && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg max-h-[90vh] overflow-hidden flex flex-col">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <h3 className="font-semibold text-base">
                {editingReq.id ? 'Ubah Persyaratan Dokumen' : 'Tambah Persyaratan Dokumen Baru'}
              </h3>
              <button onClick={() => setShowEditModal(false)} className="text-slate-400 hover:text-white">
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveRequirement} className="p-6 overflow-y-auto space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Kode Dokumen</label>
                  <input
                    type="text"
                    required
                    value={editingReq.code || ''}
                    onChange={(e) => setEditingReq({ ...editingReq, code: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Tahap / Kategori</label>
                  <select
                    value={editingReq.category_id || ''}
                    onChange={(e) => setEditingReq({ ...editingReq, category_id: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.stage})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Nama Dokumen</label>
                <input
                  type="text"
                  required
                  value={editingReq.document_name || ''}
                  onChange={(e) => setEditingReq({ ...editingReq, document_name: e.target.value })}
                  placeholder="Misal: Kertas Kerja Uji Petik Kas"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-semibold"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Deskripsi & Standar Pengujian</label>
                <textarea
                  rows={2}
                  value={editingReq.description || ''}
                  onChange={(e) => setEditingReq({ ...editingReq, description: e.target.value })}
                  placeholder="Kriteria isi dokumen sesuai standar audit..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="flex items-center gap-2 font-medium text-slate-800 p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                  <input
                    type="checkbox"
                    checked={editingReq.is_mandatory ?? true}
                    onChange={(e) => setEditingReq({ ...editingReq, is_mandatory: e.target.checked })}
                    className="rounded text-blue-600 w-4 h-4"
                  />
                  <span>Dokumen Wajib (Mandatory)</span>
                </label>

                <label className="flex items-center gap-2 font-medium text-slate-800 p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                  <input
                    type="checkbox"
                    checked={editingReq.requires_review ?? true}
                    onChange={(e) => setEditingReq({ ...editingReq, requires_review: e.target.checked })}
                    className="rounded text-blue-600 w-4 h-4"
                  />
                  <span>Perlu Reviu Dalnis</span>
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowEditModal(false)}
                  className="px-4 py-2 border border-slate-200 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold"
                >
                  Simpan Persyaratan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
