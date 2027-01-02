import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeftRight,
  Building2,
  CheckCircle2,
  Download,
  FileCheck2,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { useApipStore } from '../../store/useApipStore';
import {
  AUDITI_CATEGORIES,
  AuditiCategory,
  IRBAN_OPTIONS,
  IrbanCode,
  OpdTarget,
  RanwasDppData,
  RanwasPlan,
  TeamMember,
} from '../../types';
import { formatDateId, formatRupiah } from '../../utils/dateUtils';
import { exportRanwasDocx } from './planningTemplates';
import { AiDppFormSuggestion, requestAiDocDraft } from '../../utils/aiDraftClient';
import { normalizeIrbanName } from '../../utils/irbanFilter';

interface DppTabProps {
  plan: RanwasPlan;
  onJumpToPia: () => void;
  onNextTab: () => void;
}

const TEAM_ROLE_OPTIONS: TeamMember['role'][] = [
  'Penanggung Jawab (PJ)',
  'Pengendali Mutu (PM)',
  'Pengendali Teknis (PT)',
  'Ketua Tim (KT)',
  'Anggota Tim (AT)',
];

const ALAT_ANGKUTAN_OPTIONS = [
  'Kendaraan Dinas',
  'Kendaraan Pribadi',
  'Angkutan Umum',
];

function matchRoleToJabatan(jabatan: string, role: TeamMember['role']): boolean {
  const j = (jabatan || '').toLowerCase();
  if (!j) return true;
  switch (role) {
    case 'Penanggung Jawab (PJ)':
      return /inspektur|irban|sekretaris|penanggung/.test(j);
    case 'Pengendali Mutu (PM)':
      return /irban|pengendali mutu|inspektur|utama|madya/.test(j);
    case 'Pengendali Teknis (PT)':
      return /madya|irban|pengendali teknis|dalnis/.test(j);
    case 'Ketua Tim (KT)':
      return /muda|madya|ketua/.test(j);
    case 'Anggota Tim (AT)':
      return /pertama|penyelia|mahir|terampil|pelaksana|auditor|ppupd|p2upd|staf|analis/.test(j);
    default:
      return true;
  }
}

function addDaysToIso(startIso: string, days: number): string {
  if (!startIso) return '';
  const d = new Date(`${startIso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return '';
  d.setDate(d.getDate() + Math.max(0, days - 1));
  return d.toISOString().slice(0, 10);
}

function buildDppTargets(plan: RanwasPlan, dpp: RanwasDppData): OpdTarget[] {
  if (plan.opdTargets && plan.opdTargets.length > 0) {
    return plan.opdTargets.map((t, idx) => ({
      id: t.id || `tgt-dpp-${idx + 1}`,
      kategoriEntitas: t.kategoriEntitas || plan.kategoriEntitas || 'OPD',
      opdName: t.opdName || '',
      auditiName: t.auditiName || '-',
      tujuanSppd: t.tujuanSppd || `Kantor ${t.opdName || '-'}`,
      alamat: t.alamat || '-',
    }));
  }
  const source = dpp.objekPengawasan || plan.opdNama || '';
  return source
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((name, idx) => ({
      id: `tgt-dpp-${idx + 1}`,
      kategoriEntitas: plan.kategoriEntitas || 'OPD',
      opdName: name,
      auditiName: idx === 0 ? plan.pimpinanAuditi || '-' : '-',
      tujuanSppd: `Kantor ${name}`,
      alamat: idx === 0 ? dpp.lokasi || plan.alamatAuditi || '-' : '-',
    }));
}

export const DppTab: React.FC<DppTabProps> = ({ plan, onJumpToPia, onNextTab }) => {
  const {
    activeUser,
    assignments,
    ranwasItems,
    masterOpd,
    masterPegawai,
    masterPenanggungJawab,
    docTemplates,
    settings,
    updateRanwasItem,
    showToast,
  } = useApipStore();

  const [form, setForm] = useState<RanwasDppData>(() => ({
    ...plan.dpp,
    alatAngkutan: plan.dpp.alatAngkutan || 'Kendaraan Dinas',
    tujuanPengawasan: plan.dpp.tujuanPengawasan || plan.pia.sasaranStrategis || '',
    objekPengawasan: plan.dpp.objekPengawasan || plan.opdNama || '',
    lokasi: plan.dpp.lokasi || plan.alamatAuditi || '',
    biayaOperasional: plan.dpp.biayaOperasional || plan.pia.estimasiAnggaran || 0,
  }));
  const [targets, setTargets] = useState<OpdTarget[]>(() => buildDppTargets(plan, plan.dpp));
  const [selectedOpdGroup, setSelectedOpdGroup] = useState<AuditiCategory | 'Semua'>('Semua');
  const [selectedMasterOpdId, setSelectedMasterOpdId] = useState('');
  const [customTargetName, setCustomTargetName] = useState('');

  // Susun Tim state
  const [selectedRole, setSelectedRole] = useState<TeamMember['role']>('Anggota Tim (AT)');
  const [lintasIrban, setLintasIrban] = useState(false);
  const [teamIrbanFilter, setTeamIrbanFilter] = useState<IrbanCode | 'Semua'>(plan.irban);
  const [filterByRolePosition, setFilterByRolePosition] = useState(true);
  const [memberSearch, setMemberSearch] = useState('');
  const [selectedPegawaiId, setSelectedPegawaiId] = useState('');
  const [memberDays, setMemberDays] = useState<number>(plan.pia.estimasiHari || 5);

  const [exporting, setExporting] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);

  useEffect(() => {
    const initialTargets = buildDppTargets(plan, plan.dpp);
    const joined = initialTargets.map((t) => t.opdName).join(', ') || plan.opdNama;
    setTargets(initialTargets);
    setForm({
      ...plan.dpp,
      alatAngkutan: plan.dpp.alatAngkutan || 'Kendaraan Dinas',
      tujuanPengawasan: plan.dpp.tujuanPengawasan || plan.pia.sasaranStrategis || '',
      objekPengawasan: joined || plan.dpp.objekPengawasan || '',
      lokasi: plan.dpp.lokasi || initialTargets[0]?.alamat || plan.alamatAuditi || '',
      biayaOperasional: plan.dpp.biayaOperasional || plan.pia.estimasiAnggaran || 0,
    });
    setMemberDays(plan.pia.estimasiHari || 5);
    setLintasIrban(false);
    setTeamIrbanFilter(plan.irban);
  }, [
    plan.id,
    plan.dpp,
    plan.pia.estimasiHari,
    plan.pia.sasaranStrategis,
    plan.pia.estimasiAnggaran,
    plan.irban,
    plan.opdNama,
    plan.opdTargets,
    plan.alamatAuditi,
  ]);

  const piaCleared = plan.pia.statusPia === 'Disetujui' || plan.pia.dikecualikan;
  const isLockedAfterSpt = plan.status === 'TERBIT_SPT';

  const handleSyncFromPia = () => {
    const piaTargets = buildDppTargets(plan, {
      ...form,
      objekPengawasan: plan.opdNama,
      lokasi: plan.alamatAuditi,
    });
    const joined = piaTargets.map((t) => t.opdName).join(', ') || plan.opdNama;
    const nextEnd =
      form.periodeMulai && plan.pia.estimasiHari
        ? addDaysToIso(form.periodeMulai, plan.pia.estimasiHari) || form.periodeSelesai
        : form.periodeSelesai;
    setTargets(piaTargets);
    setMemberDays(plan.pia.estimasiHari || memberDays);
    setForm((prev) => ({
      ...prev,
      tujuanPengawasan: plan.pia.sasaranStrategis || prev.tujuanPengawasan,
      objekPengawasan: joined || prev.objekPengawasan,
      lokasi: piaTargets[0]?.alamat || plan.alamatAuditi || prev.lokasi,
      biayaOperasional: plan.pia.estimasiAnggaran || prev.biayaOperasional,
      periodeSelesai: nextEnd,
    }));
    showToast('Isi DPP disinkronkan dengan data terbaru dari Panel PIA.', 'success');
  };

  // Filtered Master OPD by group button
  const filteredOpdOptions = useMemo(() => {
    return masterOpd
      .filter((o) => selectedOpdGroup === 'Semua' || o.kategori === selectedOpdGroup)
      .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
  }, [masterOpd, selectedOpdGroup]);

  const handleAddTargetFromMaster = () => {
    const found = masterOpd.find((o) => o.id === selectedMasterOpdId);
    if (!found) {
      showToast('Pilih objek pengawasan dari daftar terlebih dahulu.', 'danger');
      return;
    }
    if (targets.some((t) => t.opdName.trim().toLowerCase() === found.nama.trim().toLowerCase())) {
      showToast(`Objek "${found.nama}" sudah dipilih pada DPP.`, 'info');
      return;
    }
    const nextTargets: OpdTarget[] = [
      ...targets,
      {
        id: `tgt-dpp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        kategoriEntitas: found.kategori,
        opdName: found.nama,
        auditiName: found.pimpinan || '-',
        tujuanSppd: `Kantor ${found.nama}`,
        alamat: found.alamat || '-',
      },
    ];
    setTargets(nextTargets);
    setForm((prev) => ({
      ...prev,
      objekPengawasan: nextTargets.map((t) => t.opdName).join(', '),
      lokasi: prev.lokasi || found.alamat || '',
    }));
    setSelectedMasterOpdId('');
  };

  const handleAddCustomTarget = () => {
    const name = customTargetName.trim();
    if (!name) {
      showToast('Isi nama objek sasaran terlebih dahulu.', 'danger');
      return;
    }
    if (targets.some((t) => t.opdName.trim().toLowerCase() === name.toLowerCase())) {
      showToast(`Objek "${name}" sudah dipilih pada DPP.`, 'info');
      return;
    }
    const nextTargets: OpdTarget[] = [
      ...targets,
      {
        id: `tgt-dpp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        kategoriEntitas: selectedOpdGroup === 'Semua' ? 'OPD' : selectedOpdGroup,
        opdName: name,
        auditiName: '-',
        tujuanSppd: `Kantor ${name}`,
        alamat: form.lokasi || '-',
      },
    ];
    setTargets(nextTargets);
    setForm((prev) => ({
      ...prev,
      objekPengawasan: nextTargets.map((t) => t.opdName).join(', '),
    }));
    setCustomTargetName('');
  };

  const handleRemoveTarget = (targetId: string) => {
    if (targets.length <= 1) {
      showToast('Minimal harus terdapat 1 objek pengawasan pada DPP.', 'danger');
      return;
    }
    const nextTargets = targets.filter((t) => t.id !== targetId);
    setTargets(nextTargets);
    setForm((prev) => ({
      ...prev,
      objekPengawasan: nextTargets.map((t) => t.opdName).join(', '),
    }));
  };

  const activeEmployees = useMemo(
    () =>
      masterPegawai
        .filter((p) => p.aktif)
        .sort((a, b) => a.nama.localeCompare(b.nama, 'id')),
    [masterPegawai]
  );

  // Active Irban filter for candidate team members
  const effectiveTeamIrban: IrbanCode | 'Semua' = lintasIrban ? teamIrbanFilter : plan.irban;

  const filteredCandidates = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    const normIrban =
      effectiveTeamIrban === 'Semua' ? '' : normalizeIrbanName(effectiveTeamIrban);

    const byIrbanAndSearch = activeEmployees.filter((p) => {
      if (normIrban && normalizeIrbanName(p.irban) !== normIrban) {
        return false;
      }
      if (q) {
        const hay = `${p.nama} ${p.nip} ${p.jabatan} ${p.pangkat} ${p.irban}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (!filterByRolePosition) {
      return byIrbanAndSearch;
    }
    const matchedRole = byIrbanAndSearch.filter((p) => matchRoleToJabatan(p.jabatan, selectedRole));
    return matchedRole;
  }, [activeEmployees, effectiveTeamIrban, memberSearch, filterByRolePosition, selectedRole]);

  // Set of already-added members (prevent duplicate name/NIP in same team)
  const isMemberInTeam = (nip?: string, nama?: string) => {
    const cleanNip = (nip || '').trim();
    const cleanName = (nama || '').trim().toLowerCase();
    return form.susunanTim.some((m) => {
      if (cleanNip && cleanNip !== '-' && m.nip.trim() === cleanNip) return true;
      if (cleanName && m.name.trim().toLowerCase() === cleanName) return true;
      return false;
    });
  };

  // Warning #9: Duplicate Jenis Audit & Objek Pengawasan in the same year
  const duplicateAuditWarnings = useMemo(() => {
    const warnings: {
      source: 'Penugasan' | 'Ranwas';
      refNumber: string;
      judul: string;
      opdName: string;
      status: string;
    }[] = [];

    const targetNames = targets.map((t) => t.opdName.trim().toLowerCase()).filter(Boolean);
    if (targetNames.length === 0 && form.objekPengawasan.trim()) {
      targetNames.push(form.objekPengawasan.trim().toLowerCase());
    }
    if (targetNames.length === 0) return warnings;

    const normJenis = (plan.jenisPenugasan || '').trim().toLowerCase();

    assignments.forEach((a) => {
      if (plan.convertedAssignmentId && a.id === plan.convertedAssignmentId) return;
      if (a.tahunAnggaran !== plan.tahun || a.status === 'Dikembalikan') return;
      if ((a.jenisPenugasan || '').trim().toLowerCase() !== normJenis) return;

      a.opdTargets.forEach((t) => {
        const lower = (t.opdName || '').trim().toLowerCase();
        if (targetNames.includes(lower)) {
          warnings.push({
            source: 'Penugasan',
            refNumber: a.nomorSp || a.nomorRegister,
            judul: a.namaPenugasan,
            opdName: t.opdName,
            status: a.status,
          });
        }
      });
    });

    ranwasItems.forEach((r) => {
      if (r.id === plan.id || r.tahun !== plan.tahun) return;
      if ((r.jenisPenugasan || '').trim().toLowerCase() !== normJenis) return;
      const otherTargets =
        r.opdTargets && r.opdTargets.length > 0
          ? r.opdTargets.map((t) => t.opdName)
          : [r.dpp.objekPengawasan || r.opdNama];

      otherTargets.forEach((name) => {
        const lower = (name || '').trim().toLowerCase();
        if (lower && targetNames.includes(lower)) {
          warnings.push({
            source: 'Ranwas',
            refNumber: r.kodeRanwas,
            judul: r.judul,
            opdName: name,
            status: r.status,
          });
        }
      });
    });

    return warnings;
  }, [assignments, ranwasItems, plan, targets, form.objekPengawasan]);

  // Warning #10: Overlapping active SP / Ranwas schedule for personnel (by NIP or Name)
  const employeeConflictMap = useMemo(() => {
    const map = new Map<
      string,
      { refNumber: string; judul: string; periode: string; status: string }[]
    >();
    if (!form.periodeMulai || !form.periodeSelesai || form.periodeMulai > form.periodeSelesai) {
      return map;
    }

    const pushConflict = (
      key: string,
      entry: { refNumber: string; judul: string; periode: string; status: string }
    ) => {
      if (!key) return;
      const list = map.get(key) || [];
      if (!list.some((x) => x.refNumber === entry.refNumber && x.periode === entry.periode)) {
        list.push(entry);
        map.set(key, list);
      }
    };

    assignments.forEach((a) => {
      if (plan.convertedAssignmentId && a.id === plan.convertedAssignmentId) return;
      if (a.status === 'Dikembalikan' || a.status === 'Selesai') return;
      if (!a.tanggalMulai || !a.tanggalSelesai) return;
      const overlaps =
        form.periodeMulai <= a.tanggalSelesai && a.tanggalMulai <= form.periodeSelesai;
      if (!overlaps) return;

      const entry = {
        refNumber: a.nomorSp || a.nomorRegister,
        judul: a.namaPenugasan,
        periode: `${formatDateId(a.tanggalMulai)} – ${formatDateId(a.tanggalSelesai)}`,
        status: a.status,
      };
      a.team.forEach((m) => {
        if (m.nip && m.nip !== '-') pushConflict(`nip:${m.nip.trim()}`, entry);
        if (m.name) pushConflict(`name:${m.name.trim().toLowerCase()}`, entry);
      });
    });

    ranwasItems.forEach((r) => {
      if (r.id === plan.id || r.status === 'TERBIT_SPT') return;
      if (!r.dpp.periodeMulai || !r.dpp.periodeSelesai) return;
      const overlaps =
        form.periodeMulai <= r.dpp.periodeSelesai && r.dpp.periodeMulai <= form.periodeSelesai;
      if (!overlaps) return;

      const entry = {
        refNumber: r.kodeRanwas,
        judul: r.judul,
        periode: `${formatDateId(r.dpp.periodeMulai)} – ${formatDateId(r.dpp.periodeSelesai)}`,
        status: r.status,
      };
      r.dpp.susunanTim.forEach((m) => {
        if (m.nip && m.nip !== '-') pushConflict(`nip:${m.nip.trim()}`, entry);
        if (m.name) pushConflict(`name:${m.name.trim().toLowerCase()}`, entry);
      });
    });

    return map;
  }, [assignments, ranwasItems, plan.id, plan.convertedAssignmentId, form.periodeMulai, form.periodeSelesai]);

  const getMemberConflicts = (nip?: string, nama?: string) => {
    const byNip = nip && nip !== '-' ? employeeConflictMap.get(`nip:${nip.trim()}`) || [] : [];
    const byName = nama ? employeeConflictMap.get(`name:${nama.trim().toLowerCase()}`) || [] : [];
    const merged = [...byNip];
    byName.forEach((item) => {
      if (!merged.some((m) => m.refNumber === item.refNumber && m.periode === item.periode)) {
        merged.push(item);
      }
    });
    return merged;
  };

  const teamScheduleConflicts = useMemo(() => {
    return form.susunanTim
      .map((m) => ({
        member: m,
        conflicts: getMemberConflicts(m.nip, m.name),
      }))
      .filter((item) => item.conflicts.length > 0);
  }, [form.susunanTim, employeeConflictMap]);

  const dasarOptions = useMemo(() => {
    return (settings.dasarSpList || [])
      .filter((d) => d.aktif && d.tahunAnggaran === plan.tahun)
      .sort((a, b) => a.nomorUrut - b.nomorUrut);
  }, [plan.tahun, settings.dasarSpList]);

  const syncTeamLeaders = (team: TeamMember[]) => {
    const pj = team.find((m) => m.role === 'Penanggung Jawab (PJ)')?.name || plan.penanggungJawab;
    const pt = team.find((m) => m.role === 'Pengendali Teknis (PT)')?.name || plan.pengendaliTeknis;
    const kt = team.find((m) => m.role === 'Ketua Tim (KT)')?.name || plan.ketuaTim;
    return { penanggungJawab: pj, pengendaliTeknis: pt, ketuaTim: kt };
  };

  const handleAddTeamMember = () => {
    const emp = activeEmployees.find((p) => p.id === selectedPegawaiId);
    if (!emp) {
      showToast('Pilih pegawai aktif terlebih dahulu.', 'danger');
      return;
    }
    if (isMemberInTeam(emp.nip, emp.nama)) {
      showToast(
        `${emp.nama} sudah tercantum dalam susunan tim. Tidak boleh ada nama yang sama dalam satu tim.`,
        'danger'
      );
      return;
    }
    const nextMember: TeamMember = {
      id: `tm-rw-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      role: selectedRole,
      name: emp.nama,
      nip: emp.nip,
      pangkat: emp.pangkat,
      jabatan: emp.jabatan,
      days: Math.max(1, memberDays || 1),
    };
    setForm((prev) => ({ ...prev, susunanTim: [...prev.susunanTim, nextMember] }));
    setSelectedPegawaiId('');

    const conflicts = getMemberConflicts(emp.nip, emp.nama);
    if (conflicts.length > 0) {
      showToast(
        `Catatan: ${emp.nama} memiliki jadwal SP/penugasan bersamaan (${conflicts[0].refNumber}). Periksa catatan konflik jadwal di bawah tabel tim.`,
        'info'
      );
    }
  };

  const handleRemoveTeamMember = (memberId: string) => {
    setForm((prev) => ({
      ...prev,
      susunanTim: prev.susunanTim.filter((m) => m.id !== memberId),
    }));
  };

  const handleUpdateMemberDays = (memberId: string, days: number) => {
    setForm((prev) => ({
      ...prev,
      susunanTim: prev.susunanTim.map((m) =>
        m.id === memberId ? { ...m, days: Math.max(1, days || 1) } : m
      ),
    }));
  };

  const buildTargetPersistence = () => {
    const cleanTargets: OpdTarget[] = targets
      .filter((t) => t.opdName.trim().length > 0)
      .map((t, idx) => ({
        id: t.id || `tgt-dpp-${Date.now()}-${idx}`,
        kategoriEntitas: t.kategoriEntitas || 'OPD',
        opdName: t.opdName.trim(),
        auditiName: (t.auditiName || '-').trim(),
        tujuanSppd: (t.tujuanSppd || `Kantor ${t.opdName.trim()}`).trim(),
        alamat: (t.alamat || '-').trim(),
      }));
    const joinedNames = cleanTargets.map((t) => t.opdName).join(', ') || form.objekPengawasan;
    return {
      opdNama: joinedNames || plan.opdNama,
      opdTargets: cleanTargets,
      kategoriEntitas: cleanTargets[0]?.kategoriEntitas || plan.kategoriEntitas || 'OPD',
      pimpinanAuditi: cleanTargets[0]?.auditiName || plan.pimpinanAuditi,
      alamatAuditi: form.lokasi || cleanTargets[0]?.alamat || plan.alamatAuditi,
      joinedNames,
    };
  };

  const handleSaveDpp = (bumpRevision = false) => {
    const nextRev = bumpRevision ? (form.versiRevisi || 1) + 1 : form.versiRevisi || 1;
    const tgtPersist = buildTargetPersistence();
    const nextDpp: RanwasDppData = {
      ...form,
      objekPengawasan: tgtPersist.joinedNames || form.objekPengawasan,
      alatAngkutan: form.alatAngkutan || 'Kendaraan Dinas',
      versiRevisi: nextRev,
    };
    const leaders = syncTeamLeaders(nextDpp.susunanTim);
    setForm(nextDpp);

    updateRanwasItem(plan.id, {
      ...leaders,
      opdNama: tgtPersist.opdNama,
      opdTargets: tgtPersist.opdTargets,
      kategoriEntitas: tgtPersist.kategoriEntitas,
      pimpinanAuditi: tgtPersist.pimpinanAuditi,
      alamatAuditi: tgtPersist.alamatAuditi,
      dpp: nextDpp,
      auditTrail: [
        ...plan.auditTrail,
        {
          id: `aud-rw-${Date.now()}`,
          timestamp: new Date().toISOString(),
          actor: activeUser.name,
          role: activeUser.roleLabel,
          aksi: bumpRevision ? `Simpan Revisi DPP v${nextRev}` : 'Simpan DPP',
          detail: `${nextDpp.nomorDpp} · ${nextDpp.susunanTim.length} personel tim · ${tgtPersist.opdTargets.length} objek sasaran · ${nextDpp.alatAngkutan}`,
        },
      ],
    });
    showToast(
      bumpRevision ? `Revisi DPP versi ${nextRev} disimpan.` : 'Desain Perencanaan Pengawasan (DPP) disimpan.',
      'success'
    );
  };

  const handleSubmitDppAndPkp = () => {
    if (!piaCleared) {
      showToast('Selesaikan persetujuan atau pengecualian PIA sebelum mengajukan DPP.', 'danger');
      return;
    }
    if (
      !form.nomorDpp.trim() ||
      !form.dasarPenugasan.trim() ||
      !form.tujuanPengawasan.trim() ||
      !form.periodeMulai ||
      !form.periodeSelesai
    ) {
      showToast('Lengkapi Nomor DPP, Dasar Penugasan, Tujuan, dan Periode Pelaksanaan.', 'danger');
      return;
    }
    if (form.susunanTim.length < 2) {
      showToast('Tambahkan minimal 2 personel pada Susunan Tim Pengawasan.', 'danger');
      return;
    }

    const tgtPersist = buildTargetPersistence();
    const nextDpp: RanwasDppData = {
      ...form,
      objekPengawasan: tgtPersist.joinedNames || form.objekPengawasan,
      alatAngkutan: form.alatAngkutan || 'Kendaraan Dinas',
    };
    const leaders = syncTeamLeaders(nextDpp.susunanTim);
    updateRanwasItem(plan.id, {
      ...leaders,
      opdNama: tgtPersist.opdNama,
      opdTargets: tgtPersist.opdTargets,
      kategoriEntitas: tgtPersist.kategoriEntitas,
      pimpinanAuditi: tgtPersist.pimpinanAuditi,
      alamatAuditi: tgtPersist.alamatAuditi,
      dpp: nextDpp,
      status: 'DPP_PKP_DIAJUKAN',
      auditTrail: [
        ...plan.auditTrail,
        {
          id: `aud-rw-${Date.now()}`,
          timestamp: new Date().toISOString(),
          actor: activeUser.name,
          role: activeUser.roleLabel,
          aksi: 'Ajukan DPP & PKP ke Supervisi',
          detail: `Mengajukan ${nextDpp.nomorDpp} (v${nextDpp.versiRevisi}) beserta ${plan.programKerja.length} langkah kerja PKP.`,
        },
      ],
    });
    showToast('DPP & PKP diajukan untuk Reviu & Supervisi pimpinan.', 'success');
    onNextTab();
  };

  const handleExportDocx = async () => {
    setExporting(true);
    try {
      const tgtPersist = buildTargetPersistence();
      const dppTemplate = docTemplates.find((t) => t.index === 10);
      const fileName = await exportRanwasDocx(
        {
          ...plan,
          opdNama: tgtPersist.opdNama,
          opdTargets: tgtPersist.opdTargets,
          dpp: { ...form, objekPengawasan: tgtPersist.joinedNames || form.objekPengawasan },
        },
        'DPP',
        settings,
        masterPenanggungJawab,
        dppTemplate
      );
      showToast(`Dokumen DPP (${fileName}) berhasil diunduh.`, 'success');
    } catch {
      showToast('Gagal mengekspor dokumen DPP.', 'danger');
    } finally {
      setExporting(false);
    }
  };

  const handleGenerateAi = async () => {
    setAiLoading(true);
    try {
      const joinedOpd = targets.map((t) => t.opdName).join(', ') || form.objekPengawasan || plan.opdNama;
      const result = await requestAiDocDraft({
        docType: 'DPP',
        judul: plan.judul,
        opdNama: joinedOpd,
        jenisPenugasan: plan.jenisPenugasan,
        tahun: plan.tahun,
        instruksiTambahan: `Sasaran awal PIA: ${plan.pia.sasaranStrategis}. Area fokus: ${plan.pia.areaFokus}. Alat angkutan: ${form.alatAngkutan || 'Kendaraan Dinas'}.`,
      });
      const sug = result.formSuggestion as AiDppFormSuggestion | undefined;
      const nextForm: RanwasDppData = {
        ...form,
        tujuanPengawasan: sug?.tujuanPengawasan?.trim() || form.tujuanPengawasan,
        dasarPenugasan: form.dasarPenugasan || sug?.dasarPenugasan?.trim() || form.dasarPenugasan,
        catatanRevisi: sug?.catatanRevisi?.trim() || form.catatanRevisi,
        aiDraftSections: result.sections,
      };
      setForm(nextForm);
      updateRanwasItem(plan.id, {
        dpp: nextForm,
        auditTrail: [
          ...plan.auditTrail,
          {
            id: `aud-rw-${Date.now()}`,
            timestamp: new Date().toISOString(),
            actor: activeUser.name,
            role: activeUser.roleLabel,
            aksi: 'Generate Materi DPP dengan AI',
            detail: `Menyusun ulang tujuan dan ${result.sections.length} bagian resmi DPP (A–G) berbantuan AI.`,
          },
        ],
      });
      showToast('Materi DPP berhasil diisi dan disinkronkan dengan format resmi.', 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Gagal menghasilkan materi DPP dengan AI.',
        'danger'
      );
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Prerequisite & PIA Sync Banner */}
      <div
        className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${
          piaCleared
            ? 'bg-success-container/35 border-success/40 text-on-surface'
            : 'bg-warning-container/45 border-warning/50 text-on-surface'
        }`}
      >
        <div className="flex items-start gap-2.5">
          {piaCleared ? (
            <CheckCircle2 className="w-5 h-5 text-success shrink-0 mt-0.5" aria-hidden={true} />
          ) : (
            <AlertCircle className="w-5 h-5 text-warning shrink-0 mt-0.5" aria-hidden={true} />
          )}
          <div>
            <p className="font-label text-label-md text-on-surface">
              {piaCleared
                ? plan.pia.dikecualikan
                  ? 'Prasyarat Terpenuhi (PIA Dikecualikan)'
                  : 'Prasyarat Terpenuhi (PIA Disetujui)'
                : 'Menunggu Persetujuan / Pengecualian PIA'}
            </p>
            <p className="font-body text-body-xs text-on-surface-variant">
              Ringkasan PIA: Profil Risiko <strong>{plan.pia.profilRisiko}</strong> (Skor {plan.pia.skorRisiko}) · Estimasi {plan.pia.estimasiHari} hari · {formatRupiah(plan.pia.estimasiAnggaran)}.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!isLockedAfterSpt && (
            <button
              type="button"
              onClick={handleSyncFromPia}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-outline bg-surface hover:bg-hover-tint font-label text-label-sm text-on-surface whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden={true} />
              Sinkronkan dari PIA
            </button>
          )}
          {!piaCleared && (
            <button
              type="button"
              onClick={onJumpToPia}
              className="px-3.5 py-2 rounded-lg bg-warning text-on-warning font-label text-label-sm whitespace-nowrap"
            >
              Buka Tab PIA
            </button>
          )}
        </div>
      </div>

      {/* Duplicate Audit + Year Warning */}
      {duplicateAuditWarnings.length > 0 && (
        <div className="rounded-xl border border-warning/60 bg-warning-container/40 p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-warning shrink-0 mt-0.5" aria-hidden={true} />
          <div className="space-y-1">
            <p className="font-label text-label-md text-on-surface">
              Peringatan Duplikasi Jenis Audit &amp; Objek Pengawasan pada TA {plan.tahun}
            </p>
            <p className="font-body text-body-xs text-on-surface-variant">
              Kombinasi jenis pengawasan <strong>{plan.jenisPenugasan}</strong> dengan objek yang sama sudah tercatat pada tahun anggaran {plan.tahun}:
            </p>
            <ul className="space-y-1 pt-1">
              {duplicateAuditWarnings.map((w, idx) => (
                <li key={`${w.refNumber}-${idx}`} className="font-body text-body-xs text-on-surface">
                  • [{w.source}] <strong>{w.refNumber}</strong> — {w.opdName} ({w.judul}, Status: {w.status})
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Header Actions */}
      <div className="bg-surface border border-outline rounded-xl p-5 shadow-sm flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-headline text-title-lg text-on-surface">
              Desain Perencanaan Pengawasan (DPP)
            </h3>
            <span className="font-body text-body-xs text-primary font-semibold tabular-nums">
              · Revisi v{form.versiRevisi}
            </span>
          </div>
          <p className="font-body text-body-sm text-on-surface-variant">
            Tetapkan nomor DPP, dasar penugasan, kelompok &amp; objek sasaran, alat angkutan, jadwal, dan susunan tim APIP.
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
              {aiLoading ? 'Menyusun AI...' : 'Isi AI'}
            </button>
          )}
          <button
            type="button"
            onClick={handleExportDocx}
            disabled={exporting}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-outline bg-background hover:bg-hover-tint font-label text-label-sm text-on-surface whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <Download className="w-4 h-4" aria-hidden={true} />
            Ekspor DPP (.docx)
          </button>
          {!isLockedAfterSpt && (
            <>
              <button
                type="button"
                onClick={() => handleSaveDpp(false)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-outline bg-surface hover:bg-hover-tint font-label text-label-sm text-on-surface whitespace-nowrap shrink-0"
              >
                <FileCheck2 className="w-4 h-4" aria-hidden={true} />
                Simpan DPP
              </button>
              <button
                type="button"
                onClick={() => handleSaveDpp(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-outline bg-background hover:bg-hover-tint font-label text-label-sm text-on-surface whitespace-nowrap shrink-0"
              >
                Simpan Revisi v{(form.versiRevisi || 1) + 1}
              </button>
              <button
                type="button"
                onClick={handleSubmitDppAndPkp}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-on-primary font-label text-label-sm hover:opacity-95 whitespace-nowrap shrink-0"
              >
                <Send className="w-4 h-4" aria-hidden={true} />
                Ajukan DPP &amp; PKP
              </button>
            </>
          )}
        </div>
      </div>

      {/* Main DPP Form */}
      <div className="bg-surface border border-outline rounded-xl p-5 shadow-sm space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label className="block font-label text-label-sm text-on-surface mb-1">
              Nomor DPP <span className="text-danger">*</span>
            </label>
            <input
              type="text"
              disabled={isLockedAfterSpt}
              value={form.nomorDpp}
              onChange={(e) => setForm((prev) => ({ ...prev, nomorDpp: e.target.value }))}
              placeholder="DPP/700.1/001/ITDA/2027"
              className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface"
            />
          </div>

          <div>
            <label className="block font-label text-label-sm text-on-surface mb-1">
              Periode Mulai <span className="text-danger">*</span>
            </label>
            <input
              type="date"
              disabled={isLockedAfterSpt}
              value={form.periodeMulai}
              onChange={(e) => setForm((prev) => ({ ...prev, periodeMulai: e.target.value }))}
              className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface"
            />
          </div>

          <div>
            <label className="block font-label text-label-sm text-on-surface mb-1">
              Periode Selesai <span className="text-danger">*</span>
            </label>
            <input
              type="date"
              disabled={isLockedAfterSpt}
              value={form.periodeSelesai}
              onChange={(e) => setForm((prev) => ({ ...prev, periodeSelesai: e.target.value }))}
              className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface"
            />
          </div>

          <div>
            <label className="block font-label text-label-sm text-on-surface mb-1">
              Alat Angkutan
            </label>
            <select
              disabled={isLockedAfterSpt}
              value={form.alatAngkutan || 'Kendaraan Dinas'}
              onChange={(e) => setForm((prev) => ({ ...prev, alatAngkutan: e.target.value }))}
              className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface"
            >
              {ALAT_ANGKUTAN_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <div className="flex items-center justify-between mb-1 gap-2">
              <label className="font-label text-label-sm text-on-surface">
                Dasar Penugasan <span className="text-danger">*</span>
              </label>
              {dasarOptions.length > 0 && !isLockedAfterSpt && (
                <select
                  value=""
                  onChange={(e) => {
                    if (e.target.value) {
                      setForm((prev) => ({ ...prev, dasarPenugasan: e.target.value }));
                    }
                  }}
                  className="max-w-[230px] rounded border border-outline bg-background px-2 py-1 font-body text-body-xs text-on-surface"
                >
                  <option value="">Ambil dari Dasar SP TA {plan.tahun}...</option>
                  {dasarOptions.map((d) => (
                    <option key={d.id} value={d.uraian}>
                      {d.nomorUrut}. {d.uraian.slice(0, 55)}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <textarea
              rows={3}
              disabled={isLockedAfterSpt}
              value={form.dasarPenugasan}
              onChange={(e) => setForm((prev) => ({ ...prev, dasarPenugasan: e.target.value }))}
              placeholder="PKPT / Peraturan / Surat Perintah Kepala Daerah..."
              className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface"
            />
          </div>

          <div>
            <label className="block font-label text-label-sm text-on-surface mb-1">
              Tujuan Pengawasan <span className="text-danger">*</span>
            </label>
            <textarea
              rows={3}
              disabled={isLockedAfterSpt}
              value={form.tujuanPengawasan}
              onChange={(e) => setForm((prev) => ({ ...prev, tujuanPengawasan: e.target.value }))}
              placeholder="Uraikan tujuan spesifik yang ingin diuji dan dicapai tim..."
              className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface"
            />
          </div>
        </div>

        {/* Multi Objek Pengawasan / Sasaran dengan Pilihan Kelompok */}
        <div className="rounded-xl border border-outline bg-background/60 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-primary" aria-hidden={true} />
              <span className="font-label text-label-md text-on-surface">
                Kelompok &amp; Daftar Objek Pengawasan ({targets.length} Sasaran)
              </span>
            </div>
            <span className="font-body text-body-xs text-on-surface-variant">
              Bisa memilih lebih dari 1 objek pengawasan
            </span>
          </div>

          {!isLockedAfterSpt && (
            <>
              {/* Kelompok Buttons */}
              <div className="flex flex-wrap items-center gap-1.5">
                {(['Semua', ...AUDITI_CATEGORIES] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedOpdGroup(cat)}
                    className={`px-2.5 py-1 rounded-lg font-label text-label-xs border transition-colors ${
                      selectedOpdGroup === cat
                        ? 'bg-primary text-on-primary border-primary'
                        : 'bg-surface text-on-surface-variant border-outline hover:bg-hover-tint'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
                <select
                  value={selectedMasterOpdId}
                  onChange={(e) => setSelectedMasterOpdId(e.target.value)}
                  className="md:col-span-6 rounded-lg border border-outline bg-surface px-3 py-2 font-body text-body-sm text-on-surface"
                >
                  <option value="">
                    -- Pilih Objek {selectedOpdGroup === 'Semua' ? 'Entitas' : selectedOpdGroup} ({filteredOpdOptions.length}) --
                  </option>
                  {filteredOpdOptions.slice(0, 200).map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.nama} ({o.kategori} · {o.wilayahIrban})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleAddTargetFromMaster}
                  className="md:col-span-2 inline-flex items-center justify-center gap-1 rounded-lg bg-primary text-on-primary font-label text-label-sm px-3 py-2 hover:opacity-95 whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" aria-hidden={true} />
                  Tambah
                </button>
                <input
                  type="text"
                  value={customTargetName}
                  onChange={(e) => setCustomTargetName(e.target.value)}
                  placeholder="Atau input nama objek manual..."
                  className="md:col-span-3 rounded-lg border border-outline bg-surface px-3 py-2 font-body text-body-sm text-on-surface"
                />
                <button
                  type="button"
                  onClick={handleAddCustomTarget}
                  className="md:col-span-1 rounded-lg border border-outline bg-surface hover:bg-hover-tint font-label text-label-sm text-on-surface px-2.5 py-2 whitespace-nowrap"
                >
                  + Manual
                </button>
              </div>
            </>
          )}

          {targets.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {targets.map((t, idx) => (
                <div
                  key={t.id}
                  className="flex items-start justify-between gap-2 rounded-lg border border-outline bg-surface px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="font-label text-label-sm text-on-surface truncate">
                      {idx + 1}. {t.opdName}
                    </p>
                    <p className="font-body text-body-xs text-on-surface-variant truncate">
                      {t.kategoriEntitas || 'OPD'} · {t.alamat || '-'}
                    </p>
                  </div>
                  {!isLockedAfterSpt && targets.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveTarget(t.id)}
                      aria-label={`Hapus objek ${t.opdName}`}
                      className="p-1 rounded text-danger hover:bg-danger-container/50 shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block font-label text-label-sm text-on-surface mb-1">
              Lokasi Pelaksanaan
            </label>
            <input
              type="text"
              disabled={isLockedAfterSpt}
              value={form.lokasi}
              onChange={(e) => setForm((prev) => ({ ...prev, lokasi: e.target.value }))}
              className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface"
            />
          </div>

          <div>
            <label className="block font-label text-label-sm text-on-surface mb-1">
              Biaya Operasional (Rp)
            </label>
            <input
              type="number"
              min={0}
              disabled={isLockedAfterSpt}
              value={form.biayaOperasional}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  biayaOperasional: Math.max(0, Number(e.target.value) || 0),
                }))
              }
              className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface tabular-nums"
            />
            <p className="mt-1 font-body text-body-xs text-on-surface-variant tabular-nums">
              {formatRupiah(form.biayaOperasional)}
            </p>
          </div>

          <div>
            <label className="block font-label text-label-sm text-on-surface mb-1">
              Catatan Revisi / Kontrol Versi DPP
            </label>
            <input
              type="text"
              disabled={isLockedAfterSpt}
              value={form.catatanRevisi}
              onChange={(e) => setForm((prev) => ({ ...prev, catatanRevisi: e.target.value }))}
              placeholder="Ringkasan perubahan tiap versi revisi..."
              className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface"
            />
          </div>
        </div>
      </div>

      {/* Team Builder */}
      <div className="bg-surface border border-outline rounded-xl p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-primary" aria-hidden={true} />
            <h4 className="font-headline text-title-md text-on-surface">
              Susunan Tim Pengawasan ({form.susunanTim.length} Personel)
            </h4>
          </div>
          {!isLockedAfterSpt && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const next = !lintasIrban;
                  setLintasIrban(next);
                  setTeamIrbanFilter(next ? 'Semua' : plan.irban);
                  setSelectedPegawaiId('');
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-label text-label-sm transition-colors ${
                  lintasIrban
                    ? 'bg-primary text-on-primary border-primary'
                    : 'bg-background text-on-surface border-outline hover:bg-hover-tint'
                }`}
              >
                <ArrowLeftRight className="w-4 h-4" aria-hidden={true} />
                Lintas Irban {lintasIrban ? '(Aktif)' : ''}
              </button>

              <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-outline bg-background cursor-pointer">
                <input
                  type="checkbox"
                  checked={filterByRolePosition}
                  onChange={(e) => {
                    setFilterByRolePosition(e.target.checked);
                    setSelectedPegawaiId('');
                  }}
                  className="w-3.5 h-3.5 rounded border-outline text-primary"
                />
                <span className="font-label text-label-xs text-on-surface">
                  Sesuaikan Jabatan Posisi
                </span>
              </label>
            </div>
          )}
        </div>

        {!isLockedAfterSpt && (
          <div className="space-y-2.5 rounded-xl border border-outline/80 bg-background/60 p-3.5">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
              {/* Role first so candidate search adapts to position */}
              <select
                value={selectedRole}
                onChange={(e) => {
                  setSelectedRole(e.target.value as TeamMember['role']);
                  setSelectedPegawaiId('');
                }}
                className="md:col-span-3 rounded-lg border border-outline bg-surface px-3 py-2 font-body text-body-sm text-on-surface"
              >
                {TEAM_ROLE_OPTIONS.map((role) => (
                  <option key={role} value={role}>
                    {role}
                  </option>
                ))}
              </select>

              {/* Irban Picker (locked unless Lintas Irban active) */}
              <select
                disabled={!lintasIrban}
                value={effectiveTeamIrban}
                onChange={(e) => {
                  setTeamIrbanFilter(e.target.value as IrbanCode | 'Semua');
                  setSelectedPegawaiId('');
                }}
                className="md:col-span-3 rounded-lg border border-outline bg-surface px-3 py-2 font-body text-body-sm text-on-surface disabled:opacity-75"
              >
                {lintasIrban && <option value="Semua">Semua Irban</option>}
                {IRBAN_OPTIONS.map((ir) => (
                  <option key={ir} value={ir}>
                    {ir}
                  </option>
                ))}
              </select>

              {/* Name search */}
              <div className="md:col-span-6 relative">
                <Search className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  placeholder={`Cari nama / NIP / jabatan di ${effectiveTeamIrban === 'Semua' ? 'semua Irban' : effectiveTeamIrban}...`}
                  className="w-full rounded-lg border border-outline bg-surface pl-9 pr-3 py-2 font-body text-body-sm text-on-surface"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
              <select
                value={selectedPegawaiId}
                onChange={(e) => setSelectedPegawaiId(e.target.value)}
                className="md:col-span-9 rounded-lg border border-outline bg-surface px-3 py-2 font-body text-body-sm text-on-surface"
              >
                <option value="">
                  -- Pilih Pegawai ({filteredCandidates.length} kandidat sesuai filter) --
                </option>
                {filteredCandidates.map((p) => {
                  const alreadyAdded = isMemberInTeam(p.nip, p.nama);
                  const conflicts = getMemberConflicts(p.nip, p.nama);
                  return (
                    <option key={p.id} value={p.id} disabled={alreadyAdded}>
                      {p.nama} — {p.jabatan} ({p.irban})
                      {alreadyAdded ? ' [Sudah di Tim]' : ''}
                      {conflicts.length > 0 ? ` [Bentrok Jadwal: ${conflicts[0].refNumber}]` : ''}
                    </option>
                  );
                })}
              </select>

              <input
                type="number"
                min={1}
                value={memberDays}
                onChange={(e) => setMemberDays(Math.max(1, Number(e.target.value) || 1))}
                placeholder="Hari"
                title="Jumlah Hari Penugasan"
                className="md:col-span-1 rounded-lg border border-outline bg-surface px-3 py-2 font-body text-body-sm text-on-surface tabular-nums"
              />

              <button
                type="button"
                onClick={handleAddTeamMember}
                className="md:col-span-2 inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary text-on-primary font-label text-label-sm px-3 py-2 hover:opacity-95 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" aria-hidden={true} />
                Tambah Tim
              </button>
            </div>
          </div>
        )}

        {form.susunanTim.length === 0 ? (
          <p className="font-body text-body-sm text-on-surface-variant py-3 text-center border border-dashed border-outline rounded-lg">
            Belum ada personel tim pada DPP ini. Pilih pegawai aktif di atas untuk menyusun tim pengawasan.
          </p>
        ) : (
          <div className="overflow-x-auto border border-outline rounded-lg">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-navy-header text-on-navy-header">
                  <th className="px-3.5 py-2.5 font-label text-label-xs uppercase tracking-wide">
                    Peran Tim
                  </th>
                  <th className="px-3.5 py-2.5 font-label text-label-xs uppercase tracking-wide">
                    Nama &amp; NIP
                  </th>
                  <th className="px-3.5 py-2.5 font-label text-label-xs uppercase tracking-wide">
                    Pangkat / Jabatan
                  </th>
                  <th className="px-3.5 py-2.5 font-label text-label-xs uppercase tracking-wide">
                    Hari Kerja
                  </th>
                  {!isLockedAfterSpt && (
                    <th className="px-3.5 py-2.5 font-label text-label-xs uppercase tracking-wide text-right">
                      Aksi
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-outline bg-background">
                {form.susunanTim.map((member) => {
                  const rowConflicts = getMemberConflicts(member.nip, member.name);
                  return (
                    <tr key={member.id} className="hover:bg-hover-tint">
                      <td className="px-3.5 py-2.5 font-label text-label-sm text-on-surface">
                        {member.role}
                      </td>
                      <td className="px-3.5 py-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="font-label text-label-sm text-on-surface">{member.name}</p>
                          {rowConflicts.length > 0 && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-warning-container text-on-warning-container font-label text-label-xs">
                              Bentrok {rowConflicts.length} Jadwal
                            </span>
                          )}
                        </div>
                        <p className="font-body text-body-xs text-on-surface-variant tabular-nums">
                          NIP. {member.nip}
                        </p>
                      </td>
                      <td className="px-3.5 py-2.5">
                        <p className="font-body text-body-sm text-on-surface">{member.jabatan}</p>
                        <p className="font-body text-body-xs text-on-surface-variant">
                          {member.pangkat}
                        </p>
                      </td>
                      <td className="px-3.5 py-2.5">
                        {isLockedAfterSpt ? (
                          <span className="font-body text-body-sm tabular-nums">{member.days} hari</span>
                        ) : (
                          <input
                            type="number"
                            min={1}
                            value={member.days}
                            onChange={(e) =>
                              handleUpdateMemberDays(member.id, Number(e.target.value))
                            }
                            className="w-20 rounded border border-outline bg-surface px-2 py-1 font-body text-body-sm text-on-surface tabular-nums"
                          />
                        )}
                      </td>
                      {!isLockedAfterSpt && (
                        <td className="px-3.5 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleRemoveTeamMember(member.id)}
                            aria-label={`Hapus ${member.name}`}
                            className="p-1.5 rounded-md text-danger hover:bg-danger-container/50"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Schedule Overlap Notes Panel (Catatan #10) */}
        {teamScheduleConflicts.length > 0 && (
          <div className="rounded-xl border border-warning/60 bg-warning-container/35 p-4 space-y-2">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-warning shrink-0 mt-0.5" aria-hidden={true} />
              <div>
                <p className="font-label text-label-md text-on-surface">
                  Catatan Jadwal Personil Bersamaan pada Tanggal SP Aktif
                </p>
                <p className="font-body text-body-xs text-on-surface-variant">
                  Personel berikut terdaftar pada penugasan / SP aktif lain yang rentang tanggalnya beririsan dengan periode{' '}
                  <strong>
                    {formatDateId(form.periodeMulai)} – {formatDateId(form.periodeSelesai)}
                  </strong>:
                </p>
              </div>
            </div>
            <ul className="space-y-1.5 pl-7">
              {teamScheduleConflicts.map(({ member, conflicts }) => (
                <li key={member.id} className="font-body text-body-xs text-on-surface">
                  <strong>{member.name}</strong> ({member.role}):
                  {conflicts.map((c, idx) => (
                    <span key={`${c.refNumber}-${idx}`} className="block text-on-surface-variant pl-3">
                      • {c.refNumber} — {c.judul} ({c.periode}, Status: {c.status})
                    </span>
                  ))}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
};
