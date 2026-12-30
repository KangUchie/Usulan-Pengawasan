import { TemplateSectionDraft } from '../types';

export interface AiDraftPayload {
  docType: 'PIA' | 'DPP';
  judul?: string;
  opdNama?: string;
  jenisPenugasan?: string;
  instruksiTambahan?: string;
  tahun?: number;
}

export interface AiPiaFormSuggestion {
  sasaranStrategis: string;
  areaFokus: string;
  ruangLingkup: string;
  kriteriaEvaluasi: string;
  metodologi: string;
  kebutuhanSumberDaya: string;
}

export interface AiDppFormSuggestion {
  tujuanPengawasan: string;
  dasarPenugasan: string;
  catatanRevisi: string;
}

export interface AiDraftResult {
  headerTitle: string;
  openingText: string;
  closingNote: string;
  sections: TemplateSectionDraft[];
  formSuggestion?: AiPiaFormSuggestion | AiDppFormSuggestion;
}

export async function requestAiDocDraft(payload: AiDraftPayload): Promise<AiDraftResult> {
  const response = await fetch('/api/gemini/draft-doc', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  let body: { ok?: boolean; data?: AiDraftResult; error?: string } | null = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok || !body?.ok || !body?.data) {
    throw new Error(
      body?.error || `Permintaan AI gagal (kode ${response.status}). Silakan coba kembali.`
    );
  }

  return body.data;
}
