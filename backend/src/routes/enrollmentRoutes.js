const express = require('express');
const { getEnrollments, createEnrollment } = require('../controllers/enrollmentController');
const { requireAuth } = require('../middleware/authMiddleware');
const { validateEnrollmentPayload } = require('../middleware/validateCourse');

const router = express.Router();

router.get('/', requireAuth, getEnrollments);
router.post('/', requireAuth, validateEnrollmentPayload, createEnrollment);

module.exports = router;
