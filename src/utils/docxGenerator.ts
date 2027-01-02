import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  HeadingLevel,
  HeightRule,
  ImageRun,
  Packer,
  PageBreak,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from 'docx';
import {
  AppSettings,
  AssignmentRecord,
  DocumentTemplateConfig,
  KmDocumentRequirement,
  MasterPegawai,
  MasterPenanggungJawab,
  RanwasPlan,
  TeamMember,
} from '../types';
import { formatDateId } from './dateUtils';
import {
  assignmentToRanwasPlan,
  buildDppDocBlocks,
  buildPiaDocBlocks,
} from '../modules/ranwas/planningTemplates';
import { KM_STAGE_LABELS } from '../modules/kendali-mutu/kmSeeds';
import { fillDocxTemplateBlob, triggerBlobDownload } from './docxTemplateFiller';

export interface DocxGenerationOptions {
  masterPegawai?: MasterPegawai[];
  masterPenanggungJawab?: MasterPenanggungJawab[];
  reviewMode?: 'Satu Halaman per OPD' | 'Gabungan Seluruh OPD';
  ranwasPlan?: RanwasPlan;
  kmRequirement?: KmDocumentRequirement;
}

const FONT = 'Arial';

const noBorder = {
  style: BorderStyle.NONE,
  size: 0,
  color: 'FFFFFF',
};

const borderlessTable = {
  top: noBorder,
  bottom: noBorder,
  left: noBorder,
  right: noBorder,
  insideHorizontal: noBorder,
  insideVertical: noBorder,
};

const solidBorder = {
  style: BorderStyle.SINGLE,
  size: 6,
  color: '000000',
};

const thickBorder = {
  style: BorderStyle.SINGLE,
  size: 16,
  color: '000000',
};

const lightBorder = {
  style: BorderStyle.SINGLE,
  size: 4,
  color: 'CBD5E1',
};

const allSolidBorders = {
  top: solidBorder,
  bottom: solidBorder,
  left: solidBorder,
  right: solidBorder,
  insideHorizontal: solidBorder,
  insideVertical: solidBorder,
};

const allLightBorders = {
  top: lightBorder,
  bottom: lightBorder,
  left: lightBorder,
  right: lightBorder,
  insideHorizontal: lightBorder,
  insideVertical: lightBorder,
};

const CELL_MARGIN_COMPACT = { top: 45, bottom: 45, left: 90, right: 90 };
const CELL_MARGIN_NORMAL = { top: 70, bottom: 70, left: 100, right: 100 };
const CELL_MARGIN_NONE = { top: 20, bottom: 20, left: 40, right: 40 };

type DocChild = Paragraph | Table;

function normalizeNip(value?: string): string {
  return (value || '').replace(/[^0-9]/g, '');
}

function formatNominalRupiahNoSymbol(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0);
}

function formatOpdFullName(name: string): string {
  const trimmed = (name || '').trim();
  if (!trimmed) return '-';
  if (/kabupaten\s+sumedang/i.test(trimmed)) return trimmed;
  return `${trimmed} Kabupaten Sumedang`;
}

function lookupPegawai(
  name: string,
  nip: string,
  masterPegawai?: MasterPegawai[]
): MasterPegawai | undefined {
  if (!masterPegawai || masterPegawai.length === 0) return undefined;
  const targetNip = normalizeNip(nip);
  if (targetNip) {
    const byNip = masterPegawai.find((p) => normalizeNip(p.nip) === targetNip);
    if (byNip) return byNip;
  }
  const targetName = (name || '').trim().toLowerCase();
  if (targetName) {
    return masterPegawai.find((p) => p.nama.trim().toLowerCase() === targetName);
  }
  return undefined;
}

function resolveMemberPangkat(member: TeamMember, masterPegawai?: MasterPegawai[]): string {
  if (member.pangkat && member.pangkat.trim()) return member.pangkat.trim();
  const peg = lookupPegawai(member.name, member.nip, masterPegawai);
  return peg?.pangkat || '-';
}

function resolveRoleLabel(role: TeamMember['role']): string {
  return role.replace(/\s*\([^)]*\)\s*$/, '').trim();
}

function resolveTeamMemberByRole(
  assignment: AssignmentRecord,
  keyword: string
): TeamMember | undefined {
  return assignment.team.find((m) => m.role.toLowerCase().includes(keyword.toLowerCase()));
}

function resolveIrbanPj(
  assignment: AssignmentRecord,
  settings: AppSettings,
  options?: DocxGenerationOptions
): { nama: string; nip: string; jabatan: string; pangkat: string } {
  const pjList = options?.masterPenanggungJawab || [];
  const irbanKey = (assignment.irban || '').toLowerCase();
  const matchPj = pjList.find(
    (p) =>
      p.aktif &&
      (p.nama.toLowerCase() === irbanKey ||
        p.kode.toLowerCase() === irbanKey ||
        p.nama.toLowerCase().includes(irbanKey))
  );
  if (matchPj && matchPj.pejabatNama) {
    const peg = lookupPegawai(matchPj.pejabatNama, matchPj.nip, options?.masterPegawai);
    return {
      nama: matchPj.pejabatNama,
      nip: matchPj.nip || peg?.nip || '-',
      jabatan: matchPj.jabatan || `Inspektur Pembantu Wilayah ${assignment.irban}`,
      pangkat: peg?.pangkat || '-',
    };
  }
  const pmMember =
    resolveTeamMemberByRole(assignment, 'pengendali mutu') ||
    resolveTeamMemberByRole(assignment, 'penanggung jawab');
  if (pmMember) {
    return {
      nama: pmMember.name,
      nip: pmMember.nip,
      jabatan: pmMember.jabatan || 'Pengendali Mutu',
      pangkat: resolveMemberPangkat(pmMember, options?.masterPegawai),
    };
  }
  return {
    nama: settings.inspekturNama,
    nip: settings.inspekturNip,
    jabatan: 'Inspektur Daerah',
    pangkat: settings.inspekturPangkat,
  };
}

function resolveSekretaris(
  settings: AppSettings,
  options?: DocxGenerationOptions
): { nama: string; nip: string; pangkat: string; jabatan: string } {
  const pjList = options?.masterPenanggungJawab || [];
  const sekPj = pjList.find(
    (p) =>
      p.aktif &&
      (p.nama.toLowerCase().includes('sekretariat') ||
        p.jabatan.toLowerCase().includes('sekretaris'))
  );
  if (sekPj && sekPj.pejabatNama) {
    const peg = lookupPegawai(sekPj.pejabatNama, sekPj.nip, options?.masterPegawai);
    return {
      nama: sekPj.pejabatNama,
      nip: sekPj.nip || peg?.nip || '-',
      pangkat: peg?.pangkat || '-',
      jabatan: 'Sekretaris Inspektorat Daerah Kabupaten Sumedang',
    };
  }
  const sekPeg = (options?.masterPegawai || []).find((p) =>
    p.jabatan.toLowerCase().includes('sekretaris')
  );
  if (sekPeg) {
    return {
      nama: sekPeg.nama,
      nip: sekPeg.nip,
      pangkat: sekPeg.pangkat || '-',
      jabatan: 'Sekretaris Inspektorat Daerah Kabupaten Sumedang',
    };
  }
  return {
    nama: settings.inspekturNama,
    nip: settings.inspekturNip,
    pangkat: settings.inspekturPangkat,
    jabatan: 'Sekretaris Inspektorat Daerah Kabupaten Sumedang',
  };
}

function resolveIrbanCodeCompact(irban: string): string {
  const upper = (irban || 'IRBAN').toUpperCase().replace(/\s+/g, '');
  if (upper.startsWith('IRBAN')) return upper;
  return `IRBAN${upper}`;
}

function parseKopImage(settings: AppSettings): {
  bytes: Uint8Array;
  type: 'png' | 'jpg';
} | null {
  if (!settings.kopDinasUseInDocx || !settings.kopDinasDataUrl) return null;
  try {
    const parts = settings.kopDinasDataUrl.split(',');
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

function buildKopSurat(
  settings: AppSettings,
  kopImage: { bytes: Uint8Array; type: 'png' | 'jpg' } | null,
  pemkabLabel: 'PEMERINTAH DAERAH KABUPATEN SUMEDANG' | 'PEMERINTAH KABUPATEN SUMEDANG',
  borderBottomStyle: 'single' | 'double' = 'double',
  alamatFallback?: string
): Paragraph[] {
  if (kopImage) {
    return [
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 0, after: 100 },
        children: [
          new ImageRun({
            data: kopImage.bytes,
            type: kopImage.type,
            transformation: { width: 590, height: 104 },
          }),
        ],
      }),
    ];
  }

  const alamatLine =
    settings.alamatInstansi ||
    alamatFallback ||
    'Jl. Prabu Gajah Agung No. 9 Komplek Pemerintahan Kabupaten Sumedang 45323';
  const contactLine = `Telp & Fax : ${settings.telepon || '(0261) 211 207'}  E-mail : ${
    settings.email || 'inspektorat.kab.sumedang@gmail.com'
  }`;

  return [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 20 },
      children: [
        new TextRun({
          text: pemkabLabel,
          bold: true,
          size: 23,
          font: FONT,
          color: '000000',
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 30 },
      children: [
        new TextRun({
          text: (settings.instansi || 'INSPEKTORAT DAERAH').toUpperCase(),
          bold: true,
          size: 32,
          font: FONT,
          color: '000000',
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 15 },
      children: [
        new TextRun({
          text: `Alamat : ${alamatLine}`,
          size: 16,
          font: FONT,
          color: '000000',
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 120 },
      border: {
        bottom: {
          color: '000000',
          space: 6,
          style: borderBottomStyle === 'double' ? BorderStyle.DOUBLE : BorderStyle.SINGLE,
          size: borderBottomStyle === 'double' ? 12 : 18,
        },
      },
      children: [
        new TextRun({
          text: contactLine,
          size: 16,
          font: FONT,
          color: '000000',
        }),
      ],
    }),
  ];
}

function p(
  text: string,
  opts?: {
    bold?: boolean;
    italics?: boolean;
    underline?: boolean;
    size?: number;
    align?: (typeof AlignmentType)[keyof typeof AlignmentType];
    before?: number;
    after?: number;
    color?: string;
    line?: number;
  }
): Paragraph {
  return new Paragraph({
    alignment: opts?.align,
    spacing: {
      before: opts?.before ?? 0,
      after: opts?.after ?? 20,
      ...(opts?.line ? { line: opts.line } : {}),
    },
    children: [
      new TextRun({
        text,
        bold: opts?.bold,
        italics: opts?.italics,
        underline: opts?.underline ? {} : undefined,
        size: opts?.size ?? 19,
        font: FONT,
        color: opts?.color ?? '000000',
      }),
    ],
  });
}

function cell(
  children: DocChild[],
  opts?: {
    widthPct?: number;
    colSpan?: number;
    rowSpan?: number;
    fill?: string;
    verticalAlign?:
      | typeof VerticalAlign.TOP
      | typeof VerticalAlign.CENTER
      | typeof VerticalAlign.BOTTOM;
    margins?: { top: number; bottom: number; left: number; right: number };
    borders?: {
      top?: (typeof solidBorder) | (typeof noBorder);
      bottom?: (typeof solidBorder) | (typeof noBorder);
      left?: (typeof solidBorder) | (typeof noBorder);
      right?: (typeof solidBorder) | (typeof noBorder);
    };
  }
): TableCell {
  return new TableCell({
    width: opts?.widthPct ? { size: opts.widthPct, type: WidthType.PERCENTAGE } : undefined,
    columnSpan: opts?.colSpan,
    rowSpan: opts?.rowSpan,
    shading: opts?.fill ? { fill: opts.fill } : undefined,
    verticalAlign: opts?.verticalAlign,
    margins: opts?.margins ?? CELL_MARGIN_COMPACT,
    borders: opts?.borders,
    children,
  });
}

function kpRow(
  leftText: string,
  rightLines: Array<string | { text: string; bold?: boolean; underline?: boolean }>,
  opts?: { colon?: boolean; leftIndent?: boolean; extraBottom?: number }
): TableRow {
  const showColon = opts?.colon !== false;
  const rightParas = rightLines.map((line, idx) => {
    const isObj = typeof line !== 'string';
    const textVal = isObj ? line.text : line;
    return new Paragraph({
      spacing: { before: 0, after: idx === rightLines.length - 1 ? opts?.extraBottom ?? 0 : 10 },
      children: [
        new TextRun({
          text: textVal,
          bold: isObj ? line.bold : false,
          underline: isObj && line.underline ? {} : undefined,
          size: 18,
          font: FONT,
          color: '000000',
        }),
      ],
    });
  });

  return new TableRow({
    children: [
      cell([p(leftText, { size: 18, after: 0 })], {
        widthPct: 48,
        margins: { top: 45, bottom: 45, left: opts?.leftIndent ? 280 : 100, right: 60 },
      }),
      cell([p(showColon ? ':' : '', { size: 18, after: 0, align: AlignmentType.CENTER })], {
        widthPct: 3,
        margins: { top: 45, bottom: 45, left: 20, right: 20 },
        borders: { right: noBorder },
      }),
      cell(rightParas, {
        widthPct: 49,
        margins: { top: 45, bottom: 45, left: 40, right: 90 },
        borders: { left: noBorder },
      }),
    ],
  });
}

function getEffectiveTargets(assignment: AssignmentRecord, mode: 'Satu Halaman per OPD' | 'Gabungan Seluruh OPD'): string[] {
  const names = assignment.opdTargets
    .map((t) => t.opdName.trim())
    .filter(Boolean)
    .map((n) => formatOpdFullName(n));

  if (names.length === 0) return ['-'];
  if (mode === 'Gabungan Seluruh OPD') {
    return [names.join('; ')];
  }
  return names;
}

function getDocDateText(assignment: AssignmentRecord, preferEnd = false): string {
  const dateStr = preferEnd
    ? assignment.tanggalSelesai || assignment.tanggalSp || assignment.tanggalPengajuan
    : assignment.tanggalSp || assignment.tanggalMulai || assignment.tanggalPengajuan;
  return dateStr ? formatDateId(dateStr, true) : formatDateId(assignment.tanggalPengajuan, true);
}

// =====================================================================
// #1 KARTU PENUGASAN (KMA 04) & SURAT PENGANTAR
// =====================================================================
function buildKartuPenugasanDoc(
  assignment: AssignmentRecord,
  settings: AppSettings,
  kopImage: { bytes: Uint8Array; type: 'png' | 'jpg' } | null,
  templateConfig?: DocumentTemplateConfig,
  options?: DocxGenerationOptions
): DocChild[] {
  const pmMember = resolveTeamMemberByRole(assignment, 'pengendali mutu');
  const ptMember = resolveTeamMemberByRole(assignment, 'pengendali teknis');
  const ktMember = resolveTeamMemberByRole(assignment, 'ketua tim');
  const anggotaList = assignment.team.filter((m) =>
    m.role.toLowerCase().includes('anggota tim')
  );
  const pjIrban = resolveIrbanPj(assignment, settings, options);
  const opdSemi = assignment.opdTargets.map((t) => t.opdName).join('; ') || '-';
  const mulaiId = formatDateId(assignment.tanggalMulai, true);
  const selesaiId = formatDateId(assignment.tanggalSelesai, true);
  const tanggalTtd = getDocDateText(assignment, false);
  const nomorDisplay = assignment.nomorSp
    ? assignment.nomorSp
    : `---/${resolveIrbanCodeCompact(assignment.irban)}/${assignment.tahunAnggaran}`;
  const kpHeader = (templateConfig?.headerTitle || 'KARTU PENUGASAN').toUpperCase();
  const formattedBiaya = formatNominalRupiahNoSymbol(assignment.biayaEstimasi);

  const memberRows: TableRow[] =
    anggotaList.length > 0
      ? anggotaList.flatMap((m, idx) => [
          kpRow(
            idx === 0 ? '      d. Nama Anggota Tim Evaluasi' : '',
            [`${idx + 1}.  ${m.name}`],
            { colon: idx === 0 }
          ),
          kpRow('', [`     NIP. ${m.nip}`], { colon: false }),
        ])
      : [kpRow('      d. Nama Anggota Tim Evaluasi', ['-'])];

  const mainTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: thickBorder,
      bottom: solidBorder,
      left: solidBorder,
      right: solidBorder,
      insideHorizontal: solidBorder,
      insideVertical: noBorder,
    },
    rows: [
      new TableRow({
        children: [
          cell(
            [
              p('KMA 04', {
                bold: true,
                size: 18,
                align: AlignmentType.RIGHT,
                after: 40,
              }),
              ...buildKopSurat(settings, kopImage, 'PEMERINTAH DAERAH KABUPATEN SUMEDANG', 'double'),
              p(kpHeader, {
                bold: true,
                size: 22,
                align: AlignmentType.CENTER,
                before: 40,
                after: 20,
              }),
              p(`Nomor : ${nomorDisplay}`, {
                size: 19,
                align: AlignmentType.CENTER,
                after: 60,
              }),
            ],
            {
              colSpan: 3,
              margins: { top: 60, bottom: 60, left: 100, right: 100 },
              borders: { bottom: thickBorder },
            }
          ),
        ],
      }),
      kpRow('1.  a. Nama Auditi', [opdSemi]),
      kpRow('     b. No File Permanen', ['-']),
      kpRow('     c. Rencana Audit Nomor', ['-']),
      kpRow('     d. Reviu terakhir Tahun', ['00.00.00']),
      kpRow('2.  Alamat dan Nomor Telepon', ['Kabupaten Sumedang']),
      kpRow('3.  Tingkat Risiko Unit/Aktivitas', ['-']),
      kpRow('4.  Tujuan Evaluasi', [assignment.namaPenugasan]),
      kpRow('5.  Ruang Lingkup', [assignment.uraianPenugasan || assignment.namaPenugasan]),
      kpRow('6.  Sasaran Evaluasi', [assignment.namaPenugasan]),
      kpRow('7.  a. Nama Pembantu Penanggungjawab', [
        pmMember?.name || pjIrban.nama,
        `NIP. ${pmMember?.nip || pjIrban.nip}`,
      ]),
      kpRow('     b. Nama Pengendali Teknis', [
        ptMember?.name || '-',
        ptMember ? `NIP. ${ptMember.nip}` : '-',
      ]),
      kpRow('     c. Nama Ketua Tim Evaluasi', [
        ktMember?.name || '-',
        ktMember ? `NIP. ${ktMember.nip}` : '-',
      ]),
      ...memberRows,
      kpRow('     e. Pendamping', ['-']),
      kpRow('8.  a. Evaluasi Dilakukan dengan Surat Tugas Nomor', [
        assignment.nomorSp || '-',
      ]),
      kpRow('     b. Evaluasi Direncanakan Mulai Tanggal dan Selesai Tanggal', [
        `Mulai tanggal ${mulaiId} s.d. ${selesaiId}`,
      ]),
      kpRow('     c. RMP', [mulaiId]),
      kpRow('     d. RPL', [selesaiId]),
      kpRow('9.  Anggaran yang Diajukan', [`Rp  ${formattedBiaya}`]),
      kpRow('10. Anggaran yang Disetujui', [`Rp  ${formattedBiaya}`]),
      kpRow('11. Catatan Penting dari Pengendali Teknis/ Pengendali Mutu', ['-']),
      new TableRow({
        children: [
          cell(
            [
              p('', { before: 120, after: 0 }),
              p('Mengetahui:', { size: 18, align: AlignmentType.CENTER, after: 15 }),
              p('Pengendali Teknis,', { size: 18, align: AlignmentType.CENTER, after: 680 }),
              p(ptMember?.name || '-', {
                bold: true,
                underline: true,
                size: 18,
                align: AlignmentType.CENTER,
                after: 15,
              }),
              p(ptMember ? `NIP. ${ptMember.nip}` : '', {
                size: 18,
                align: AlignmentType.CENTER,
                after: 80,
              }),
            ],
            {
              widthPct: 50,
              borders: { top: solidBorder, right: noBorder, bottom: solidBorder, left: solidBorder },
              margins: { top: 80, bottom: 100, left: 100, right: 60 },
            }
          ),
          cell(
            [
              p(`Sumedang, ${tanggalTtd}`, { size: 18, align: AlignmentType.CENTER, after: 60 }),
              p('', { size: 18, after: 15 }),
              p('Ketua Tim,', { size: 18, align: AlignmentType.CENTER, after: 680 }),
              p(ktMember?.name || '-', {
                bold: true,
                underline: true,
                size: 18,
                align: AlignmentType.CENTER,
                after: 15,
              }),
              p(ktMember ? `NIP. ${ktMember.nip}` : '', {
                size: 18,
                align: AlignmentType.CENTER,
                after: 80,
              }),
            ],
            {
              colSpan: 2,
              widthPct: 50,
              borders: { top: solidBorder, left: noBorder, bottom: solidBorder, right: solidBorder },
              margins: { top: 80, bottom: 100, left: 60, right: 100 },
            }
          ),
        ],
      }),
    ],
  });

  // Page 3: SURAT PENGANTAR
  const suratPengantarNote =
    templateConfig?.closingNote?.trim() ||
    'Untuk dijadikan dasar penetapan Surat Penugasan';

  const pengantarTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: allSolidBorders,
    rows: [
      new TableRow({
        children: [
          cell([p('No.', { bold: true, size: 19, align: AlignmentType.CENTER, after: 0 })], {
            widthPct: 8,
            margins: CELL_MARGIN_NORMAL,
          }),
          cell(
            [
              p('NASKAH DINAS YANG DIKIRIM', {
                bold: true,
                size: 19,
                align: AlignmentType.CENTER,
                after: 0,
              }),
            ],
            { widthPct: 37, margins: CELL_MARGIN_NORMAL }
          ),
          cell(
            [p('BANYAKNYA', { bold: true, size: 19, align: AlignmentType.CENTER, after: 0 })],
            { widthPct: 22, margins: CELL_MARGIN_NORMAL }
          ),
          cell(
            [p('KETERANGAN', { bold: true, size: 19, align: AlignmentType.CENTER, after: 0 })],
            { widthPct: 33, margins: CELL_MARGIN_NORMAL }
          ),
        ],
      }),
      new TableRow({
        height: { value: 900, rule: HeightRule.ATLEAST },
        children: [
          cell([p('1.', { size: 19, align: AlignmentType.CENTER })], {
            widthPct: 8,
            verticalAlign: VerticalAlign.CENTER,
            margins: CELL_MARGIN_NORMAL,
          }),
          cell([p('Usulan Kartu Penugasan', { size: 19 })], {
            widthPct: 37,
            verticalAlign: VerticalAlign.CENTER,
            margins: CELL_MARGIN_NORMAL,
          }),
          cell([p('1 (satu) Eksemplar', { size: 19, align: AlignmentType.CENTER })], {
            widthPct: 22,
            verticalAlign: VerticalAlign.CENTER,
            margins: CELL_MARGIN_NORMAL,
          }),
          cell([p(suratPengantarNote, { size: 19, align: AlignmentType.CENTER })], {
            widthPct: 33,
            verticalAlign: VerticalAlign.CENTER,
            margins: CELL_MARGIN_NORMAL,
          }),
        ],
      }),
    ],
  });

  const pengantarTtdTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: borderlessTable,
    rows: [
      new TableRow({
        children: [
          cell([p('')], { widthPct: 52 }),
          cell(
            [
              p(pjIrban.jabatan, { size: 19, align: AlignmentType.CENTER, before: 240, after: 800 }),
              p(pjIrban.nama, {
                bold: true,
                size: 19,
                align: AlignmentType.CENTER,
                after: 15,
              }),
              p(`NIP. ${pjIrban.nip}`, { size: 19, align: AlignmentType.CENTER, after: 0 }),
            ],
            { widthPct: 48 }
          ),
        ],
      }),
    ],
  });

  return [
    mainTable,
    new Paragraph({ children: [new PageBreak()] }),
    p(`Sumedang, ${tanggalTtd}`, { size: 19, align: AlignmentType.RIGHT, before: 120, after: 200 }),
    p('Kepada', { size: 19, after: 15 }),
    p('Yth. Inspektur Daerah Kabupaten Sumedang', { size: 19, after: 15 }),
    p('di -', { size: 19, after: 15 }),
    p('       Sumedang', { size: 19, after: 360 }),
    p('SURAT PENGANTAR', {
      bold: true,
      size: 22,
      align: AlignmentType.CENTER,
      after: 180,
    }),
    pengantarTable,
    p('', { before: 240 }),
    pengantarTtdTable,
  ];
}

// =====================================================================
// #2 SURAT PERINTAH (SP)
// =====================================================================
function buildSuratPerintahDoc(
  assignment: AssignmentRecord,
  settings: AppSettings,
  kopImage: { bytes: Uint8Array; type: 'png' | 'jpg' } | null,
  templateConfig?: DocumentTemplateConfig,
  options?: DocxGenerationOptions
): DocChild[] {
  const spTitle = (templateConfig?.headerTitle || 'SURAT PERINTAH').toUpperCase();
  const nomorSpDisplay = assignment.nomorSp || '....................';
  const mulaiId = formatDateId(assignment.tanggalMulai, true);
  const selesaiId = formatDateId(assignment.tanggalSelesai, true);
  const tanggalSpId = getDocDateText(assignment, false);
  const catatanUpg =
    templateConfig?.openingText?.trim() ||
    'Dalam rangka penegakan integritas, untuk tidak menerima gratifikasi dan jika dalam keadaan tidak bisa menolak, maka harap segera melaporkan kepada Unit Pengendalian Gratifikasi (UPG).';
  const closingSp =
    templateConfig?.closingNote?.trim() ||
    'Demikian Surat Perintah ini, agar dilaksanakan sebagaimana mestinya dengan penuh tanggung jawab.';

  const spRows: TableRow[] = [
    new TableRow({
      children: [
        cell([p('Dasar', { size: 19 })], { widthPct: 14, margins: CELL_MARGIN_NONE }),
        cell([p(':', { size: 19, align: AlignmentType.CENTER })], {
          widthPct: 3,
          margins: CELL_MARGIN_NONE,
        }),
        cell([p(assignment.dasarSp, { size: 19, align: AlignmentType.JUSTIFIED })], {
          colSpan: 4,
          widthPct: 83,
          margins: CELL_MARGIN_NONE,
        }),
      ],
    }),
    new TableRow({
      children: [
        cell(
          [
            p('MEMERINTAHKAN :', {
              bold: true,
              size: 20,
              align: AlignmentType.CENTER,
              before: 160,
              after: 120,
            }),
          ],
          { colSpan: 6, margins: CELL_MARGIN_NONE }
        ),
      ],
    }),
  ];

  assignment.team.forEach((member, idx) => {
    const pangkatVal = resolveMemberPangkat(member, options?.masterPegawai);
    const jabatanVal = resolveRoleLabel(member.role);
    const subEntries: Array<[string, string, boolean]> = [
      ['Nama', member.name, true],
      ['Pangkat/Golongan', pangkatVal, false],
      ['NIP', member.nip, false],
      ['Jabatan', jabatanVal, false],
      ['Hari Penugasan', `${member.days} Hari`, false],
    ];
    subEntries.forEach(([label, value, isFirst], sIdx) => {
      spRows.push(
        new TableRow({
          cantSplit: true,
          children: [
            cell([p(idx === 0 && sIdx === 0 ? 'Kepada' : '', { size: 19 })], {
              widthPct: 14,
              margins: CELL_MARGIN_NONE,
            }),
            cell([p(idx === 0 && sIdx === 0 ? ':' : '', { size: 19, align: AlignmentType.CENTER })], {
              widthPct: 3,
              margins: CELL_MARGIN_NONE,
            }),
            cell([p(isFirst ? `${idx + 1}.` : '', { size: 19 })], {
              widthPct: 5,
              margins: CELL_MARGIN_NONE,
            }),
            cell([p(label, { size: 19 })], {
              widthPct: 24,
              margins: CELL_MARGIN_NONE,
            }),
            cell([p(':', { size: 19, align: AlignmentType.CENTER })], {
              widthPct: 3,
              margins: CELL_MARGIN_NONE,
            }),
            cell(
              [
                p(value, {
                  size: 19,
                  after: sIdx === subEntries.length - 1 ? 60 : 10,
                }),
              ],
              { widthPct: 51, margins: CELL_MARGIN_NONE }
            ),
          ],
        })
      );
    });
  });

  // Untuk, Lamanya, Catatan
  spRows.push(
    new TableRow({
      children: [
        cell([p('Untuk', { size: 19, before: 80 })], { widthPct: 14, margins: CELL_MARGIN_NONE }),
        cell([p(':', { size: 19, align: AlignmentType.CENTER, before: 80 })], {
          widthPct: 3,
          margins: CELL_MARGIN_NONE,
        }),
        cell([p('1.', { size: 19, before: 80 })], { widthPct: 5, margins: CELL_MARGIN_NONE }),
        cell(
          [
            p(`Melaksanakan ${assignment.namaPenugasan}`, {
              size: 19,
              before: 80,
              after: 20,
              align: AlignmentType.JUSTIFIED,
            }),
          ],
          { colSpan: 3, widthPct: 78, margins: CELL_MARGIN_NONE }
        ),
      ],
    }),
    new TableRow({
      children: [
        cell([p('')], { widthPct: 14, margins: CELL_MARGIN_NONE }),
        cell([p('')], { widthPct: 3, margins: CELL_MARGIN_NONE }),
        cell([p('2.', { size: 19 })], { widthPct: 5, margins: CELL_MARGIN_NONE }),
        cell(
          [
            p(`Melaporkan hasil ${assignment.namaPenugasan} yang telah dilakukan.`, {
              size: 19,
              after: 40,
              align: AlignmentType.JUSTIFIED,
            }),
          ],
          { colSpan: 3, widthPct: 78, margins: CELL_MARGIN_NONE }
        ),
      ],
    }),
    new TableRow({
      children: [
        cell([p('Lamanya', { size: 19, before: 40 })], { widthPct: 14, margins: CELL_MARGIN_NONE }),
        cell([p(':', { size: 19, align: AlignmentType.CENTER, before: 40 })], {
          widthPct: 3,
          margins: CELL_MARGIN_NONE,
        }),
        cell(
          [p(`mulai tanggal ${mulaiId} s.d. ${selesaiId}.`, { size: 19, before: 40, after: 40 })],
          { colSpan: 4, widthPct: 83, margins: CELL_MARGIN_NONE }
        ),
      ],
    }),
    new TableRow({
      children: [
        cell([p('Catatan', { size: 19, before: 40 })], { widthPct: 14, margins: CELL_MARGIN_NONE }),
        cell([p(':', { size: 19, align: AlignmentType.CENTER, before: 40 })], {
          widthPct: 3,
          margins: CELL_MARGIN_NONE,
        }),
        cell(
          [
            p(catatanUpg, {
              size: 19,
              before: 40,
              after: 60,
              align: AlignmentType.JUSTIFIED,
            }),
          ],
          { colSpan: 4, widthPct: 83, margins: CELL_MARGIN_NONE }
        ),
      ],
    })
  );

  const ttdTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: borderlessTable,
    rows: [
      new TableRow({
        children: [
          cell([p('')], { widthPct: 50 }),
          cell(
            [
              p('Dikeluarkan di Sumedang', { size: 19, before: 120, after: 10 }),
              p(`Pada tanggal ${tanggalSpId}`, { size: 19, after: 680 }),
              p(settings.inspekturNama, { bold: true, size: 19, after: 10 }),
              p(`NIP. ${settings.inspekturNip}`, { size: 19, after: 10 }),
              p('Inspektur Daerah', { size: 19, after: 0 }),
            ],
            { widthPct: 50 }
          ),
        ],
      }),
    ],
  });

  return [
    ...buildKopSurat(settings, kopImage, 'PEMERINTAH DAERAH KABUPATEN SUMEDANG', 'double'),
    p(spTitle, {
      bold: true,
      size: 22,
      align: AlignmentType.CENTER,
      before: 100,
      after: 15,
    }),
    p(`Nomor : ${nomorSpDisplay}`, {
      bold: true,
      size: 19,
      align: AlignmentType.CENTER,
      after: 160,
    }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: borderlessTable,
      rows: spRows,
    }),
    new Paragraph({
      spacing: { before: 140, after: 80 },
      indent: { firstLine: 560 },
      alignment: AlignmentType.JUSTIFIED,
      children: [
        new TextRun({
          text: `Segala biaya yang berhubungan dengan kegiatan tersebut menjadi beban DPA Inspektorat Daerah Kabupaten Sumedang Tahun Anggaran ${assignment.tahunAnggaran}.`,
          size: 19,
          font: FONT,
        }),
      ],
    }),
    new Paragraph({
      spacing: { before: 0, after: 160 },
      indent: { firstLine: 560 },
      alignment: AlignmentType.JUSTIFIED,
      children: [
        new TextRun({
          text: closingSp,
          size: 19,
          font: FONT,
        }),
      ],
    }),
    ttdTable,
  ];
}

function buildBsreFooter(): Footer {
  return new Footer({
    children: [
      new Paragraph({
        spacing: { before: 40, after: 0 },
        children: [
          new TextRun({ text: 'Catatan :\n', bold: true, size: 13, font: FONT, color: '334155' }),
        ],
      }),
      p(
        '• UU ITE No 11 Tahun 2008 Pasal 5 ayat 1 : "Informasi Elektronik dan/atau Dokumen Elektronik dan/atau hasil cetaknya merupakan alat bukti hukum yang sah."',
        { size: 12, color: '334155', after: 0 }
      ),
      p(
        '• Dokumen ini akan ditandatangani secara elektronik menggunakan sertifikat elektronik yang diterbitkan BSrE.',
        { size: 12, color: '334155', after: 0 }
      ),
    ],
  });
}

// =====================================================================
// #3 SPPD DEPAN (FORMAT 10 POIN SPD)
// =====================================================================
function buildSppdDepanDoc(
  assignment: AssignmentRecord,
  settings: AppSettings,
  kopImage: { bytes: Uint8Array; type: 'png' | 'jpg' } | null,
  templateConfig?: DocumentTemplateConfig,
  options?: DocxGenerationOptions
): DocChild[] {
  const mode = options?.reviewMode || assignment.modeReviewSheet || 'Satu Halaman per OPD';
  const opdList = getEffectiveTargets(assignment, mode);
  const sek = resolveSekretaris(settings, options);
  const tanggalSpId = getDocDateText(assignment, false);
  const mulaiId = formatDateId(assignment.tanggalMulai, true);
  const selesaiId = formatDateId(assignment.tanggalSelesai, true);
  const titleText = (templateConfig?.headerTitle || 'SURAT PERJALANAN DINAS (SPD)').toUpperCase();
  const team = assignment.team.length > 0 ? assignment.team : [
    {
      id: 'fallback',
      role: 'Ketua Tim (KT)' as const,
      name: '-',
      nip: '-',
      pangkat: '-',
      jabatan: '-',
      days: assignment.hariKerja,
    },
  ];

  const blocks: DocChild[] = [];
  let sheetIdx = 0;

  for (const member of team) {
    const pangkatVal = resolveMemberPangkat(member, options?.masterPegawai);
    const roleLabel = resolveRoleLabel(member.role);

    for (const opdName of opdList) {
      if (sheetIdx > 0) {
        blocks.push(new Paragraph({ children: [new PageBreak()] }));
      }
      sheetIdx++;

      blocks.push(
        ...buildKopSurat(
          settings,
          kopImage,
          'PEMERINTAH KABUPATEN SUMEDANG',
          'double',
          'Jl. Prabu Gajah Agung No. 9 Komplek Pemerintahan Pusat Sumedang - 45323'
        ),
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: borderlessTable,
          rows: [
            new TableRow({
              children: [
                cell([p('')], { widthPct: 58 }),
                cell(
                  [
                    p('Lembar ke  :', { size: 17, after: 10 }),
                    p('Kode No     :', { size: 17, after: 10 }),
                    p(`Nomor        : ${assignment.nomorSp || ''}`, { size: 17, after: 40 }),
                  ],
                  { widthPct: 42 }
                ),
              ],
            }),
          ],
        }),
        p(titleText, {
          bold: true,
          size: 22,
          align: AlignmentType.CENTER,
          before: 40,
          after: 120,
        }),
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: {
            top: thickBorder,
            bottom: solidBorder,
            left: solidBorder,
            right: solidBorder,
            insideHorizontal: solidBorder,
            insideVertical: solidBorder,
          },
          rows: [
            new TableRow({
              children: [
                cell([p('1.', { size: 18, align: AlignmentType.CENTER })], { widthPct: 6 }),
                cell([p('Kuasa Pengguna Anggaran', { size: 18 })], { widthPct: 40 }),
                cell([p(sek.jabatan, { size: 18 })], { colSpan: 2, widthPct: 54 }),
              ],
            }),
            new TableRow({
              children: [
                cell([p('2.', { size: 18, align: AlignmentType.CENTER })], { widthPct: 6 }),
                cell([p('Nama / NIP Pegawai yang Melaksanakan Perjalanan Dinas', { size: 18 })], {
                  widthPct: 40,
                }),
                cell(
                  [
                    p(`${member.name} /`, { bold: true, size: 18, after: 10 }),
                    p(member.nip, { bold: true, size: 18, after: 0 }),
                  ],
                  { colSpan: 2, widthPct: 54 }
                ),
              ],
            }),
            new TableRow({
              children: [
                cell([p('3.', { size: 18, align: AlignmentType.CENTER })], { widthPct: 6 }),
                cell(
                  [
                    p('a. Pangkat dan Golongan', { size: 18, after: 15 }),
                    p('b. Jabatan', { size: 18, after: 15 }),
                    p('c. Tingkat/Biaya Perjalanan Dinas', { size: 18, after: 0 }),
                  ],
                  { widthPct: 40 }
                ),
                cell(
                  [
                    p(`a.  ${pangkatVal}`, { size: 18, after: 15 }),
                    p(`b.  ${roleLabel}`, { size: 18, after: 15 }),
                    p('c.  -', { size: 18, after: 0 }),
                  ],
                  { colSpan: 2, widthPct: 54 }
                ),
              ],
            }),
            new TableRow({
              children: [
                cell([p('4.', { size: 18, align: AlignmentType.CENTER })], { widthPct: 6 }),
                cell([p('Alat angkutan yang dipergunakan', { size: 18 })], { widthPct: 40 }),
                cell([p(assignment.alatAngkutan || 'Kendaraan Roda Empat', { size: 18 })], {
                  colSpan: 2,
                  widthPct: 54,
                }),
              ],
            }),
            new TableRow({
              children: [
                cell([p('5.', { size: 18, align: AlignmentType.CENTER })], { widthPct: 6 }),
                cell([p('Maksud Perjalanan Dinas', { size: 18 })], { widthPct: 40 }),
                cell([p(`Melaksanakan ${assignment.namaPenugasan}`, { size: 18 })], {
                  colSpan: 2,
                  widthPct: 54,
                }),
              ],
            }),
            new TableRow({
              children: [
                cell([p('6.', { size: 18, align: AlignmentType.CENTER })], { widthPct: 6 }),
                cell(
                  [
                    p('a. Tempat berangkat', { size: 18, after: 15 }),
                    p('b. Tempat Tujuan', { size: 18, after: 0 }),
                  ],
                  { widthPct: 40 }
                ),
                cell(
                  [
                    p('a.  Inspektorat Daerah Kabupaten Sumedang', { size: 18, after: 15 }),
                    p(`b.  ${opdName}`, { size: 18, after: 0 }),
                  ],
                  { colSpan: 2, widthPct: 54 }
                ),
              ],
            }),
            new TableRow({
              children: [
                cell([p('7.', { size: 18, align: AlignmentType.CENTER })], { widthPct: 6 }),
                cell(
                  [
                    p('a. Lamanya perjalanan Dinas', { size: 18, after: 15 }),
                    p('b. Tanggal berangkat', { size: 18, after: 15 }),
                    p('c. Tanggal harus kembali/tiba di tempat baru *)', { size: 18, after: 0 }),
                  ],
                  { widthPct: 40 }
                ),
                cell(
                  [
                    p(`a.  ${member.days || assignment.hariKerja} Hari`, { size: 18, after: 15 }),
                    p(`b.  ${mulaiId}`, { size: 18, after: 15 }),
                    p(`c.  ${selesaiId}`, { size: 18, after: 0 }),
                  ],
                  { colSpan: 2, widthPct: 54 }
                ),
              ],
            }),
            new TableRow({
              children: [
                cell([p('8.', { size: 18, align: AlignmentType.CENTER })], {
                  widthPct: 6,
                  rowSpan: 2,
                }),
                cell([p('Pengikut', { size: 18, align: AlignmentType.CENTER })], { widthPct: 40 }),
                cell([p('Tanggal Lahir', { size: 18, align: AlignmentType.CENTER })], {
                  widthPct: 22,
                }),
                cell([p('Keterangan', { size: 18, align: AlignmentType.CENTER })], {
                  widthPct: 32,
                }),
              ],
            }),
            new TableRow({
              height: { value: 420, rule: HeightRule.ATLEAST },
              children: [
                cell([p('')], { widthPct: 40 }),
                cell([p('')], { widthPct: 22 }),
                cell([p('')], { widthPct: 32 }),
              ],
            }),
            new TableRow({
              children: [
                cell([p('9.', { size: 18, align: AlignmentType.CENTER })], { widthPct: 6 }),
                cell(
                  [
                    p('Pembebanan Anggaran', { size: 18, after: 10 }),
                    p('a. Instansi', { size: 18, after: 10 }),
                    p('b. Akun', { size: 18, after: 0 }),
                  ],
                  { widthPct: 40 }
                ),
                cell(
                  [
                    p(' ', { size: 18, after: 10 }),
                    p('a.  Inspektorat Daerah Kabupaten Sumedang', { size: 18, after: 10 }),
                    p(`b.  ${assignment.kodeAkunAnggaran || '-'}`, { size: 18, after: 0 }),
                  ],
                  { colSpan: 2, widthPct: 54 }
                ),
              ],
            }),
            new TableRow({
              children: [
                cell([p('10.', { size: 18, align: AlignmentType.CENTER })], { widthPct: 6 }),
                cell([p('Keterangan Lain-lain', { size: 18 })], { widthPct: 40 }),
                cell([p('-', { size: 18 })], { colSpan: 2, widthPct: 54 }),
              ],
            }),
          ],
        }),
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: borderlessTable,
          rows: [
            new TableRow({
              children: [
                cell([p('')], { widthPct: 52 }),
                cell(
                  [
                    p(`Dikeluarkan di   :  Sumedang`, { size: 18, before: 180, after: 10 }),
                    p(`Pada tanggal     :  ${tanggalSpId}`, { size: 18, after: 100 }),
                    p('Kuasa Pengguna Anggaran', {
                      size: 18,
                      align: AlignmentType.CENTER,
                      after: 760,
                    }),
                    p(sek.nama, {
                      bold: true,
                      size: 18,
                      align: AlignmentType.CENTER,
                      after: 10,
                    }),
                    p(sek.pangkat, { size: 18, align: AlignmentType.CENTER, after: 10 }),
                    p(`NIP. ${sek.nip}`, { size: 18, align: AlignmentType.CENTER, after: 0 }),
                  ],
                  { widthPct: 48 }
                ),
              ],
            }),
          ],
        })
      );
    }
  }

  return blocks;
}

// =====================================================================
// #4 SPPD BELAKANG (GRID ROMAWI I–VII)
// =====================================================================
function buildSppdBelakangDoc(
  assignment: AssignmentRecord,
  settings: AppSettings,
  options?: DocxGenerationOptions
): DocChild[] {
  const mode = options?.reviewMode || assignment.modeReviewSheet || 'Satu Halaman per OPD';
  const opdList = getEffectiveTargets(assignment, mode);
  const sek = resolveSekretaris(settings, options);
  const mulaiId = formatDateId(assignment.tanggalMulai, true);
  const selesaiId = formatDateId(assignment.tanggalSelesai, true);
  const teamCount = Math.max(1, assignment.team.length);

  const blocks: DocChild[] = [];
  let sheetIdx = 0;

  for (let mIdx = 0; mIdx < teamCount; mIdx++) {
    for (const opdName of opdList) {
      if (sheetIdx > 0) {
        blocks.push(new Paragraph({ children: [new PageBreak()] }));
      }
      sheetIdx++;

      const table = new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: allSolidBorders,
        rows: [
          // I.
          new TableRow({
            height: { value: 1950, rule: HeightRule.ATLEAST },
            children: [
              cell([p('')], { widthPct: 50, margins: CELL_MARGIN_NORMAL }),
              cell(
                [
                  p('I.  Berangkat Dari', { size: 17, after: 8 }),
                  p('     (Tempat Kedudukan) : Inspektorat Daerah Kab. Sumedang', {
                    size: 17,
                    after: 10,
                  }),
                  p(`     Ke                          : ${opdName}`, { size: 17, after: 10 }),
                  p(`     Pada tanggal            : ${mulaiId}`, { size: 17, after: 120 }),
                  p('Kuasa Pengguna Anggaran,', {
                    size: 17,
                    align: AlignmentType.CENTER,
                    after: 520,
                  }),
                  p(sek.nama, {
                    bold: true,
                    size: 17,
                    align: AlignmentType.CENTER,
                    after: 8,
                  }),
                  p(`NIP. ${sek.nip}`, { size: 16, align: AlignmentType.CENTER, after: 0 }),
                ],
                { widthPct: 50, margins: CELL_MARGIN_NORMAL }
              ),
            ],
          }),
          // II.
          new TableRow({
            height: { value: 1900, rule: HeightRule.ATLEAST },
            children: [
              cell(
                [
                  p(`II.  Tiba di             : ${opdName}`, { size: 17, after: 12 }),
                  p('      Pada tanggal    : ..............................', {
                    size: 17,
                    after: 12,
                  }),
                  p('      Kepala            :', { size: 17, after: 640 }),
                  p('.............................................', {
                    size: 17,
                    align: AlignmentType.CENTER,
                    after: 10,
                  }),
                  p('NIP. ...................................', {
                    size: 16,
                    align: AlignmentType.CENTER,
                    after: 0,
                  }),
                ],
                { widthPct: 50, margins: CELL_MARGIN_NORMAL }
              ),
              cell(
                [
                  p(`Berangkat dari    : ${opdName}`, { size: 17, after: 12 }),
                  p('Ke                        : Inspektorat Daerah Kab. Sumedang', {
                    size: 17,
                    after: 12,
                  }),
                  p('Pada tanggal        : ..............................', {
                    size: 17,
                    after: 12,
                  }),
                  p('Kepala                 :', { size: 17, after: 560 }),
                  p('.............................................', {
                    size: 17,
                    align: AlignmentType.CENTER,
                    after: 10,
                  }),
                  p('NIP. ...................................', {
                    size: 16,
                    align: AlignmentType.CENTER,
                    after: 0,
                  }),
                ],
                { widthPct: 50, margins: CELL_MARGIN_NORMAL }
              ),
            ],
          }),
          // III.
          new TableRow({
            height: { value: 1600, rule: HeightRule.ATLEAST },
            children: [
              cell(
                [
                  p('III. Tiba di             : ..............................', {
                    size: 17,
                    after: 12,
                  }),
                  p('      Pada tanggal    : ..............................', {
                    size: 17,
                    after: 12,
                  }),
                  p('      Kepala            :', { size: 17, after: 480 }),
                  p('.............................................', {
                    size: 17,
                    align: AlignmentType.CENTER,
                    after: 8,
                  }),
                  p('NIP. ...................................', {
                    size: 16,
                    align: AlignmentType.CENTER,
                    after: 0,
                  }),
                ],
                { widthPct: 50, margins: CELL_MARGIN_NORMAL }
              ),
              cell(
                [
                  p('Berangkat dari    : ..............................', { size: 17, after: 12 }),
                  p('Ke                        : ..............................', {
                    size: 17,
                    after: 12,
                  }),
                  p('Pada tanggal        : ..............................', {
                    size: 17,
                    after: 12,
                  }),
                  p('Kepala                 :', { size: 17, after: 480 }),
                  p('.............................................', {
                    size: 17,
                    align: AlignmentType.CENTER,
                    after: 8,
                  }),
                  p('NIP. ...................................', {
                    size: 16,
                    align: AlignmentType.CENTER,
                    after: 0,
                  }),
                ],
                { widthPct: 50, margins: CELL_MARGIN_NORMAL }
              ),
            ],
          }),
          // IV.
          new TableRow({
            height: { value: 1600, rule: HeightRule.ATLEAST },
            children: [
              cell(
                [
                  p('IV. Tiba di             : ..............................', {
                    size: 17,
                    after: 12,
                  }),
                  p('      Pada tanggal    : ..............................', {
                    size: 17,
                    after: 12,
                  }),
                  p('      Kepala            :', { size: 17, after: 480 }),
                  p('.............................................', {
                    size: 17,
                    align: AlignmentType.CENTER,
                    after: 8,
                  }),
                  p('NIP. ...................................', {
                    size: 16,
                    align: AlignmentType.CENTER,
                    after: 0,
                  }),
                ],
                { widthPct: 50, margins: CELL_MARGIN_NORMAL }
              ),
              cell(
                [
                  p('Berangkat dari    : ..............................', { size: 17, after: 12 }),
                  p('Ke                        : ..............................', {
                    size: 17,
                    after: 12,
                  }),
                  p('Pada tanggal        : ..............................', {
                    size: 17,
                    after: 12,
                  }),
                  p('Kepala                 :', { size: 17, after: 480 }),
                  p('.............................................', {
                    size: 17,
                    align: AlignmentType.CENTER,
                    after: 8,
                  }),
                  p('NIP. ...................................', {
                    size: 16,
                    align: AlignmentType.CENTER,
                    after: 0,
                  }),
                ],
                { widthPct: 50, margins: CELL_MARGIN_NORMAL }
              ),
            ],
          }),
          // V.
          new TableRow({
            height: { value: 2150, rule: HeightRule.ATLEAST },
            children: [
              cell(
                [
                  p('V.  Tiba Kembali di : Inspektorat Daerah Kab. Sumedang', {
                    size: 17,
                    after: 12,
                  }),
                  p(`     Pada Tanggal      : ${selesaiId}`, { size: 17, after: 0 }),
                ],
                { widthPct: 50, margins: CELL_MARGIN_NORMAL }
              ),
              cell(
                [
                  p(
                    'Telah diperiksa dengan keterangan bahwa perjalanan tersebut atas perintahnya dan semata-mata untuk kepentingan jabatan dalam waktu yang sesingkat-singkatnya.',
                    { size: 16, align: AlignmentType.JUSTIFIED, after: 120 }
                  ),
                  p('Kuasa Pengguna Anggaran,', {
                    size: 17,
                    align: AlignmentType.CENTER,
                    after: 540,
                  }),
                  p(sek.nama, {
                    bold: true,
                    size: 17,
                    align: AlignmentType.CENTER,
                    after: 8,
                  }),
                  p(sek.pangkat, { size: 16, align: AlignmentType.CENTER, after: 8 }),
                  p(`NIP. ${sek.nip}`, { size: 16, align: AlignmentType.CENTER, after: 0 }),
                ],
                { widthPct: 50, margins: CELL_MARGIN_NORMAL }
              ),
            ],
          }),
          // VI.
          new TableRow({
            height: { value: 700, rule: HeightRule.ATLEAST },
            children: [
              cell([p('VI.  CATATAN LAIN-LAIN', { bold: true, size: 17 })], {
                colSpan: 2,
                margins: CELL_MARGIN_NORMAL,
              }),
            ],
          }),
          // VII.
          new TableRow({
            children: [
              cell(
                [
                  p('VII. PERHATIAN', { bold: true, size: 17, after: 30 }),
                  p(
                    '1. Tanggal penandatanganan SPD oleh pejabat yang berwenang agar disesuaikan dengan tanggal Surat Perintah.',
                    { size: 16, align: AlignmentType.JUSTIFIED, after: 20 }
                  ),
                  p(
                    '2. PA/KPA yang menerbitkan SPD, pegawai yang melakukan perjalanan dinas, para pejabat yang mengesahkan tanggal berangkat/tiba, serta bendahara pengeluaran bertanggung jawab berdasarkan peraturan-peraturan Keuangan Negara apabila negara menderita rugi akibat kesalahan, kelalaian, dan kealpaannya.',
                    { size: 16, align: AlignmentType.JUSTIFIED, after: 0 }
                  ),
                ],
                { colSpan: 2, margins: CELL_MARGIN_NORMAL }
              ),
            ],
          }),
        ],
      });

      blocks.push(table);
    }
  }

  return blocks;
}

// =====================================================================
// #5, #6, #7 REVIEW SHEET (KUNING / PUTIH / HIJAU)
// =====================================================================
function buildReviewSheetDoc(
  assignment: AssignmentRecord,
  settings: AppSettings,
  kopImage: { bytes: Uint8Array; type: 'png' | 'jpg' } | null,
  variant: 'inspektur' | 'pm' | 'pt',
  templateConfig?: DocumentTemplateConfig,
  options?: DocxGenerationOptions
): DocChild[] {
  const mode = options?.reviewMode || assignment.modeReviewSheet || 'Satu Halaman per OPD';
  const opdList = getEffectiveTargets(assignment, mode);
  const titleText = (templateConfig?.headerTitle || 'REVIEW SHEET').toUpperCase();

  let headerFill = 'FFC000'; // Kuning (#5)
  let reviewerLabel = 'Inspektur';
  let sigHeading = templateConfig?.closingNote?.trim() || 'INSPEKTUR DAERAH KABUPATEN SUMEDANG';
  let signerName = settings.inspekturNama;
  let signerNip = settings.inspekturNip;

  if (variant === 'pm') {
    headerFill = 'E5E7EB'; // Putih / Abu muda (#6)
    reviewerLabel = 'Pengendali Mutu';
    sigHeading = templateConfig?.closingNote?.trim() || 'PENGENDALI MUTU';
    const pmMember = resolveTeamMemberByRole(assignment, 'pengendali mutu');
    const pjIrban = resolveIrbanPj(assignment, settings, options);
    signerName = pmMember?.name || pjIrban.nama;
    signerNip = pmMember?.nip || pjIrban.nip;
  } else if (variant === 'pt') {
    headerFill = '009900'; // Hijau (#7)
    reviewerLabel = 'Pengendali Teknis';
    sigHeading = templateConfig?.closingNote?.trim() || 'PENGENDALI TEKNIS';
    const ptMember = resolveTeamMemberByRole(assignment, 'pengendali teknis');
    signerName = ptMember?.name || '-';
    signerNip = ptMember?.nip || '-';
  }

  const blocks: DocChild[] = [];

  opdList.forEach((opdName, idx) => {
    if (idx > 0) {
      blocks.push(new Paragraph({ children: [new PageBreak()] }));
    }

    const headerGrid = new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: borderlessTable,
      rows: [
        new TableRow({
          children: [
            cell(
              kopImage
                ? [
                    new Paragraph({
                      spacing: { after: 40 },
                      children: [
                        new ImageRun({
                          data: kopImage.bytes,
                          type: kopImage.type,
                          transformation: { width: 290, height: 52 },
                        }),
                      ],
                    }),
                  ]
                : [
                    p('PEMERINTAH DAERAH KABUPATEN SUMEDANG', {
                      bold: true,
                      size: 16,
                      align: AlignmentType.CENTER,
                      after: 10,
                    }),
                    p((settings.instansi || 'INSPEKTORAT DAERAH').toUpperCase(), {
                      bold: true,
                      size: 18,
                      align: AlignmentType.CENTER,
                      after: 0,
                    }),
                  ],
              { widthPct: 55 }
            ),
            cell(
              [
                p('Hal : ..........................................', {
                  size: 18,
                  align: AlignmentType.RIGHT,
                  before: 60,
                }),
              ],
              { widthPct: 45, verticalAlign: VerticalAlign.TOP }
            ),
          ],
        }),
      ],
    });

    const metaTable = new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: borderlessTable,
      rows: [
        new TableRow({
          children: [
            cell([p(reviewerLabel, { bold: true, size: 19 })], {
              widthPct: 28,
              margins: CELL_MARGIN_NONE,
            }),
            cell([p(':', { bold: true, size: 19, align: AlignmentType.CENTER })], {
              widthPct: 3,
              margins: CELL_MARGIN_NONE,
            }),
            cell([p(signerName, { bold: true, size: 19 })], {
              widthPct: 69,
              margins: CELL_MARGIN_NONE,
            }),
          ],
        }),
        new TableRow({
          children: [
            cell([p('Obyek Pemeriksaan', { bold: true, size: 19 })], {
              widthPct: 28,
              margins: CELL_MARGIN_NONE,
            }),
            cell([p(':', { bold: true, size: 19, align: AlignmentType.CENTER })], {
              widthPct: 3,
              margins: CELL_MARGIN_NONE,
            }),
            cell([p(opdName, { bold: true, size: 19 })], {
              widthPct: 69,
              margins: CELL_MARGIN_NONE,
            }),
          ],
        }),
        new TableRow({
          children: [
            cell([p('Sasaran Pemeriksaan', { bold: true, size: 19 })], {
              widthPct: 28,
              margins: CELL_MARGIN_NONE,
            }),
            cell([p(':', { bold: true, size: 19, align: AlignmentType.CENTER })], {
              widthPct: 3,
              margins: CELL_MARGIN_NONE,
            }),
            cell([p(assignment.namaPenugasan, { bold: true, size: 19 })], {
              widthPct: 69,
              margins: CELL_MARGIN_NONE,
            }),
          ],
        }),
      ],
    });

    const reviewTable = new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: allSolidBorders,
      rows: [
        new TableRow({
          children: [
            cell(
              [p('Nomor\nUrut', { bold: true, size: 18, align: AlignmentType.CENTER, after: 0 })],
              { widthPct: 10, fill: headerFill, verticalAlign: VerticalAlign.CENTER }
            ),
            cell(
              [p('Reference', { bold: true, size: 18, align: AlignmentType.CENTER, after: 0 })],
              { widthPct: 22, fill: headerFill, verticalAlign: VerticalAlign.CENTER }
            ),
            cell(
              [p('Permasalahan', { bold: true, size: 18, align: AlignmentType.CENTER, after: 0 })],
              { widthPct: 34, fill: headerFill, verticalAlign: VerticalAlign.CENTER }
            ),
            cell(
              [p('Penyelesaian', { bold: true, size: 18, align: AlignmentType.CENTER, after: 0 })],
              { widthPct: 34, fill: headerFill, verticalAlign: VerticalAlign.CENTER }
            ),
          ],
        }),
        new TableRow({
          height: { value: 6800, rule: HeightRule.ATLEAST },
          children: [
            cell([p('')], { widthPct: 10 }),
            cell([p('')], { widthPct: 22 }),
            cell([p('')], { widthPct: 34 }),
            cell([p('')], { widthPct: 34 }),
          ],
        }),
      ],
    });

    const ttdTable = new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: borderlessTable,
      rows: [
        new TableRow({
          children: [
            cell([p('')], { widthPct: 48 }),
            cell(
              [
                p(sigHeading, {
                  size: 18,
                  align: AlignmentType.CENTER,
                  before: 240,
                  after: 860,
                }),
                p(signerName, {
                  bold: true,
                  size: 18,
                  align: AlignmentType.CENTER,
                  after: 10,
                }),
                p(`NIP. ${signerNip}`, { size: 18, align: AlignmentType.CENTER, after: 0 }),
              ],
              { widthPct: 52 }
            ),
          ],
        }),
      ],
    });

    blocks.push(
      headerGrid,
      p(titleText, {
        bold: true,
        size: 22,
        align: AlignmentType.CENTER,
        before: 200,
        after: 180,
      }),
      metaTable,
      p('', { before: 180 }),
      reviewTable,
      ttdTable
    );
  });

  return blocks;
}

// =====================================================================
// #8 SPTJMB (SURAT PERNYATAAN TANGGUNG JAWAB MUTLAK BERSAMA)
// =====================================================================
function buildSptjmbDoc(
  assignment: AssignmentRecord,
  settings: AppSettings,
  kopImage: { bytes: Uint8Array; type: 'png' | 'jpg' } | null,
  templateConfig?: DocumentTemplateConfig,
  options?: DocxGenerationOptions
): DocChild[] {
  const opening =
    templateConfig?.openingText?.trim() ||
    'Kami yang bertandatangan di bawah ini menyatakan bahwa :';
  const closing =
    templateConfig?.closingNote?.trim() ||
    'Demikian Surat Pernyataan Tanggung Jawab Mutlak Bersama (SPTJMB) ini kami buat, untuk digunakan sebagaimana mestinya.';
  const tanggalSelesaiId = getDocDateText(assignment, true);

  const signatureRows = assignment.team.map((member, idx) => {
    const pangkatVal = resolveMemberPangkat(member, options?.masterPegawai);
    return new TableRow({
      height: { value: 920, rule: HeightRule.ATLEAST },
      cantSplit: true,
      children: [
        cell([p(String(idx + 1), { size: 18, align: AlignmentType.CENTER })], {
          widthPct: 7,
          verticalAlign: VerticalAlign.CENTER,
          margins: CELL_MARGIN_NORMAL,
        }),
        cell(
          [
            p(member.name, { size: 18, after: 15 }),
            p(pangkatVal, { size: 17, after: 0 }),
          ],
          {
            widthPct: 39,
            verticalAlign: VerticalAlign.CENTER,
            margins: CELL_MARGIN_NORMAL,
          }
        ),
        cell([p(member.nip, { size: 18 })], {
          widthPct: 26,
          verticalAlign: VerticalAlign.CENTER,
          margins: CELL_MARGIN_NORMAL,
        }),
        cell([p('')], {
          widthPct: 28,
          verticalAlign: VerticalAlign.CENTER,
          margins: CELL_MARGIN_NORMAL,
        }),
      ],
    });
  });

  const sigTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: allSolidBorders,
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          cell([p('NO', { bold: true, size: 18, align: AlignmentType.CENTER, after: 0 })], {
            widthPct: 7,
            fill: 'F1F5F9',
          }),
          cell([p('NAMA', { bold: true, size: 18, align: AlignmentType.CENTER, after: 0 })], {
            widthPct: 39,
            fill: 'F1F5F9',
          }),
          cell([p('NIP', { bold: true, size: 18, align: AlignmentType.CENTER, after: 0 })], {
            widthPct: 26,
            fill: 'F1F5F9',
          }),
          cell(
            [p('TANDA TANGAN', { bold: true, size: 18, align: AlignmentType.CENTER, after: 0 })],
            { widthPct: 28, fill: 'F1F5F9' }
          ),
        ],
      }),
      ...(signatureRows.length > 0
        ? signatureRows
        : [
            new TableRow({
              height: { value: 920, rule: HeightRule.ATLEAST },
              children: [
                cell([p('1', { size: 18, align: AlignmentType.CENTER })], { widthPct: 7 }),
                cell([p('-', { size: 18 })], { widthPct: 39 }),
                cell([p('-', { size: 18 })], { widthPct: 26 }),
                cell([p('')], { widthPct: 28 }),
              ],
            }),
          ]),
    ],
  });

  const statementTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: borderlessTable,
    rows: [
      new TableRow({
        children: [
          cell([p('1.', { size: 19 })], { widthPct: 5, margins: CELL_MARGIN_NONE }),
          cell(
            [
              p(`Melaksanakan ${assignment.namaPenugasan}`, {
                size: 19,
                align: AlignmentType.JUSTIFIED,
                after: 40,
              }),
            ],
            { widthPct: 95, margins: CELL_MARGIN_NONE }
          ),
        ],
      }),
      new TableRow({
        children: [
          cell([p('2.', { size: 19 })], { widthPct: 5, margins: CELL_MARGIN_NONE }),
          cell(
            [
              p(
                'Dokumen Pendukung Perjalanan Dinas yang dilampirkan adalah benar dan dapat dipertanggung jawabkan.',
                { size: 19, align: AlignmentType.JUSTIFIED, after: 40 }
              ),
            ],
            { widthPct: 95, margins: CELL_MARGIN_NONE }
          ),
        ],
      }),
      new TableRow({
        children: [
          cell([p('3.', { size: 19 })], { widthPct: 5, margins: CELL_MARGIN_NONE }),
          cell(
            [
              p(
                'Kami bertanggung jawab sepenuhnya atas isi Surat Pernyataan Tanggung Jawab Mutlak Bersama (SPTJMB) ini.',
                { size: 19, align: AlignmentType.JUSTIFIED, after: 40 }
              ),
            ],
            { widthPct: 95, margins: CELL_MARGIN_NONE }
          ),
        ],
      }),
    ],
  });

  return [
    ...buildKopSurat(settings, kopImage, 'PEMERINTAH DAERAH KABUPATEN SUMEDANG', 'single'),
    p('SURAT PERNYATAAN TANGGUNG JAWAB MUTLAK BERSAMA', {
      bold: true,
      size: 21,
      align: AlignmentType.CENTER,
      before: 200,
      after: 15,
    }),
    p('(SPTJMB)', {
      bold: true,
      size: 21,
      align: AlignmentType.CENTER,
      after: 220,
    }),
    p(opening, { size: 19, before: 20, after: 100 }),
    statementTable,
    new Paragraph({
      spacing: { before: 120, after: 200 },
      indent: { firstLine: 560 },
      alignment: AlignmentType.JUSTIFIED,
      children: [new TextRun({ text: closing, size: 19, font: FONT })],
    }),
    p(`Sumedang, ${tanggalSelesaiId}`, {
      size: 19,
      align: AlignmentType.RIGHT,
      before: 80,
      after: 180,
    }),
    sigTable,
  ];
}

// =====================================================================
// FALLBACK GENERIC & KENDALI MUTU LAYOUT (sesuai Master Dokumen)
// =====================================================================
function buildGenericDoc(
  assignment: AssignmentRecord,
  docTypeName: string,
  settings: AppSettings,
  kopImage: { bytes: Uint8Array; type: 'png' | 'jpg' } | null,
  templateConfig?: DocumentTemplateConfig,
  options?: DocxGenerationOptions
): DocChild[] {
  const opdList = assignment.opdTargets.map((t) => t.opdName).join(', ');
  const nomorSpDisplay = assignment.nomorSp || '(Menunggu Penerbitan Nomor SP)';
  const titleDisplay = (templateConfig?.headerTitle || docTypeName).toUpperCase();
  const subtitleDisplay = templateConfig?.subtitle?.trim();
  const openingText = templateConfig?.openingText?.trim();
  const closingNote = templateConfig?.closingNote?.trim();
  const sections = templateConfig?.sectionsTemplate || [];
  const kmReq = options?.kmRequirement;
  const tanggalTtd = getDocDateText(assignment, false);

  const infoRows: Array<[string, string]> = [
    ['Nomor Register', assignment.nomorRegister],
    ['Nomor Surat Perintah', nomorSpDisplay],
    ['Jenis Penugasan / Irban', `${assignment.jenisPenugasan} — ${assignment.irban}`],
    ['Nama Penugasan', assignment.namaPenugasan],
    ['Uraian / Ruang Lingkup', assignment.uraianPenugasan],
    ['Dasar Penugasan', assignment.dasarSp],
    ['Objek Pemeriksaan (OPD)', opdList],
    [
      'Periode Pelaksanaan',
      `${formatDateId(assignment.tanggalMulai, true)} s.d. ${formatDateId(
        assignment.tanggalSelesai,
        true
      )} (${assignment.hariKerja} Hari Kerja)`,
    ],
    [
      'Kode Akun & Estimasi Biaya',
      `${assignment.kodeAkunAnggaran} — Rp ${formatNominalRupiahNoSymbol(assignment.biayaEstimasi)}`,
    ],
  ];

  if (kmReq) {
    infoRows.unshift(
      ['Kode & Tahap KM', `${kmReq.code} — ${KM_STAGE_LABELS[kmReq.stage]}`],
      [
        'Kategori / Cakupan KM',
        `${kmReq.categoryName || KM_STAGE_LABELS[kmReq.stage]} (${
          !kmReq.inspectionType || kmReq.inspectionType === 'ALL'
            ? 'Semua Jenis Pengawasan'
            : kmReq.inspectionType
        })`,
      ]
    );
  }

  const infoTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: allLightBorders,
    rows: infoRows.map(
      ([k, v]) =>
        new TableRow({
          children: [
            cell([p(k, { bold: true, size: 19, after: 0 })], { widthPct: 32, fill: 'F4F6FB' }),
            cell([p(v, { size: 19, after: 0 })], { widthPct: 68 }),
          ],
        })
    ),
  });

  const teamTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: allLightBorders,
    rows: [
      new TableRow({
        children: [
          cell([p('No', { bold: true, size: 18, color: 'FFFFFF', after: 0 })], {
            widthPct: 7,
            fill: '101B3D',
          }),
          cell([p('Peran Tim', { bold: true, size: 18, color: 'FFFFFF', after: 0 })], {
            widthPct: 26,
            fill: '101B3D',
          }),
          cell([p('Nama / Pangkat', { bold: true, size: 18, color: 'FFFFFF', after: 0 })], {
            widthPct: 35,
            fill: '101B3D',
          }),
          cell([p('NIP', { bold: true, size: 18, color: 'FFFFFF', after: 0 })], {
            widthPct: 21,
            fill: '101B3D',
          }),
          cell([p('Hari', { bold: true, size: 18, color: 'FFFFFF', after: 0 })], {
            widthPct: 11,
            fill: '101B3D',
          }),
        ],
      }),
      ...assignment.team.map(
        (m, idx) =>
          new TableRow({
            children: [
              cell([p(String(idx + 1), { size: 18, after: 0 })], { widthPct: 7 }),
              cell([p(resolveRoleLabel(m.role), { size: 18, after: 0 })], { widthPct: 26 }),
              cell(
                [
                  p(m.name, { size: 18, after: 8 }),
                  p(resolveMemberPangkat(m, options?.masterPegawai), {
                    size: 16,
                    color: '475569',
                    after: 0,
                  }),
                ],
                { widthPct: 35 }
              ),
              cell([p(m.nip, { size: 18, after: 0 })], { widthPct: 21 }),
              cell([p(`${m.days} Hari`, { size: 18, after: 0 })], { widthPct: 11 }),
            ],
          })
      ),
    ],
  });

  const openingParagraphs: Paragraph[] = openingText
    ? openingText.split('\n').filter(Boolean).map((line) =>
        p(line, { size: 19, align: AlignmentType.JUSTIFIED, before: 40, after: 60 })
      )
    : [];

  const sectionParagraphs: Paragraph[] = sections.flatMap((sec) => [
    p(sec.label, { bold: true, size: 20, color: '101B3D', before: 140, after: 40 }),
    ...(sec.content || '-')
      .split('\n')
      .map((line) =>
        p(line || ' ', { size: 19, align: AlignmentType.JUSTIFIED, before: 10, after: 35 })
      ),
  ]);

  const closingParagraphs: Paragraph[] = closingNote
    ? closingNote.split('\n').filter(Boolean).map((line) =>
        p(line, { size: 19, align: AlignmentType.JUSTIFIED, before: 100, after: 40 })
      )
    : [];

  return [
    ...buildKopSurat(settings, kopImage, 'PEMERINTAH DAERAH KABUPATEN SUMEDANG', 'double'),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      heading: HeadingLevel.HEADING_2,
      spacing: { before: 160, after: subtitleDisplay ? 30 : 60 },
      children: [
        new TextRun({
          text: titleDisplay,
          bold: true,
          underline: {},
          size: 24,
          font: FONT,
          color: '101B3D',
        }),
      ],
    }),
    ...(subtitleDisplay
      ? [
          p(subtitleDisplay, {
            size: 17,
            italics: true,
            color: '475569',
            align: AlignmentType.CENTER,
            after: 30,
          }),
        ]
      : []),
    p(`Nomor: ${nomorSpDisplay}`, { size: 19, align: AlignmentType.CENTER, after: 120 }),
    ...openingParagraphs,
    infoTable,
    ...sectionParagraphs,
    p('SUSUNAN TIM PENGAWASAN', { bold: true, size: 20, before: 200, after: 80 }),
    teamTable,
    ...closingParagraphs,
    p(`Sumedang, ${tanggalTtd}`, { size: 19, align: AlignmentType.RIGHT, before: 220, after: 20 }),
    p('INSPEKTUR DAERAH KABUPATEN SUMEDANG,', {
      bold: true,
      size: 19,
      align: AlignmentType.RIGHT,
      after: 640,
    }),
    p(settings.inspekturNama, {
      bold: true,
      underline: true,
      size: 19,
      align: AlignmentType.RIGHT,
      after: 15,
    }),
    p(`NIP. ${settings.inspekturNip}`, { size: 18, align: AlignmentType.RIGHT, after: 0 }),
  ];
}

// =====================================================================
// ENTRY POINTS
// =====================================================================
export async function buildDocxBlob(
  assignment: AssignmentRecord,
  docTypeName: string,
  settings: AppSettings,
  templateConfig?: DocumentTemplateConfig,
  options?: DocxGenerationOptions
): Promise<Blob> {
  if (templateConfig?.customFileDataUrl) {
    const customBlob = await fillDocxTemplateBlob(
      templateConfig.customFileDataUrl,
      assignment,
      settings,
      {
        masterPegawai: options?.masterPegawai,
        masterPenanggungJawab: options?.masterPenanggungJawab,
        templateConfig,
        kmRequirement: options?.kmRequirement,
      }
    );
    if (customBlob) {
      return customBlob;
    }
  }

  const kopImage = parseKopImage(settings);
  const idx = templateConfig?.index;

  let children: DocChild[];
  let footers: { default: Footer } | undefined;

  switch (idx) {
    case 1:
      children = buildKartuPenugasanDoc(assignment, settings, kopImage, templateConfig, options);
      break;
    case 2:
      children = buildSuratPerintahDoc(assignment, settings, kopImage, templateConfig, options);
      footers = { default: buildBsreFooter() };
      break;
    case 3:
      children = buildSppdDepanDoc(assignment, settings, kopImage, templateConfig, options);
      break;
    case 4:
      children = buildSppdBelakangDoc(assignment, settings, options);
      break;
    case 5:
      children = buildReviewSheetDoc(assignment, settings, kopImage, 'inspektur', templateConfig, options);
      break;
    case 6:
      children = buildReviewSheetDoc(assignment, settings, kopImage, 'pm', templateConfig, options);
      break;
    case 7:
      children = buildReviewSheetDoc(assignment, settings, kopImage, 'pt', templateConfig, options);
      break;
    case 8:
      children = buildSptjmbDoc(assignment, settings, kopImage, templateConfig, options);
      break;
    case 9: {
      const plan =
        options?.ranwasPlan ||
        assignmentToRanwasPlan(assignment, options?.masterPenanggungJawab || [], settings);
      children = buildPiaDocBlocks(
        plan,
        settings,
        options?.masterPenanggungJawab || [],
        templateConfig
      );
      break;
    }
    case 10: {
      const plan =
        options?.ranwasPlan ||
        assignmentToRanwasPlan(assignment, options?.masterPenanggungJawab || [], settings);
      children = buildDppDocBlocks(plan, settings, templateConfig);
      break;
    }
    default:
      children = buildGenericDoc(assignment, docTypeName, settings, kopImage, templateConfig, options);
      break;
  }

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: {
              width: 11906, // A4 width in twips
              height: 16838, // A4 height in twips
            },
            margin: {
              top: 720,
              right: 840,
              bottom: 720,
              left: 840,
            },
          },
        },
        footers,
        children,
      },
    ],
  });

  return Packer.toBlob(doc);
}

export async function generateAndDownloadDocx(
  assignment: AssignmentRecord,
  docTypeName: string,
  fileName: string,
  settings: AppSettings,
  templateConfig?: DocumentTemplateConfig,
  options?: DocxGenerationOptions
): Promise<Blob> {
  const blob = await buildDocxBlob(assignment, docTypeName, settings, templateConfig, options);
  triggerBlobDownload(blob, fileName);
  return blob;
}
