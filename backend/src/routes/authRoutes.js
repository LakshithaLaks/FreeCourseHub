const express = require('express');
const {
  signup,
  login,
  logout,
  forgotPassword,
  resetPassword,
  refreshSession,
  getCurrentUser,
} = require('../controllers/authController');
const { requireAuth } = require('../middleware/authMiddleware');
const {
  validateSignupPayload,
  validateLoginPayload,
  validateForgotPasswordPayload,
  validateResetPasswordPayload,
  validateRefreshPayload,
} = require('../middleware/validateAuth');

const router = express.Router();

router.post('/signup', validateSignupPayload, signup);
router.post('/login', validateLoginPayload, login);
router.post('/logout', requireAuth, logout);
router.post('/forgot-password', validateForgotPasswordPayload, forgotPassword);
router.post('/reset-password', validateResetPasswordPayload, resetPassword);
router.post('/refresh', validateRefreshPayload, refreshSession);
router.get('/me', requireAuth, getCurrentUser);

module.exports = router;
