const pool = require('../config/sql');

/**
 * Bundle Repository - SQL queries for bundles table
 */

/**
 * Get bundle for ISP (with validation)
 */
async function getBundleForIsp(bundleId, ispId) {
  const [rows] = await pool.query(
    `SELECT id, isp_id, name, description, download_speed_mbps, upload_speed_mbps,
            monthly_price, daily_addition_price as daily_price, data_cap_gb, is_active
     FROM bundles
     WHERE id = ? AND isp_id = ? AND is_active = 1`,
    [bundleId, ispId]
  );

  return rows.length > 0 ? rows[0] : null;
}

/**
 * List bundles for ISP
 */
async function listBundlesForIsp(ispId, includeInactive = false) {
  let query = `
    SELECT id, isp_id, name, description, download_speed_mbps, upload_speed_mbps,
           monthly_price, daily_addition_price as daily_price, data_cap_gb, is_active
    FROM bundles
    WHERE isp_id = ?
  `;
  
  const params = [ispId];
  
  if (!includeInactive) {
    query += ' AND is_active = 1';
  }
  
  query += ' ORDER BY monthly_price ASC';

  const [rows] = await pool.query(query, params);
  return rows;
}

/**
 * Get bundle by ID (no ISP validation)
 */
async function getBundleById(bundleId) {
  const [rows] = await pool.query(
    `SELECT id, isp_id, name, description, download_speed_mbps, upload_speed_mbps,
            monthly_price, daily_addition_price as daily_price, data_cap_gb, is_active
     FROM bundles
     WHERE id = ?`,
    [bundleId]
  );

  return rows.length > 0 ? rows[0] : null;
}

module.exports = {
  getBundleForIsp,
  listBundlesForIsp,
  getBundleById
};

