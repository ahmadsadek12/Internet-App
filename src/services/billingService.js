const invoiceRepo = require('../repositories/invoiceRepo');

/**
 * Billing Service - Invoice creation and status management
 */

/**
 * Create invoice for a request
 */
async function createInvoiceForRequest(request, subscriptionId) {
  const amountDue = parseFloat(request.quote_amount || 0);
  
  // Due date: today + 7 days
  const dueDate = new Date();
  dueDate.setDate(dueDate.getDate() + 7);
  
  // Determine reason_for_invoice based on request type
  let reasonForInvoice = 'renewal';
  if (request.request_type === 'ADD_DAYS') {
    reasonForInvoice = 'daily_additions';
  } else if (request.request_type === 'FUP_REFILL' || request.message?.toLowerCase().includes('fup')) {
    reasonForInvoice = 'FUP_refill';
  }
  
  const invoiceId = await invoiceRepo.createInvoice(
    subscriptionId,
    amountDue,
    dueDate,
    reasonForInvoice
  );
  
  return invoiceId;
}

/**
 * Recompute invoice status
 */
async function recomputeInvoiceStatus(invoiceId) {
  return await invoiceRepo.recomputeInvoiceStatus(invoiceId);
}

/**
 * Bulk renew customers (create new subscription and invoice)
 */
async function bulkRenewCustomers(customerIds, ispId) {
  const subscriptionRepo = require('../repositories/subscriptionRepo');
  const invoiceRepo = require('../repositories/invoiceRepo');
  const pool = require('../config/sql');
  
  const connection = await pool.getConnection();
  const results = [];
  
  try {
    await connection.beginTransaction();
    
    for (const customerId of customerIds) {
      try {
        // Verify ISP ownership through subscriptions → bundles → isps
        const [customerCheck] = await connection.query(
          `SELECT DISTINCT b.isp_id
           FROM subscriptions s
           JOIN bundles b ON b.id = s.bundle_id
           WHERE s.user_id = ?
           LIMIT 1`,
          [customerId]
        );
        
        if (customerCheck.length === 0 || customerCheck[0].isp_id !== ispId) {
          results.push({ customerId, success: false, error: 'ISP ownership mismatch' });
          continue;
        }
        
        // Get current active subscription to get bundle info (using connection for transaction)
        const [subRows] = await connection.query(
          `SELECT s.*, b.name as bundle_name, b.monthly_price, b.daily_addition_price
           FROM subscriptions s
           JOIN bundles b ON b.id = s.bundle_id
           WHERE s.user_id = ? 
             AND CURDATE() BETWEEN s.start_date AND s.end_date
           ORDER BY s.start_date DESC
           LIMIT 1`,
          [customerId]
        );
        
        if (subRows.length === 0) {
          results.push({ customerId, success: false, error: 'No active subscription' });
          continue;
        }
        
        const currentSubscription = subRows[0];

        // Calculate new subscription dates (start when current ends)
        // New subscription starts the day after current subscription ends
        const currentEndDate = new Date(currentSubscription.end_date);
        
        const startDate = new Date(currentEndDate);
        startDate.setDate(startDate.getDate() + 1); // Start 1 day after current ends
        startDate.setHours(0, 0, 0, 0);

        const endDate = new Date(startDate);
        endDate.setMonth(endDate.getMonth() + 1); // 1 month from new start date

        // Format dates as YYYY-MM-DD for MySQL
        const startDateStr = startDate.toISOString().split('T')[0];
        const endDateStr = endDate.toISOString().split('T')[0];

        // Note: We don't change the current subscription status
        // It will remain ACTIVE until it naturally expires
        
        // Create new subscription
        // Hardcode 'ACTIVE' in SQL to avoid parameter binding issues with ENUM
        const [subResult] = await connection.query(
          `INSERT INTO subscriptions (user_id, bundle_id, status, start_date, end_date)
           VALUES (?, ?, 'ACTIVE', ?, ?)`,
          [
            customerId,
            currentSubscription.bundle_id,
            startDateStr,
            endDateStr
          ]
        );
        
        const newSubscriptionId = subResult.insertId;
        
        // Get bundle price
        const bundlePrice = parseFloat(currentSubscription.monthly_price || 0);
        const dueDate = new Date();
        dueDate.setDate(dueDate.getDate() + 7);
        const dueDateStr = dueDate.toISOString().split('T')[0]; // Format as YYYY-MM-DD
        
        // Create new invoice (unpaid)
        const invoiceId = await invoiceRepo.createInvoice(
          newSubscriptionId,
          bundlePrice,
          dueDateStr,
          'renewal',
          connection
        );
        
        results.push({ customerId, success: true, subscriptionId: newSubscriptionId, invoiceId });
      } catch (error) {
        results.push({ customerId, success: false, error: error.message });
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

module.exports = {
  createInvoiceForRequest,
  recomputeInvoiceStatus,
  bulkRenewCustomers
};

