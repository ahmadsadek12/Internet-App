const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const requireIspScope = require('../middleware/requireIspScope');
const ispController = require('../controllers/ispController');

// Apply auth and role middleware to all routes
router.use(auth);
router.use(requireRole(['ISP_OWNER', 'ISP_STAFF', 'ADMIN']));

// Request endpoints
router.get('/requests', ispController.listRequests);
router.post('/requests/:requestId/deny', ispController.denyRequest);
router.post('/requests/:requestId/accept-renewal', ispController.acceptRenewal);
router.post('/requests/:requestId/accept-add-days', ispController.acceptAddDays);
router.post('/requests/:requestId/accept-change-bundle', ispController.acceptChangeBundle);

// Bundle endpoints
router.get('/bundles', ispController.getBundles);

// Customer management endpoints
router.get('/customers', ispController.listCustomers);
router.post('/customers', ispController.createCustomer);
router.post('/customers/bulk-renew', ispController.bulkRenewCustomers);
router.post('/customers/bulk-delete', ispController.bulkDeleteCustomers);
// Subscription management (must be before /customers/:customerId to avoid route conflicts)
router.post('/customers/:customerId/subscriptions', ispController.createSubscription);
router.get('/customers/:customerId', requireIspScope, ispController.getCustomerDetail);
router.patch('/customers/:customerId', requireIspScope, ispController.updateCustomer);
router.delete('/customers/:customerId', requireIspScope, ispController.deleteCustomer);

// Dashboard and stats endpoints
router.get('/dashboard/stats', ispController.getDashboardStats);
router.get('/notifications', ispController.getNotifications);
router.patch('/notifications/:notificationId/read', ispController.markNotificationAsRead);
router.delete('/notifications/:notificationId', ispController.deleteNotification);

// Ticket endpoints
router.get('/tickets', ispController.getTickets);
router.get('/tickets/:ticketId', ispController.getTicket);
router.patch('/tickets/:ticketId/priority', ispController.updateTicketPriority);
router.patch('/tickets/:ticketId/status', ispController.updateTicketStatus);
router.post('/tickets/:ticketId/messages', ispController.addTicketMessage);

// Invoice management
router.patch('/invoices/:invoiceId/status', ispController.updateInvoiceStatus);

// Subscription management
router.patch('/subscriptions/:subscriptionId/end', ispController.endSubscription);
router.patch('/subscriptions/:subscriptionId/add-days', ispController.addDaysToSubscription);
router.post('/subscriptions/:subscriptionId/renew', ispController.renewSubscription);

module.exports = router;

