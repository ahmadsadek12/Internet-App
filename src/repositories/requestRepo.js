const pool = require('../config/sql');

/**
 * Request Repository - SQL queries for service_requests table
 */

/**
 * Create a new service request
 */
async function createRequest(data) {
  const {
    requestType,
    createdByUserId,
    targetUserId,
    ispId,
    bundleIdRequested = null,
    startDate = null,
    endDate = null,
    daysRequested = null,
    message = null,
    quoteMonths = 0,
    quoteExtraDays = 0,
    quoteAmount = 0
  } = data;

  const [result] = await pool.query(
    `INSERT INTO service_requests 
     (request_type, status, created_by_user_id, target_user_id, isp_id, 
      bundle_id_requested, start_date, end_date, days_requested, message,
      quote_months, quote_extra_days, quote_amount)
     VALUES (?, 'PENDING', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      requestType,
      createdByUserId,
      targetUserId,
      ispId,
      bundleIdRequested,
      startDate,
      endDate,
      daysRequested,
      message,
      quoteMonths,
      quoteExtraDays,
      quoteAmount
    ]
  );

  return result.insertId;
}

/**
 * Get request with row lock for update (used in transactions)
 * This is critical for preventing double-processing
 */
async function getRequestForUpdate(requestId, ispId, connection = null) {
  const conn = connection || pool;
  
  let query;
  let params;
  
  if (ispId === null) {
    // Get request without ISP check (to get ISP ID first)
    query = `SELECT * FROM service_requests 
             WHERE id = ? AND status = 'PENDING' 
             FOR UPDATE`;
    params = [requestId];
  } else {
    // Get request with ISP validation
    query = `SELECT * FROM service_requests 
             WHERE id = ? AND isp_id = ? AND status = 'PENDING' 
             FOR UPDATE`;
    params = [requestId, ispId];
  }
  
  const [rows] = await conn.query(query, params);

  return rows.length > 0 ? rows[0] : null;
}

/**
 * Update request status and processed fields
 */
async function updateRequestStatus(requestId, status, processedByUserId, connection = null) {
  const conn = connection || pool;
  
  const [result] = await conn.query(
    `UPDATE service_requests 
     SET status = ?, processed_by_user_id = ?, processed_at = NOW(), updated_at = NOW()
     WHERE id = ?`,
    [status, processedByUserId, requestId]
  );

  return result.affectedRows > 0;
}

/**
 * List requests by ISP with filters
 */
async function listRequestsByIsp(ispId, filters = {}) {
  let query = `
    SELECT sr.*,
           u1.first_name as created_by_first_name,
           u1.last_name as created_by_last_name,
           u2.first_name as target_first_name,
           u2.last_name as target_last_name,
           b.name as bundle_name
    FROM service_requests sr
    JOIN users u1 ON u1.id = sr.created_by_user_id
    JOIN users u2 ON u2.id = sr.target_user_id
    LEFT JOIN bundles b ON b.id = sr.bundle_id_requested
    WHERE sr.isp_id = ?
  `;
  
  const params = [ispId];

  if (filters.status) {
    query += ' AND sr.status = ?';
    params.push(filters.status);
  }

  if (filters.requestType) {
    query += ' AND sr.request_type = ?';
    params.push(filters.requestType);
  }

  query += ' ORDER BY sr.created_at DESC';

  if (filters.limit) {
    query += ' LIMIT ?';
    params.push(filters.limit);
  }

  const [rows] = await pool.query(query, params);
  return rows;
}

/**
 * Get request by ID
 */
async function getRequestById(requestId) {
  const [rows] = await pool.query(
    `SELECT sr.*,
            u1.first_name as created_by_first_name,
            u1.last_name as created_by_last_name,
            u2.first_name as target_first_name,
            u2.last_name as target_last_name,
            b.name as bundle_name
     FROM service_requests sr
     JOIN users u1 ON u1.id = sr.created_by_user_id
     JOIN users u2 ON u2.id = sr.target_user_id
     LEFT JOIN bundles b ON b.id = sr.bundle_id_requested
     WHERE sr.id = ?`,
    [requestId]
  );

  return rows.length > 0 ? rows[0] : null;
}

/**
 * Get requests by customer
 */
async function getRequestsByCustomer(customerId) {
  const [rows] = await pool.query(
    `SELECT sr.*, b.name as bundle_name
     FROM service_requests sr
     LEFT JOIN bundles b ON b.id = sr.bundle_id_requested
     WHERE sr.target_user_id = ?
     ORDER BY sr.created_at DESC`,
    [customerId]
  );

  return rows;
}

module.exports = {
  createRequest,
  getRequestForUpdate,
  updateRequestStatus,
  listRequestsByIsp,
  getRequestById,
  getRequestsByCustomer
};

