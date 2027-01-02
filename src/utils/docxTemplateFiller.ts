import JSZip from 'jszip';
import {
  AppSettings,
  AssignmentRecord,
  DocumentTemplateConfig,
  KmDocumentRequirement,
  MasterPegawai,
  MasterPenanggungJawab,
} from '../types';
import { KM_STAGE_LABELS } from '../modules/kendali-mutu/kmSeeds';
import { formatDateId } from './dateUtils';

export interface DocxFillExtra {
  masterPegawai?: MasterPegawai[];
  masterPenanggungJawab?: MasterPenanggungJawab[];
  templateConfig?: DocumentTemplateConfig;
  kmRequirement?: KmDocumentRequirement;
}

export function isDocxDataUrl(dataUrl?: string, fileName?: string): boolean {
  if (!dataUrl || typeof dataUrl !== 'string') return false;
  const lowerName = (fileName || '').toLowerCase();
  if (lowerName.endsWith('.doc') && !lowerName.endsWith('.docx')) return false;
  return (
    dataUrl.startsWith('data:application/vnd.openxmlformats-officedocument.wordprocessingml.document') ||
    dataUrl.startsWith('data:application/octet-stream') ||
    dataUrl.startsWith('data:application/zip') ||
    (lowerName.endsWith('.docx') && dataUrl.includes(';base64,'))
  );
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array | null {
  try {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) return null;
    const base64 = dataUrl.slice(commaIdx + 1).trim();
    if (!base64) return null;
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function bundleBlobsAsZip(
  entries: Array<{ name: string; blob: Blob }>
): Promise<Blob> {
  const zip = new JSZip();
  for (const entry of entries) {
    zip.file(entry.name, entry.blob);
  }
  return zip.generateAsync({ type: 'blob' });
}

function buildTokenMap(
  assignment: AssignmentRecord,
  settings: AppSettings,
  extra?: DocxFillExtra
): Record<string, string> {
  const findMember = (keyword: string) =>
    assignment.team.find((m) => m.role.toLowerCase().includes(keyword.toLowerCase()));

  const pjMember = findMember('penanggung jawab');
  const pmMember = findMember('pengendali mutu');
  const ptMember = findMember('pengendali teknis');
  const ktMember = findMember('ketua tim');
  const anggotaMembers = assignment.team.filter((m) =>
    m.role.toLowerCase().includes('anggota tim')
  );

  const irbanKey = (assignment.irban || '').toLowerCase();
  const pjIrban = (extra?.masterPenanggungJawab || []).find(
    (p) =>
      p.aktif &&
      (p.nama.toLowerCase() === irbanKey ||
        p.kode.toLowerCase() === irbanKey ||
        p.nama.toLowerCase().includes(irbanKey))
  );

  const tanggalDoc = assignment.tanggalSp || assignment.tanggalMulai || assignment.tanggalPengajuan;
  const tanggalTtdStr = formatDateId(tanggalDoc, true);
  const biayaFormatted = new Intl.NumberFormat('id-ID').format(assignment.biayaEstimasi || 0);
  const opdList = assignment.opdTargets.map((t) => t.opdName).filter(Boolean).join(', ') || '-';
  const opdSemi = assignment.opdTargets.map((t) => t.opdName).filter(Boolean).join('; ') || '-';
  const auditiList =
    assignment.opdTargets.map((t) => t.auditiName || t.opdName).filter(Boolean).join('; ') || '-';
  const alamatOpd =
    assignment.opdTargets.map((t) => t.alamat).filter(Boolean).join('; ') || '-';

  const timList =
    assignment.team.map((m, i) => `${i + 1}. ${m.name} (${m.role})`).join('\n') || '-';
  const anggotaList =
    anggotaMembers.map((m, i) => `${i + 1}. ${m.name} (NIP. ${m.nip})`).join('\n') || '-';

  const req = extra?.kmRequirement;
  const tpl = extra?.templateConfig;

  return {
    NOMOR_REGISTER: assignment.nomorRegister || '-',
    NOMOR_SP: assignment.nomorSp || '(Menunggu Nomor SP)',
    TANGGAL_SP: tanggalTtdStr,
    TANGGAL_PENGAJUAN: formatDateId(assignment.tanggalPengajuan, true),
    TANGGAL_MULAI: formatDateId(assignment.tanggalMulai, true),
    TANGGAL_SELESAI: formatDateId(assignment.tanggalSelesai, true),
    PERIODE: `${formatDateId(assignment.tanggalMulai, true)} s.d. ${formatDateId(
      assignment.tanggalSelesai,
      true
    )}`,
    HARI_KERJA: String(assignment.hariKerja || 0),
    TAHUN: String(assignment.tahunAnggaran),
    TAHUN_ANGGARAN: String(assignment.tahunAnggaran),
    JENIS_PENUGASAN: assignment.jenisPenugasan || '-',
    IRBAN: assignment.irban || '-',
    NAMA_PENUGASAN: assignment.namaPenugasan || '-',
    JUDUL_PENUGASAN: assignment.namaPenugasan || '-',
    URAIAN_PENUGASAN: assignment.uraianPenugasan || '-',
    DASAR_SP: assignment.dasarSp || '-',
    DASAR_PENUGASAN: assignment.dasarSp || '-',
    OPD: opdList,
    OPD_SASARAN: opdSemi,
    AUDITI: auditiList,
    ALAMAT_OPD: alamatOpd,
    ALAT_ANGKUTAN: assignment.alatAngkutan || 'Kendaraan Dinas',
    KODE_AKUN: assignment.kodeAkunAnggaran || '-',
    BIAYA_ESTIMASI: `Rp ${biayaFormatted}`,
    PENANGGUNG_JAWAB: pjMember?.name || pjIrban?.pejabatNama || settings.inspekturNama || '-',
    PENGENDALI_MUTU: pmMember?.name || pjIrban?.pejabatNama || '-',
    PENGENDALI_TEKNIS: ptMember?.name || '-',
    KETUA_TIM: ktMember?.name || '-',
    ANGGOTA_TIM: anggotaList,
    TIM: timList,
    SUSUNAN_TIM: timList,
    INSTANSI: settings.instansi || 'Inspektorat Daerah Kabupaten Sumedang',
    ALAMAT_INSTANSI: settings.alamatInstansi || '-',
    TELEPON_INSTANSI: settings.telepon || '-',
    EMAIL_INSTANSI: settings.email || '-',
    INSPEKTUR_NAMA: settings.inspekturNama || '-',
    INSPEKTUR_NIP: settings.inspekturNip || '-',
    INSPEKTUR_PANGKAT: settings.inspekturPangkat || '-',
    TANGGAL_TTD: `Sumedang, ${tanggalTtdStr}`,
    JUDUL_DOKUMEN: tpl?.headerTitle || req?.name || '-',
    NAMA_DOKUMEN: req?.name || tpl?.name || '-',
    KODE_DOKUMEN: req?.code || tpl?.shortName || '-',
    TAHAP: req ? KM_STAGE_LABELS[req.stage] : '-',
    KATEGORI: req?.categoryName || '-',
    DESKRIPSI: req?.description || tpl?.openingText || '-',
  };
}

const TOKEN_PATTERN = /\{\{\s*([A-Za-z0-9_]+)\s*\}\}|\{\s*([A-Za-z0-9_]+)\s*\}|\[\s*([A-Z0-9_]{3,})\s*\]/g;

function applyTokensToString(
  input: string,
  tokenMap: Record<string, string>
): { text: string; changed: boolean } {
  let changed = false;
  const text = input.replace(TOKEN_PATTERN, (full, k1, k2, k3) => {
    const rawKey = (k1 || k2 || k3 || '').toUpperCase();
    if (Object.prototype.hasOwnProperty.call(tokenMap, rawKey)) {
      changed = true;
      return tokenMap[rawKey];
    }
    return full;
  });
  return { text, changed };
}

function expandNewlinesInTextNode(doc: Document, tNode: Element): void {
  const val = tNode.textContent || '';
  if (!val.includes('\n')) return;
  const parentRun = tNode.parentNode;
  if (!parentRun) return;

  const ns = tNode.namespaceURI || 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const segments = val.split('\n');
  tNode.textContent = segments[0];
  tNode.setAttribute('xml:space', 'preserve');

  let anchor: Node = tNode;
  for (let i = 1; i < segments.length; i++) {
    const brEl = doc.createElementNS(ns, 'w:br');
    const nextT = doc.createElementNS(ns, 'w:t');
    nextT.setAttribute('xml:space', 'preserve');
    nextT.textContent = segments[i];
    if (anchor.nextSibling) {
      parentRun.insertBefore(brEl, anchor.nextSibling);
      parentRun.insertBefore(nextT, brEl.nextSibling);
    } else {
      parentRun.appendChild(brEl);
      parentRun.appendChild(nextT);
    }
    anchor = nextT;
  }
}

function replaceTokensInWordXml(xmlContent: string, tokenMap: Record<string, string>): string {
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xmlContent, 'application/xml');
  if (xmlDoc.getElementsByTagName('parsererror').length > 0) {
    return xmlContent;
  }

  const allNodes = xmlDoc.getElementsByTagName('*');
  const paragraphs: Element[] = [];
  for (let i = 0; i < allNodes.length; i++) {
    if (allNodes[i].localName === 'p') {
      paragraphs.push(allNodes[i]);
    }
  }

  for (const para of paragraphs) {
    const subNodes = para.getElementsByTagName('*');
    const tNodes: Element[] = [];
    for (let i = 0; i < subNodes.length; i++) {
      if (subNodes[i].localName === 't') {
        tNodes.push(subNodes[i]);
      }
    }
    if (tNodes.length === 0) continue;

    // 1. Direct pass inside individual <w:t> nodes
    const expandedNodes = new Set<Element>();
    for (const tNode of tNodes) {
      const orig = tNode.textContent || '';
      const res = applyTokensToString(orig, tokenMap);
      if (res.changed) {
        tNode.textContent = res.text;
        tNode.setAttribute('xml:space', 'preserve');
        if (res.text.includes('\n')) {
          expandedNodes.add(tNode);
        }
      }
    }

    // 2. Cross-run pass for placeholders split across <w:r><w:t> nodes in the same paragraph
    const spans: Array<{ node: Element; start: number; end: number; text: string }> = [];
    let combined = '';
    for (const tNode of tNodes) {
      const text = tNode.textContent || '';
      spans.push({ node: tNode, start: combined.length, end: combined.length + text.length, text });
      combined += text;
    }

    if (combined.includes('{') || combined.includes('[')) {
      TOKEN_PATTERN.lastIndex = 0;
      const matches: Array<{ start: number; end: number; replacement: string }> = [];
      let m: RegExpExecArray | null;
      while ((m = TOKEN_PATTERN.exec(combined)) !== null) {
        const key = (m[1] || m[2] || m[3] || '').toUpperCase();
        if (Object.prototype.hasOwnProperty.call(tokenMap, key)) {
          matches.push({
            start: m.index,
            end: m.index + m[0].length,
            replacement: tokenMap[key],
          });
        }
      }

      // Apply matches from right to left so offsets stay valid
      for (let i = matches.length - 1; i >= 0; i--) {
        const { start, end, replacement } = matches[i];
        let inserted = false;
        for (const sp of spans) {
          if (sp.end <= start || sp.start >= end) continue;
          const localStart = Math.max(0, start - sp.start);
          const localEnd = Math.min(sp.text.length, end - sp.start);
          const before = sp.text.slice(0, localStart);
          const after = sp.text.slice(localEnd);
          const nextText = inserted ? before + after : before + replacement + after;
          inserted = true;
          sp.text = nextText;
          sp.node.textContent = nextText;
          sp.node.setAttribute('xml:space', 'preserve');
          if (nextText.includes('\n')) {
            expandedNodes.add(sp.node);
          }
        }
      }
    }

    for (const tNode of expandedNodes) {
      expandNewlinesInTextNode(xmlDoc, tNode);
    }
  }

  return new XMLSerializer().serializeToString(xmlDoc);
}

export async function fillDocxTemplateBlob(
  dataUrl: string,
  assignment: AssignmentRecord,
  settings: AppSettings,
  extra?: DocxFillExtra
): Promise<Blob | null> {
  if (!isDocxDataUrl(dataUrl, extra?.templateConfig?.customFileName || extra?.kmRequirement?.sampleTemplateFileName)) {
    return null;
  }
  const bytes = dataUrlToUint8Array(dataUrl);
  if (!bytes) return null;

  try {
    const zip = await JSZip.loadAsync(bytes);
    if (!zip.file('word/document.xml')) {
      return null;
    }

    const tokenMap = buildTokenMap(assignment, settings, extra);
    const targetXmlPaths = Object.keys(zip.files).filter(
      (name) =>
        !zip.files[name].dir &&
        (name === 'word/document.xml' ||
          /^word\/header\d*\.xml$/i.test(name) ||
          /^word\/footer\d*\.xml$/i.test(name))
    );

    for (const xmlPath of targetXmlPaths) {
      const file = zip.file(xmlPath);
      if (!file) continue;
      const xmlText = await file.async('string');
      const updatedXml = replaceTokensInWordXml(xmlText, tokenMap);
      if (updatedXml !== xmlText) {
        zip.file(xmlPath, updatedXml);
      }
    }

    return await zip.generateAsync({
      type: 'blob',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });
  } catch {
    return null;
  }
}
