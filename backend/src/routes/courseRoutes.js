const express = require('express');
const {
  getAllCourses,
  getCourseById,
  createCourse,
  updateCourse,
  deleteCourse,
  getCourseWeeks,
  getCourseSyllabus,
} = require('../controllers/courseController');
const {
  validateCourseId,
  validateCourseQuery,
  validateCoursePayload,
} = require('../middleware/validateCourse');

const router = express.Router();

// Course CRUD endpoints
router.get('/', validateCourseQuery, getAllCourses);
router.get('/:id', validateCourseId, getCourseById);
router.post('/', validateCoursePayload, createCourse);
router.put('/:id', validateCourseId, validateCoursePayload, updateCourse);
router.delete('/:id', validateCourseId, deleteCourse);

// Weekly syllabus read endpoints
router.get('/:id/weeks', validateCourseId, getCourseWeeks);
router.get('/:id/syllabus', validateCourseId, getCourseSyllabus);

module.exports = router;
