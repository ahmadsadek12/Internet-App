const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const adminController = require('../controllers/adminController');

// Apply auth and role middleware to all routes
router.use(auth);
router.use(requireRole(['ADMIN']));

// ISP endpoints
router.get('/isps', adminController.listIsps);
router.post('/isps', adminController.createIsp);
router.get('/isps/:ispId', adminController.getIspDetail);
router.get('/isps/:ispId/customers', adminController.getIspCustomers);
router.get('/isps/:ispId/customers/:customerId', adminController.getCustomerDetail);

// Notification endpoints
router.post('/notifications/send', adminController.sendNotification);
router.post('/notifications/reply', adminController.replyToRequest);

module.exports = router;

