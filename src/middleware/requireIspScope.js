const pool = require('../config/sql');

/**
 * ISP scope validation middleware
 * Ensures ISP users can only access their own ISP's data
 */
async function requireIspScope(req, res, next) {
  try {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    // Admin can access all ISPs
    if (req.user.role === 'ADMIN') {
      return next();
    }

    // ISP users must have ispId
    if (!req.user.ispId) {
      return res.status(403).json({ error: 'ISP scope not available for this user' });
    }

    // Extract ISP ID from request (params, body, or query)
    const requestedIspId = req.params.ispId || 
                           req.body.ispId || 
                           req.query.ispId ||
                           req.params.customerId ? await getCustomerIspId(req.params.customerId) : null;

    if (!requestedIspId) {
      // If no ISP ID in request, allow (will be validated in controller)
      return next();
    }

    // Validate ISP ownership
    if (parseInt(requestedIspId) !== parseInt(req.user.ispId)) {
      return res.status(403).json({ 
        error: 'Access denied: ISP scope violation',
        userIspId: req.user.ispId,
        requestedIspId: requestedIspId
      });
    }

    next();
  } catch (error) {
    console.error('ISP scope middleware error:', error);
    return res.status(500).json({ error: 'ISP scope validation failed' });
  }
}

/**
 * Helper function to get customer's ISP ID
 * Customers are linked to ISPs through subscriptions -> bundles -> isps
 */
async function getCustomerIspId(customerId) {
  try {
    const [rows] = await pool.query(
      `SELECT DISTINCT b.isp_id
       FROM subscriptions s
       JOIN bundles b ON b.id = s.bundle_id
       WHERE s.user_id = ?
       LIMIT 1`,
      [customerId]
    );
    return rows.length > 0 ? rows[0].isp_id : null;
  } catch (error) {
    return null;
  }
}

module.exports = requireIspScope;

