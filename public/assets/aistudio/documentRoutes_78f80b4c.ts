import { Router } from 'express';
import { db } from '../db/database.ts';
import { requireRole } from '../middleware/auth.ts';
import { DocumentStatus, ReviewStatus } from '../db/schema.ts';
// @standalone-exclude-start
import { buildStandaloneDocumentZip } from '../utils/documentStandalonePackager.ts';
import { buildStandaloneTemplateZip } from '../utils/templateStandalonePackager.ts';
// @standalone-exclude-end

const router = Router();

const getActor = (req: any) =>
  req.currentUser ||
  db.getUserByRole('ADMIN') || {
    id: 'usr-1',
    name: 'Administrator APIP',
    role: 'ADMIN' as const,
    email: 'admin@sumedangkab.go.id',
    username: 'admin',
  };

// GET all document categories
router.get('/categories', (req, res) => {
  const categories = db.getDocumentCategories();
  res.json({ categories });
});

// GET document requirements (optionally filtered by inspection_type_id, applies_to, category_id)
router.get('/requirements', (req, res) => {
  const { category_id, applies_to, inspection_type_id } = req.query;
  const requirements = db.getDocumentRequirements({
    category_id: category_id as string | undefined,
    applies_to: applies_to as string | undefined,
    inspection_type_id: inspection_type_id as string | undefined,
  });
  res.json({ requirements });
});

// POST new document requirement (admin/inspektur)
router.post(
  '/requirements',
  requireRole(['ADMIN', 'INSPEKTUR']),
  (req, res) => {
    const newReq = db.createDocumentRequirement(req.body, getActor(req));
    res.status(201).json({ requirement: newReq });
  }
);

// PUT update document requirement (admin/inspektur)
router.put(
  '/requirements/:id',
  requireRole(['ADMIN', 'INSPEKTUR']),
  (req, res) => {
    const updated = db.updateDocumentRequirement(req.params.id, req.body, getActor(req));
    if (!updated) {
      return res.status(404).json({ error: 'Persyaratan dokumen tidak ditemukan' });
    }
    res.json({ requirement: updated });
  }
);

// GET overall document KPI across all assignments
router.get('/overall-kpi', (req, res) => {
  const stats = db.getOverallDocumentKPI();
  res.json({ stats });
});

// @standalone-exclude-start
// GET download standalone portable Kendali Mutu (KM) Pengawasan module ZIP
router.get('/export/standalone-zip', (_req, res) => {
  try {
    const zipBuffer = buildStandaloneDocumentZip();
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="kendali-mutu-km-pengawasan-mandiri.zip"'
    );
    res.setHeader('Content-Length', String(zipBuffer.length));
    res.send(zipBuffer);
  } catch (err: any) {
    console.error('[Documents] Gagal membuat paket ZIP KM Pengawasan:', err);
    res.status(500).json({ error: err?.message || 'Gagal membuat paket ZIP Kendali Mutu (KM) Pengawasan.' });
  }
});

// GET download standalone portable Master Tenplet Dokumen module ZIP
router.get('/templates/export/standalone-zip', (_req, res) => {
  try {
    const zipBuffer = buildStandaloneTemplateZip();
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="master-tenplet-dokumen-mandiri.zip"'
    );
    res.setHeader('Content-Length', String(zipBuffer.length));
    res.send(zipBuffer);
  } catch (err: any) {
    console.error('[Documents] Gagal membuat paket ZIP Master Tenplet Dokumen:', err);
    res.status(500).json({ error: err?.message || 'Gagal membuat paket ZIP Master Tenplet Dokumen.' });
  }
});
// @standalone-exclude-end

// GET review queue (documents waiting for review/re-review)
router.get('/queue', (req, res) => {
  const queue = db.getReviewQueue();
  res.json({ queue });
});

// GET all documents for a specific assignment
router.get('/assignment/:assignmentId', (req, res) => {
  const { assignmentId } = req.params;
  const assignment = db.getAssignmentById(assignmentId);
  if (!assignment) {
    return res.status(404).json({ error: 'Penugasan tidak ditemukan' });
  }

  const documents = db.getAssignmentDocuments(assignmentId);
  const kpi = db.calculateDocumentKPI(assignmentId);

  const org = db.getOrganizationById(assignment.organization_id);
  const type = db.getInspectionTypes().find((t) => t.id === assignment.inspection_type_id);
  const employees = db.getEmployees();

  // Find ketua tim & dalnis from members
  const ketuaTimMember = assignment.members.find((m) => m.role_code === 'KETUA_TIM');
  const dalnisMember = assignment.members.find((m) => m.role_code === 'DALNIS');
  const dalmuMember = assignment.members.find((m) => m.role_code === 'DALMU');

  const getEmpName = (empId?: string) => {
    if (!empId) return '-';
    const emp = employees.find((e) => e.id === empId);
    return emp ? `${emp.gelar_depan ? emp.gelar_depan + ' ' : ''}${emp.nama}${emp.gelar_belakang ? ', ' + emp.gelar_belakang : ''}` : '-';
  };

  res.json({
    assignment: {
      ...assignment,
      organization_name: org?.name || assignment.object_name,
      inspection_type_name: type?.name || 'Pengawasan',
      inspection_type_category: type?.category || 'AUDIT',
      ketua_tim_name: getEmpName(ketuaTimMember?.employee_id),
      dalnis_name: getEmpName(dalnisMember?.employee_id),
      dalmu_name: getEmpName(dalmuMember?.employee_id),
    },
    kpi,
    documents,
  });
});

// GET document KPI for a specific assignment
router.get('/assignment/:assignmentId/kpi', (req, res) => {
  const { assignmentId } = req.params;
  const kpi = db.calculateDocumentKPI(assignmentId);
  res.json({ kpi });
});

// POST upload/update document for an assignment
router.post(
  '/assignment/:assignmentId/upload',
  requireRole(['ADMIN', 'INSPEKTUR', 'IRBAN', 'DALMU', 'DALNIS', 'KETUA_TIM', 'ANGGOTA']),
  (req, res) => {
    const { assignmentId } = req.params;
    const {
      requirement_id,
      document_number,
      document_date,
      title,
      description,
      file_name,
      file_url,
      file_size,
      mime_type,
      change_notes,
    } = req.body;

    if (!requirement_id || !file_name) {
      return res.status(400).json({ error: 'ID Persyaratan Dokumen dan Berkas (file_name) wajib diisi' });
    }

    try {
      const result = db.uploadAssignmentDocument(
        assignmentId,
        requirement_id,
        {
          document_number,
          document_date,
          title,
          description,
          file_name,
          file_url,
          file_size,
          mime_type,
          change_notes,
        },
        getActor(req)
      );

      // Return refreshed KPI as well
      const kpi = db.calculateDocumentKPI(assignmentId);

      res.status(201).json({
        message: 'Dokumen berhasil diunggah',
        document: result.document,
        version: result.version,
        kpi,
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Gagal mengunggah dokumen' });
    }
  }
);

// POST submit document review
router.post(
  '/:documentId/review',
  requireRole(['ADMIN', 'INSPEKTUR', 'IRBAN', 'DALMU', 'DALNIS', 'REVIEWER', 'KETUA_TIM']),
  (req, res) => {
    const { documentId } = req.params;
    const { review_status, review_notes, recommendation } = req.body;

    if (!review_status || !review_notes) {
      return res.status(400).json({ error: 'Status review dan catatan review wajib diisi' });
    }

    const validStatuses: ReviewStatus[] = ['DISETUJUI', 'PERLU_PERBAIKAN', 'TIDAK_SESUAI', 'REVIEW_ULANG'];
    if (!validStatuses.includes(review_status)) {
      return res.status(400).json({ error: 'Status review tidak valid' });
    }

    try {
      const result = db.submitDocumentReview(
        documentId,
        {
          review_status,
          review_notes,
          recommendation,
        },
        getActor(req)
      );

      const kpi = db.calculateDocumentKPI(result.document.assignment_id);

      res.json({
        message: 'Review dokumen berhasil disimpan',
        document: result.document,
        review: result.review,
        kpi,
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Gagal menyimpan review dokumen' });
    }
  }
);

// POST approve document
router.post(
  '/:documentId/approve',
  requireRole(['ADMIN', 'INSPEKTUR', 'IRBAN', 'DALMU', 'DALNIS']),
  (req, res) => {
    const { documentId } = req.params;
    const { notes } = req.body;

    try {
      const doc = db.approveDocument(documentId, notes, getActor(req));
      const kpi = db.calculateDocumentKPI(doc.assignment_id);
      res.json({
        message: 'Dokumen berhasil disetujui',
        document: doc,
        kpi,
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Gagal menyetujui dokumen' });
    }
  }
);

// POST finalize document (set to FINAL)
router.post(
  '/:documentId/finalize',
  requireRole(['ADMIN', 'INSPEKTUR', 'IRBAN', 'DALMU']),
  (req, res) => {
    const { documentId } = req.params;

    try {
      const doc = db.finalizeDocument(documentId, getActor(req));
      const kpi = db.calculateDocumentKPI(doc.assignment_id);
      res.json({
        message: 'Dokumen berhasil ditetapkan sebagai FINAL',
        document: doc,
        kpi,
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Gagal menetapkan dokumen final' });
    }
  }
);

export default router;
