const express = require('express');
const {
  getDashboard,
  getCourseProgress,
  toggleModuleProgress,
  submitAssignment,
  submitAssessment,
} = require('../controllers/progressController');
const { requireAuth } = require('../middleware/authMiddleware');
const { validateUuidParam } = require('../middleware/validateCourse');
const {
  validateModuleTogglePayload,
  validateAssignmentPayload,
  validateAssessmentPayload,
} = require('../middleware/validateAuth');

const router = express.Router();

const validateCourseParam = validateUuidParam('courseId', 'Course');
const validateTopicParam = validateUuidParam('topicId', 'Module topic');

router.get('/dashboard', requireAuth, getDashboard);
router.get('/:courseId', requireAuth, validateCourseParam, getCourseProgress);
router.put(
  '/:courseId/modules/:topicId',
  requireAuth,
  validateCourseParam,
  validateTopicParam,
  validateModuleTogglePayload,
  toggleModuleProgress
);
router.post(
  '/:courseId/assignments',
  requireAuth,
  validateCourseParam,
  validateAssignmentPayload,
  submitAssignment
);
router.post(
  '/:courseId/assessments',
  requireAuth,
  validateCourseParam,
  validateAssessmentPayload,
  submitAssessment
);

module.exports = router;
