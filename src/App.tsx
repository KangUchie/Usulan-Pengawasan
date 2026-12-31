import React, { useState } from 'react';
import { CheckCircle2, Info, Lock, X } from 'lucide-react';
import { ApipProvider, useApipStore } from './store/useApipStore';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { AssignmentDetailModal } from './components/AssignmentDetailModal';
import { DashboardPage } from './pages/DashboardPage';
import { PkptPage } from './pages/PkptPage';
import { RanwasPage } from './pages/RanwasPage';
import { KendaliMutuPage } from './pages/KendaliMutuPage';
import { DaftarPenugasanPage } from './pages/DaftarPenugasanPage';
import { UsulanPenugasanPage } from './pages/UsulanPenugasanPage';
import { VerifikasiPage } from './pages/VerifikasiPage';
import { GeneratorDokumenPage } from './pages/GeneratorDokumenPage';
import { PersetujuanPage } from './pages/PersetujuanPage';
import { NomorSpPage } from './pages/NomorSpPage';
import { MonitoringPage } from './pages/MonitoringPage';
import { ArsipDigitalPage } from './pages/ArsipDigitalPage';
import { MasterDataPage } from './pages/MasterDataPage';
import { MasterDokumenPage } from './pages/MasterDokumenPage';
import { PengaturanPage } from './pages/PengaturanPage';
import { LoginLandingPage } from './pages/LoginLandingPage';
import { AssignmentRecord } from './types';

const WorkspaceShell: React.FC = () => {
  const {
    activeRoute,
    setActiveRoute,
    activeUser,
    canAccessRoute,
    toast,
    clearToast,
    isAuthenticated,
  } = useApipStore();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [inspected, setInspected] = useState<AssignmentRecord | null>(null);

  if (!isAuthenticated) {
    return (
      <>
        <LoginLandingPage />
        {toast && (
          <div
            role="status"
            className={`fixed bottom-5 right-5 z-50 max-w-md rounded-lg border px-4 py-3 shadow-lg flex items-center gap-3 ${
              toast.variant === 'danger'
                ? 'bg-danger-container border-danger text-on-danger-container'
                : toast.variant === 'info'
                ? 'bg-primary-container border-primary text-on-primary-container'
                : 'bg-success-container border-success text-on-success-container'
            }`}
          >
            {toast.variant === 'info' ? (
              <Info className="w-5 h-5 shrink-0" aria-hidden={true} />
            ) : (
              <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden={true} />
            )}
            <span className="font-body text-body-sm flex-1">{toast.message}</span>
            <button
              type="button"
              onClick={clearToast}
              aria-label="Tutup notifikasi"
              className="p-0.5 rounded hover:bg-surface/60"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
      </>
    );
  }

  const renderContent = () => {
    if (!canAccessRoute(activeRoute)) {
      const isAdminOnly = activeRoute === 'master' || activeRoute === 'pengaturan';
      return (
        <section className="max-w-xl mx-auto my-12 bg-surface border border-outline rounded-xl p-8 text-center shadow-sm space-y-4">
          <div className="w-12 h-12 rounded-full bg-danger-container text-on-danger-container mx-auto flex items-center justify-center">
            <Lock className="w-6 h-6" aria-hidden={true} />
          </div>
          <h2 className="font-headline text-headline-md text-on-surface">Akses Dibatasi</h2>
          <p className="font-body text-body-sm text-on-surface-variant">
            {isAdminOnly
              ? 'Halaman Master Data dan Pengaturan hanya dapat diakses oleh akun Admin.'
              : `Akun Anda (${activeUser.roleLabel}) tidak memiliki izin membuka halaman ini sesuai pengaturan Role & Hak Akses Admin.`}
          </p>
          <button
            type="button"
            onClick={() => setActiveRoute('dashboard')}
            className="inline-flex items-center justify-center px-5 py-2.5 rounded-md bg-primary text-on-primary font-label text-label-sm hover:opacity-95"
          >
            Kembali ke Dashboard
          </button>
        </section>
      );
    }

    switch (activeRoute) {
      case 'dashboard':
        return <DashboardPage onInspect={setInspected} />;
      case 'pkpt':
        return <PkptPage />;
      case 'ranwas':
        return <RanwasPage />;
      case 'kendali-mutu':
        return <KendaliMutuPage />;
      case 'usulan':
        return <UsulanPenugasanPage />;
      case 'daftar':
        return <DaftarPenugasanPage onInspect={setInspected} />;
      case 'verifikasi':
        return <VerifikasiPage onInspect={setInspected} />;
      case 'persetujuan-irban':
        return <PersetujuanPage mode="irban" onInspect={setInspected} />;
      case 'persetujuan-inspektur':
        return <PersetujuanPage mode="inspektur" onInspect={setInspected} />;
      case 'nomor-sp':
        return <NomorSpPage />;
      case 'generator':
        return <GeneratorDokumenPage />;
      case 'monitoring':
        return <MonitoringPage />;
      case 'arsip':
        return <ArsipDigitalPage />;
      case 'master':
        return <MasterDataPage />;
      case 'master-dokumen':
        return <MasterDokumenPage />;
      case 'pengaturan':
        return <PengaturanPage />;
      default:
        return <DashboardPage onInspect={setInspected} />;
    }
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-background text-on-background">
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <Header onOpenMobileMenu={() => setMobileMenuOpen(true)} onInspect={setInspected} />

        <main className="flex-1 p-gutter-md lg:p-gutter-lg">{renderContent()}</main>
      </div>

      {/* Global Toast */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 max-w-md rounded-lg border px-4 py-3 shadow-lg flex items-center gap-3 ${
            toast.variant === 'danger'
              ? 'bg-danger-container border-danger text-on-danger-container'
              : toast.variant === 'info'
              ? 'bg-primary-container border-primary text-on-primary-container'
              : 'bg-success-container border-success text-on-success-container'
          }`}
        >
          {toast.variant === 'info' ? (
            <Info className="w-5 h-5 shrink-0" aria-hidden={true} />
          ) : (
            <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden={true} />
          )}
          <span className="font-body text-body-sm flex-1">{toast.message}</span>
          <button
            type="button"
            onClick={clearToast}
            aria-label="Tutup notifikasi"
            className="p-0.5 rounded hover:bg-surface/60"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Detail Modal */}
      <AssignmentDetailModal assignment={inspected} onClose={() => setInspected(null)} />
    </div>
  );
};

export default function App() {
  return (
    <ApipProvider>
      <WorkspaceShell />
    </ApipProvider>
  );
}
