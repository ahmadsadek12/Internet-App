const requestRepo = require('../repositories/requestRepo');
const requestService = require('../services/requestService');
const userRepo = require('../repositories/userRepo');
const invoiceRepo = require('../repositories/invoiceRepo');
const billingService = require('../services/billingService');
const notificationService = require('../services/notificationService');
const ticketService = require('../services/ticketService');
const pool = require('../config/sql');

/**
 * ISP Controller
 */

// List requests
async function listRequests(req, res) {
  try {
    const { status, type } = req.query;
    const filters = {};
    
    if (status) filters.status = status;
    if (type) filters.requestType = type;

    const requests = await requestRepo.listRequestsByIsp(req.user.ispId, filters);
    res.json(requests);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// Deny request
async function denyRequest(req, res) {
  try {
    const { requestId } = req.params;
    const { reason } = req.body;

    await requestService.denyRequest(requestId, req.user.userId, reason);

    res.json({ message: 'Request denied' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// Accept renewal
async function acceptRenewal(req, res) {
  try {
    const { requestId } = req.params;
    
    console.log(`[acceptRenewal] Request ID: ${requestId}, User ISP ID: ${req.user.ispId}, User ID: ${req.user.userId}`);

    // Verify request belongs to user's ISP
    const [requestCheck] = await pool.query(
      `SELECT id, isp_id, status, request_type FROM service_requests WHERE id = ?`,
      [requestId]
    );

    console.log(`[acceptRenewal] Request check result:`, requestCheck);

    if (requestCheck.length === 0) {
      return res.status(404).json({ error: 'Request not found' });
    }

    if (requestCheck[0].isp_id !== req.user.ispId) {
      console.log(`[acceptRenewal] ISP mismatch: request ISP ${requestCheck[0].isp_id} vs user ISP ${req.user.ispId}`);
      return res.status(403).json({ error: 'Request does not belong to your ISP' });
    }

    if (requestCheck[0].status !== 'PENDING') {
      return res.status(400).json({ error: `Request is not pending. Current status: ${requestCheck[0].status}` });
    }

    console.log(`[acceptRenewal] Calling acceptRenewalRequest...`);
    const result = await requestService.acceptRenewalRequest(requestId, req.user.userId, req.user.ispId);
    console.log(`[acceptRenewal] Success:`, result);

    res.json({ message: 'Renewal accepted', ...result });
  } catch (error) {
    console.error(`[acceptRenewal] Error:`, error);
    console.error(`[acceptRenewal] Error stack:`, error.stack);
    res.status(500).json({ error: error.message });
  }
}

// Accept add-days
async function acceptAddDays(req, res) {
  try {
    const { requestId } = req.params;

    await requestService.acceptAddDaysRequest(requestId, req.user.userId);

    res.json({ message: 'Add days request accepted' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// Accept change bundle
async function acceptChangeBundle(req, res) {
  try {
    const { requestId } = req.params;

    await requestService.acceptChangeBundleRequest(requestId, req.user.userId);

    res.json({ message: 'Bundle change accepted' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// List customers
// Auto-create renewal invoices for customers without them
async function autoInvoiceCustomers(ispId) {
  const subscriptionRepo = require('../repositories/subscriptionRepo');
  const invoiceRepo = require('../repositories/invoiceRepo');
  const pool = require('../config/sql');
  
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    
    // Find active subscriptions without renewal invoices
    const [subscriptionsWithoutInvoices] = await connection.query(
      `SELECT s.id as subscription_id, s.user_id, b.monthly_price
       FROM subscriptions s
       JOIN bundles b ON b.id = s.bundle_id
       WHERE b.isp_id = ?
         AND CURDATE() BETWEEN s.start_date AND s.end_date
         AND NOT EXISTS (
           SELECT 1 FROM invoices i 
           WHERE i.subscription_id = s.id 
             AND i.reason_for_invoice = 'renewal'
         )`,
      [ispId]
    );
    
    const results = [];
    for (const sub of subscriptionsWithoutInvoices) {
      try {
        const dueDate = new Date();
        dueDate.setDate(dueDate.getDate() + 7);
        
        await invoiceRepo.createInvoice(
          sub.subscription_id,
          parseFloat(sub.monthly_price || 0),
          dueDate,
          'renewal',
          connection
        );
        
        results.push({ subscriptionId: sub.subscription_id, success: true });
      } catch (error) {
        results.push({ subscriptionId: sub.subscription_id, success: false, error: error.message });
      }
    }
    
    await connection.commit();
    return results;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function listCustomers(req, res) {
  try {
    const { search, limit } = req.query;
    
    const filters = {};
    if (search) filters.search = search;
    if (limit) filters.limit = parseInt(limit);

    // Auto-create renewal invoices for customers without them
    await autoInvoiceCustomers(req.user.ispId);

    const customers = await userRepo.listCustomersForIsp(req.user.ispId, filters);
    
    // Debug: Check for duplicates before sending
    const customerIds = customers.map(c => c.id);
    const duplicates = customerIds.filter((id, index) => customerIds.indexOf(id) !== index);
    if (duplicates.length > 0) {
      console.error('[listCustomers] Duplicate customer IDs found:', [...new Set(duplicates)]);
      const user141Count = customerIds.filter(id => id === 141).length;
      if (user141Count > 1) {
        console.error('[listCustomers] Customer 141 appears', user141Count, 'times in query results');
      }
    }
    
    res.json(customers);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// Create customer
async function createCustomer(req, res) {
  try {
    const {
      email,
      password,
      firstName,
      lastName,
      phone,
      dateOfBirth,
      preferredLanguage,
      marketingConsent,
      address,
      subscription
    } = req.body;

    if (!email || !password || !firstName || !lastName) {
      return res.status(400).json({ error: 'email, password, firstName, and lastName are required' });
    }

    // If subscription is provided, validate required fields
    if (subscription) {
      if (!subscription.bundleId || !subscription.startDate || !subscription.endDate) {
        return res.status(400).json({ error: 'subscription.bundleId, subscription.startDate, and subscription.endDate are required when creating subscription' });
      }
    }

    const result = await userRepo.createCustomer(
      {
        email,
        password,
        firstName,
        lastName,
        phone,
        dateOfBirth,
        preferredLanguage,
        marketingConsent
      },
      req.user.ispId,
      address,
      subscription
    );

    res.status(201).json({ 
      userId: result.userId, 
      subscriptionId: result.subscriptionId,
      message: 'Customer created successfully' 
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// Get customer detail
async function getCustomerDetail(req, res) {
  try {
    const { customerId } = req.params;

    const customer = await userRepo.getCustomerFull(customerId, req.user.ispId);

    if (!customer) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    // Get MongoDB notifications related to customer
    const notifications = await notificationService.listNotifications(customerId, { limit: 50 });

    res.json({
      ...customer,
      notifications
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// Update customer
async function updateCustomer(req, res) {
  try {
    const { customerId } = req.params;

    // Verify ownership
    const customer = await userRepo.getCustomerByIsp(customerId, req.user.ispId);
    if (!customer) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    await userRepo.updateCustomer(customerId, req.body);

    res.json({ message: 'Customer updated' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// Delete customer
async function deleteCustomer(req, res) {
  try {
    const { customerId } = req.params;

    await userRepo.deleteCustomer(customerId, req.user.ispId);

    res.json({ message: 'Customer deleted' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// Bulk renew customers
async function bulkRenewCustomers(req, res) {
  try {
    const { customerIds } = req.body;

    if (!Array.isArray(customerIds) || customerIds.length === 0) {
      return res.status(400).json({ error: 'customerIds array is required' });
    }

    const results = await billingService.bulkRenewCustomers(customerIds, req.user.ispId);

    res.json({ results, message: 'Bulk renewal completed' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// Bulk delete customers
async function bulkDeleteCustomers(req, res) {
  try {
    const { customerIds } = req.body;

    if (!Array.isArray(customerIds) || customerIds.length === 0) {
      return res.status(400).json({ error: 'customerIds array is required' });
    }

    const results = [];
    for (const customerId of customerIds) {
      try {
        await userRepo.deleteCustomer(customerId, req.user.ispId);
        results.push({ customerId, success: true });
      } catch (error) {
        results.push({ customerId, success: false, error: error.message });
      }
    }

    res.json({ results, message: 'Bulk delete completed' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// Update invoice status
async function updateInvoiceStatus(req, res) {
  try {
    const { invoiceId } = req.params;
    const { status } = req.body;

    if (!status || !['paid', 'due'].includes(status)) {
      return res.status(400).json({ error: 'Status must be "paid" or "due"' });
    }

    // Verify invoice belongs to ISP's customer
    const invoiceRepo = require('../repositories/invoiceRepo');
    const invoice = await invoiceRepo.getInvoiceById(invoiceId);
    
    if (!invoice) {
      return res.status(404).json({ error: 'Invoice not found' });
    }

    // Check if invoice's subscription belongs to ISP's customer
    const pool = require('../config/sql');
    const [subscription] = await pool.query(
      `SELECT s.user_id 
       FROM subscriptions s
       JOIN bundles b ON b.id = s.bundle_id
       WHERE s.id = ? AND b.isp_id = ?`,
      [invoice.subscription_id, req.user.ispId]
    );

    if (subscription.length === 0) {
      return res.status(403).json({ error: 'Invoice does not belong to your ISP' });
    }

    await invoiceRepo.updateInvoiceStatus(invoiceId, status);

    res.json({ message: 'Invoice status updated', invoiceId, status });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// Get dashboard stats (revenue, expected revenue, etc.)
async function getDashboardStats(req, res) {
  try {
    const ispId = req.user.ispId;
    const currentMonth = new Date().getMonth() + 1;
    const currentYear = new Date().getFullYear();
    
    
    // Calculate last month for comparison
    const lastMonth = currentMonth === 1 ? 12 : currentMonth - 1;
    const lastMonthYear = currentMonth === 1 ? currentYear - 1 : currentYear;
    
    // QUERY 1: Total Payments This Month (Profit) and Last Month Comparison
    // x = sum of amount_due from paid invoices this month (connected to ISP's customers)
    // y = sum of ISP costs based on reason_for_invoice:
    //   - 'renewal' -> bundle.cost
    //   - 'daily_additions' -> bundle.daily_cost
    //   - 'FUP_refill' -> bundle.fup_refill_cost
    // Total = x - y (revenue minus costs = profit)
    console.log(`[getDashboardStats] QUERY 1: Total Payments This Month (Profit)`);
    const [allStats] = await pool.query(
      `SELECT 
        -- Current month: revenue and costs
        COALESCE(SUM(CASE WHEN MONTH(i.paid_date) = ? AND YEAR(i.paid_date) = ? THEN i.amount_due ELSE 0 END), 0) as current_month_revenue,
        COALESCE(SUM(
          CASE 
            WHEN MONTH(i.paid_date) = ? AND YEAR(i.paid_date) = ? AND i.reason_for_invoice = 'renewal' THEN b.cost
            WHEN MONTH(i.paid_date) = ? AND YEAR(i.paid_date) = ? AND i.reason_for_invoice = 'daily_additions' THEN b.daily_cost
            WHEN MONTH(i.paid_date) = ? AND YEAR(i.paid_date) = ? AND i.reason_for_invoice = 'FUP_refill' THEN b.fup_refill_cost
            ELSE 0
          END
        ), 0) as current_month_costs,
        -- Last month: revenue and costs
        COALESCE(SUM(CASE WHEN MONTH(i.paid_date) = ? AND YEAR(i.paid_date) = ? THEN i.amount_due ELSE 0 END), 0) as last_month_revenue,
        COALESCE(SUM(
          CASE 
            WHEN MONTH(i.paid_date) = ? AND YEAR(i.paid_date) = ? AND i.reason_for_invoice = 'renewal' THEN b.cost
            WHEN MONTH(i.paid_date) = ? AND YEAR(i.paid_date) = ? AND i.reason_for_invoice = 'daily_additions' THEN b.daily_cost
            WHEN MONTH(i.paid_date) = ? AND YEAR(i.paid_date) = ? AND i.reason_for_invoice = 'FUP_refill' THEN b.fup_refill_cost
            ELSE 0
          END
        ), 0) as last_month_costs
       FROM invoices i
       JOIN subscriptions s ON s.id = i.subscription_id
       JOIN bundles b ON b.id = s.bundle_id
       WHERE b.isp_id = ?
       AND i.status = 'paid'
       AND (
         (MONTH(i.paid_date) = ? AND YEAR(i.paid_date) = ?) OR
         (MONTH(i.paid_date) = ? AND YEAR(i.paid_date) = ?)
       )`,
      [
        currentMonth, currentYear,  // Current month revenue
        currentMonth, currentYear, currentMonth, currentYear, currentMonth, currentYear,  // Current month costs (3 conditions)
        lastMonth, lastMonthYear,  // Last month revenue
        lastMonth, lastMonthYear, lastMonth, lastMonthYear, lastMonth, lastMonthYear,  // Last month costs (3 conditions)
        ispId,  // ISP filter
        currentMonth, currentYear,  // Date filter 1
        lastMonth, lastMonthYear   // Date filter 2
      ]
    );
    
    console.log(`[getDashboardStats] QUERY 1 Results:`, {
      current_month_revenue: allStats[0].current_month_revenue,
      current_month_costs: allStats[0].current_month_costs,
      last_month_revenue: allStats[0].last_month_revenue,
      last_month_costs: allStats[0].last_month_costs
    });
    
    // QUERY 2: Calculate derived metrics (growth, paid change) using SQL
    console.log(`[getDashboardStats] QUERY 2: Growth and Paid Change Calculations`);
    const [calculatedStats] = await pool.query(
      `SELECT 
        ? as current_revenue,
        ? as current_costs,
        (? - ?) as current_profit,
        ? as last_revenue,
        ? as last_costs,
        (? - ?) as last_profit,
        -- Growth calculation: ((current_profit - last_profit) / last_profit) * 100
        CASE 
          WHEN (? - ?) > 0 AND (? - ?) > 0 THEN ((? - ?) - (? - ?)) / (? - ?) * 100
          WHEN (? - ?) > 0 THEN 100.0
          ELSE 0.0
        END as growth_percent,
        -- Paid change amount
        (? - ?) as paid_change_amount,
        -- Paid change percent
        CASE 
          WHEN ? > 0 THEN ((? - ?) / ? * 100)
          WHEN ? > 0 THEN 100.0
          ELSE 0.0
        END as paid_change_percent,
        -- Paid increased (1 = true, 0 = false)
        CASE WHEN ? > ? THEN 1 ELSE 0 END as paid_increased
      `,
      [
        allStats[0].current_month_revenue,
        allStats[0].current_month_costs,
        allStats[0].current_month_revenue, allStats[0].current_month_costs,
        allStats[0].last_month_revenue,
        allStats[0].last_month_costs,
        allStats[0].last_month_revenue, allStats[0].last_month_costs,
        // Growth calculation parameters
        allStats[0].current_month_revenue, allStats[0].current_month_costs,
        allStats[0].last_month_revenue, allStats[0].last_month_costs,
        allStats[0].current_month_revenue, allStats[0].current_month_costs,
        allStats[0].last_month_revenue, allStats[0].last_month_costs,
        allStats[0].last_month_revenue, allStats[0].last_month_costs,
        allStats[0].current_month_revenue, allStats[0].current_month_costs,
        // Paid change parameters
        allStats[0].current_month_revenue, allStats[0].last_month_revenue,
        allStats[0].last_month_revenue,
        allStats[0].current_month_revenue, allStats[0].last_month_revenue, allStats[0].last_month_revenue,
        allStats[0].current_month_revenue,
        allStats[0].current_month_revenue, allStats[0].last_month_revenue
      ]
    );
    
    console.log(`[getDashboardStats] QUERY 2 Results:`, {
      current_profit: calculatedStats[0].current_profit,
      growth_percent: calculatedStats[0].growth_percent,
      paid_change_amount: calculatedStats[0].paid_change_amount,
      paid_change_percent: calculatedStats[0].paid_change_percent,
      paid_increased: calculatedStats[0].paid_increased
    });
    
    const totalRevenue = parseFloat(allStats[0].current_month_revenue || 0);
    const totalCosts = parseFloat(allStats[0].current_month_costs || 0);
    const totalPaymentsThisMonth = parseFloat(calculatedStats[0].current_profit || 0);
    const growthThisMonth = parseFloat(calculatedStats[0].growth_percent || 0);
    const totalPaidThisMonth = totalRevenue;
    const paidIncreased = calculatedStats[0].paid_increased === 1;
    const paidChange = parseFloat(calculatedStats[0].paid_change_amount || 0);
    const paidChangePercent = parseFloat(calculatedStats[0].paid_change_percent || 0);
    
    console.log(`[getDashboardStats] Revenue (x): $${totalRevenue.toFixed(2)}, Costs (y): $${totalCosts.toFixed(2)}, Total Payments (x-y): $${totalPaymentsThisMonth.toFixed(2)}`);
    
    // QUERY 3: Gross Income and Expected Revenue This Month
    // Join path: isp -> customer_profiles -> subscriptions -> bundles
    // For ALL active subscriptions (not just started this month):
    // - Gross Income: SUM(monthly_price) (revenue only, no costs)
    // - Expected Revenue: SUM(monthly_price) - SUM(cost) (profit)
    console.log(`[getDashboardStats] QUERY 3: Gross Income and Expected Revenue This Month`);
    const [expectedRevenue] = await pool.query(
      `SELECT 
        COALESCE(SUM(b.monthly_price), 0) as gross_income,
        COALESCE(SUM(b.cost), 0) as total_costs,
        (COALESCE(SUM(b.monthly_price), 0) - COALESCE(SUM(b.cost), 0)) as expected_profit
       FROM subscriptions s
       JOIN bundles b ON b.id = s.bundle_id
       WHERE b.isp_id = ?
       AND CURDATE() BETWEEN s.start_date AND s.end_date`,
      [ispId]
    );
    
    console.log(`[getDashboardStats] QUERY 3 Results:`, {
      gross_income: expectedRevenue[0].gross_income,
      total_costs: expectedRevenue[0].total_costs,
      expected_profit: expectedRevenue[0].expected_profit
    });
    
    const grossIncomeThisMonth = parseFloat(expectedRevenue[0].gross_income || 0);
    const expectedRevenueThisMonth = parseFloat(expectedRevenue[0].expected_profit || 0);
    
    // QUERY 4: Total Payments All Time (Profit = Revenue - Costs from paid invoices)
    console.log(`[getDashboardStats] QUERY 4: Total Payments All Time (Profit)`);
    const [totalPayments] = await pool.query(
      `SELECT
        COALESCE(SUM(i.amount_due), 0) as total_revenue,
        COALESCE(SUM(
          CASE
            WHEN i.reason_for_invoice = 'renewal' THEN b.cost
            WHEN i.reason_for_invoice = 'daily_additions' THEN b.daily_cost
            WHEN i.reason_for_invoice = 'FUP_refill' THEN b.fup_refill_cost
            ELSE 0
          END
        ), 0) as total_costs,
        (COALESCE(SUM(i.amount_due), 0) - COALESCE(SUM(
          CASE
            WHEN i.reason_for_invoice = 'renewal' THEN b.cost
            WHEN i.reason_for_invoice = 'daily_additions' THEN b.daily_cost
            WHEN i.reason_for_invoice = 'FUP_refill' THEN b.fup_refill_cost
            ELSE 0
          END
        ), 0)) as total_all_time
       FROM invoices i
       JOIN subscriptions s ON s.id = i.subscription_id
       JOIN bundles b ON b.id = s.bundle_id
       WHERE b.isp_id = ?
       AND i.status = 'paid'`,
      [ispId]
    );

    console.log(`[getDashboardStats] QUERY 4 Result: total_revenue = ${totalPayments[0].total_revenue}, total_costs = ${totalPayments[0].total_costs}, total_all_time (profit) = ${totalPayments[0].total_all_time}`);
    
    // QUERY 5: Number of Customers (all customers for this ISP)
    console.log(`[getDashboardStats] QUERY 5: Number of Customers`);
    const [customerCount] = await pool.query(
      `SELECT COUNT(DISTINCT s.user_id) as total_customers
       FROM subscriptions s
       JOIN bundles b ON b.id = s.bundle_id
       WHERE b.isp_id = ?`,
      [ispId]
    );
    console.log(`[getDashboardStats] QUERY 5 Result: total_customers = ${customerCount[0].total_customers}`);
    
    // QUERY 6: Number of Active Customers (customers with ACTIVE subscriptions)
    console.log(`[getDashboardStats] QUERY 6: Number of Active Customers`);
    const [activeCustomerCount] = await pool.query(
      `SELECT COUNT(DISTINCT s.user_id) as active_customers
       FROM subscriptions s
       JOIN bundles b ON b.id = s.bundle_id
       WHERE b.isp_id = ?
       AND CURDATE() BETWEEN s.start_date AND s.end_date`,
      [ispId]
    );
    console.log(`[getDashboardStats] QUERY 6 Result: active_customers = ${activeCustomerCount[0].active_customers}`);
    
    // QUERY 7: Current Number of Requests (pending requests)
    console.log(`[getDashboardStats] QUERY 8: Current Number of Requests (Pending)`);
    const [requestCount] = await pool.query(
      `SELECT COUNT(*) as current_requests
       FROM service_requests
       WHERE isp_id = ?
       AND status = 'PENDING'`,
      [ispId]
    );
    console.log(`[getDashboardStats] QUERY 7 Result: current_requests = ${requestCount[0].current_requests}`);
    
    const totalPaymentsAllTime = parseFloat(totalPayments[0].total_all_time || 0);
    const numberOfCustomers = parseInt(customerCount[0].total_customers || 0);
    const numberOfActiveCustomers = parseInt(activeCustomerCount[0].active_customers || 0);
    const currentNumberOfRequests = parseInt(requestCount[0].current_requests || 0);
    
    console.log(`[getDashboardStats] Results:`);
    console.log(`  - Total Payments This Month (Profit): $${totalPaymentsThisMonth.toFixed(2)}`);
    console.log(`  - Gross Income This Month: $${grossIncomeThisMonth.toFixed(2)}`);
    console.log(`  - Expected Revenue This Month: $${expectedRevenueThisMonth.toFixed(2)}`);
    console.log(`  - Total Payments All Time: $${totalPaymentsAllTime.toFixed(2)}`);
    console.log(`  - Growth: ${growthThisMonth.toFixed(2)}%`);
    console.log(`  - Total Paid This Month: $${totalPaidThisMonth.toFixed(2)} (${paidIncreased ? '↑' : '↓'} $${Math.abs(paidChange).toFixed(2)} / ${paidChangePercent.toFixed(2)}%)`);
    console.log(`  - Number of Customers: ${numberOfCustomers}`);
    console.log(`  - Number of Active Customers: ${numberOfActiveCustomers}`);
    console.log(`  - Current Number of Requests: ${currentNumberOfRequests}`);
    
    const response = {
      totalPaymentsThisMonth,
      expectedRevenueThisMonth,
      totalPaymentsAllTime,
      grossIncomeThisMonth,
      growthThisMonth,
      totalPaidThisMonth,
      paidIncreased,
      paidChange,
      paidChangePercent,
      numberOfCustomers,
      numberOfActiveCustomers,
      currentNumberOfRequests
    };
    
    console.log(`[getDashboardStats] Response:`, JSON.stringify(response, null, 2));
    
    res.json(response);
  } catch (error) {
    console.error('[getDashboardStats] Error:', error);
    res.status(500).json({ error: error.message });
  }
}

// Get notifications for ISP user
async function getNotifications(req, res) {
  try {
    const { isRead, limit } = req.query;
    
    const filters = {};
    if (isRead !== undefined) filters.isRead = isRead === 'true';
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
    res.status(500).json({ error: error.message });
  }
}

// Get tickets for ISP
async function getTickets(req, res) {
  try {
    const { status, priority, limit } = req.query;
    
    const filters = {};
    if (status) filters.status = status;
    if (priority) filters.priority = priority;
    if (limit) filters.limit = parseInt(limit, 10);

    const tickets = await ticketService.getTicketsByIsp(req.user.ispId, filters);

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

    const ticket = await ticketService.getTicketByIdForIsp(id, req.user.ispId);
    
    if (!ticket) {
      return res.status(404).json({ error: 'Ticket not found' });
    }

    res.json(ticket);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// Update ticket priority
async function updateTicketPriority(req, res) {
  try {
    const { ticketId } = req.params;
    const { priority } = req.body;
    const { ObjectId } = require('mongodb');
    
    if (!priority) {
      return res.status(400).json({ error: 'Priority is required' });
    }
    
    if (!['LOW', 'MEDIUM', 'HIGH', 'URGENT'].includes(priority.toUpperCase())) {
      return res.status(400).json({ error: 'Invalid priority. Must be LOW, MEDIUM, HIGH, or URGENT' });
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

    const success = await ticketService.updateTicketPriority(id, req.user.ispId, priority);
    
    if (!success) {
      return res.status(404).json({ error: 'Ticket not found' });
    }

    res.json({ message: 'Ticket priority updated successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// Update ticket status
async function updateTicketStatus(req, res) {
  try {
    const { ticketId } = req.params;
    const { status } = req.body;
    const { ObjectId } = require('mongodb');
    
    if (!status) {
      return res.status(400).json({ error: 'Status is required' });
    }
    
    if (!['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'].includes(status.toUpperCase())) {
      return res.status(400).json({ error: 'Invalid status. Must be OPEN, IN_PROGRESS, RESOLVED, or CLOSED' });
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

    const success = await ticketService.updateTicketStatus(id, req.user.ispId, status);
    
    if (!success) {
      return res.status(404).json({ error: 'Ticket not found' });
    }

    res.json({ message: 'Ticket status updated successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// Add message to ticket (ISP response)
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

    const success = await ticketService.addIspMessageToTicket(id, req.user.ispId, req.user.userId, message);
    
    if (!success) {
      return res.status(404).json({ error: 'Ticket not found' });
    }

    res.json({ message: 'Message added successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// Get bundles for ISP
async function getBundles(req, res) {
  try {
    const bundleRepo = require('../repositories/bundleRepo');
    const bundles = await bundleRepo.listBundlesForIsp(req.user.ispId, false);
    res.json(bundles);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// Create subscription for customer
async function createSubscription(req, res) {
  try {
    const { customerId } = req.params;
    const { bundleId, startDate, endDate } = req.body;
    
    if (!bundleId || !startDate || !endDate) {
      return res.status(400).json({ error: 'bundleId, startDate, and endDate are required' });
    }
    
    const subscriptionRepo = require('../repositories/subscriptionRepo');
    const bundleRepo = require('../repositories/bundleRepo');
    const invoiceRepo = require('../repositories/invoiceRepo');
    
    const connection = await pool.getConnection();
    
    try {
      await connection.beginTransaction();
      
      // Verify bundle belongs to ISP
      const bundle = await bundleRepo.getBundleForIsp(bundleId, req.user.ispId);
      if (!bundle) {
        throw new Error('Bundle not found or does not belong to ISP');
      }
      
      // Verify customer exists and optionally belongs to ISP (through existing subscriptions -> bundles)
      // If customer has no subscriptions yet, we allow creation if bundle belongs to ISP
      const [customerCheck] = await connection.query(
        `SELECT u.id
         FROM users u
         LEFT JOIN subscriptions s ON s.user_id = u.id
         LEFT JOIN bundles b ON b.id = s.bundle_id
         WHERE u.id = ? AND u.role = 'CUSTOMER'
           AND (s.id IS NULL OR b.isp_id = ?)
         LIMIT 1`,
        [customerId, req.user.ispId]
      );
      
      if (customerCheck.length === 0) {
        // Check if customer exists at all
        const [userCheck] = await connection.query(
          `SELECT id FROM users WHERE id = ? AND role = 'CUSTOMER'`,
          [customerId]
        );
        
        if (userCheck.length === 0) {
          throw new Error('Customer not found');
        }
        
        // Customer exists but has subscriptions from different ISP - allow if bundle belongs to ISP
        // (This allows moving customer to new ISP by creating subscription with their bundle)
      }
      
      // Create subscription
      const subscriptionId = await subscriptionRepo.createSubscription(
        parseInt(customerId),
        parseInt(bundleId),
        startDate,
        endDate,
        connection
      );
      
      // Create renewal invoice
      const dueDate = new Date(startDate);
      dueDate.setDate(dueDate.getDate() + 7);
      
      await invoiceRepo.createInvoice(
        subscriptionId,
        parseFloat(bundle.monthly_price || 0),
        dueDate.toISOString().split('T')[0],
        'renewal',
        connection
      );
      
      await connection.commit();
      res.json({ message: 'Subscription created successfully', subscriptionId });
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// End/stop subscription
async function endSubscription(req, res) {
  try {
    const { subscriptionId } = req.params;
    
    const subscriptionRepo = require('../repositories/subscriptionRepo');
    const bundleRepo = require('../repositories/bundleRepo');
    
    const connection = await pool.getConnection();
    
    try {
      await connection.beginTransaction();
      
      // Get subscription and verify ISP ownership
      const [subRows] = await connection.query(
        `SELECT s.*, b.isp_id
         FROM subscriptions s
         JOIN bundles b ON b.id = s.bundle_id
         WHERE s.id = ?`,
        [subscriptionId]
      );
      
      if (subRows.length === 0) {
        throw new Error('Subscription not found');
      }
      
      if (subRows[0].isp_id !== req.user.ispId) {
        throw new Error('Subscription does not belong to ISP');
      }
      
      const subscription = subRows[0];
      const today = new Date().toISOString().split('T')[0];
      
      // MySQL DATE values come as strings in 'YYYY-MM-DD' format
      // Use it directly to avoid timezone conversion issues
      const startDateStr = subscription.start_date instanceof Date 
        ? subscription.start_date.toISOString().split('T')[0]
        : String(subscription.start_date).split('T')[0];
      
      // Only allow ending subscriptions that haven't started yet (start_date is in the future)
      if (startDateStr <= today) {
        throw new Error('Cannot end subscription that has already started. Only future subscriptions can be ended.');
      }
      
      // Set end_date = start_date directly in SQL to satisfy the check constraint
      // This ensures end_date >= start_date (they will be equal)
      await subscriptionRepo.endSubscription(subscriptionId, null, connection);
      
      await connection.commit();
      res.json({ message: 'Subscription ended successfully' });
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// Add days to subscription
async function addDaysToSubscription(req, res) {
  try {
    const { subscriptionId } = req.params;
    const { days } = req.body;
    
    if (!days || days < 1) {
      return res.status(400).json({ error: 'days must be a positive number' });
    }
    
    const subscriptionRepo = require('../repositories/subscriptionRepo');
    const bundleRepo = require('../repositories/bundleRepo');
    const invoiceRepo = require('../repositories/invoiceRepo');
    
    const connection = await pool.getConnection();
    
    try {
      await connection.beginTransaction();
      
      // Get subscription and verify ISP ownership
      const [subRows] = await connection.query(
        `SELECT s.*, b.isp_id, b.daily_addition_price
         FROM subscriptions s
         JOIN bundles b ON b.id = s.bundle_id
         WHERE s.id = ?`,
        [subscriptionId]
      );
      
      if (subRows.length === 0) {
        throw new Error('Subscription not found');
      }
      
      if (subRows[0].isp_id !== req.user.ispId) {
        throw new Error('Subscription does not belong to ISP');
      }
      
      // Extend subscription
      await subscriptionRepo.extendSubscriptionEndDate(subscriptionId, days, connection);
      
      // Create daily_additions invoice
      const amountDue = parseFloat(subRows[0].daily_addition_price || 0) * days;
      if (amountDue > 0) {
        const dueDate = new Date();
        dueDate.setDate(dueDate.getDate() + 7);
        
        await invoiceRepo.createInvoice(
          subscriptionId,
          amountDue,
          dueDate.toISOString().split('T')[0],
          'daily_additions',
          connection
        );
      }
      
      await connection.commit();
      res.json({ message: 'Days added successfully' });
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// Renew subscription (works like bulk renew - finds active subscription and creates new one)
async function renewSubscription(req, res) {
  try {
    const { subscriptionId } = req.params;
    
    const subscriptionRepo = require('../repositories/subscriptionRepo');
    const bundleRepo = require('../repositories/bundleRepo');
    const invoiceRepo = require('../repositories/invoiceRepo');
    const billingService = require('../services/billingService');
    
    const connection = await pool.getConnection();
    
    try {
      await connection.beginTransaction();
      
      // Get subscription to find customer ID and verify ISP ownership
      const [subRows] = await connection.query(
        `SELECT s.*, b.isp_id
         FROM subscriptions s
         JOIN bundles b ON b.id = s.bundle_id
         WHERE s.id = ?`,
        [subscriptionId]
      );
      
      if (subRows.length === 0) {
        throw new Error('Subscription not found');
      }
      
      if (subRows[0].isp_id !== req.user.ispId) {
        throw new Error('Subscription does not belong to ISP');
      }
      
      const customerId = subRows[0].user_id;
      
      // Get current active subscription (using date-based logic like bulk renew)
      const [activeSubRows] = await connection.query(
        `SELECT s.*, b.name as bundle_name, b.monthly_price, b.daily_addition_price
         FROM subscriptions s
         JOIN bundles b ON b.id = s.bundle_id
         WHERE s.user_id = ? 
           AND CURDATE() BETWEEN s.start_date AND s.end_date
         ORDER BY s.start_date DESC
         LIMIT 1`,
        [customerId]
      );
      
      if (activeSubRows.length === 0) {
        throw new Error('No active subscription found');
      }
      
      const currentSubscription = activeSubRows[0];
      
      // Calculate new subscription dates (start when current ends)
      const currentEndDate = new Date(currentSubscription.end_date);
      const startDate = new Date(currentEndDate);
      startDate.setDate(startDate.getDate() + 1); // Start 1 day after current ends
      startDate.setHours(0, 0, 0, 0);
      
      const endDate = new Date(startDate);
      endDate.setMonth(endDate.getMonth() + 1); // 1 month from new start date
      
      // Format dates as YYYY-MM-DD for MySQL
      const startDateStr = startDate.toISOString().split('T')[0];
      const endDateStr = endDate.toISOString().split('T')[0];
      
      // Create new subscription
      const newSubscriptionId = await subscriptionRepo.createSubscription(
        customerId,
        currentSubscription.bundle_id,
        startDateStr,
        endDateStr,
        connection
      );
      
      // Get bundle price
      const bundlePrice = parseFloat(currentSubscription.monthly_price || 0);
      const dueDate = new Date();
      dueDate.setDate(dueDate.getDate() + 7);
      const dueDateStr = dueDate.toISOString().split('T')[0];
      
      // Create new invoice (unpaid)
      await invoiceRepo.createInvoice(
        newSubscriptionId,
        bundlePrice,
        dueDateStr,
        'renewal',
        connection
      );
      
      await connection.commit();
      res.json({ message: 'Subscription renewed successfully', subscriptionId: newSubscriptionId });
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

module.exports = {
  listRequests,
  denyRequest,
  acceptRenewal,
  acceptAddDays,
  acceptChangeBundle,
  listCustomers,
  createCustomer,
  getCustomerDetail,
  updateCustomer,
  deleteCustomer,
  bulkRenewCustomers,
  bulkDeleteCustomers,
  updateInvoiceStatus,
  getDashboardStats,
  getNotifications,
  markNotificationAsRead,
  deleteNotification,
  getTickets,
  getTicket,
  updateTicketPriority,
  updateTicketStatus,
  addTicketMessage,
  getBundles,
  createSubscription,
  endSubscription,
  addDaysToSubscription,
  renewSubscription
};

