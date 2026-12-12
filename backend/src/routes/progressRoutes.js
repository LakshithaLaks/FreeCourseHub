const express = require('express');
const { getDashboard } = require('../controllers/progressController');
const { requireAuth } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/dashboard', requireAuth, getDashboard);

module.exports = router;
