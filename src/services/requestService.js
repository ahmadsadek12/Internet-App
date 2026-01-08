const requestRepo = require('../repositories/requestRepo');
const subscriptionRepo = require('../repositories/subscriptionRepo');
const bundleRepo = require('../repositories/bundleRepo');
const invoiceRepo = require('../repositories/invoiceRepo');
const billingService = require('./billingService');
const notificationService = require('./notificationService');
const pricingService = require('./pricingService');
const pool = require('../config/sql');

/**
 * Request Service - Business logic for service requests with transactions
 */

/**
 * Create renewal request
 */
async function createRenewalRequest(customerId, bundleId, startDate, endDate) {
  // Get customer's ISP through subscriptions → bundles → isps
  const [ispRows] = await pool.query(
    `SELECT DISTINCT b.isp_id
     FROM subscriptions s
     JOIN bundles b ON b.id = s.bundle_id
     WHERE s.user_id = ?
     LIMIT 1`,
    [customerId]
  );
  
  if (ispRows.length === 0) {
    throw new Error('Customer not found or has no subscriptions');
  }
  
  const ispId = ispRows[0].isp_id;
  
  // Get bundle
  const bundle = await bundleRepo.getBundleForIsp(bundleId, ispId);
  if (!bundle) {
    throw new Error('Bundle not found or not available for this ISP');
  }
  
  // Calculate quote
  const quote = pricingService.calculateRenewalQuote(startDate, endDate, bundle);
  
  // Create request
  const requestId = await requestRepo.createRequest({
    requestType: 'RENEWAL',
    createdByUserId: customerId,
    targetUserId: customerId,
    ispId,
    bundleIdRequested: bundleId,
    startDate,
    endDate,
    quoteMonths: quote.months,
    quoteExtraDays: quote.extraDays,
    quoteAmount: quote.amount
  });
  
  // Notify ISP users
  await notificationService.notifyIspUsers(
    ispId,
    'SERVICE_REQUEST',
    'New Renewal Request',
    `Customer requested renewal for ${quote.months} month(s)${quote.extraDays > 0 ? ` and ${quote.extraDays} day(s)` : ''}`,
    {
      requestId,
      requestType: 'RENEWAL',
      bundleId,
      bundleName: bundle.name,
      startDate,
      endDate,
      quoteMonths: quote.months,
      quoteExtraDays: quote.extraDays,
      quoteAmount: quote.amount
    },
    {
      entityType: 'SERVICE_REQUEST',
      entityId: requestId,
      priority: false
    }
  );
  
  return requestId;
}

/**
 * Create add-days request
 */
async function createAddDaysRequest(customerId, days) {
  // Validate days
  if (days < 1 || days > 10) {
    throw new Error('Days must be between 1 and 10');
  }
  
  // Get active subscription
  const subscription = await subscriptionRepo.getActiveSubscription(customerId);
  if (!subscription) {
    throw new Error('No active subscription found');
  }
  
  // Get bundle
  const bundle = await bundleRepo.getBundleById(subscription.bundle_id);
  if (!bundle) {
    throw new Error('Bundle not found');
  }
  
  // Calculate quote
  const quote = pricingService.calculateAddDaysQuote(days, bundle);
  
  // Get customer's ISP through subscriptions → bundles → isps
  const [ispRows] = await pool.query(
    `SELECT DISTINCT b.isp_id
     FROM subscriptions s
     JOIN bundles b ON b.id = s.bundle_id
     WHERE s.user_id = ?
     LIMIT 1`,
    [customerId]
  );
  
  if (ispRows.length === 0) {
    throw new Error('Customer not found or has no subscriptions');
  }
  
  const ispId = ispRows[0].isp_id;
  
  // Create request
  const requestId = await requestRepo.createRequest({
    requestType: 'ADD_DAYS',
    createdByUserId: customerId,
    targetUserId: customerId,
    ispId,
    daysRequested: days,
    quoteAmount: quote.amount
  });
  
  // Notify ISP users
  await notificationService.notifyIspUsers(
    ispId,
    'SERVICE_REQUEST',
    'New Add Days Request',
    `Customer requested ${days} additional day(s)`,
    {
      requestId,
      requestType: 'ADD_DAYS',
      daysRequested: days,
      quoteAmount: quote.amount
    },
    {
      entityType: 'SERVICE_REQUEST',
      entityId: requestId,
      priority: false
    }
  );
  
  return requestId;
}

/**
 * Create stop subscription request
 */
async function createStopRequest(customerId, message = null) {
  // Get customer's ISP through subscriptions → bundles → isps
  const [ispRows] = await pool.query(
    `SELECT DISTINCT b.isp_id
     FROM subscriptions s
     JOIN bundles b ON b.id = s.bundle_id
     WHERE s.user_id = ?
     LIMIT 1`,
    [customerId]
  );
  
  if (ispRows.length === 0) {
    throw new Error('Customer not found or has no subscriptions');
  }
  
  const ispId = ispRows[0].isp_id;
  
  const requestId = await requestRepo.createRequest({
    requestType: 'STOP_SUBSCRIPTION',
    createdByUserId: customerId,
    targetUserId: customerId,
    ispId,
    message
  });
  
  await notificationService.notifyIspUsers(
    ispId,
    'SERVICE_REQUEST',
    'Stop Subscription Request',
    'Customer requested to stop subscription',
    { requestId, requestType: 'STOP_SUBSCRIPTION', message },
    { entityType: 'SERVICE_REQUEST', entityId: requestId, priority: true }
  );
  
  return requestId;
}

/**
 * Create change bundle request
 */
async function createChangeBundleRequest(customerId, newBundleId) {
  // Get active subscription
  const subscription = await subscriptionRepo.getActiveSubscription(customerId);
  if (!subscription) {
    throw new Error('No active subscription found');
  }
  
  // Get customer's ISP through subscriptions → bundles → isps
  const [ispRows] = await pool.query(
    `SELECT DISTINCT b.isp_id
     FROM subscriptions s
     JOIN bundles b ON b.id = s.bundle_id
     WHERE s.user_id = ?
     LIMIT 1`,
    [customerId]
  );
  
  if (ispRows.length === 0) {
    throw new Error('Customer not found or has no subscriptions');
  }
  
  const ispId = ispRows[0].isp_id;
  
  // Get current and new bundles
  const currentBundle = await bundleRepo.getBundleById(subscription.bundle_id);
  const newBundle = await bundleRepo.getBundleForIsp(newBundleId, ispId);
  
  if (!currentBundle || !newBundle) {
    throw new Error('Bundle not found');
  }
  
  // Calculate charge
  const charge = pricingService.calculateBundleChangeCharge(currentBundle, newBundle);
  
  const requestId = await requestRepo.createRequest({
    requestType: 'CHANGE_BUNDLE',
    createdByUserId: customerId,
    targetUserId: customerId,
    ispId,
    bundleIdRequested: newBundleId,
    quoteAmount: charge.charge
  });
  
  await notificationService.notifyIspUsers(
    ispId,
    'SERVICE_REQUEST',
    'Bundle Change Request',
    `Customer requested to change bundle to ${newBundle.name}`,
    {
      requestId,
      requestType: 'CHANGE_BUNDLE',
      currentBundleId: currentBundle.id,
      newBundleId: newBundle.id,
      currentBundleName: currentBundle.name,
      newBundleName: newBundle.name,
      quoteAmount: charge.charge
    },
    { entityType: 'SERVICE_REQUEST', entityId: requestId, priority: false }
  );
  
  return requestId;
}

/**
 * Create report/custom request
 */
async function createReportRequest(customerId, category, message) {
  // Get customer's ISP through subscriptions → bundles → isps
  const [ispRows] = await pool.query(
    `SELECT DISTINCT b.isp_id
     FROM subscriptions s
     JOIN bundles b ON b.id = s.bundle_id
     WHERE s.user_id = ?
     LIMIT 1`,
    [customerId]
  );
  
  if (ispRows.length === 0) {
    throw new Error('Customer not found or has no subscriptions');
  }
  
  const ispId = ispRows[0].isp_id;
  const requestType = category === 'REPORT' ? 'REPORT' : 'CUSTOM_REQUEST';
  
  const requestId = await requestRepo.createRequest({
    requestType,
    createdByUserId: customerId,
    targetUserId: customerId,
    ispId,
    message
  });
  
  await notificationService.notifyIspUsers(
    ispId,
    'SERVICE_REQUEST',
    category === 'REPORT' ? 'Priority Report' : 'Custom Request',
    message,
    { requestId, requestType, message },
    { entityType: 'SERVICE_REQUEST', entityId: requestId, priority: true }
  );
  
  return requestId;
}

/**
 * Accept renewal request (with transaction)
 */
async function acceptRenewalRequest(requestId, ispUserId, ispId = null) {
  const connection = await pool.getConnection();
  
  try {
    await connection.beginTransaction();
    
    // Get ISP ID - use provided ispId or get from request
    let finalIspId = ispId;
    if (!finalIspId) {
      const [requestCheck] = await connection.query(
        `SELECT id, status, isp_id, request_type FROM service_requests WHERE id = ?`,
        [requestId]
      );
      
      if (requestCheck.length === 0) {
        throw new Error('Request not found');
      }
      
      const requestData = requestCheck[0];
      
      if (requestData.status !== 'PENDING') {
        throw new Error(`Request is not pending. Current status: ${requestData.status}`);
      }
      
      finalIspId = requestData.isp_id;
    }
    
    // Get request with lock for update
    const lockedRequest = await requestRepo.getRequestForUpdate(requestId, finalIspId, connection);
    
    if (!lockedRequest) {
      throw new Error('Request not found or not owned by ISP');
    }
    
    // Get bundle ID - use bundle_id_requested or get from current subscription
    let bundleId = lockedRequest.bundle_id_requested;
    if (!bundleId) {
      // For renewal, get bundle from current active subscription
      const [currentSub] = await connection.query(
        'SELECT bundle_id FROM subscriptions WHERE user_id = ? AND status = ? ORDER BY start_date DESC LIMIT 1',
        [lockedRequest.target_user_id, 'ACTIVE']
      );
      if (currentSub.length > 0) {
        bundleId = currentSub[0].bundle_id;
      }
    }
    
    if (!bundleId) {
      throw new Error('Bundle ID not found for renewal');
    }
    
    // Create subscription
    const [subResult] = await connection.query(
      `INSERT INTO subscriptions (user_id, bundle_id, status, start_date, end_date)
       VALUES (?, ?, ?, ?, ?)`,
      [
        lockedRequest.target_user_id,
        bundleId,
        'ACTIVE',
        lockedRequest.start_date,
        lockedRequest.end_date
      ]
    );
    const subscriptionId = subResult.insertId;
    
    // Create invoice if amount > 0
    if (lockedRequest.quote_amount > 0) {
      const dueDate = new Date();
      dueDate.setDate(dueDate.getDate() + 7);
      const dueDateStr = dueDate.toISOString().split('T')[0];
      
      // Generate unique invoice number using invoiceRepo function
      const invoiceNumber = await invoiceRepo.generateInvoiceNumber(subscriptionId, connection);
      
      await connection.query(
        `INSERT INTO invoices (subscription_id, invoice_number, amount_due, reason_for_invoice, status, issue_date, due_date, created_at, updated_at)
         VALUES (?, ?, ?, 'renewal', 'due', CURDATE(), ?, NOW(), NOW())`,
        [subscriptionId, invoiceNumber, lockedRequest.quote_amount, dueDateStr]
      );
    }
    
    // Update request status
    await requestRepo.updateRequestStatus(requestId, 'ACCEPTED', ispUserId, connection);
    
    await connection.commit();
    
    // Send notifications (outside transaction - don't fail if notification fails)
    try {
      const [customer] = await connection.query(
        'SELECT first_name, last_name FROM users WHERE id = ?',
        [lockedRequest.target_user_id]
      );
      
      await notificationService.notifyUser(
        lockedRequest.target_user_id,
        'SERVICE_REQUEST',
        'Renewal Accepted',
        `Your renewal request has been accepted. Invoice will be generated.`,
        {
          requestId,
          requestType: 'RENEWAL',
          status: 'ACCEPTED',
          quoteAmount: lockedRequest.quote_amount
        },
        { entityType: 'SERVICE_REQUEST', entityId: requestId }
      );
    } catch (notifError) {
      // Don't throw - notification failure shouldn't fail the request acceptance
    }
    
    return { success: true, subscriptionId };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

/**
 * Accept add-days request (with transaction)
 */
async function acceptAddDaysRequest(requestId, ispUserId) {
  const connection = await pool.getConnection();
  
  try {
    await connection.beginTransaction();
    
    // Get request with lock
    const request = await requestRepo.getRequestForUpdate(requestId, null, connection);
    
    if (!request) {
      throw new Error('Request not found or not pending');
    }
    
    const ispId = request.isp_id;
    const lockedRequest = await requestRepo.getRequestForUpdate(requestId, ispId, connection);
    
    if (!lockedRequest || lockedRequest.request_type !== 'ADD_DAYS') {
      throw new Error('Invalid request');
    }
    
    // Get active subscription
    const subscription = await subscriptionRepo.getActiveSubscription(lockedRequest.target_user_id);
    if (!subscription) {
      throw new Error('No active subscription found');
    }
    
    // Extend subscription
    await subscriptionRepo.extendSubscriptionEndDate(
      subscription.id,
      lockedRequest.days_requested,
      connection
    );
    
    // Create invoice if amount > 0
    if (lockedRequest.quote_amount > 0) {
      const dueDate = new Date();
      dueDate.setDate(dueDate.getDate() + 7);
      const dueDateStr = dueDate.toISOString().split('T')[0];
      
      // Generate unique invoice number using invoiceRepo function
      const invoiceNumber = await invoiceRepo.generateInvoiceNumber(subscription.id, connection);
      
      await connection.query(
        `INSERT INTO invoices (subscription_id, invoice_number, amount_due, reason_for_invoice, status, issue_date, due_date, created_at, updated_at)
         VALUES (?, ?, ?, 'daily_additions', 'due', CURDATE(), ?, NOW(), NOW())`,
        [subscription.id, invoiceNumber, lockedRequest.quote_amount, dueDateStr]
      );
    }
    
    // Update request
    await requestRepo.updateRequestStatus(requestId, 'ACCEPTED', ispUserId, connection);
    
    await connection.commit();
    
    // Send notification (outside transaction - don't fail if notification fails)
    try {
      await notificationService.notifyUser(
        lockedRequest.target_user_id,
        'SERVICE_REQUEST',
        'Add Days Accepted',
        `Your request for ${lockedRequest.days_requested} additional day(s) has been accepted.`,
        {
          requestId,
          requestType: 'ADD_DAYS',
          status: 'ACCEPTED',
          daysRequested: lockedRequest.days_requested,
          quoteAmount: lockedRequest.quote_amount
        },
        { entityType: 'SERVICE_REQUEST', entityId: requestId }
      );
    } catch (notifError) {
      // Don't throw - notification failure shouldn't fail the request acceptance
    }
    
    return { success: true };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

/**
 * Accept change bundle request (with transaction)
 * Sets current ACTIVE subscription to EXPIRED and creates a new subscription with new bundle
 */
async function acceptChangeBundleRequest(requestId, ispUserId) {
  const connection = await pool.getConnection();
  
  try {
    await connection.beginTransaction();
    
    // Get request with lock
    const request = await requestRepo.getRequestForUpdate(requestId, null, connection);
    
    if (!request) {
      throw new Error('Request not found or not pending');
    }
    
    const ispId = request.isp_id;
    const lockedRequest = await requestRepo.getRequestForUpdate(requestId, ispId, connection);
    
    if (!lockedRequest || lockedRequest.request_type !== 'CHANGE_BUNDLE') {
      throw new Error('Invalid request');
    }
    
    const customerId = lockedRequest.target_user_id;
    const newBundleId = lockedRequest.bundle_id_requested;
    
    // Step 1: Get the ACTIVE subscription (current date between start and end date)
    const [activeSubRows] = await connection.query(
      `SELECT id, bundle_id, start_date, end_date 
       FROM subscriptions 
       WHERE user_id = ? 
         AND CURDATE() BETWEEN start_date AND end_date
       ORDER BY start_date DESC
       LIMIT 1`,
      [customerId]
    );
    
    if (activeSubRows.length === 0) {
      throw new Error('No active subscription found for customer');
    }
    
    const activeSubscription = activeSubRows[0];
    const oldSubscriptionId = activeSubscription.id;
    const startDate = activeSubscription.start_date;
    const endDate = activeSubscription.end_date;
    
    // Step 2: Set current ACTIVE subscription to EXPIRED (using query)
    await connection.query(
      `UPDATE subscriptions 
       SET status = 'EXPIRED', updated_at = NOW()
       WHERE id = ? 
         AND CURDATE() BETWEEN start_date AND end_date`,
      [oldSubscriptionId]
    );
    
    // Step 3: Create new subscription with new bundle (using query)
    const [newSubResult] = await connection.query(
      `INSERT INTO subscriptions (user_id, bundle_id, status, start_date, end_date, created_at, updated_at)
       VALUES (?, ?, 'ACTIVE', ?, ?, NOW(), NOW())`,
      [customerId, newBundleId, startDate, endDate]
    );
    
    const newSubscriptionId = newSubResult.insertId;
    
    // Step 4: Create invoice if charge > 0 (using query)
    if (lockedRequest.quote_amount > 0) {
      const dueDate = new Date();
      dueDate.setDate(dueDate.getDate() + 7);
      const dueDateStr = dueDate.toISOString().split('T')[0];
      
      // Generate unique invoice number using invoiceRepo function
      const invoiceNumber = await invoiceRepo.generateInvoiceNumber(newSubscriptionId, connection);
      
      await connection.query(
        `INSERT INTO invoices (subscription_id, invoice_number, amount_due, reason_for_invoice, status, issue_date, due_date, created_at, updated_at)
         VALUES (?, ?, ?, 'renewal', 'due', CURDATE(), ?, NOW(), NOW())`,
        [newSubscriptionId, invoiceNumber, lockedRequest.quote_amount, dueDateStr]
      );
    }
    
    // Step 5: Update request status (using query)
    await requestRepo.updateRequestStatus(requestId, 'ACCEPTED', ispUserId, connection);
    
    await connection.commit();
    
    // Send notification (outside transaction - don't fail if notification fails)
    try {
      await notificationService.notifyUser(
        customerId,
        'SERVICE_REQUEST',
        'Bundle Change Accepted',
        'Your bundle change request has been accepted.',
        {
          requestId,
          requestType: 'CHANGE_BUNDLE',
          status: 'ACCEPTED',
          newBundleId: newBundleId
        },
        { entityType: 'SERVICE_REQUEST', entityId: requestId }
      );
    } catch (notifError) {
      // Don't throw - notification failure shouldn't fail the request acceptance
    }
    
    return { success: true, oldSubscriptionId, newSubscriptionId };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

/**
 * Deny request (with transaction)
 */
async function denyRequest(requestId, ispUserId, reason = null) {
  const connection = await pool.getConnection();
  
  try {
    await connection.beginTransaction();
    
    // Get request with lock
    const request = await requestRepo.getRequestForUpdate(requestId, null, connection);
    
    if (!request) {
      throw new Error('Request not found or not pending');
    }
    
    const ispId = request.isp_id;
    const lockedRequest = await requestRepo.getRequestForUpdate(requestId, ispId, connection);
    
    if (!lockedRequest) {
      throw new Error('Request not found or not owned by ISP');
    }
    
    // Update request status
    await requestRepo.updateRequestStatus(requestId, 'DENIED', ispUserId, connection);
    
    await connection.commit();
    
    // Send notification (outside transaction - don't fail if notification fails)
    try {
      await notificationService.notifyUser(
        lockedRequest.target_user_id,
        'SERVICE_REQUEST',
        'Request Denied',
        reason || 'Your request has been denied.',
        {
          requestId,
          requestType: lockedRequest.request_type,
          status: 'DENIED',
          reason
        },
        { entityType: 'SERVICE_REQUEST', entityId: requestId }
      );
    } catch (notifError) {
      // Don't throw - notification failure shouldn't fail the request denial
    }
    
    return { success: true };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

module.exports = {
  createRenewalRequest,
  createAddDaysRequest,
  createStopRequest,
  createChangeBundleRequest,
  createReportRequest,
  acceptRenewalRequest,
  acceptAddDaysRequest,
  acceptChangeBundleRequest,
  denyRequest
};

