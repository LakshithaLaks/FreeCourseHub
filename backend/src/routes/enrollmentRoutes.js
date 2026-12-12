const express = require('express');
const { getEnrollments, createEnrollment } = require('../controllers/enrollmentController');
const { optionalAuth } = require('../middleware/authMiddleware');
const {
  validateEnrollmentQuery,
  validateEnrollmentPayload,
} = require('../middleware/validateCourse');

const router = express.Router();

router.get('/', optionalAuth, validateEnrollmentQuery, getEnrollments);
router.post('/', optionalAuth, validateEnrollmentPayload, createEnrollment);

module.exports = router;
