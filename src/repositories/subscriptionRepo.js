const pool = require('../config/sql');

/**
 * Subscription Repository - SQL queries for subscriptions table
 */

/**
 * Get active subscription for a customer
 */
async function getActiveSubscription(customerId) {
  const [rows] = await pool.query(
    `SELECT s.*, b.name as bundle_name, b.monthly_price, b.daily_addition_price, 
            b.download_speed_mbps, b.upload_speed_mbps, b.data_cap_gb, i.name as isp_name
     FROM subscriptions s
     JOIN bundles b ON b.id = s.bundle_id
     JOIN isps i ON i.id = b.isp_id
     WHERE s.user_id = ? 
       AND CURDATE() BETWEEN s.start_date AND s.end_date
     ORDER BY s.start_date DESC
     LIMIT 1`,
    [customerId]
  );

  return rows.length > 0 ? rows[0] : null;
}

/**
 * Create subscription from request
 */
async function createSubscriptionFromRequest(requestRow, connection = null) {
  const conn = connection || pool;

  const [result] = await conn.query(
    `INSERT INTO subscriptions (user_id, bundle_id, status, start_date, end_date)
     VALUES (?, ?, ?, ?, ?)`,
    [
      requestRow.target_user_id,
      requestRow.bundle_id_requested || (await getBundleFromRequest(requestRow, conn)),
      'ACTIVE',
      requestRow.start_date,
      requestRow.end_date
    ]
  );

  return result.insertId;
}

/**
 * Helper: Get bundle ID from request or active subscription
 */
async function getBundleFromRequest(requestRow, connection) {
  const conn = connection || pool;
  
  if (requestRow.bundle_id_requested) {
    return requestRow.bundle_id_requested;
  }

  // For renewal requests, get bundle from current active subscription
  const [rows] = await conn.query(
    `SELECT bundle_id FROM subscriptions 
     WHERE user_id = ? 
       AND CURDATE() BETWEEN start_date AND end_date 
     ORDER BY start_date DESC 
     LIMIT 1`,
    [requestRow.target_user_id]
  );

  return rows.length > 0 ? rows[0].bundle_id : null;
}

/**
 * Extend subscription end date by days
 */
async function extendSubscriptionEndDate(subscriptionId, days, connection = null) {
  const conn = connection || pool;
  
  const [result] = await conn.query(
    `UPDATE subscriptions 
     SET end_date = DATE_ADD(end_date, INTERVAL ? DAY), updated_at = NOW()
     WHERE id = ?`,
    [days, subscriptionId]
  );

  return result.affectedRows > 0;
}

/**
 * Update active subscription bundle
 */
async function updateActiveSubscriptionBundle(customerId, newBundleId, connection = null) {
  const conn = connection || pool;

  const [result] = await conn.query(
    `UPDATE subscriptions
     SET bundle_id = ?, updated_at = NOW()
     WHERE user_id = ? 
       AND CURDATE() BETWEEN start_date AND end_date`,
    [newBundleId, customerId]
  );

  return result.affectedRows > 0;
}

/**
 * Get subscription history for customer
 */
async function getSubscriptionHistory(customerId) {
  const [rows] = await pool.query(
    `SELECT s.*, b.name as bundle_name, b.monthly_price, i.name as isp_name
     FROM subscriptions s
     JOIN bundles b ON b.id = s.bundle_id
     JOIN isps i ON i.id = b.isp_id
     WHERE s.user_id = ?
     ORDER BY s.start_date DESC`,
    [customerId]
  );

  return rows;
}

/**
 * Get subscription by ID
 */
async function getSubscriptionById(subscriptionId) {
  const [rows] = await pool.query(
    `SELECT s.*, b.name as bundle_name, b.monthly_price, b.daily_addition_price
     FROM subscriptions s
     JOIN bundles b ON b.id = s.bundle_id
     WHERE s.id = ?`,
    [subscriptionId]
  );

  return rows.length > 0 ? rows[0] : null;
}

/**
 * Create a new subscription
 */
async function createSubscription(userId, bundleId, startDate, endDate, connection = null) {
  const conn = connection || pool;
  
  const [result] = await conn.query(
    `INSERT INTO subscriptions (user_id, bundle_id, status, start_date, end_date)
     VALUES (?, ?, 'ACTIVE', ?, ?)`,
    [userId, bundleId, startDate, endDate]
  );
  
  return result.insertId;
}

/**
 * End/stop a subscription by setting end_date
 * Ensures end_date >= start_date to satisfy check constraint
 * For future subscriptions, sets end_date = start_date
 */
async function endSubscription(subscriptionId, endDate, connection = null) {
  const conn = connection || pool;
  
  // Set end_date = start_date directly in SQL using DATE() to ensure proper date handling
  // This ensures end_date >= start_date (they will be equal)
  // The constraint is: end_date IS NULL OR end_date >= start_date
  const [result] = await conn.query(
    `UPDATE subscriptions 
     SET end_date = DATE(start_date), updated_at = NOW()
     WHERE id = ?
       AND DATE(start_date) > CURDATE()`,
    [subscriptionId]
  );
  
  return result.affectedRows > 0;
}

/**
 * Get all subscriptions for a customer
 */
async function getSubscriptionsByCustomer(customerId) {
  const [rows] = await pool.query(
    `SELECT s.*, b.name as bundle_name, b.monthly_price
     FROM subscriptions s
     JOIN bundles b ON b.id = s.bundle_id
     WHERE s.user_id = ?
     ORDER BY s.start_date DESC`,
    [customerId]
  );
  
  return rows;
}

module.exports = {
  getActiveSubscription,
  createSubscriptionFromRequest,
  extendSubscriptionEndDate,
  updateActiveSubscriptionBundle,
  getSubscriptionHistory,
  getSubscriptionById,
  createSubscription,
  endSubscription,
  getSubscriptionsByCustomer
};

