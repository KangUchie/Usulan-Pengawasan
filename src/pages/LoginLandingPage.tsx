import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Minus,
  Moon,
  Search,
  Sun,
  X,
} from 'lucide-react';
import { useApipStore } from '../store/useApipStore';
import {
  PERMISSION_DEFINITIONS,
  UserProfile,
  UserRole,
} from '../types';
import {
  findPegawaiForUser,
  normalizeNip,
  verifyUserPassword,
} from '../utils/userProfilesSync';
import inspekturSumedangImage from '../assets/images/inspektorat_daerah_sumedang.png';
import sumedangHero from '../assets/images/sumedang_civic_hero_1798547980834.jpg';
import msrLogo from '../assets/images/msr_logo_clean_1798536070572.jpg';

const SAMPLE_ROLES: {
  role: UserRole;
  displayName: string;
  summary: string;
}[] = [
  {
    role: 'Admin',
    displayName: 'Admin',
    summary: 'Pengaturan sistem, matriks hak akses, dan pengelolaan pengguna.',
  },
  {
    role: 'Inspektur',
    displayName: 'Inspektur',
    summary: 'Persetujuan akhir penugasan dan pemantauan seluruh wilayah.',
  },
  {
    role: 'Irban',
    displayName: 'Irban',
    summary: 'Verifikasi dan persetujuan tingkat wilayah Inspektur Pembantu.',
  },
  {
    role: 'Pengendali Teknis',
    displayName: 'Pengendali Teknis',
    summary: 'Verifikasi administrasi, supervisi mutu, dan penerbitan Nomor SP.',
  },
  {
    role: 'Ketua Tim',
    displayName: 'Ketua Tim',
    summary: 'Penyusunan usulan penugasan dan pembuatan dokumen audit tim.',
  },
  {
    role: 'Anggota',
    displayName: 'Anggota Tim',
    summary: 'Pemantauan progres lapangan dan akses dokumen penugasan.',
  },
];

const WORKFLOW_STEPS = [
  {
    number: '01.',
    title: 'Usulan Penugasan',
    desc: 'Ketua Tim atau pengusul menyusun daftar entitas auditi, dasar SP, jadwal, dan susunan tim APIP.',
  },
  {
    number: '02.',
    title: 'Verifikasi Administrasi',
    desc: 'Pengendali Teknis memeriksa kelengkapan dokumen, keaktifan pegawai, dan efektivitas jadwal.',
  },
  {
    number: '03.',
    title: 'Persetujuan Berjenjang',
    desc: 'Persetujuan dilakukan secara berurutan oleh Irban Wilayah dan Inspektur Daerah sebelum SP terbit.',
  },
  {
    number: '04.',
    title: 'Nomor SP & Monitoring',
    desc: 'Penerbitan Nomor SP, generator dokumen DOCX otomatis, serta pemantauan batas waktu penugasan.',
  },
];

interface SupervisionStep {
  number: string;
  label: string;
  title: string;
  desc: string;
  isFinal?: boolean;
}

const SUPERVISION_FLOW_STEPS: SupervisionStep[] = [
  {
    number: '01',
    label: 'PROGRAM PKPT',
    title: 'Penyusunan PKPT',
    desc: 'Perencanaan Program Kerja Pengawasan Tahunan berbasis manajemen risiko.',
  },
  {
    number: '02',
    label: 'RENCANA OBJEK',
    title: 'Rencana Objek',
    desc: 'Penetapan sasaran objek pengawasan dan ruang lingkup pemeriksaan.',
  },
  {
    number: '03',
    label: 'PENUGASAN (SPT)',
    title: 'Surat Perintah',
    desc: 'Penerbitan Kartu Penugasan dan Surat Perintah Tugas resmi berjenjang.',
  },
  {
    number: '04',
    label: 'KKA & PENGUJIAN',
    title: 'Pengujian & KKA',
    desc: 'Penyusunan Kertas Kerja Audit dan pengujian substantif di lapangan.',
  },
  {
    number: '05',
    label: 'BUKTI AUDIT',
    title: 'Bukti & Kendali Mutu',
    desc: 'Pengumpulan bukti audit valid serta reviu Kendali Mutu (KM).',
  },
  {
    number: '06',
    label: 'TEMUAN',
    title: 'Rumusan Temuan',
    desc: 'Penyusunan lembar temuan hasil audit dan reviu berjenjang.',
  },
  {
    number: '07',
    label: 'REKOMENDASI',
    title: 'Rekomendasi Perbaikan',
    desc: 'Perumusan rekomendasi konstruktif bagi entitas auditi.',
  },
  {
    number: '08',
    label: 'TINDAK LANJUT',
    title: 'Pemantauan Tindak Lanjut',
    desc: 'Evaluasi dan monitoring pemenuhan tindak lanjut rekomendasi LHP.',
  },
  {
    number: '09',
    label: 'LHP FINAL',
    title: 'Laporan Akhir (LHP)',
    desc: 'Finalisasi dan pengarsipan Laporan Hasil Pengawasan (LHP) ber-BSrE.',
    isFinal: true,
  },
];

function getRoleDisplayLabel(role: UserRole): string {
  return role === 'Anggota' ? 'Anggota Tim' : role;
}

export const LoginLandingPage: React.FC = () => {
  const {
    userProfiles,
    masterPegawai,
    masterOpd,
    assignments,
    rolePermissions,
    settings,
    tahunAnggaran,
    theme,
    toggleTheme,
    loginAsUser,
    updateUserProfile,
    resetUserPassword,
    showToast,
  } = useApipStore();

  const [mode, setMode] = useState<'role' | 'pegawai'>('role');
  const [searchQuery, setSearchQuery] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotAccountId, setForgotAccountId] = useState('');
  const [forgotNipInput, setForgotNipInput] = useState('');
  const [forgotMode, setForgotMode] = useState<'default' | 'custom'>('default');
  const [forgotNewPassword, setForgotNewPassword] = useState('');
  const [forgotConfirmPassword, setForgotConfirmPassword] = useState('');
  const [forgotError, setForgotError] = useState<string | null>(null);

  const representativeByRole = useMemo(() => {
    const map = new Map<UserRole, UserProfile>();
    for (const spec of SAMPLE_ROLES) {
      const match = userProfiles.find((u) => u.role === spec.role);
      if (match) map.set(spec.role, match);
    }
    return map;
  }, [userProfiles]);

  const [selectedRole, setSelectedRole] = useState<UserRole>('Admin');
  const [selectedPegawaiUserId, setSelectedPegawaiUserId] = useState<string>(
    () => userProfiles[0]?.id || ''
  );

  const selectedRoleAccount = representativeByRole.get(selectedRole) || userProfiles[0];

  const filteredPegawaiUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return userProfiles
      .map((user) => ({
        user,
        pegawai: findPegawaiForUser(user, masterPegawai),
      }))
      .filter(({ user, pegawai }) => {
        if (!q) return true;
        return (
          user.name.toLowerCase().includes(q) ||
          user.nip.toLowerCase().includes(q) ||
          user.roleLabel.toLowerCase().includes(q) ||
          (pegawai?.jabatan || '').toLowerCase().includes(q) ||
          (user.irban || '').toLowerCase().includes(q)
        );
      });
  }, [masterPegawai, searchQuery, userProfiles]);

  const activePegawaiUser = useMemo(
    () =>
      userProfiles.find((u) => u.id === selectedPegawaiUserId) ||
      filteredPegawaiUsers[0]?.user ||
      userProfiles[0],
    [filteredPegawaiUsers, selectedPegawaiUserId, userProfiles]
  );

  const targetAccount = mode === 'role' ? selectedRoleAccount : activePegawaiUser;

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetAccount) return;
    if (!passwordInput.trim()) {
      setLoginError('Masukkan password untuk melanjutkan (password default adalah NIP).');
      return;
    }
    if (!verifyUserPassword(targetAccount, passwordInput)) {
      setLoginError(
        'Password tidak sesuai. Gunakan password default NIP atau klik "Lupa Password?".'
      );
      return;
    }
    setLoginError(null);
    loginAsUser(targetAccount.id);
  };

  const openForgotModal = () => {
    setForgotAccountId(targetAccount?.id || userProfiles[0]?.id || '');
    setForgotNipInput('');
    setForgotMode('default');
    setForgotNewPassword('');
    setForgotConfirmPassword('');
    setForgotError(null);
    setForgotOpen(true);
  };

  const handleForgotSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const account = userProfiles.find((u) => u.id === forgotAccountId);
    if (!account) {
      setForgotError('Pilih akun pengguna terlebih dahulu.');
      return;
    }
    const enteredNip = normalizeNip(forgotNipInput);
    const actualNip = normalizeNip(account.nip);
    if (!enteredNip || enteredNip !== actualNip) {
      setForgotError('NIP yang Anda masukkan tidak cocok dengan akun yang dipilih.');
      return;
    }
    if (forgotMode === 'default') {
      resetUserPassword(account.id);
      setPasswordInput(account.nip.trim());
      setLoginError(null);
      setForgotOpen(false);
      return;
    }
    const nextPwd = forgotNewPassword.trim();
    if (nextPwd.length < 4) {
      setForgotError('Password baru minimal 4 karakter.');
      return;
    }
    if (nextPwd !== forgotConfirmPassword.trim()) {
      setForgotError('Konfirmasi password baru tidak sama.');
      return;
    }
    updateUserProfile(account.id, { password: nextPwd });
    setPasswordInput(nextPwd);
    setLoginError(null);
    setForgotOpen(false);
    showToast(`Password akun ${account.name} berhasil diperbarui. Silakan masuk.`, 'success');
  };

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const activeAssignmentCount = assignments.filter((a) => a.status !== 'Selesai').length;
  const activePegawaiCount = masterPegawai.filter((p) => p.aktif).length;

  return (
    <div className="min-h-screen flex flex-col bg-background text-on-background">
      {/* Top Bar — 3 clean single-line zones */}
      <header className="sticky top-0 z-30 border-b border-outline bg-surface/95 backdrop-blur-sm">
        <div className="max-w-[1280px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#login-panel"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="font-headline text-[17px] font-bold tracking-tight text-on-surface whitespace-nowrap shrink-0"
          >
            Penugasan APIP Sumedang
          </a>

          <nav
            aria-label="Navigasi utama"
            className="hidden md:flex items-center gap-6 text-[14px] font-medium text-on-surface-variant"
          >
            <button
              type="button"
              onClick={() => scrollToSection('alur')}
              className="hover:text-on-surface hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Alur Kerja
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('login-panel')}
              className="hover:text-on-surface hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Pilih Peran
            </button>
          </nav>

          <button
            type="button"
            onClick={() => scrollToSection('login-panel')}
            className="px-4 py-2 rounded-md bg-primary text-on-primary text-[13px] font-semibold hover:opacity-95 transition-opacity whitespace-nowrap shrink-0"
          >
            Masuk Sistem
          </button>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Split Section */}
        <section className="max-w-[1280px] mx-auto px-6 py-10 lg:py-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
            {/* Left Column: Heading + Interactive Role Login Panel */}
            <div className="lg:col-span-6 flex flex-col justify-between gap-6">
              <div className="flex flex-col gap-3">
                <p className="text-[13px] font-medium text-on-surface-variant">
                  {settings.instansi} <span aria-hidden="true">·</span> Tahun Anggaran{' '}
                  <span className="tabular-nums">{tahunAnggaran}</span>
                </p>
                <h1 className="font-headline text-[clamp(2rem,3.4vw,2.9rem)] leading-[1.12] tracking-[-0.02em] font-bold text-on-surface text-balance">
                  Sistem Penugasan &amp; Pengawasan APIP
                </h1>
                <p className="text-[15px] leading-[1.6] text-on-surface-variant max-w-[54ch]">
                  Masuk sesuai peran Anda untuk mengelola usulan penugasan, verifikasi administrasi,
                  persetujuan berjenjang, penerbitan Nomor SP, hingga pemantauan lapangan.
                </p>
              </div>

              {/* Role-Based Login Card (Single elevation) */}
              <form
                id="login-panel"
                onSubmit={handleLogin}
                className="bg-surface border border-outline rounded-lg p-5 sm:p-6 flex flex-col gap-4 scroll-mt-24"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="font-headline text-[16px] font-bold text-on-surface">
                    Pilih Akses Masuk
                  </h2>
                  <div
                    role="tablist"
                    aria-label="Metode pilih akun"
                    className="inline-flex items-center gap-1 p-1 rounded-md bg-background border border-outline"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mode === 'role'}
                      onClick={() => setMode('role')}
                      className={`px-3 py-1.5 text-[12px] font-semibold rounded transition-colors whitespace-nowrap shrink-0 ${
                        mode === 'role'
                          ? 'bg-surface text-on-surface shadow-sm'
                          : 'text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      Contoh per Role
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mode === 'pegawai'}
                      onClick={() => setMode('pegawai')}
                      className={`px-3 py-1.5 text-[12px] font-semibold rounded transition-colors whitespace-nowrap shrink-0 ${
                        mode === 'pegawai'
                          ? 'bg-surface text-on-surface shadow-sm'
                          : 'text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      Pegawai APIP
                    </button>
                  </div>
                </div>

                {mode === 'role' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {SAMPLE_ROLES.map((spec) => {
                      const account = representativeByRole.get(spec.role);
                      const permCount = (rolePermissions[spec.role] || []).length;
                      const isSelected = selectedRole === spec.role;
                      return (
                        <button
                          key={spec.role}
                          type="button"
                          onClick={() => {
                            setSelectedRole(spec.role);
                            setPasswordInput('');
                            setLoginError(null);
                          }}
                          aria-pressed={isSelected}
                          className={`text-left p-3 rounded-md border transition-colors flex flex-col gap-1 min-h-[78px] ${
                            isSelected
                              ? 'border-primary bg-primary-container/50 text-on-surface'
                              : 'border-outline bg-background/60 hover:bg-hover-tint text-on-surface'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[14px] font-semibold text-on-surface truncate">
                              {spec.displayName}
                            </span>
                            <span className="text-[11px] font-mono tabular-nums text-on-surface-variant shrink-0">
                              {permCount}/{PERMISSION_DEFINITIONS.length} izin
                            </span>
                          </div>
                          <span className="text-[12px] text-on-surface-variant truncate">
                            {account ? account.name : 'Akun belum ditetapkan'}
                          </span>
                          <span className="text-[11px] leading-[1.35] text-on-surface-variant line-clamp-1">
                            {spec.summary}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="flex flex-col gap-2.5">
                    <div className="relative">
                      <Search
                        className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden={true}
                      />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Cari nama pegawai, NIP, jabatan, atau role..."
                        className="w-full h-10 pl-9 pr-3 rounded-md border border-outline bg-background text-[13px] text-on-surface"
                      />
                    </div>
                    <div className="max-h-[252px] overflow-y-auto flex flex-col gap-1.5 pr-1">
                      {filteredPegawaiUsers.length === 0 ? (
                        <div className="py-6 text-center text-[13px] text-on-surface-variant">
                          Pegawai tidak ditemukan.
                        </div>
                      ) : (
                        filteredPegawaiUsers.map(({ user, pegawai }) => {
                          const isSelected = activePegawaiUser?.id === user.id;
                          return (
                            <button
                              key={user.id}
                              type="button"
                              onClick={() => {
                                setSelectedPegawaiUserId(user.id);
                                setPasswordInput('');
                                setLoginError(null);
                              }}
                              aria-pressed={isSelected}
                              className={`w-full text-left px-3 py-2.5 rounded-md border transition-colors flex items-center justify-between gap-3 ${
                                isSelected
                                  ? 'border-primary bg-primary-container/50'
                                  : 'border-outline bg-background/60 hover:bg-hover-tint'
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="text-[13px] font-semibold text-on-surface truncate">
                                  {user.name}
                                </div>
                                <div className="text-[11px] text-on-surface-variant truncate tabular-nums">
                                  <span className="font-mono">{user.nip}</span>
                                  <span aria-hidden="true"> · </span>
                                  <span>{pegawai ? pegawai.jabatan : 'Administrator Sistem'}</span>
                                </div>
                              </div>
                              <div className="text-right shrink-0">
                                <div className="text-[12px] font-semibold text-primary whitespace-nowrap">
                                  {getRoleDisplayLabel(user.role)}
                                </div>
                                <div className="text-[11px] text-on-surface-variant whitespace-nowrap">
                                  {user.irban || 'Seluruh Wilayah'}
                                </div>
                              </div>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}

                {targetAccount && (
                  <div className="pt-3 border-t border-outline flex flex-col gap-3">
                    <div className="text-[12px] text-on-surface-variant flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span>Masuk sebagai</span>
                      <strong className="text-on-surface">{targetAccount.name}</strong>
                      <span aria-hidden="true">·</span>
                      <span>{targetAccount.roleLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {(rolePermissions[targetAccount.role] || []).length}/
                        {PERMISSION_DEFINITIONS.length} izin aktif
                      </span>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="login-password-input"
                          className="text-[12px] font-semibold text-on-surface"
                        >
                          Password
                        </label>
                        <button
                          type="button"
                          onClick={openForgotModal}
                          className="inline-flex items-center gap-1 text-[12px] font-semibold text-primary hover:underline underline-offset-2"
                        >
                          <KeyRound className="w-3.5 h-3.5" aria-hidden={true} />
                          <span>Lupa Password?</span>
                        </button>
                      </div>
                      <div className="relative">
                        <input
                          id="login-password-input"
                          type={showPassword ? 'text' : 'password'}
                          value={passwordInput}
                          onChange={(e) => {
                            setPasswordInput(e.target.value);
                            if (loginError) setLoginError(null);
                          }}
                          placeholder="Masukkan password (default: NIP)"
                          autoComplete="current-password"
                          className="w-full h-11 pl-3.5 pr-11 rounded-md border border-outline bg-background text-[14px] text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                          className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 inline-flex items-center justify-center rounded text-on-surface-variant hover:text-on-surface hover:bg-hover-tint"
                        >
                          {showPassword ? (
                            <EyeOff className="w-4 h-4" aria-hidden={true} />
                          ) : (
                            <Eye className="w-4 h-4" aria-hidden={true} />
                          )}
                        </button>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[11px] text-on-surface-variant">
                        <span>Password default adalah NIP pegawai.</span>
                      </div>
                      {loginError && (
                        <div
                          role="alert"
                          className="rounded-md border border-danger bg-danger-container/50 text-on-danger-container px-3 py-2 text-[12px]"
                        >
                          {loginError}
                        </div>
                      )}
                    </div>

                    <button
                      type="submit"
                      className="w-full min-h-[44px] px-5 py-2.5 rounded-md bg-primary text-on-primary text-[14px] font-semibold hover:opacity-95 transition-opacity inline-flex items-center justify-center gap-2 whitespace-nowrap"
                    >
                      <span>
                        Masuk sebagai{' '}
                        {mode === 'role'
                          ? getRoleDisplayLabel(selectedRole)
                          : targetAccount.name}
                      </span>
                      <ArrowRight className="w-4 h-4 shrink-0" aria-hidden={true} />
                    </button>
                  </div>
                )}

                <p className="text-[12px] text-on-surface-variant leading-relaxed">
                  Daftar contoh hak akses sementara dapat langsung digunakan untuk simulasi peran.
                  Pembagian role pegawai dan izin fitur dapat diubah oleh Admin pada menu Pengaturan.
                </p>
              </form>
            </div>

            {/* Right Column: Civic Architectural Visual */}
            <div className="lg:col-span-6 relative rounded-lg overflow-hidden border border-outline bg-gradient-to-br from-[#101B3D] via-[#1C336B] to-[#2457D6] min-h-[320px] lg:min-h-[540px] flex flex-col justify-end">
              <img
                src={inspekturSumedangImage}
                alt="Gedung Kantor Inspektorat Daerah Kabupaten Sumedang"
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover object-center"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#0B1224]/92 via-[#101B3D]/35 to-transparent"
              />

              {/* Subtle Top Institutional Mark */}
              <div className="absolute top-5 left-5 right-5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  {settings.logoAplikasiDataUrl ? (
                    <div className="w-10 h-10 rounded-md bg-surface/95 p-1 flex items-center justify-center shadow-sm">
                      <img
                        src={settings.logoAplikasiDataUrl}
                        alt="Logo Inspektorat Daerah Kabupaten Sumedang"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain"
                      />
                    </div>
                  ) : (
                    <div className="w-10 h-10 rounded-md bg-[#101B3D]/80 backdrop-blur-sm border border-white/20 text-white flex items-center justify-center">
                      <Building2 className="w-5 h-5" aria-hidden={true} />
                    </div>
                  )}
                  <span className="text-[13px] font-semibold text-white drop-shadow-sm">
                    Pemerintah Kabupaten Sumedang
                  </span>
                </div>
              </div>

              {/* Bottom Live Workspace Facts (Real Store Data) */}
              <div className="relative z-10 p-6 lg:p-8 flex flex-col gap-5 text-white">
                <div className="max-w-lg">
                  <h2 className="font-headline text-[22px] lg:text-[26px] font-bold leading-snug text-balance">
                    Tata kelola pengawasan daerah yang tertib, transparan, dan terintegrasi.
                  </h2>
                </div>
                <div className="grid grid-cols-3 gap-4 pt-5 border-t border-white/20">
                  <div>
                    <div className="font-headline text-[26px] lg:text-[30px] font-bold leading-none tabular-nums">
                      {activeAssignmentCount}
                    </div>
                    <div className="mt-1.5 text-[12px] text-white/80">Penugasan aktif</div>
                  </div>
                  <div>
                    <div className="font-headline text-[26px] lg:text-[30px] font-bold leading-none tabular-nums">
                      {activePegawaiCount}
                    </div>
                    <div className="mt-1.5 text-[12px] text-white/80">Pegawai APIP</div>
                  </div>
                  <div>
                    <div className="font-headline text-[26px] lg:text-[30px] font-bold leading-none tabular-nums">
                      {masterOpd.length}
                    </div>
                    <div className="mt-1.5 text-[12px] text-white/80">Entitas auditi</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section 01: Workflow */}
        <section id="alur" className="border-t border-outline bg-surface scroll-mt-16">
          <div className="max-w-[1280px] mx-auto px-6 py-12 lg:py-16 flex flex-col gap-8">
            <div className="max-w-2xl flex flex-col gap-2">
              <p className="text-[13px] font-semibold text-primary">01. Alur Kerja</p>
              <h2 className="font-headline text-[24px] lg:text-[28px] font-bold tracking-tight text-on-surface text-balance">
                Dari usulan penugasan hingga arsip digital dalam satu rangkaian kerja
              </h2>
            </div>

            <div
              role="region"
              aria-label="Alur Pengawasan dari Program PKPT hingga LHP Final"
              className="rounded-2xl bg-gradient-to-br from-[#0B132B] via-[#1C2541] to-[#0B132B] border border-white/15 p-6 lg:p-8 overflow-x-auto shadow-xl"
            >
              <div className="min-w-max flex items-center justify-between gap-3 py-2">
                {SUPERVISION_FLOW_STEPS.map((step, idx) => (
                  <React.Fragment key={step.label}>
                    <div
                      className={`group relative flex flex-col items-center p-3 rounded-xl border transition-all duration-200 select-none ${
                        step.isFinal
                          ? 'bg-[#1565FF] border-[#3B82F6] text-white shadow-[0_0_25px_rgba(21,101,255,0.5)] scale-105'
                          : 'bg-[#1E293B]/90 border-white/10 text-slate-200 hover:border-primary/50 hover:bg-[#1E293B]'
                      }`}
                      style={{ minWidth: '130px', maxWidth: '150px' }}
                    >
                      <div className="flex items-center justify-between w-full mb-1.5">
                        <span
                          className={`font-mono text-[10px] px-1.5 py-0.5 rounded ${
                            step.isFinal
                              ? 'bg-white/20 text-white font-bold'
                              : 'bg-white/10 text-slate-300'
                          }`}
                        >
                          {step.number}
                        </span>
                        {step.isFinal && (
                          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                        )}
                      </div>
                      <span className="font-mono text-[11px] font-bold tracking-wider text-center line-clamp-1 mb-1">
                        {step.label}
                      </span>
                      <span className="font-body text-[11px] text-slate-300/80 text-center line-clamp-2 leading-tight">
                        {step.title}
                      </span>
                    </div>

                    {idx < SUPERVISION_FLOW_STEPS.length - 1 && (
                      <div aria-hidden="true" className="flex items-center justify-center px-1 text-slate-400 shrink-0">
                        <div className="w-6 h-0.5 bg-gradient-to-r from-slate-600 to-slate-400 relative flex items-center justify-end">
                          <ArrowRight className="w-3.5 h-3.5 text-slate-300 -mr-1" />
                        </div>
                      </div>
                    )}
                  </React.Fragment>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 pt-4">
              {SUPERVISION_FLOW_STEPS.map((step) => (
                <article
                  key={step.number}
                  className={`rounded-xl border p-5 flex flex-col gap-2.5 transition-shadow hover:shadow-md ${
                    step.isFinal
                      ? 'bg-primary-container/20 border-primary/40'
                      : 'bg-surface border-outline'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[13px] font-bold text-primary tabular-nums">
                      {step.number}.
                    </span>
                    <span
                      className={`font-label text-[11px] px-2 py-0.5 rounded ${
                        step.isFinal
                          ? 'bg-primary text-on-primary font-bold'
                          : 'bg-background text-on-surface-variant border border-outline'
                      }`}
                    >
                      {step.label}
                    </span>
                  </div>
                  <h3 className="font-headline text-[17px] font-bold text-on-surface">
                    {step.title}
                  </h3>
                  <p className="text-[13px] leading-[1.6] text-on-surface-variant">{step.desc}</p>
                </article>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Deep Navy Footer */}
      <footer className="bg-sidebar text-on-sidebar border-t border-white/10">
        <div className="max-w-[1280px] mx-auto px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="flex flex-col gap-1 text-center sm:text-left">
            <div className="font-headline text-[15px] font-bold text-white">
              {settings.instansi}
            </div>
            <div className="text-[12px] text-white/70">{settings.alamatInstansi}</div>
            <div className="text-[12px] text-white/60">
              {settings.telepon} <span aria-hidden="true">·</span> {settings.email}
            </div>
          </div>

          <div className="flex items-center gap-6 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-md border border-white/20 text-[12px] font-semibold text-white hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
              aria-label={theme === 'dark' ? 'Ubah ke Mode Siang' : 'Ubah ke Mode Malam'}
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="w-4 h-4 text-warning" aria-hidden={true} />
                  <span>Siang</span>
                </>
              ) : (
                <>
                  <Moon className="w-4 h-4" aria-hidden={true} />
                  <span>Malam</span>
                </>
              )}
            </button>
            <img
              src={msrLogo}
              alt="MSR - Kang Uchie"
              referrerPolicy="no-referrer"
              className="h-10 w-auto object-contain mix-blend-lighten select-none"
            />
          </div>
        </div>
      </footer>

      {/* Modal Lupa Password */}
      {forgotOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-sidebar/60 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="forgot-password-title"
          onClick={() => setForgotOpen(false)}
        >
          <form
            onSubmit={handleForgotSubmit}
            onClick={(e) => e.stopPropagation()}
            className="bg-surface rounded-lg border border-outline shadow-xl w-full max-w-md flex flex-col overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-outline flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-md bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
                  <KeyRound className="w-4 h-4" aria-hidden={true} />
                </div>
                <div>
                  <h3
                    id="forgot-password-title"
                    className="font-headline text-[16px] font-bold text-on-surface"
                  >
                    Lupa Password
                  </h3>
                  <p className="text-[12px] text-on-surface-variant">
                    Verifikasi NIP untuk reset ke default atau buat password baru.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setForgotOpen(false)}
                aria-label="Tutup dialog lupa password"
                className="p-1 rounded hover:bg-hover-tint"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 flex flex-col gap-3.5">
              {forgotError && (
                <div
                  role="alert"
                  className="rounded-md border border-danger bg-danger-container/50 text-on-danger-container px-3 py-2 text-[12px]"
                >
                  {forgotError}
                </div>
              )}

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Pilih Akun Pengguna
                </span>
                <select
                  value={forgotAccountId}
                  onChange={(e) => {
                    setForgotAccountId(e.target.value);
                    setForgotError(null);
                  }}
                  className="h-10 px-3 rounded border border-outline bg-background text-[13px] text-on-surface"
                >
                  {userProfiles.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({getRoleDisplayLabel(u.role)})
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Verifikasi NIP Terdaftar
                </span>
                <input
                  type="text"
                  value={forgotNipInput}
                  onChange={(e) => {
                    setForgotNipInput(e.target.value);
                    setForgotError(null);
                  }}
                  placeholder="Masukkan NIP lengkap akun tersebut"
                  className="h-10 px-3 rounded border border-outline bg-background font-mono text-[13px] text-on-surface"
                />
              </label>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setForgotMode('default');
                    setForgotError(null);
                  }}
                  className={`px-3 py-2 rounded border text-[12px] font-semibold transition-colors ${
                    forgotMode === 'default'
                      ? 'border-primary bg-primary-container/50 text-on-primary-container'
                      : 'border-outline bg-background text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  Reset ke NIP
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setForgotMode('custom');
                    setForgotError(null);
                  }}
                  className={`px-3 py-2 rounded border text-[12px] font-semibold transition-colors ${
                    forgotMode === 'custom'
                      ? 'border-primary bg-primary-container/50 text-on-primary-container'
                      : 'border-outline bg-background text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  Password Baru
                </button>
              </div>

              {forgotMode === 'custom' ? (
                <div className="flex flex-col gap-2.5">
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-on-surface-variant">
                      Password Baru
                    </span>
                    <input
                      type="password"
                      value={forgotNewPassword}
                      onChange={(e) => {
                        setForgotNewPassword(e.target.value);
                        setForgotError(null);
                      }}
                      placeholder="Minimal 4 karakter"
                      className="h-10 px-3 rounded border border-outline bg-background text-[13px] text-on-surface"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-on-surface-variant">
                      Ulangi Password Baru
                    </span>
                    <input
                      type="password"
                      value={forgotConfirmPassword}
                      onChange={(e) => {
                        setForgotConfirmPassword(e.target.value);
                        setForgotError(null);
                      }}
                      placeholder="Ketik ulang password baru"
                      className="h-10 px-3 rounded border border-outline bg-background text-[13px] text-on-surface"
                    />
                  </label>
                </div>
              ) : (
                <p className="rounded-md border border-outline bg-background px-3 py-2 text-[12px] text-on-surface-variant">
                  Password akun akan dikembalikan ke password default yaitu <strong>NIP</strong>{' '}
                  terdaftar.
                </p>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-outline bg-background flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setForgotOpen(false)}
                className="px-4 py-2 rounded border border-outline bg-surface font-label text-label-sm hover:bg-hover-tint"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded bg-primary text-on-primary font-label text-label-sm hover:opacity-95"
              >
                {forgotMode === 'default' ? 'Reset ke Default (NIP)' : 'Simpan Password Baru'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
