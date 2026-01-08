const pool = require('../config/sql');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

/**
 * Login controller
 * Authenticates user and returns JWT token
 */
async function login(req, res) {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    // Find user by email
    const [users] = await pool.query(
      `SELECT u.id, u.email, u.password_hash, u.role, u.first_name, u.last_name
       FROM users u
       WHERE u.email = ?`,
      [email]
    );

    if (users.length === 0) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const user = users[0];

    // Verify password
    const isValidPassword = await bcrypt.compare(password, user.password_hash);

    if (!isValidPassword) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    // Determine ISP ID for ISP users (through email domain matching)
    let ispId = null;
    if (user.role === 'ISP_OWNER' || user.role === 'ISP_STAFF') {
      const emailParts = user.email.split('@');
      if (emailParts.length === 2) {
        const emailDomain = emailParts[1];
        const [isps] = await pool.query(
          `SELECT id FROM isps 
           WHERE contact_email LIKE ? OR contact_email LIKE ?
           LIMIT 1`,
          [`%@${emailDomain}`, `%${emailDomain}`]
        );
        
        if (isps.length > 0) {
          ispId = isps[0].id;
        } else {
          // Try matching by owner email pattern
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
    }

    // Store user in session
    req.session.user = {
      userId: user.id,
      email: user.email,
      role: user.role,
      firstName: user.first_name,
      lastName: user.last_name,
      ispId: ispId,
    };

    // Generate JWT token (for backward compatibility with frontend)
    const token = jwt.sign(
      {
        userId: user.id,
        email: user.email,
        role: user.role,
      },
      process.env.JWT_SECRET || 'your-secret-key-change-in-production',
      { expiresIn: '7d' }
    );

    // Save session before responding
    req.session.save((err) => {
      if (err) {
        console.error('Session save error:', err);
        return res.status(500).json({ error: 'Failed to create session' });
      }

      // Return token and user info (without password)
      res.json({
        token,
        user: {
          userId: user.id,
          email: user.email,
          role: user.role,
          firstName: user.first_name,
          lastName: user.last_name,
          ispId: ispId,
        },
      });
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Logout controller
 * Destroys the user session
 */
async function logout(req, res) {
  try {
    req.session.destroy((err) => {
      if (err) {
        console.error('Session destroy error:', err);
        return res.status(500).json({ error: 'Failed to logout' });
      }
      res.clearCookie('connect.sid'); // Clear the session cookie
      res.json({ message: 'Logged out successfully' });
    });
  } catch (error) {
    console.error('Logout error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Get current session/user
 * Returns the current logged-in user from session
 */
async function getSession(req, res) {
  try {
    if (!req.session.user) {
      return res.status(401).json({ error: 'Not authenticated' });
    }

    res.json({
      user: req.session.user,
      authenticated: true
    });
  } catch (error) {
    console.error('Get session error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = {
  login,
  logout,
  getSession,
};

