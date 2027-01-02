import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function cleanText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

const PIA_SECTIONS_SCHEMA = {
  type: 'object',
  properties: {
    headerTitle: { type: 'string' },
    openingText: { type: 'string' },
    closingNote: { type: 'string' },
    sections: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          key: { type: 'string' },
          label: { type: 'string' },
          content: { type: 'string' },
        },
        required: ['key', 'label', 'content'],
      },
    },
    formSuggestion: {
      type: 'object',
      properties: {
        sasaranStrategis: { type: 'string' },
        areaFokus: { type: 'string' },
        ruangLingkup: { type: 'string' },
        kriteriaEvaluasi: { type: 'string' },
        metodologi: { type: 'string' },
        kebutuhanSumberDaya: { type: 'string' },
      },
      required: [
        'sasaranStrategis',
        'areaFokus',
        'ruangLingkup',
        'kriteriaEvaluasi',
        'metodologi',
        'kebutuhanSumberDaya',
      ],
    },
  },
  required: ['headerTitle', 'openingText', 'closingNote', 'sections', 'formSuggestion'],
};

const DPP_SECTIONS_SCHEMA = {
  type: 'object',
  properties: {
    headerTitle: { type: 'string' },
    openingText: { type: 'string' },
    closingNote: { type: 'string' },
    sections: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          key: { type: 'string' },
          label: { type: 'string' },
          content: { type: 'string' },
        },
        required: ['key', 'label', 'content'],
      },
    },
    formSuggestion: {
      type: 'object',
      properties: {
        tujuanPengawasan: { type: 'string' },
        dasarPenugasan: { type: 'string' },
        catatanRevisi: { type: 'string' },
      },
      required: ['tujuanPengawasan', 'dasarPenugasan', 'catatanRevisi'],
    },
  },
  required: ['headerTitle', 'openingText', 'closingNote', 'sections', 'formSuggestion'],
};

app.post('/api/gemini/draft-doc', async (req, res) => {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const docType = body.docType === 'PIA' || body.docType === 'DPP' ? body.docType : null;
    if (!docType) {
      res.status(400).json({ error: 'Jenis dokumen harus berupa "PIA" atau "DPP".' });
      return;
    }

    const judul = cleanText(body.judul, 300);
    const opdNama = cleanText(body.opdNama, 200);
    const jenisPenugasan = cleanText(body.jenisPenugasan, 120) || 'Audit';
    const instruksiTambahan = cleanText(body.instruksiTambahan, 800);
    const tahun =
      typeof body.tahun === 'number' && body.tahun >= 2020 && body.tahun <= 2040
        ? body.tahun
        : new Date().getFullYear();

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Layanan AI belum dikonfigurasi. Pastikan GEMINI_API_KEY telah diatur di panel Settings > Secrets.',
      });
      return;
    }

    const systemInstruction =
      'Anda adalah Auditor Madya senior pada Inspektorat Daerah Kabupaten Sumedang yang ahli menyusun dokumen perencanaan pengawasan (PIA dan DPP) sesuai Standar Audit Intern Pemerintah Indonesia (SAIPI), PP 60/2008 tentang SPIP, dan tata naskah dinas resmi Pemerintah Daerah Kabupaten Sumedang. Gunakan bahasa Indonesia formal, ringkas, operasional, dan siap pakai pada dokumen Word (.docx). Keluarkan hanya JSON valid sesuai skema.';

    const promptText =
      docType === 'PIA'
        ? [
            `Susun materi resmi Dokumen PIA (Nota Dinas PIA + Laporan Hasil Telaah Pengembangan Informasi Awal) Inspektorat Daerah Kabupaten Sumedang Tahun Anggaran ${tahun}.`,
            judul ? `Topik / Rencana Penugasan: ${judul}` : 'Topik: Template standar umum penugasan pengawasan daerah.',
            opdNama ? `Perangkat Daerah / Auditi: ${opdNama}` : 'Perangkat Daerah / Auditi: [Nama Perangkat Daerah / Entitas]',
            `Jenis Pengawasan: ${jenisPenugasan}`,
            instruksiTambahan ? `Arahan / Konteks Tambahan: ${instruksiTambahan}` : '',
            'Wajib kembalikan array "sections" dengan key EXACT berikut:',
            '1. key: "nd_isu", label: "1.a Identifikasi Isu / Permasalahan"',
            '2. key: "nd_dasar", label: "1.b Dasar Aduan / Permintaan"',
            '3. key: "nd_klien", label: "1.d Informasi Klien (Tupoksi, Proses Bisnis, Sastra, Mandat)"',
            '4. key: "nd_risiko", label: "1.e Risiko Klien / Proses Bisnis / Fokus Pengawasan"',
            '5. key: "nd_hasil_sebelumnya", label: "1.f Hasil Pengawasan Sebelumnya"',
            '6. key: "nd_data_lain", label: "1.g Data & Informasi Lain yang Relevan"',
            '7. key: "nd_kriteria_adm", label: "2.a Penilaian Aspek Administratif & Standar"',
            '8. key: "nd_kriteria_substantif", label: "2.b Penilaian Aspek Substantif & Kesiapan SDM"',
            '9. key: "nd_usulan", label: "3. Usulan Rencana Tindak (Nota Dinas)"',
            '10. key: "lht_dasar", label: "LHT A. Dasar Telaah"',
            '11. key: "lht_sasaran_ruang_lingkup", label: "LHT B. Sasaran dan Ruang Lingkup"',
            '12. key: "lht_fokus_hipotesis", label: "LHT C.2 Informasi Fokus & Hipotesis Awal"',
            '13. key: "lht_kak_penjaminan", label: "LHT C.4 Desain Kerangka Acuan Kerja Penjaminan Kualitas"',
            '14. key: "lht_simpulan", label: "LHT D. Simpulan dan Usulan Tindak Lanjut"',
            'Juga isi "formSuggestion" (sasaranStrategis, areaFokus, ruangLingkup, kriteriaEvaluasi, metodologi, kebutuhanSumberDaya) secara operasional dan spesifik.',
          ]
            .filter(Boolean)
            .join('\n')
        : [
            `Susun materi resmi Dokumen DPP (Desain Penugasan Pengawasan) Inspektorat Daerah Kabupaten Sumedang Tahun Anggaran ${tahun}.`,
            judul ? `Nama Penugasan: ${judul}` : 'Nama Penugasan: Template standar umum desain penugasan pengawasan daerah.',
            opdNama ? `Perangkat Daerah / Entitas: ${opdNama}` : 'Perangkat Daerah / Entitas: [Nama Perangkat Daerah / Entitas]',
            `Jenis Pengawasan: ${jenisPenugasan}`,
            instruksiTambahan ? `Arahan / Konteks Tambahan: ${instruksiTambahan}` : '',
            'Wajib kembalikan array "sections" dengan key EXACT berikut:',
            '1. key: "dpp_hasil_diharapkan", label: "B. Informasi Hasil Pengawasan yang Diharapkan"',
            '2. key: "dpp_strategi", label: "C.1 Strategi Perangkat Daerah / Entitas"',
            '3. key: "dpp_tujuan", label: "C.2 Tujuan & Indikator Kinerja Entitas"',
            '4. key: "dpp_proses_bisnis", label: "C.3 Proses Bisnis Utama"',
            '5. key: "dpp_risiko_entitas", label: "C.4 Risiko Perangkat Daerah / Entitas"',
            '6. key: "dpp_fokus_lokus_tempus", label: "D. Fokus, Lokus dan Tempus Penugasan"',
            '7. key: "dpp_kompetensi", label: "E. Kompetensi Tim yang Dibutuhkan"',
            '8. key: "dpp_risiko_mitigasi", label: "F.1 Risiko Penugasan & Strategi Mitigasi (format: Risiko => Mitigasi per baris)"',
            '9. key: "dpp_batasan", label: "F.2 Batasan Tanggung Jawab Tim Pengawasan"',
            '10. key: "dpp_metodologi", label: "G.1 Metodologi Pengawasan"',
            '11. key: "dpp_tujuan_tentatif", label: "G.2 Tujuan Tentatif (TAO / TRO / TEO / TMO)"',
            'Juga isi "formSuggestion" (tujuanPengawasan, dasarPenugasan, catatanRevisi) secara operasional.',
          ]
            .filter(Boolean)
            .join('\n');

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: systemInstruction,
      input: promptText,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: docType === 'PIA' ? PIA_SECTIONS_SCHEMA : DPP_SECTIONS_SCHEMA,
      },
    });

    let rawText = interaction.output_text?.trim() || '';
    if (!rawText && Array.isArray((interaction as { steps?: unknown[] }).steps)) {
      const steps = (interaction as { steps?: Array<Record<string, unknown>> }).steps || [];
      for (const step of steps) {
        const content = step?.content;
        if (typeof content === 'string' && content.trim()) {
          rawText = content.trim();
        } else if (Array.isArray(content)) {
          const joined = content
            .map((part) => {
              if (typeof part === 'string') return part;
              if (part && typeof part === 'object' && 'text' in part) {
                return String((part as { text?: unknown }).text || '');
              }
              return '';
            })
            .join('')
            .trim();
          if (joined) rawText = joined;
        }
      }
    }
    if (!rawText) {
      res.status(502).json({ error: 'Model AI tidak mengembalikan konten. Silakan coba lagi.' });
      return;
    }

    const cleanedJson = rawText
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();

    let parsed: unknown;
    try {
      parsed = JSON.parse(cleanedJson);
    } catch {
      res.status(502).json({ error: 'Format respons AI tidak valid. Silakan coba ulang.' });
      return;
    }

    res.json({ ok: true, docType, data: parsed });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Terjadi kesalahan saat menghubungi layanan AI.';
    console.error('[gemini/draft-doc] error:', message);
    if (message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')) {
      res.status(403).json({
        error:
          'Akses AI ditolak. Periksa atau perbarui GEMINI_API_KEY di panel Settings > Secrets.',
      });
      return;
    }
    if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
      res.status(429).json({
        error: 'Kuota layanan AI sedang penuh. Tunggu sebentar lalu coba lagi.',
      });
      return;
    }
    res.status(500).json({ error: `Gagal menghasilkan materi AI: ${message}` });
  }
});

async function startServer() {
  if (!isProduction) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server berjalan di http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Gagal menjalankan server:', err);
  process.exit(1);
});
