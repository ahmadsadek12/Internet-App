const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const customerController = require('../controllers/customerController');

// Apply auth and role middleware to all routes
router.use(auth);
router.use(requireRole(['CUSTOMER']));

// Quote endpoints
router.get('/bundles', customerController.getAvailableBundles);
router.get('/bundles/:bundleId/renewal-quote', customerController.getRenewalQuote);
router.get('/bundles/:newBundleId/change-quote', customerController.getBundleChangeQuote);

// Request endpoints
router.post('/requests/renewal', customerController.submitRenewalRequest);
router.post('/requests/add-days', customerController.submitAddDaysRequest);
router.post('/requests/stop', customerController.submitStopRequest);
router.post('/requests/change-bundle', customerController.submitBundleChangeRequest);
router.post('/messages', customerController.submitMessage);

// Profile and data endpoints
router.get('/me', customerController.getMe);
router.get('/subscription/current', customerController.getCurrentSubscription);
router.get('/subscriptions', customerController.getSubscriptions);
router.get('/invoices', customerController.getInvoices);
router.get('/notifications', customerController.getNotifications);
router.patch('/notifications/:notificationId/read', customerController.markNotificationAsRead);
router.delete('/notifications/:notificationId', customerController.deleteNotification);

// Ticket endpoints
router.post('/tickets', customerController.createTicket);
router.get('/tickets', customerController.getTickets);
router.get('/tickets/:ticketId', customerController.getTicket);
router.post('/tickets/:ticketId/messages', customerController.addTicketMessage);

module.exports = router;

