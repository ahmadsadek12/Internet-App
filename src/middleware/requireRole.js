/**
 * Role-based access control middleware factory
 * @param {string[]} allowedRoles - Array of allowed roles
 * @returns {Function} Express middleware function
 */
function requireRole(allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    // Normalize role comparison (case-insensitive, trim whitespace)
    const userRole = String(req.user.role || '').trim().toUpperCase();
    const normalizedAllowedRoles = allowedRoles.map(r => String(r).trim().toUpperCase());
    
    if (!normalizedAllowedRoles.includes(userRole)) {
      const errorMessage = `Insufficient permissions. Required role: ${allowedRoles.join(' or ')}, Current role: ${req.user.role}`;
      return res.status(403).json({ 
        error: errorMessage,
        required: allowedRoles,
        current: req.user.role
      });
    }

    next();
  };
}

module.exports = requireRole;

