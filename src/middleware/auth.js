const jwt = require('jsonwebtoken');
const pool = require('../config/sql');

/**
 * Authentication middleware
 * Validates JWT token and attaches user info to req.user
 */
async function auth(req, res, next) {
  try {
    // JWT token authentication
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'No token provided' });
    }

    const token = authHeader.substring(7); // Remove 'Bearer ' prefix

    // Verify token
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'your-secret-key-change-in-production');

    // Get user from database to ensure they still exist and get latest role/ispId
    const [users] = await pool.query(
      `SELECT u.id, u.email, u.role, u.first_name, u.last_name, cp.isp_id
       FROM users u
       LEFT JOIN customer_profiles cp ON cp.user_id = u.id
       WHERE u.id = ?`,
      [decoded.userId]
    );

    if (users.length === 0) {
      return res.status(401).json({ error: 'User not found' });
    }

    const user = users[0];
    
    let ispId = user.isp_id;

    // If user is ISP_OWNER or ISP_STAFF and doesn't have isp_id from customer_profiles,
    // find ISP by matching email domain
    if ((user.role === 'ISP_OWNER' || user.role === 'ISP_STAFF') && !ispId) {
      const emailDomain = user.email.split('@')[1];
      const [isps] = await pool.query(
        `SELECT id FROM isps 
         WHERE contact_email LIKE ? OR contact_email LIKE ?
         LIMIT 1`,
        [`%@${emailDomain}`, `%${emailDomain}`]
      );
      
      if (isps.length > 0) {
        ispId = isps[0].id;
      } else {
        // Try matching by owner email pattern (owner@domain.com -> ISP with contact@domain.com)
        const [domainIsps] = await pool.query(
          `SELECT id FROM isps 
           WHERE contact_email LIKE ?
           LIMIT 1`,
          [`%@${emailDomain}`]
        );
        if (domainIsps.length > 0) {
          ispId = domainIsps[0].id;
        }
      }
    }

    // Attach user info to request
    // Normalize role to uppercase for consistency
    const normalizedRole = String(user.role || '').trim().toUpperCase();
    
    req.user = {
      userId: user.id,
      email: user.email,
      role: normalizedRole,
      firstName: user.first_name,
      lastName: user.last_name,
      ispId: ispId || null
    };

    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({ error: 'Invalid token' });
    }
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Token expired' });
    }
    console.error('Auth middleware error:', error);
    return res.status(500).json({ error: 'Authentication failed' });
  }
}

module.exports = auth;

