const express = require('express');
const {
  getEnrollmentsByVisitor,
  createEnrollment,
} = require('../controllers/enrollmentController');
const {
  validateEnrollmentQuery,
  validateEnrollmentPayload,
} = require('../middleware/validateCourse');

const router = express.Router();

router.get('/', validateEnrollmentQuery, getEnrollmentsByVisitor);
router.post('/', validateEnrollmentPayload, createEnrollment);

module.exports = router;
