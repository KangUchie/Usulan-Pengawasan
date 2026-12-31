# Kendali Mutu (KM) Pengawasan (Versi Mandiri)

Paket ini berisi seluruh komponen **Frontend (React + TypeScript + Tailwind CSS)** dan **Backend (Express + penyimpanan JSON lokal)** untuk modul **Kendali Mutu (KM) Pengawasan** (sebelumnya *Kendali Dokumen*), mencakup:
- **Checklist Kelengkapan Dokumen** (Tahap Perencanaan, Pelaksanaan, dan Pelaporan) & KPI real-time
- **Unggah & Version Control** (V1, V2, revisi, dan catatan perubahan)
- **Antrean Reviu (Quality Control Queue)** & Lembar Kendali Reviu berjenjang
- **Persetujuan Formal & Finalisasi (Kunci Status FINAL)**
- **Riwayat Versi & Audit Trail Dokumen**
- **Master Persyaratan Dokumen** (tambah/ubah template dokumen wajib per jenis pengawasan)
- **Pratinjau Dokumen** siap cetak

Seluruh impor internal sudah dibuat mandiri agar dapat langsung diunggah/dipasang ke aplikasi lain tanpa bergantung pada file internal SIKAWAN.

---

## Isi Paket

- `frontend/kendali-mutu-pengawasan/`
  - `index.tsx` — Komponen siap pakai `<KendaliMutuPengawasanModule />`
  - `DocumentControlCenter.tsx` — Halaman utama **Kendali Mutu (KM) Pengawasan**
  - `ReviewQueueView.tsx` — Antrean Reviu Dokumen (Quality Control Queue)
  - `DocumentRequirementsManager.tsx` — Manajemen Master Persyaratan Dokumen
  - `UploadDocumentModal.tsx` — Modal unggah & revisi versi dokumen
  - `ReviewDocumentModal.tsx` — Modal Lembar Kendali Reviu
  - `VersionHistoryModal.tsx` — Modal riwayat versi & catatan reviu
  - `DocumentPreviewModal.tsx` — Modal pratinjau naskah
  - `KmContext.tsx` — Provider Auth & Toast mandiri (dilengkapi Role Switcher opsional)
  - `documentsApi.ts` — Client API mandiri ke `/api/documents/*`
  - `types.ts` — Seluruh definisi tipe TypeScript modul
- `backend/kendali-mutu-pengawasan/`
  - `documentRoutes.ts` — Router Express `/api/documents/*` (termasuk endpoint master)
  - `documentStore.ts` — Penyimpanan JSON lokal mandiri (`data/kendali_mutu_pengawasan_db.json`)
  - `documentAuth.ts` — Middleware otentikasi & `requireRole(...)`
  - `documentSeeds.ts` & `masterSeeds.ts` — Data awal kategori, persyaratan, dokumen demo & penugasan (SPT)
  - `types.ts` — Definisi tipe backend
  - `server.example.ts` — Contoh server Express mandiri
- `package.standalone.json` — Daftar dependensi npm yang dibutuhkan

---

## Cara Memasang ke Aplikasi Lain (3 Langkah)

### 1. Pastikan Dependensi Terpasang
Pastikan aplikasi tujuan sudah memiliki:
- `react`, `react-dom`, `lucide-react`, `express`, dan Tailwind CSS.

### 2. Pasang Backend Express
1. Salin folder `backend/kendali-mutu-pengawasan/` ke folder `server/` di aplikasi tujuan.
2. Di file `server.ts` aplikasi tujuan, mount router:
   ```ts
   import { documentAuthMiddleware } from './kendali-mutu-pengawasan/documentAuth.ts';
   import documentRoutes from './kendali-mutu-pengawasan/documentRoutes.ts';

   app.use(express.json({ limit: '15mb' }));
   app.use('/api/documents', documentAuthMiddleware, documentRoutes);
   ```
   *(Jika aplikasi Anda sudah punya middleware auth yang mengisi `req.currentUser`, `documentAuthMiddleware` otomatis memakainya tanpa menimpa.)*

### 3. Pasang Frontend React
1. Salin folder `frontend/kendali-mutu-pengawasan/` ke `src/modules/kendali-mutu-pengawasan/` di aplikasi tujuan.
2. Tampilkan komponen di halaman/route yang diinginkan:
   ```tsx
   import { KendaliMutuPengawasanModule } from './modules/kendali-mutu-pengawasan';

   export function HalamanKendaliMutu() {
     return (
       <KendaliMutuPengawasanModule
         // Opsional: kirim user yang sedang login dari aplikasi Anda
         // externalUser={{ id: 'u1', username: 'dalnis', name: 'Nama Pejabat', email: '...', role: 'DALNIS' }}
         // showRoleSwitcher={false}
       />
     );
   }
   ```

---

## Integrasi Data Penugasan (SPT) Aplikasi Lain
Secara default, modul memuat contoh penugasan (SPT) dari `data/kendali_mutu_pengawasan_db.json`. Jika ingin menyinkronkan daftar penugasan dari database aplikasi Anda:
```ts
import { documentStore } from './kendali-mutu-pengawasan/documentStore.ts';

documentStore.setExternalAssignments(daftarPenugasanDariAplikasiAnda);
```
