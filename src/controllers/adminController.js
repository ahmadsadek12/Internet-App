const pool = require('../config/sql');
const notificationService = require('../services/notificationService');

/**
 * Admin Controller
 */

// List ISPs with metrics
async function listIsps(req, res) {
  try {
    // Get all ISPs
    const [isps] = await pool.query(
      `SELECT i.*
       FROM isps i
       ORDER BY i.id`
    );

    if (!isps || isps.length === 0) {
      return res.json([]);
    }
    
    // For each ISP, find the owner through customer_profiles or by email matching
    for (let i = 0; i < isps.length; i++) {
      const isp = isps[i];
      try {
      // First try to find owner through customer_profiles
      const [owners] = await pool.query(
        `SELECT u.id, u.email, u.first_name, u.last_name
         FROM users u
         INNER JOIN customer_profiles cp ON cp.user_id = u.id
         WHERE u.role = 'ISP_OWNER' AND cp.isp_id = ?
         LIMIT 1`,
        [isp.id]
      );
      
      if (owners.length > 0) {
        isp.owner_id = owners[0].id;
        isp.owner_email = owners[0].email;
        isp.owner_first_name = owners[0].first_name;
        isp.owner_last_name = owners[0].last_name;
      } else {
        // Fallback: try to match by email domain
        const domain = isp.contact_email.split('@')[1];
        const [fallbackOwners] = await pool.query(
          `SELECT id, email, first_name, last_name 
           FROM users 
           WHERE role = 'ISP_OWNER' AND email LIKE ? 
           LIMIT 1`,
          [`%@${domain}`]
        );
        
        if (fallbackOwners.length > 0) {
          isp.owner_id = fallbackOwners[0].id;
          isp.owner_email = fallbackOwners[0].email;
          isp.owner_first_name = fallbackOwners[0].first_name;
          isp.owner_last_name = fallbackOwners[0].last_name;
        }
      }

      // Get metrics for this ISP
      // Customer count
      const [customers] = await pool.query(
        'SELECT COUNT(*) as count FROM customer_profiles WHERE isp_id = ?',
        [isp.id]
      );
      isp.customers_count = customers[0].count;

      // Bundles count
      const [bundles] = await pool.query(
        'SELECT COUNT(*) as count FROM bundles WHERE isp_id = ?',
        [isp.id]
      );
      isp.bundles_count = bundles[0].count;

      // Active subscriptions count
      const [subscriptions] = await pool.query(
        `SELECT COUNT(*) as count 
         FROM subscriptions s
         JOIN bundles b ON b.id = s.bundle_id
         WHERE b.isp_id = ? 
           AND CURDATE() BETWEEN s.start_date AND s.end_date`,
        [isp.id]
      );
      isp.active_subscriptions_count = subscriptions[0].count;

      // Invoice totals for current month
      const [invoices] = await pool.query(
        `SELECT COALESCE(SUM(i.amount_due), 0) as total
         FROM invoices i
         JOIN subscriptions s ON s.id = i.subscription_id
         JOIN bundles b ON b.id = s.bundle_id
         WHERE b.isp_id = ? AND MONTH(i.issue_date) = MONTH(CURDATE()) AND YEAR(i.issue_date) = YEAR(CURDATE())`,
        [isp.id]
      );
      isp.current_month_invoice_total = parseFloat(invoices[0].total || 0);
      } catch (ispError) {
        // Continue with next ISP even if one fails
      }
    }

    res.json(isps);
  } catch (error) {
    console.error('[listIsps] Error:', error);
    res.status(500).json({ error: error.message });
  }
}

// Get ISP detail
async function getIspDetail(req, res) {
  try {
    const { ispId } = req.params;

    // Get ISP - ensure ispId is a number
    const ispIdNum = parseInt(ispId, 10);
    if (isNaN(ispIdNum)) {
      return res.status(400).json({ error: 'Invalid ISP ID' });
    }
    
    const [isps] = await pool.query(
      `SELECT i.* FROM isps i WHERE i.id = ?`,
      [ispIdNum]
    );

    if (isps.length === 0) {
      return res.status(404).json({ error: 'ISP not found' });
    }

    const isp = isps[0];
    
    // Find owner through customer_profiles or by email matching
    const [owners] = await pool.query(
      `SELECT u.id, u.email, u.first_name, u.last_name
       FROM users u
       INNER JOIN customer_profiles cp ON cp.user_id = u.id
       WHERE u.role = 'ISP_OWNER' AND cp.isp_id = ?
       LIMIT 1`,
      [isp.id]
    );
    
    if (owners.length > 0) {
      isp.owner_id = owners[0].id;
      isp.owner_email = owners[0].email;
      isp.owner_first_name = owners[0].first_name;
      isp.owner_last_name = owners[0].last_name;
    } else {
      // Fallback: try to match by email domain
      const domain = isp.contact_email.split('@')[1];
      const [fallbackOwners] = await pool.query(
        `SELECT id, email, first_name, last_name 
         FROM users 
         WHERE role = 'ISP_OWNER' AND email LIKE ? 
         LIMIT 1`,
        [`%@${domain}`]
      );
      
      if (fallbackOwners.length > 0) {
        isp.owner_id = fallbackOwners[0].id;
        isp.owner_email = fallbackOwners[0].email;
        isp.owner_first_name = fallbackOwners[0].first_name;
        isp.owner_last_name = fallbackOwners[0].last_name;
      }
    }

    // Summary metrics
    const [customers] = await pool.query(
      'SELECT COUNT(*) as count FROM customer_profiles WHERE isp_id = ?',
      [ispId]
    );
    isp.customers_count = customers[0].count;

    const [bundles] = await pool.query(
      'SELECT COUNT(*) as count FROM bundles WHERE isp_id = ?',
      [ispId]
    );
    isp.bundles_count = bundles[0].count;

    const [subscriptions] = await pool.query(
      `SELECT COUNT(*) as count 
       FROM subscriptions s
       JOIN bundles b ON b.id = s.bundle_id
       WHERE b.isp_id = ? 
         AND CURDATE() BETWEEN s.start_date AND s.end_date`,
      [ispId]
    );
    isp.active_subscriptions_count = subscriptions[0].count;

    // Billing aggregates
    const [billing] = await pool.query(
      `SELECT 
         COALESCE(SUM(CASE WHEN i.status = 'due' THEN i.amount_due ELSE 0 END), 0) as total_due,
         COALESCE(SUM(CASE WHEN i.status = 'due' THEN i.amount_due ELSE 0 END), 0) as total_overdue,
         COALESCE(SUM(CASE WHEN i.status = 'paid' THEN i.amount_due ELSE 0 END), 0) as total_paid
       FROM invoices i
       JOIN subscriptions s ON s.id = i.subscription_id
       JOIN bundles b ON b.id = s.bundle_id
       WHERE b.isp_id = ?`,
      [ispId]
    );
    isp.billing = billing[0];

    // Requests aggregates
    const [requests] = await pool.query(
      `SELECT 
         COUNT(*) as total,
         SUM(CASE WHEN status = 'PENDING' THEN 1 ELSE 0 END) as pending,
         SUM(CASE WHEN status = 'ACCEPTED' THEN 1 ELSE 0 END) as accepted,
         SUM(CASE WHEN status = 'DENIED' THEN 1 ELSE 0 END) as denied
       FROM service_requests
       WHERE isp_id = ?`,
      [ispId]
    );
    isp.requests = requests[0];

    console.log(`[getIspDetail] Successfully returning ISP ${isp.id}: ${isp.name}`);
    res.json(isp);
  } catch (error) {
    console.error('[getIspDetail] Error:', error);
    console.error('[getIspDetail] Error stack:', error.stack);
    res.status(500).json({ error: error.message });
  }
}

// Send notification
async function sendNotification(req, res) {
  try {
    const { recipientUserId, type, title, message, payload } = req.body;

    if (!recipientUserId || !type || !message) {
      return res.status(400).json({ error: 'recipientUserId, type, and message are required' });
    }

    const notificationId = await notificationService.notifyUser(
      recipientUserId,
      type,
      title,
      message,
      payload,
      { senderUserId: req.user.userId }
    );

    res.status(201).json({ notificationId, message: 'Notification sent' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// Reply to request
async function replyToRequest(req, res) {
  try {
    const { recipientUserId, inReplyToRequestId, message } = req.body;

    if (!recipientUserId || !inReplyToRequestId || !message) {
      return res.status(400).json({ error: 'recipientUserId, inReplyToRequestId, and message are required' });
    }

    const notificationId = await notificationService.notifyUser(
      recipientUserId,
      'SERVICE_REQUEST',
      'Admin Reply',
      message,
      { inReplyToRequestId },
      {
        senderUserId: req.user.userId,
        entityType: 'SERVICE_REQUEST',
        entityId: inReplyToRequestId
      }
    );

    res.status(201).json({ notificationId, message: 'Reply sent' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// Get ISP customers
async function getIspCustomers(req, res) {
  try {
    const { ispId } = req.params;
    const ispIdNum = parseInt(ispId, 10);
    
    if (isNaN(ispIdNum)) {
      return res.status(400).json({ error: 'Invalid ISP ID' });
    }

    const [customers] = await pool.query(
      `SELECT u.id, u.email, u.first_name, u.last_name, u.phone, u.created_at,
              cp.date_of_birth, cp.preferred_language
       FROM users u
       JOIN customer_profiles cp ON cp.user_id = u.id
       WHERE cp.isp_id = ?
       ORDER BY u.created_at DESC`,
      [ispIdNum]
    );

    res.json(customers);
  } catch (error) {
    console.error('[getIspCustomers] Error:', error);
    res.status(500).json({ error: error.message });
  }
}

// Get customer detail (admin can view any customer)
async function getCustomerDetail(req, res) {
  try {
    const { ispId, customerId } = req.params;
    const ispIdNum = parseInt(ispId, 10);
    const customerIdNum = parseInt(customerId, 10);
    
    if (isNaN(ispIdNum) || isNaN(customerIdNum)) {
      return res.status(400).json({ error: 'Invalid ISP ID or Customer ID' });
    }

    // Get user and profile
    // Admin can view any customer, so first try with ISP ID, then without if not found
    let [users] = await pool.query(
      `SELECT u.*, cp.isp_id, cp.date_of_birth, cp.preferred_language, cp.marketing_consent
       FROM users u
       JOIN customer_profiles cp ON cp.user_id = u.id
       WHERE u.id = ? AND cp.isp_id = ?`,
      [customerIdNum, ispIdNum]
    );

    // If not found with the ISP ID, try finding the customer without ISP ID constraint
    // (admin should be able to view any customer)
    if (users.length === 0) {
      [users] = await pool.query(
        `SELECT u.*, cp.isp_id, cp.date_of_birth, cp.preferred_language, cp.marketing_consent
         FROM users u
         JOIN customer_profiles cp ON cp.user_id = u.id
         WHERE u.id = ?`,
        [customerIdNum]
      );
    }

    if (users.length === 0) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    const customer = users[0];

    // Get addresses
    const [addresses] = await pool.query(
      'SELECT * FROM addresses WHERE user_id = ? ORDER BY is_primary DESC',
      [customerIdNum]
    );
    customer.addresses = addresses;

    // Get current subscription
    const [subscriptions] = await pool.query(
      `SELECT s.*, b.name as bundle_name, b.monthly_price, i.name as isp_name
       FROM subscriptions s
       JOIN bundles b ON b.id = s.bundle_id
       JOIN isps i ON i.id = b.isp_id
       WHERE s.user_id = ? 
         AND CURDATE() BETWEEN s.start_date AND s.end_date
       ORDER BY s.start_date DESC
       LIMIT 1`,
      [customerIdNum]
    );
    customer.currentSubscription = subscriptions.length > 0 ? subscriptions[0] : null;

    // Get subscription history
    const [history] = await pool.query(
      `SELECT s.*, b.name as bundle_name
       FROM subscriptions s
       JOIN bundles b ON b.id = s.bundle_id
       WHERE s.user_id = ?
       ORDER BY s.start_date DESC`,
      [customerIdNum]
    );
    customer.subscriptionHistory = history;

    // Get invoices
    const [invoices] = await pool.query(
      `SELECT i.*, b.name as bundle_name
       FROM invoices i
       JOIN subscriptions s ON s.id = i.subscription_id
       JOIN bundles b ON b.id = s.bundle_id
       WHERE s.user_id = ?
       ORDER BY i.issue_date DESC`,
      [customerIdNum]
    );
    customer.invoices = invoices;

    // Get service requests
    const [requests] = await pool.query(
      `SELECT sr.*, b.name as bundle_name
       FROM service_requests sr
       LEFT JOIN bundles b ON b.id = sr.bundle_id_requested
       WHERE sr.target_user_id = ?
       ORDER BY sr.created_at DESC`,
      [customerIdNum]
    );
    customer.serviceRequests = requests;

    res.json(customer);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

module.exports = {
  listIsps,
  getIspDetail,
  getIspCustomers,
  getCustomerDetail,
  sendNotification,
  replyToRequest
};

