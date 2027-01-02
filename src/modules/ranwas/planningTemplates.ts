import {
  AlignmentType,
  BorderStyle,
  Document,
  ImageRun,
  Packer,
  PageBreak,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import {
  AppSettings,
  AssignmentRecord,
  DocumentTemplateConfig,
  MasterPenanggungJawab,
  RanwasPlan,
  RanwasWorkStep,
  TemplateSectionDraft,
} from '../../types';
import { formatDateId, formatRupiah } from '../../utils/dateUtils';

export type RanwasDocKind = 'PIA' | 'DPP' | 'PKP';

const thinBorder = {
  style: BorderStyle.SINGLE,
  size: 4,
  color: 'CBD5E1',
};

const noBorder = {
  style: BorderStyle.NONE,
  size: 0,
  color: 'FFFFFF',
};

const tableBorders = {
  top: thinBorder,
  bottom: thinBorder,
  left: thinBorder,
  right: thinBorder,
  insideHorizontal: thinBorder,
  insideVertical: thinBorder,
};

const borderlessTable = {
  top: noBorder,
  bottom: noBorder,
  left: noBorder,
  right: noBorder,
  insideHorizontal: noBorder,
  insideVertical: noBorder,
};

function makeCell(text: string, bold = false, bg?: string, widthPct?: number) {
  const lines = (text || '-').split('\n');
  return new TableCell({
    width: widthPct ? { size: widthPct, type: WidthType.PERCENTAGE } : undefined,
    shading: bg ? { fill: bg } : undefined,
    children: lines.map(
      (line) =>
        new Paragraph({
          spacing: { before: 45, after: 45 },
          children: [
            new TextRun({
              text: line || ' ',
              bold,
              size: 20,
              font: 'Calibri',
              color: bg === '101B3D' ? 'FFFFFF' : '17233F',
            }),
          ],
        })
    ),
  });
}

function makePlainCell(text: string, bold = false, widthPct?: number, align = AlignmentType.LEFT) {
  return new TableCell({
    width: widthPct ? { size: widthPct, type: WidthType.PERCENTAGE } : undefined,
    borders: borderlessTable,
    children: [
      new Paragraph({
        alignment: align,
        spacing: { before: 30, after: 30 },
        children: [
          new TextRun({
            text: text || '-',
            bold,
            size: 20,
            font: 'Calibri',
            color: '17233F',
          }),
        ],
      }),
    ],
  });
}

function sectionHeading(text: string, before = 160): Paragraph {
  return new Paragraph({
    spacing: { before, after: 60 },
    children: [
      new TextRun({
        text,
        bold: true,
        size: 21,
        font: 'Calibri',
        color: '101B3D',
      }),
    ],
  });
}

function bodyParagraph(text: string, after = 80, indentLeft = 0): Paragraph[] {
  const lines = (text || '-').split('\n');
  return lines.map(
    (line, idx) =>
      new Paragraph({
        alignment: AlignmentType.JUSTIFIED,
        indent: indentLeft ? { left: indentLeft } : undefined,
        spacing: { before: 20, after: idx === lines.length - 1 ? after : 30 },
        children: [
          new TextRun({
            text: line || ' ',
            size: 20,
            font: 'Calibri',
            color: '1E293B',
          }),
        ],
      })
  );
}

function resolveSectionContent(
  key: string,
  planSections: TemplateSectionDraft[] | undefined,
  tplSections: TemplateSectionDraft[] | undefined,
  fallback: string
): string {
  const fromPlan = planSections?.find((s) => s.key === key)?.content?.trim();
  if (fromPlan) return fromPlan;
  const fromTpl = tplSections?.find((s) => s.key === key)?.content?.trim();
  if (fromTpl) return fromTpl;
  return fallback;
}

function dataUrlToUint8Array(dataUrl: string): {
  bytes: Uint8Array;
  type: 'png' | 'jpg';
} | null {
  try {
    const parts = dataUrl.split(',');
    if (parts.length !== 2) return null;
    const isPng = parts[0].includes('image/png');
    const isJpeg = parts[0].includes('image/jpeg') || parts[0].includes('image/jpg');
    if (!isPng && !isJpeg) return null;
    const binary = atob(parts[1]);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return { bytes, type: isPng ? 'png' : 'jpg' };
  } catch {
    return null;
  }
}

function buildKopSurat(settings: AppSettings): Paragraph[] {
  if (settings.kopDinasUseInDocx && settings.kopDinasDataUrl) {
    const parsed = dataUrlToUint8Array(settings.kopDinasDataUrl);
    if (parsed) {
      return [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 120 },
          children: [
            new ImageRun({
              data: parsed.bytes,
              type: parsed.type,
              transformation: {
                width: 600,
                height: 110,
              },
            }),
          ],
        }),
      ];
    }
  }

  return [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 40 },
      children: [
        new TextRun({
          text: 'PEMERINTAH DAERAH KABUPATEN SUMEDANG',
          bold: true,
          size: 24,
          font: 'Calibri',
          color: '101B3D',
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 40 },
      children: [
        new TextRun({
          text: settings.instansi.toUpperCase(),
          bold: true,
          size: 28,
          font: 'Calibri',
          color: '101B3D',
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 120 },
      border: {
        bottom: {
          color: '101B3D',
          space: 6,
          style: BorderStyle.DOUBLE,
          size: 12,
        },
      },
      children: [
        new TextRun({
          text: `${settings.alamatInstansi} | Telp. ${settings.telepon} | Email: ${settings.email}`,
          size: 18,
          font: 'Calibri',
          color: '475569',
        }),
      ],
    }),
  ];
}

function resolveSigner(
  plan: RanwasPlan,
  settings: AppSettings,
  masterPenanggungJawab: MasterPenanggungJawab[]
) {
  const irbanMatch = masterPenanggungJawab.find(
    (pj) => pj.aktif && pj.nama.toLowerCase() === plan.irban.toLowerCase()
  );
  if (irbanMatch && irbanMatch.pejabatNama) {
    return {
      jabatanTitle: irbanMatch.jabatan || `Inspektur Pembantu (${plan.irban})`,
      nama: irbanMatch.pejabatNama,
      nip: irbanMatch.nip || '-',
    };
  }
  return {
    jabatanTitle: 'INSPEKTUR DAERAH KABUPATEN SUMEDANG',
    nama: settings.inspekturNama,
    nip: settings.inspekturNip,
  };
}

function buildSignatureBlock(
  plan: RanwasPlan,
  settings: AppSettings,
  masterPenanggungJawab: MasterPenanggungJawab[]
): Paragraph[] {
  const signer = resolveSigner(plan, settings, masterPenanggungJawab);
  const dateText = formatDateId(plan.updatedAt.slice(0, 10), true);

  return [
    new Paragraph({ spacing: { before: 240 } }),
    new Paragraph({
      alignment: AlignmentType.RIGHT,
      spacing: { after: 40 },
      children: [new TextRun({ text: `Sumedang, ${dateText}`, size: 20, font: 'Calibri' })],
    }),
    new Paragraph({
      alignment: AlignmentType.RIGHT,
      spacing: { after: 560 },
      children: [
        new TextRun({
          text: signer.jabatanTitle.toUpperCase(),
          bold: true,
          size: 20,
          font: 'Calibri',
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.RIGHT,
      spacing: { after: 20 },
      children: [
        new TextRun({
          text: signer.nama,
          bold: true,
          underline: {},
          size: 21,
          font: 'Calibri',
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.RIGHT,
      children: [new TextRun({ text: `NIP. ${signer.nip}`, size: 20, font: 'Calibri' })],
    }),
  ];
}

function buildDualSignatureTable(
  leftTitle: string,
  leftName: string,
  leftSub: string,
  rightTitle: string,
  rightLines: string[]
): Table {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: borderlessTable,
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            borders: borderlessTable,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 120, after: 520 },
                children: [
                  new TextRun({
                    text: leftTitle,
                    bold: true,
                    size: 20,
                    font: 'Calibri',
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: leftName || '..........................',
                    bold: true,
                    underline: {},
                    size: 20,
                    font: 'Calibri',
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: leftSub,
                    size: 19,
                    font: 'Calibri',
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            borders: borderlessTable,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 120, after: rightLines.length > 2 ? 120 : 520 },
                children: [
                  new TextRun({
                    text: rightTitle,
                    bold: true,
                    size: 20,
                    font: 'Calibri',
                  }),
                ],
              }),
              ...rightLines.map(
                (line) =>
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 40, after: 40 },
                    children: [
                      new TextRun({
                        text: line,
                        size: 20,
                        font: 'Calibri',
                      }),
                    ],
                  })
              ),
            ],
          }),
        ],
      }),
    ],
  });
}

export function assignmentToRanwasPlan(
  assignment: AssignmentRecord,
  masterPenanggungJawab: MasterPenanggungJawab[] = [],
  settings?: AppSettings
): RanwasPlan {
  const findMember = (kw: string) =>
    assignment.team.find((m) => m.role.toLowerCase().includes(kw.toLowerCase()));
  const pjMember = findMember('penanggung jawab') || findMember('pengendali mutu');
  const ptMember = findMember('pengendali teknis');
  const ktMember = findMember('ketua tim');
  const irbanMatch = masterPenanggungJawab.find(
    (pj) => pj.aktif && pj.nama.toLowerCase() === assignment.irban.toLowerCase()
  );
  const firstOpd = assignment.opdTargets[0];
  const allOpdNames =
    assignment.opdTargets.map((t) => t.opdName).filter(Boolean).join('; ') || '-';
  const allAddresses =
    assignment.opdTargets.map((t) => t.alamat).filter(Boolean).join('; ') ||
    settings?.alamatInstansi ||
    '-';

  return {
    id: `fallback-ranwas-${assignment.id}`,
    kodeRanwas: assignment.nomorSp || assignment.nomorRegister,
    tahun: assignment.tahunAnggaran,
    judul: assignment.namaPenugasan,
    jenisPenugasan: assignment.jenisPenugasan,
    irban: assignment.irban,
    opdNama: allOpdNames,
    opdTargets: assignment.opdTargets,
    pimpinanAuditi: firstOpd?.auditiName || '-',
    alamatAuditi: allAddresses,
    penanggungJawab: pjMember?.name || irbanMatch?.pejabatNama || settings?.inspekturNama || '-',
    pengendaliTeknis: ptMember?.name || '-',
    ketuaTim: ktMember?.name || '-',
    status: 'DISETUJUI',
    updatedAt: assignment.tanggalSp || assignment.tanggalMulai || assignment.tanggalPengajuan,
    pia: {
      sasaranStrategis: assignment.uraianPenugasan || assignment.namaPenugasan,
      profilRisiko: 'Sedang',
      skorRisiko: 65,
      areaFokus: assignment.uraianPenugasan || assignment.namaPenugasan,
      ruangLingkup: `Pelaksanaan ${assignment.jenisPenugasan} pada ${allOpdNames}`,
      kriteriaEvaluasi: assignment.dasarSp || 'Peraturan perundang-undangan yang berlaku',
      metodologi:
        'Penelaahan dokumen, konfirmasi, wawancara, uji petik, dan analisis pengendalian intern.',
      kebutuhanSumberDaya: `Tim ${assignment.team.length || 1} personel (${assignment.hariKerja} Hari Kerja)`,
      estimasiHari: assignment.hariKerja || 5,
      estimasiAnggaran: assignment.biayaEstimasi || 0,
      dikecualikan: false,
      alasanPengecualian: '',
      lampiran: [],
      statusPia: 'Disetujui',
    },
    dpp: {
      nomorDpp: assignment.nomorSp || assignment.nomorRegister,
      dasarPenugasan: assignment.dasarSp || '-',
      tujuanPengawasan: assignment.uraianPenugasan || assignment.namaPenugasan,
      objekPengawasan: allOpdNames,
      lokasi: allAddresses,
      periodeMulai: assignment.tanggalMulai,
      periodeSelesai: assignment.tanggalSelesai,
      susunanTim: assignment.team,
      biayaOperasional: assignment.biayaEstimasi || 0,
      versiRevisi: 1,
      catatanRevisi: '',
      alatAngkutan: assignment.alatAngkutan || 'Kendaraan Dinas',
    },
    programKerja: [],
    reviewNotes: [],
    auditTrail: [],
    convertedAssignmentId: assignment.id,
    convertedNomorRegister: assignment.nomorRegister,
  };
}

export function buildPiaDocBlocks(
  plan: RanwasPlan,
  settings: AppSettings,
  masterPenanggungJawab: MasterPenanggungJawab[],
  templateConfig?: DocumentTemplateConfig
): (Paragraph | Table)[] {
  const signer = resolveSigner(plan, settings, masterPenanggungJawab);
  const pSec = plan.pia.aiDraftSections;
  const tSec = templateConfig?.sectionsTemplate;
  const sec = (key: string, fallback: string) => resolveSectionContent(key, pSec, tSec, fallback);
  const opening =
    templateConfig?.openingText?.trim() ||
    `Menindaklanjuti disposisi Inspektur Daerah Kabupaten Sumedang atas rencana/permintaan pengawasan ${plan.judul}, dengan ini kami laporkan hasil telaah/Pengembangan Informasi Awal (PIA) pada pokok surat dengan ikhtisar sebagai berikut:`;
  const closing =
    templateConfig?.closingNote?.trim() ||
    'Atas perkenan dan arahan Bapak Inspektur Daerah Kabupaten Sumedang, kami mengucapkan terima kasih.';
  const dateText = formatDateId(plan.updatedAt.slice(0, 10), true);
  const teamNames = plan.dpp.susunanTim.length
    ? plan.dpp.susunanTim.slice(0, 3).map((m, i) => `${i + 1}. ${m.name} (${m.role})`)
    : ['1. ..........................', '2. ..........................', '3. ..........................'];

  return [
    ...buildKopSurat(settings),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 100, after: 20 },
      children: [
        new TextRun({
          text: (templateConfig?.headerTitle?.trim() || 'NOTA DINAS').toUpperCase(),
          bold: true,
          size: 26,
          font: 'Calibri',
          color: '101B3D',
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 120 },
      children: [
        new TextRun({
          text: `NOMOR: ${plan.kodeRanwas}`,
          size: 20,
          font: 'Calibri',
          color: '475569',
        }),
      ],
    }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: borderlessTable,
      rows: [
        new TableRow({
          children: [
            makePlainCell('Kepada', true, 20),
            makePlainCell(': Inspektur Daerah Kabupaten Sumedang', false, 80),
          ],
        }),
        new TableRow({
          children: [
            makePlainCell('Dari', true, 20),
            makePlainCell(`: ${signer.jabatanTitle} (${plan.irban})`, false, 80),
          ],
        }),
        new TableRow({
          children: [
            makePlainCell('Lampiran', true, 20),
            makePlainCell(': Satu Berkas (Laporan Hasil Telaah PIA)', false, 80),
          ],
        }),
        new TableRow({
          children: [
            makePlainCell('Hal', true, 20),
            makePlainCell(
              `: Hasil Telaah atas Kegiatan Pengawasan ${plan.judul}`,
              true,
              80
            ),
          ],
        }),
      ],
    }),
    new Paragraph({
      spacing: { before: 80, after: 100 },
      border: { bottom: { color: '101B3D', size: 10, style: BorderStyle.SINGLE, space: 4 } },
      children: [new TextRun({ text: ' ', size: 4 })],
    }),
    ...bodyParagraph(opening, 100),

    sectionHeading('1. Informasi Awal Pengawasan', 100),
    ...bodyParagraph('Bukti dan informasi yang diperoleh dipandang cukup untuk memulai penugasan pengawasan sebagai berikut:', 60),
    ...bodyParagraph(`a. Identifikasi Isu/Permasalahan: ${sec('nd_isu', plan.pia.areaFokus)}`, 40, 280),
    ...bodyParagraph(`b. Dasar Aduan/Permintaan: ${sec('nd_dasar', plan.pkptKode ? `PKPT Inspektorat (${plan.pkptKode})` : plan.dpp.dasarPenugasan)}`, 40, 280),
    ...bodyParagraph(`c. Klien Unit Kerja Pengawasan: ${plan.opdNama} (Pimpinan: ${plan.pimpinanAuditi || '-'})`, 40, 280),
    ...bodyParagraph(`d. Identifikasi Informasi Klien (Tupoksi, Proses Bisnis, Sastra, Mandat): ${sec('nd_klien', plan.pia.sasaranStrategis)}`, 40, 280),
    ...bodyParagraph(`e. Risiko Klien/Proses Bisnis/Fokus Pengawasan: ${sec('nd_risiko', `Profil Risiko: ${plan.pia.profilRisiko} (Skor: ${plan.pia.skorRisiko}/100). ${plan.pia.areaFokus}`)}`, 40, 280),
    ...bodyParagraph(`f. Hasil Pengawasan Sebelumnya: ${sec('nd_hasil_sebelumnya', 'Menjadi acuan verifikasi tindak lanjut dan pemetaan area rawan berulang.')}`, 40, 280),
    ...bodyParagraph(`g. Data Informasi Lain yang Dipandang Perlu: ${sec('nd_data_lain', `${plan.pia.kebutuhanSumberDaya} | Estimasi ${plan.pia.estimasiHari} HK | Anggaran ${formatRupiah(plan.pia.estimasiAnggaran)}`)}`, 80, 280),

    sectionHeading('2. Pemenuhan Kriteria Standar dan Administratif', 120),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: tableBorders,
      rows: [
        new TableRow({
          children: [
            makeCell('Aspek Administratif & Standar', true, '101B3D', 32),
            makeCell('Uraian / Hasil Penelaahan', true, '101B3D', 68),
          ],
        }),
        new TableRow({
          children: [
            makeCell('Penilaian Aspek Administratif', true, 'F4F6FB', 32),
            makeCell(sec('nd_kriteria_adm', `Sumber Permintaan: ${plan.pkptKode || 'Mandiri'} | Kesesuaian Kebijakan/PKPT: Ya | Pemenuhan Kriteria Standar & Administratif: Ya | Dalam Proses Hukum: Tidak`), false, undefined, 68),
          ],
        }),
        new TableRow({
          children: [
            makeCell('Aspek Substantif & SDM', true, '101B3D', 32),
            makeCell('Uraian / Hasil Penelaahan', true, '101B3D', 68),
          ],
        }),
        new TableRow({
          children: [
            makeCell('Penilaian Aspek Substantif', true, 'F4F6FB', 32),
            makeCell(sec('nd_kriteria_substantif', `Ruang Lingkup: ${plan.pia.ruangLingkup} | Metodologi: ${plan.pia.metodologi} | Kesiapan Kompetensi SDM: ${plan.pia.kebutuhanSumberDaya}`), false, undefined, 68),
          ],
        }),
      ],
    }),

    sectionHeading('3. Usulan Rencana Tindak', 120),
    ...bodyParagraph(
      sec(
        'nd_usulan',
        `Berdasarkan hasil telaah tersebut, pemenuhan informasi awal pengawasan kriteria administratif dan substantif telah terpenuhi sehingga ${plan.pia.dikecualikan ? 'dikecualikan dengan alasan ' + plan.pia.alasanPengecualian : 'layak diusulkan untuk dilakukan ' + plan.jenisPenugasan + ' pada ' + plan.opdNama}.`
      ),
      80
    ),
    sectionHeading('4. Lampiran', 80),
    ...bodyParagraph('a. Laporan Hasil Telaah Pengembangan Informasi Awal (PIA)\nb. Notulen Hasil Ekspose / Dokumen Pendukung', 80, 280),
    ...bodyParagraph(closing, 60),
    ...buildSignatureBlock(plan, settings, masterPenanggungJawab),

    // Page 2: Laporan Hasil Telaah PIA
    new Paragraph({ children: [new PageBreak()] }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 80, after: 120 },
      children: [
        new TextRun({
          text: 'LAPORAN HASIL TELAAH PENGEMBANGAN INFORMASI AWAL (PIA)',
          bold: true,
          size: 24,
          font: 'Calibri',
          color: '101B3D',
        }),
      ],
    }),
    ...bodyParagraph(`Hasil telaah Pengembangan Informasi Awal (PIA) atas kegiatan pengawasan "${plan.judul}" pada ${plan.opdNama} adalah sebagai berikut:`, 80),
    sectionHeading('A. Dasar Telaah', 80),
    ...bodyParagraph(sec('lht_dasar', `1. Peraturan SOTK Inspektorat Daerah Kabupaten Sumedang.\n2. Kebijakan Pengawasan / PKPT Inspektorat Daerah Kabupaten Sumedang Tahun ${plan.tahun}.\n3. Referensi Program: ${plan.pkptKode || 'Penugasan Mandiri / Non-PKPT'}.`), 60, 240),
    sectionHeading('B. Sasaran dan Ruang Lingkup', 100),
    ...bodyParagraph(sec('lht_sasaran_ruang_lingkup', `Sasaran Strategis: ${plan.pia.sasaranStrategis}\nRuang Lingkup: ${plan.pia.ruangLingkup}\nKriteria Evaluasi: ${plan.pia.kriteriaEvaluasi}`), 60, 240),
    sectionHeading('C. Hasil Pengembangan Informasi Awal', 100),
    ...bodyParagraph(`1. Informasi Klien & Risiko Utama: ${plan.opdNama} — Profil Risiko ${plan.pia.profilRisiko} (Skor ${plan.pia.skorRisiko}/100). ${sec('nd_risiko', plan.pia.areaFokus)}`, 40, 240),
    ...bodyParagraph(`2. Informasi Fokus & Hipotesis Awal: ${sec('lht_fokus_hipotesis', plan.pia.areaFokus)}`, 40, 240),
    ...bodyParagraph(`3. Penilaian Pemenuhan Kriteria: Status PIA = ${plan.pia.dikecualikan ? 'Dikecualikan' : plan.pia.statusPia}.`, 40, 240),
    ...bodyParagraph(`4. Desain Kerangka Acuan Kerja Penjaminan Kualitas:\n${sec('lht_kak_penjaminan', `Fokus: ${plan.pia.areaFokus}\nLokus: ${plan.opdNama}\nAlokasi Waktu & Biaya: ${plan.pia.estimasiHari} Hari Kerja | ${formatRupiah(plan.pia.estimasiAnggaran)}`)}`, 60, 240),
    sectionHeading('D. Simpulan dan Usulan Tindak Lanjut', 100),
    ...bodyParagraph(sec('lht_simpulan', `Berdasarkan hasil Pengembangan Informasi Awal, rencana kegiatan ${plan.judul} telah memenuhi kriteria yang ditetapkan dan dapat ditindaklanjuti ke tahap penyusunan Desain Penugasan Pengawasan (DPP).`), 100, 240),
    new Paragraph({
      alignment: AlignmentType.RIGHT,
      spacing: { before: 120, after: 40 },
      children: [new TextRun({ text: `Sumedang, ${dateText}`, size: 20, font: 'Calibri' })],
    }),
    buildDualSignatureTable(
      `Mengetahui,\n${signer.jabatanTitle}`,
      signer.nama,
      `NIP. ${signer.nip}`,
      'Tim Penelaah',
      teamNames
    ),
  ];
}

function parseRiskRows(raw: string): TableRow[] {
  const lines = (raw || '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) {
    return [
      new TableRow({
        children: [
          makeCell('1', false, undefined, 8),
          makeCell('Data dan dokumen yang disampaikan tidak lengkap atau terlambat', false, undefined, 46),
          makeCell('Meminta data lebih awal, menetapkan batas waktu, dan menggunakan sumber data alternatif yang sah.', false, undefined, 46),
        ],
      }),
    ];
  }
  return lines.map((line, i) => {
    const parts = line.split(/=>|\|/);
    const risiko = (parts[0] || line).replace(/^\d+[\.\)]\s*/, '').trim();
    const mitigasi = (parts[1] || 'Koordinasi intensif dan monitoring berkala bersama auditi.').trim();
    return new TableRow({
      children: [
        makeCell(String(i + 1), false, undefined, 8),
        makeCell(risiko, false, undefined, 46),
        makeCell(mitigasi, false, undefined, 46),
      ],
    });
  });
}

export function buildDppDocBlocks(
  plan: RanwasPlan,
  settings: AppSettings,
  templateConfig?: DocumentTemplateConfig
): (Paragraph | Table)[] {
  const pSec = plan.dpp.aiDraftSections;
  const tSec = templateConfig?.sectionsTemplate;
  const sec = (key: string, fallback: string) => resolveSectionContent(key, pSec, tSec, fallback);
  const opening =
    templateConfig?.openingText?.trim() ||
    `Sesuai dengan hasil Pengembangan Informasi Awal atas rencana penugasan ${plan.judul}, kami menyusun Desain Penugasan Pengawasan (DPP) sebagai panduan perencanaan dan pelaksanaan penugasan dengan uraian sebagai berikut:`;
  const closing =
    templateConfig?.closingNote?.trim() ||
    'Demikian Desain Penugasan Pengawasan ini disusun sebagai acuan dalam pelaksanaan penugasan. Apabila selama pelaksanaan terdapat perubahan kondisi, informasi, atau risiko yang memengaruhi tujuan dan ruang lingkup penugasan, desain penugasan dapat disesuaikan berdasarkan pertimbangan profesional dan persetujuan pejabat yang berwenang.';

  const membersByRole = (kw: string) =>
    plan.dpp.susunanTim
      .filter((m) => m.role.toLowerCase().includes(kw))
      .map((m) => `${m.name} (${m.jabatan})`)
      .join(', ');

  return [
    ...buildKopSurat(settings),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 100, after: 20 },
      children: [
        new TextRun({
          text: (templateConfig?.headerTitle?.trim() || 'DESAIN PENUGASAN PENGAWASAN').toUpperCase(),
          bold: true,
          size: 26,
          font: 'Calibri',
          color: '101B3D',
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 140 },
      children: [
        new TextRun({
          text: `${plan.jenisPenugasan.toUpperCase()} — ${plan.dpp.nomorDpp} (Revisi ke-${plan.dpp.versiRevisi})`,
          bold: true,
          size: 20,
          font: 'Calibri',
          color: '475569',
        }),
      ],
    }),
    ...bodyParagraph(opening, 100),

    sectionHeading('A. Identitas Penugasan', 80),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: tableBorders,
      rows: [
        new TableRow({
          children: [makeCell('1. Nama Penugasan', true, 'F4F6FB', 34), makeCell(plan.judul, false, undefined, 66)],
        }),
        new TableRow({
          children: [makeCell('2. Jenis Penugasan', true, 'F4F6FB', 34), makeCell(plan.jenisPenugasan, false, undefined, 66)],
        }),
        new TableRow({
          children: [makeCell('3. Perangkat Daerah / Entitas', true, 'F4F6FB', 34), makeCell(plan.opdNama, false, undefined, 66)],
        }),
        new TableRow({
          children: [makeCell('4. Dasar Penyusunan DPP', true, 'F4F6FB', 34), makeCell(`PIA ${plan.kodeRanwas} | ${plan.dpp.dasarPenugasan}`, false, undefined, 66)],
        }),
        new TableRow({
          children: [makeCell('5. Periode Penugasan', true, 'F4F6FB', 34), makeCell(`${formatDateId(plan.dpp.periodeMulai, true)} s.d. ${formatDateId(plan.dpp.periodeSelesai, true)}`, false, undefined, 66)],
        }),
        new TableRow({
          children: [makeCell('6. Alat Angkutan', true, 'F4F6FB', 34), makeCell(plan.dpp.alatAngkutan || 'Kendaraan Dinas', false, undefined, 66)],
        }),
      ],
    }),

    sectionHeading('B. Informasi Hasil Pengawasan yang Diharapkan', 120),
    ...bodyParagraph(sec('dpp_hasil_diharapkan', plan.dpp.tujuanPengawasan), 80, 120),

    sectionHeading('C. Strategi, Tujuan, Proses Bisnis dan Risiko Perangkat Daerah / Entitas', 100),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: tableBorders,
      rows: [
        new TableRow({
          children: [makeCell('Strategi', true, 'F4F6FB', 28), makeCell(sec('dpp_strategi', plan.pia.sasaranStrategis), false, undefined, 72)],
        }),
        new TableRow({
          children: [makeCell('Tujuan', true, 'F4F6FB', 28), makeCell(sec('dpp_tujuan', plan.dpp.tujuanPengawasan), false, undefined, 72)],
        }),
        new TableRow({
          children: [makeCell('Proses Bisnis', true, 'F4F6FB', 28), makeCell(sec('dpp_proses_bisnis', plan.pia.ruangLingkup), false, undefined, 72)],
        }),
        new TableRow({
          children: [makeCell('Risiko Perangkat Daerah / Entitas', true, 'F4F6FB', 28), makeCell(sec('dpp_risiko_entitas', `Profil risiko ${plan.pia.profilRisiko} (Skor ${plan.pia.skorRisiko}/100): ${plan.pia.areaFokus}`), false, undefined, 72)],
        }),
      ],
    }),

    sectionHeading('D. Fokus, Lokus dan Tempus', 120),
    ...bodyParagraph(
      sec(
        'dpp_fokus_lokus_tempus',
        `Fokus Penugasan: ${plan.pia.areaFokus}\nLokus Penugasan: ${plan.opdNama} (${plan.dpp.lokasi})\nTempus Penugasan: Tahun Anggaran ${plan.tahun} (${formatDateId(plan.dpp.periodeMulai, true)} s.d. ${formatDateId(plan.dpp.periodeSelesai, true)})`
      ),
      80,
      120
    ),

    sectionHeading('E. Alokasi Sumber Daya', 100),
    ...bodyParagraph(`Penugasan dilaksanakan oleh ${plan.dpp.susunanTim.length || 1} orang personel tim selama ${plan.pia.estimasiHari} hari kerja (biaya operasional ${formatRupiah(plan.dpp.biayaOperasional)}):`, 60),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: tableBorders,
      rows: [
        new TableRow({
          children: [makeCell('Penanggungjawab', true, 'F4F6FB', 34), makeCell(membersByRole('penanggung') || plan.penanggungJawab || '-', false, undefined, 66)],
        }),
        new TableRow({
          children: [makeCell('Pengendali Teknis', true, 'F4F6FB', 34), makeCell(membersByRole('pengendali teknis') || plan.pengendaliTeknis || '-', false, undefined, 66)],
        }),
        new TableRow({
          children: [makeCell('Ketua Tim', true, 'F4F6FB', 34), makeCell(membersByRole('ketua') || plan.ketuaTim || '-', false, undefined, 66)],
        }),
        new TableRow({
          children: [makeCell('Anggota Tim', true, 'F4F6FB', 34), makeCell(membersByRole('anggota') || '-', false, undefined, 66)],
        }),
        new TableRow({
          children: [makeCell('Kompetensi Dibutuhkan', true, 'F4F6FB', 34), makeCell(sec('dpp_kompetensi', plan.pia.kebutuhanSumberDaya), false, undefined, 66)],
        }),
      ],
    }),

    sectionHeading('F. Risiko Penugasan dan Batasan Tanggung Jawab', 120),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: tableBorders,
      rows: [
        new TableRow({
          children: [
            makeCell('No', true, '101B3D', 8),
            makeCell('Risiko Penugasan', true, '101B3D', 46),
            makeCell('Mitigasi', true, '101B3D', 46),
          ],
        }),
        ...parseRiskRows(sec('dpp_risiko_mitigasi', '')),
      ],
    }),
    new Paragraph({
      spacing: { before: 100, after: 40 },
      children: [new TextRun({ text: 'Batasan tanggung jawab tim pengawasan:', bold: true, size: 20, font: 'Calibri' })],
    }),
    ...bodyParagraph(
      sec(
        'dpp_batasan',
        '1. Tim pengawasan bertanggung jawab melaksanakan penugasan sesuai tujuan, ruang lingkup, metodologi, standar, kode etik, dan waktu yang ditetapkan.\n2. Perangkat daerah/entitas bertanggung jawab atas kelengkapan, keabsahan, dan ketepatan data, dokumen, informasi, serta keterangan yang disampaikan kepada tim.\n3. Simpulan hasil pengawasan disusun berdasarkan bukti diperoleh selama penugasan dan terbatas pada fokus, lokus, serta tempus yang ditetapkan.'
      ),
      80,
      200
    ),

    sectionHeading('G. Metodologi Pengawasan', 100),
    ...bodyParagraph(sec('dpp_metodologi', plan.pia.metodologi), 60, 120),
    new Paragraph({
      spacing: { before: 60, after: 40 },
      children: [new TextRun({ text: `Tujuan Tentatif (${plan.jenisPenugasan}):`, bold: true, size: 20, font: 'Calibri' })],
    }),
    ...bodyParagraph(sec('dpp_tujuan_tentatif', plan.dpp.tujuanPengawasan), 100, 200),

    ...bodyParagraph(closing, 100),
    buildDualSignatureTable(
      'Disusun Oleh\nKetua Tim',
      plan.ketuaTim || '..........................',
      'Ketua Tim Pengawasan',
      'Direviu Oleh\nPengendali Teknis',
      ['', '', plan.pengendaliTeknis || '..........................', 'Pengendali Teknis']
    ),
  ];
}

export async function exportRanwasDocx(
  plan: RanwasPlan,
  kind: RanwasDocKind,
  settings: AppSettings,
  masterPenanggungJawab: MasterPenanggungJawab[],
  templateConfig?: DocumentTemplateConfig
): Promise<string> {
  let children: (Paragraph | Table)[] = [];

  if (kind === 'PIA') {
    children = buildPiaDocBlocks(plan, settings, masterPenanggungJawab, templateConfig);
  } else if (kind === 'DPP') {
    children = buildDppDocBlocks(plan, settings, templateConfig);
  } else {
    const commonHeaderRows = [
      new TableRow({
        children: [
          makeCell('Kode Ranwas / TA', true, 'F4F6FB', 32),
          makeCell(`${plan.kodeRanwas} (Tahun Anggaran ${plan.tahun})`, false, undefined, 68),
        ],
      }),
      new TableRow({
        children: [
          makeCell('Judul Pengawasan', true, 'F4F6FB', 32),
          makeCell(plan.judul, false, undefined, 68),
        ],
      }),
      new TableRow({
        children: [
          makeCell('Jenis Pengawasan / Wilayah', true, 'F4F6FB', 32),
          makeCell(`${plan.jenisPenugasan} — ${plan.irban}`, false, undefined, 68),
        ],
      }),
      new TableRow({
        children: [
          makeCell('Objek Auditi', true, 'F4F6FB', 32),
          makeCell(`${plan.opdNama} (Pimpinan: ${plan.pimpinanAuditi || '-'})`, false, undefined, 68),
        ],
      }),
    ];

    children = [
      ...buildKopSurat(settings),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 140, after: 140 },
        children: [
          new TextRun({
            text: (templateConfig?.headerTitle?.trim() || 'PROGRAM KERJA PENGAWASAN (PKP)').toUpperCase(),
            bold: true,
            size: 26,
            font: 'Calibri',
            color: '101B3D',
          }),
        ],
      }),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: tableBorders,
        rows: commonHeaderRows,
      }),
      sectionHeading('MATRIKS LANGKAH KERJA PROGRAM KERJA PENGAWASAN (PKP)', 200),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: tableBorders,
        rows: [
          new TableRow({
            children: [
              makeCell('No', true, '101B3D', 6),
              makeCell('Tujuan Audit', true, '101B3D', 20),
              makeCell('Langkah Kerja Pengujian', true, '101B3D', 28),
              makeCell('Teknik & Kriteria', true, '101B3D', 22),
              makeCell('Pelaksana', true, '101B3D', 14),
              makeCell('Ref KKP', true, '101B3D', 10),
            ],
          }),
          ...(plan.programKerja.length > 0
            ? plan.programKerja.map(
                (step, idx) =>
                  new TableRow({
                    children: [
                      makeCell(String(step.urutan || idx + 1)),
                      makeCell(step.tujuanAudit),
                      makeCell(step.langkahKerja),
                      makeCell(`${step.teknikPengujian}\nKriteria: ${step.kriteriaPembanding}`),
                      makeCell(`${step.pelaksana} (${step.estimasiJam} jam)`),
                      makeCell(step.referensiKertasKerja || '-'),
                    ],
                  })
              )
            : [
                new TableRow({
                  children: [
                    makeCell('1'),
                    makeCell('-'),
                    makeCell('Belum ada langkah kerja terdaftar.'),
                    makeCell('-'),
                    makeCell('-'),
                    makeCell('-'),
                  ],
                }),
              ]),
        ],
      }),
      ...buildSignatureBlock(plan, settings, masterPenanggungJawab),
    ];
  }

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: 720,
              right: 840,
              bottom: 720,
              left: 840,
            },
          },
        },
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const safeCode = plan.kodeRanwas.replace(/[^A-Za-z0-9_-]/g, '_');
  const fileName = `${kind}_${safeCode}.docx`;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  return fileName;
}

export function buildStandardPkpSteps(
  jenisPenugasan: string,
  opdNama: string,
  startingOrder = 1
): RanwasWorkStep[] {
  const targetLabel = opdNama || 'Objek Pengawasan';
  const baseStamp = Date.now();
  const isReviu = jenisPenugasan.toLowerCase().includes('reviu');
  const isEvaluasi = jenisPenugasan.toLowerCase().includes('evaluasi');

  if (isReviu) {
    return [
      {
        id: `pkp-std-${baseStamp}-1`,
        urutan: startingOrder,
        tujuanAudit: `Memastikan kelengkapan dokumen sumber pelaporan pada ${targetLabel}`,
        langkahKerja:
          'Dapatkan dokumen laporan keuangan/kinerja unaudited beserta kertas kerja penyusunan dan berita acara rekonsiliasi.',
        teknikPengujian: 'Inspeksi Dokumen & Verifikasi Kelengkapan',
        kriteriaPembanding: 'Permendagri & SAP Berbasis Akrual',
        pelaksana: 'Ketua Tim',
        estimasiJam: 8,
        selesai: false,
        referensiKertasKerja: 'KKR-01',
      },
      {
        id: `pkp-std-${baseStamp}-2`,
        urutan: startingOrder + 1,
        tujuanAudit: 'Menguji kesesuaian penyajian akun utama dan pengungkapan catatan laporan',
        langkahKerja:
          'Lakukan prosedur analitis antar-periode serta uji keterkaitan angka antar-laporan utama dan catatan penjelasan.',
        teknikPengujian: 'Prosedur Analitis & Rekalkulasi',
        kriteriaPembanding: 'PP No. 71 Tahun 2010 tentang SAP',
        pelaksana: 'Anggota Tim',
        estimasiJam: 12,
        selesai: false,
        referensiKertasKerja: 'KKR-02',
      },
      {
        id: `pkp-std-${baseStamp}-3`,
        urutan: startingOrder + 2,
        tujuanAudit: 'Merumuskan Catatan Hasil Reviu (CHR) dan konfirmasi koreksi bersama auditi',
        langkahKerja:
          'Susun daftar koreksi penyajian dan bahas bersama pengelola keuangan untuk perbaikan sebelum finalisasi laporan.',
        teknikPengujian: 'Wawancara & Konfirmasi',
        kriteriaPembanding: 'Standar Audit Intern Pemerintah Indonesia (SAIPI)',
        pelaksana: 'Ketua Tim & Pengendali Teknis',
        estimasiJam: 6,
        selesai: false,
        referensiKertasKerja: 'KKR-03',
      },
    ];
  }

  if (isEvaluasi) {
    return [
      {
        id: `pkp-std-${baseStamp}-1`,
        urutan: startingOrder,
        tujuanAudit: `Menilai keselarasan perencanaan kinerja dan indikator sasaran pada ${targetLabel}`,
        langkahKerja:
          'Teliti Renstra, Renja/RKT, dan Perjanjian Kinerja; uji kecukupan indikator SMART serta kesesuaian target tahunan.',
        teknikPengujian: 'Reviu Dokumen & Analisis Logika Program',
        kriteriaPembanding: 'Perpres 29/2014 & PermenPANRB 88/2021',
        pelaksana: 'Ketua Tim',
        estimasiJam: 10,
        selesai: false,
        referensiKertasKerja: 'KKE-01',
      },
      {
        id: `pkp-std-${baseStamp}-2`,
        urutan: startingOrder + 1,
        tujuanAudit: 'Menguji keandalan pengukuran capaian kinerja dan bukti dukung realisasi',
        langkahKerja:
          'Lakukan penelusuran bukti capaian IKU/IKK dan evaluasi konsistensi pelaporan capaian triwulanan.',
        teknikPengujian: 'Tracing & Uji Petik Bukti',
        kriteriaPembanding: 'Pedoman Evaluasi AKIP / SPIP',
        pelaksana: 'Anggota Tim',
        estimasiJam: 12,
        selesai: false,
        referensiKertasKerja: 'KKE-02',
      },
    ];
  }

  return [
    {
      id: `pkp-std-${baseStamp}-1`,
      urutan: startingOrder,
      tujuanAudit: `Memahami pengendalian intern dan kepatuhan regulasi pada ${targetLabel}`,
      langkahKerja:
        'Dapatkan struktur organisasi, SOP utama, DPA, dan register risiko; identifikasi titik kendali kritis.',
      teknikPengujian: 'Walkthrough & Kuesioner Pengendalian Intern',
      kriteriaPembanding: 'PP No. 60 Tahun 2008 tentang SPIP',
      pelaksana: 'Ketua Tim',
      estimasiJam: 8,
      selesai: false,
      referensiKertasKerja: 'KKP-01',
    },
    {
      id: `pkp-std-${baseStamp}-2`,
      urutan: startingOrder + 1,
      tujuanAudit: 'Menguji keabsahan transaksi belanja dan kelengkapan dokumen pertanggungjawaban',
      langkahKerja:
        'Pilih sampel transaksi material, periksa kelengkapan kontrak, BAST, SPJ, dan kesesuaian pemungutan pajak.',
      teknikPengujian: 'Inspeksi Dokumen & Vouching',
      kriteriaPembanding: 'Permendagri 77/2020 & Perpres 16/2018',
      pelaksana: 'Anggota Tim',
      estimasiJam: 16,
      selesai: false,
      referensiKertasKerja: 'KKP-02',
    },
    {
      id: `pkp-std-${baseStamp}-3`,
      urutan: startingOrder + 2,
      tujuanAudit: 'Memverifikasi fisik hasil pengadaan/output kegiatan di lapangan',
      langkahKerja:
        'Lakukan pemeriksaan fisik bersama PPTK/pengurus barang dan dokumentasikan selisih spesifikasi atau kondisi barang.',
      teknikPengujian: 'Observasi Fisik & Cek Lapangan',
      kriteriaPembanding: 'Permendagri 19/2016 tentang Pengelolaan BMD',
      pelaksana: 'Ketua Tim & Anggota Tim',
      estimasiJam: 12,
      selesai: false,
      referensiKertasKerja: 'KKP-03',
    },
  ];
}
