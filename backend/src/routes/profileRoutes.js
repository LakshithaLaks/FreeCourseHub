const express = require('express');
const { getProfile, updateProfile } = require('../controllers/profileController');
const { requireAuth } = require('../middleware/authMiddleware');
const { validateProfileUpdatePayload } = require('../middleware/validateAuth');

const router = express.Router();

router.get('/', requireAuth, getProfile);
router.put('/', requireAuth, validateProfileUpdatePayload, updateProfile);

module.exports = router;
