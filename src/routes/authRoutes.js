const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');

// Public routes (no auth required)
router.post('/login', authController.login);
router.post('/logout', authController.logout);
router.get('/session', authController.getSession);

module.exports = router;

