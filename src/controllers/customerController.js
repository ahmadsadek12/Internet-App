const requestService = require('../services/requestService');
const pricingService = require('../services/pricingService');
const bundleRepo = require('../repositories/bundleRepo');
const subscriptionRepo = require('../repositories/subscriptionRepo');
const invoiceRepo = require('../repositories/invoiceRepo');
const requestRepo = require('../repositories/requestRepo');
const userRepo = require('../repositories/userRepo');
const notificationService = require('../services/notificationService');
const ticketService = require('../services/ticketService');
const pool = require('../config/sql');

/**
 * Customer Controller
 */

// Get renewal quote
async function getRenewalQuote(req, res) {
  try {
    const { bundleId } = req.params;
    const { startDate, endDate } = req.query;

    if (!startDate || !endDate) {
      return res.status(400).json({ error: 'startDate and endDate are required' });
    }

    // Get customer's ISP through subscriptions → bundles → isps
    const [ispRows] = await pool.query(
      `SELECT DISTINCT b.isp_id
       FROM subscriptions s
       JOIN bundles b ON b.id = s.bundle_id
       WHERE s.user_id = ?
       LIMIT 1`,
      [req.user.userId]
    );

    if (ispRows.length === 0) {
      return res.status(404).json({ error: 'Customer has no subscriptions' });
    }

    const ispId = ispRows[0].isp_id;

    // Get bundle
    const bundle = await bundleRepo.getBundleForIsp(bundleId, ispId);
    if (!bundle) {
      return res.status(404).json({ error: 'Bundle not found' });
    }

    // Calculate quote
    const quote = pricingService.calculateRenewalQuote(startDate, endDate, bundle);

    res.json({
      bundle: {
        id: bundle.id,
        name: bundle.name,
        monthlyPrice: bundle.monthly_price,
        dailyPrice: bundle.daily_price
      },
      quote
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// Submit renewal request
async function submitRenewalRequest(req, res) {
  try {
    const { bundleId, startDate, endDate } = req.body;

    if (!bundleId || !startDate || !endDate) {
      return res.status(400).json({ error: 'bundleId, startDate, and endDate are required' });
    }

    const requestId = await requestService.createRenewalRequest(
      req.user.userId,
      bundleId,
      startDate,
      endDate
    );

    res.status(201).json({ requestId, message: 'Renewal request submitted' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// Submit add-days request
async function submitAddDaysRequest(req, res) {
  try {
    const { days } = req.body;

    if (!days || days < 1 || days > 10) {
      return res.status(400).json({ error: 'days must be between 1 and 10' });
    }

    const requestId = await requestService.createAddDaysRequest(req.user.userId, days);

    res.status(201).json({ requestId, message: 'Add days request submitted' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// Submit stop request
async function submitStopRequest(req, res) {
  try {
    const { message } = req.body;

    const requestId = await requestService.createStopRequest(req.user.userId, message);

    res.status(201).json({ requestId, message: 'Stop subscription request submitted' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// Submit message (report/custom request)
async function submitMessage(req, res) {
  try {
    const { category, message } = req.body;

    if (!category || !message) {
      return res.status(400).json({ error: 'category and message are required' });
    }

    if (category !== 'REPORT' && category !== 'CUSTOM_REQUEST') {
      return res.status(400).json({ error: 'category must be REPORT or CUSTOM_REQUEST' });
    }

    const requestId = await requestService.createReportRequest(
      req.user.userId,
      category,
      message
    );

    res.status(201).json({ requestId, message: 'Message submitted' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// Get bundle change quote
async function getBundleChangeQuote(req, res) {
  try {
    const { newBundleId } = req.params;

    // Get active subscription
    const subscription = await subscriptionRepo.getActiveSubscription(req.user.userId);
    if (!subscription) {
      return res.status(404).json({ error: 'No active subscription found' });
    }

    // Get bundles
    const currentBundle = await bundleRepo.getBundleById(subscription.bundle_id);
    const newBundle = await bundleRepo.getBundleById(newBundleId);

    if (!currentBundle || !newBundle) {
      return res.status(404).json({ error: 'Bundle not found' });
    }

    // Calculate charge
    const charge = pricingService.calculateBundleChangeCharge(currentBundle, newBundle);

    res.json({
      currentBundle: {
        id: currentBundle.id,
        name: currentBundle.name,
        monthlyPrice: currentBundle.monthly_price
      },
      newBundle: {
        id: newBundle.id,
        name: newBundle.name,
        monthlyPrice: newBundle.monthly_price
      },
      charge: charge.charge
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// Submit bundle change request
async function submitBundleChangeRequest(req, res) {
  try {
    const { newBundleId } = req.body;

    if (!newBundleId) {
      return res.status(400).json({ error: 'newBundleId is required' });
    }

    const requestId = await requestService.createChangeBundleRequest(
      req.user.userId,
      newBundleId
    );

    res.status(201).json({ requestId, message: 'Bundle change request submitted' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// Get customer profile
async function getMe(req, res) {
  try {
    const [users] = await pool.query(
      `SELECT u.*, cp.date_of_birth, cp.preferred_language, cp.marketing_consent
       FROM users u
       LEFT JOIN customer_profiles cp ON cp.user_id = u.id
       WHERE u.id = ?`,
      [req.user.userId]
    );

    if (users.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const user = users[0];

    // Get primary address
    const [addresses] = await pool.query(
      'SELECT * FROM addresses WHERE user_id = ? AND is_primary = 1 LIMIT 1',
      [req.user.userId]
    );

    user.address = addresses.length > 0 ? addresses[0] : null;

    res.json(user);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// Get current subscription
async function getCurrentSubscription(req, res) {
  try {
    const subscription = await subscriptionRepo.getActiveSubscription(req.user.userId);

    if (!subscription) {
      return res.status(404).json({ error: 'No active subscription found' });
    }

    res.json(subscription);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// Get subscription history
async function getSubscriptions(req, res) {
  try {
    const subscriptions = await subscriptionRepo.getSubscriptionHistory(req.user.userId);
    res.json(subscriptions);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// Get invoices
async function getInvoices(req, res) {
  try {
    const invoices = await invoiceRepo.listInvoicesByCustomer(req.user.userId);
    res.json(invoices);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// Get notifications
async function getNotifications(req, res) {
  try {
    const { isRead, type, limit } = req.query;
    
    const filters = {};
    if (isRead !== undefined) filters.isRead = isRead === 'true';
    if (type) filters.type = type;
    if (limit) filters.limit = parseInt(limit);

    const notifications = await notificationService.listNotifications(
      req.user.userId,
      filters
    );

    res.json(notifications);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// Mark notification as read
async function markNotificationAsRead(req, res) {
  try {
    const { notificationId } = req.params;
    const { ObjectId } = require('mongodb');
    
    if (!notificationId) {
      return res.status(400).json({ error: 'Notification ID is required' });
    }
    
    let id;
    try {
      id = new ObjectId(notificationId);
    } catch (error) {
      return res.status(400).json({ error: 'Invalid notification ID format' });
    }

    const success = await notificationService.markRead(id, req.user.userId);
    
    if (!success) {
      return res.status(404).json({ error: 'Notification not found or already read' });
    }

    res.json({ message: 'Notification marked as read' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// Delete notification
async function deleteNotification(req, res) {
  try {
    const { notificationId } = req.params;
    const { ObjectId } = require('mongodb');
    
    if (!notificationId) {
      return res.status(400).json({ error: 'Notification ID is required' });
    }
    
    let id;
    try {
      id = new ObjectId(notificationId);
    } catch (error) {
      return res.status(400).json({ error: 'Invalid notification ID format' });
    }

    const success = await notificationService.deleteNotification(id, req.user.userId);
    
    if (!success) {
      return res.status(404).json({ error: 'Notification not found' });
    }

    res.json({ message: 'Notification deleted' });
  } catch (error) {
    console.error('[deleteNotification] Error:', error);
    res.status(500).json({ error: error.message });
  }
}

// Get available bundles for customer's ISP
async function getAvailableBundles(req, res) {
  try {
    // Get customer's ISP through subscriptions → bundles → isps
    const [ispRows] = await pool.query(
      `SELECT DISTINCT b.isp_id
       FROM subscriptions s
       JOIN bundles b ON b.id = s.bundle_id
       WHERE s.user_id = ?
       LIMIT 1`,
      [req.user.userId]
    );

    if (ispRows.length === 0) {
      return res.status(404).json({ error: 'Customer has no subscriptions' });
    }

    const ispId = ispRows[0].isp_id;

    // Get bundles for this ISP
    const bundles = await bundleRepo.listBundlesForIsp(ispId, false);

    res.json(bundles);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// Create a new ticket
async function createTicket(req, res) {
  try {
    const { subject, description, priority } = req.body;

    if (!subject || !description) {
      return res.status(400).json({ error: 'Subject and description are required' });
    }

    // Get customer's ISP through subscriptions → bundles → isps
    const [ispRows] = await pool.query(
      `SELECT DISTINCT b.isp_id
       FROM subscriptions s
       JOIN bundles b ON b.id = s.bundle_id
       WHERE s.user_id = ?
       LIMIT 1`,
      [req.user.userId]
    );

    if (ispRows.length === 0) {
      return res.status(404).json({ error: 'Customer has no subscriptions' });
    }

    const ispId = ispRows[0].isp_id;

    const ticketId = await ticketService.createTicket(
      req.user.userId,
      ispId,
      subject,
      description,
      priority || 'MEDIUM'
    );

    res.status(201).json({ ticketId, message: 'Ticket created successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// Get tickets for customer
async function getTickets(req, res) {
  try {
    const { status, limit } = req.query;
    
    const filters = {};
    if (status) filters.status = status;
    if (limit) filters.limit = parseInt(limit, 10);

    const tickets = await ticketService.getTicketsByUser(req.user.userId, filters);

    res.json(tickets);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// Get ticket by ID
async function getTicket(req, res) {
  try {
    const { ticketId } = req.params;
    const { ObjectId } = require('mongodb');
    
    if (!ticketId) {
      return res.status(400).json({ error: 'Ticket ID is required' });
    }
    
    let id;
    try {
      id = new ObjectId(ticketId);
    } catch (error) {
      return res.status(400).json({ error: 'Invalid ticket ID format' });
    }

    const ticket = await ticketService.getTicketById(id, req.user.userId);
    
    if (!ticket) {
      return res.status(404).json({ error: 'Ticket not found' });
    }

    res.json(ticket);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// Add message to ticket
async function addTicketMessage(req, res) {
  try {
    const { ticketId } = req.params;
    const { message } = req.body;
    const { ObjectId } = require('mongodb');
    
    if (!message) {
      return res.status(400).json({ error: 'Message is required' });
    }
    
    if (!ticketId) {
      return res.status(400).json({ error: 'Ticket ID is required' });
    }
    
    let id;
    try {
      id = new ObjectId(ticketId);
    } catch (error) {
      return res.status(400).json({ error: 'Invalid ticket ID format' });
    }

    const success = await ticketService.addMessageToTicket(id, req.user.userId, message, true);
    
    if (!success) {
      return res.status(404).json({ error: 'Ticket not found' });
    }

    res.json({ message: 'Message added successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

module.exports = {
  getRenewalQuote,
  submitRenewalRequest,
  submitAddDaysRequest,
  submitStopRequest,
  submitMessage,
  getBundleChangeQuote,
  submitBundleChangeRequest,
  getMe,
  getCurrentSubscription,
  getSubscriptions,
  getInvoices,
  getNotifications,
  markNotificationAsRead,
  deleteNotification,
  getAvailableBundles,
  createTicket,
  getTickets,
  getTicket,
  addTicketMessage
};

