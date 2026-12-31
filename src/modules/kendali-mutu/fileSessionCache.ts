// In-memory session cache for uploaded KM files so large binary/base64 payloads
// are never stored inside localStorage or Firestore section documents.

interface CachedSessionFile {
  objectUrl: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

const sessionFiles = new Map<string, CachedSessionFile>();

export function buildKmFileCacheKey(
  assignmentId: string,
  requirementId: string,
  versionNumber: number
): string {
  return `${assignmentId}__${requirementId}__v${versionNumber}`;
}

export function cacheKmSessionFile(
  assignmentId: string,
  requirementId: string,
  versionNumber: number,
  file: File
): void {
  const key = buildKmFileCacheKey(assignmentId, requirementId, versionNumber);
  const existing = sessionFiles.get(key);
  if (existing) {
    URL.revokeObjectURL(existing.objectUrl);
  }
  sessionFiles.set(key, {
    objectUrl: URL.createObjectURL(file),
    fileName: file.name,
    mimeType: file.type || 'application/octet-stream',
    sizeBytes: file.size,
  });
}

export function getKmSessionFile(
  assignmentId: string,
  requirementId: string,
  versionNumber: number
): CachedSessionFile | null {
  const key = buildKmFileCacheKey(assignmentId, requirementId, versionNumber);
  return sessionFiles.get(key) || null;
}

export function triggerKmFileDownload(
  assignmentId: string,
  requirementId: string,
  versionNumber: number
): boolean {
  const cached = getKmSessionFile(assignmentId, requirementId, versionNumber);
  if (!cached) return false;
  const link = document.createElement('a');
  link.href = cached.objectUrl;
  link.download = cached.fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  return true;
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Gagal membaca berkas sebagai data URL.'));
      }
    };
    reader.onerror = () => reject(new Error('Gagal membaca berkas yang dipilih.'));
    reader.readAsDataURL(file);
  });
}

function dataUrlToBlobSafe(dataUrl: string, fallbackMime?: string): Blob | null {
  try {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) return null;
    const header = dataUrl.slice(0, commaIdx);
    const base64Data = dataUrl.slice(commaIdx + 1);
    const mimeMatch = header.match(/data:([^;]+);base64/i);
    const mimeType = mimeMatch?.[1] || fallbackMime || 'application/octet-stream';
    const binary = atob(base64Data);
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mimeType });
  } catch {
    return null;
  }
}

export function downloadKmSampleTemplate(req: {
  sampleTemplateDataUrl?: string;
  sampleTemplateFileName?: string;
  sampleTemplateMimeType?: string;
}): boolean {
  if (!req.sampleTemplateDataUrl || !req.sampleTemplateFileName) return false;
  const blob = dataUrlToBlobSafe(req.sampleTemplateDataUrl, req.sampleTemplateMimeType);
  if (!blob) return false;
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = req.sampleTemplateFileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => {
    URL.revokeObjectURL(objectUrl);
  }, 1500);
  return true;
}

