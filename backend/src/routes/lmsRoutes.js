const path = require('path');
const express = require('express');
const multer = require('multer');
const {
  getEnrolledCourseWorkspace,
  getModuleContent,
  getModulePdfSignedUrl,
  downloadModulePdf,
  getModuleAssessment,
  submitModuleAssessment,
  getWeeklyAssessment,
  submitWeeklyAssessment,
  continueToNextWeek,
  submitCourseAssignment,
  downloadAssignmentFile,
  getFinalAssessment,
  submitFinalAssessment,
  listMyCertificates,
  downloadCertificatePdf,
} = require('../controllers/lmsController');
const { requireAuth } = require('../middleware/authMiddleware');
const { validateUuidParam } = require('../middleware/validateCourse');
const { AppError } = require('../middleware/errorHandler');

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.txt', '.md', '.js', '.py', '.html', '.css', '.zip']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB max
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return cb(
        new AppError(
          `Unsupported file type "${ext}". Permitted formats: PDF, TXT, MD, JS, PY, HTML, CSS, ZIP.`,
          400,
          'INVALID_FILE_TYPE'
        )
      );
    }
    return cb(null, true);
  },
});

const router = express.Router();

const validateCourseId = validateUuidParam('courseId', 'Course');
const validateModuleId = validateUuidParam('moduleId', 'Module');
const validateAssignmentId = validateUuidParam('assignmentId', 'Assignment');
const validateCertId = validateUuidParam('certificateId', 'Certificate');

// Certificates
router.get('/certificates', requireAuth, listMyCertificates);
router.get('/certificates/:certificateId/download', requireAuth, validateCertId, downloadCertificatePdf);

// Enrolled course LMS workspace
router.get('/courses/:courseId', requireAuth, validateCourseId, getEnrolledCourseWorkspace);

// Protected modules, PDFs & module assessments
router.get('/courses/:courseId/modules/:moduleId', requireAuth, validateCourseId, validateModuleId, getModuleContent);
router.get('/courses/:courseId/modules/:moduleId/pdf-url', requireAuth, validateCourseId, validateModuleId, getModulePdfSignedUrl);
router.get('/courses/:courseId/modules/:moduleId/pdf', requireAuth, validateCourseId, validateModuleId, downloadModulePdf);
router.get('/courses/:courseId/modules/:moduleId/assessment', requireAuth, validateCourseId, validateModuleId, getModuleAssessment);
router.post('/courses/:courseId/modules/:moduleId/assessment', requireAuth, validateCourseId, validateModuleId, submitModuleAssessment);

// Protected weekly assessments & next-week progression
router.get('/courses/:courseId/weeks/:weekNumber/assessment', requireAuth, validateCourseId, getWeeklyAssessment);
router.post('/courses/:courseId/weeks/:weekNumber/assessment', requireAuth, validateCourseId, submitWeeklyAssessment);
router.post('/courses/:courseId/weeks/:weekNumber/continue', requireAuth, validateCourseId, continueToNextWeek);

// Protected assignments
router.post(
  '/courses/:courseId/assignments/:assignmentId/submit',
  requireAuth,
  validateCourseId,
  validateAssignmentId,
  upload.single('file'),
  submitCourseAssignment
);
router.get(
  '/courses/:courseId/assignments/:assignmentId/file',
  requireAuth,
  validateCourseId,
  validateAssignmentId,
  downloadAssignmentFile
);

// Protected final 15-question assessment
router.get('/courses/:courseId/final-assessment', requireAuth, validateCourseId, getFinalAssessment);
router.post('/courses/:courseId/final-assessment', requireAuth, validateCourseId, submitFinalAssessment);

module.exports = router;
