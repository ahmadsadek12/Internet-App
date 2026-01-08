const pool = require('../config/sql');
const bcrypt = require('bcrypt');

/**
 * User Repository - SQL queries for users, customer_profiles, addresses
 */

/**
 * Create customer (users + customer_profiles + addresses + subscription in transaction)
 */
async function createCustomer(userData, ispId, addressData = null, subscriptionData = null) {
  const connection = await pool.getConnection();
  
  try {
    await connection.beginTransaction();

    // Check if email already exists
    const [existingUser] = await connection.query(
      'SELECT id FROM users WHERE email = ?',
      [userData.email]
    );
    
    if (existingUser.length > 0) {
      await connection.rollback();
      throw new Error('User with this email already exists');
    }

    // Hash password
    const passwordHash = await bcrypt.hash(userData.password, 10);

    // Insert user
    const [userResult] = await connection.query(
      `INSERT INTO users (email, password_hash, role, first_name, last_name, phone)
       VALUES (?, ?, 'CUSTOMER', ?, ?, ?)`,
      [userData.email, passwordHash, userData.firstName, userData.lastName, userData.phone]
    );

    const userId = userResult.insertId;

    // Insert customer profile (isp_id removed from schema)
    await connection.query(
      `INSERT INTO customer_profiles (user_id, date_of_birth, preferred_language, marketing_consent)
       VALUES (?, ?, ?, ?)`,
      [
        userId,
        userData.dateOfBirth || null,
        userData.preferredLanguage || 'en',
        userData.marketingConsent || 0
      ]
    );

    // Insert address if provided
    if (addressData) {
      await connection.query(
        `INSERT INTO addresses (user_id, street_address, city, state_province, postal_code, country, is_primary, address_type)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          userId,
          addressData.street || addressData.streetAddress,
          addressData.city,
          addressData.state || addressData.stateProvince,
          addressData.postalCode,
          addressData.country || 'US',
          addressData.isPrimary || 1,
          addressData.addressType || 'BILLING'
        ]
      );
    }

    // Create subscription if provided
    let subscriptionId = null;
    if (subscriptionData && subscriptionData.bundleId && subscriptionData.startDate && subscriptionData.endDate) {
      // Verify bundle belongs to ISP
      const [bundleRows] = await connection.query(
        'SELECT id FROM bundles WHERE id = ? AND isp_id = ?',
        [subscriptionData.bundleId, ispId]
      );
      
      if (bundleRows.length === 0) {
        throw new Error('Bundle not found or does not belong to ISP');
      }

      // Get bundle monthly price for invoice
      const [bundleInfo] = await connection.query(
        'SELECT monthly_price FROM bundles WHERE id = ?',
        [subscriptionData.bundleId]
      );
      
      const monthlyPrice = parseFloat(bundleInfo[0].monthly_price || 0);

      // Insert subscription
      const [subResult] = await connection.query(
        `INSERT INTO subscriptions (user_id, bundle_id, status, start_date, end_date)
         VALUES (?, ?, 'ACTIVE', ?, ?)`,
        [
          userId,
          subscriptionData.bundleId,
          subscriptionData.startDate,
          subscriptionData.endDate
        ]
      );

      subscriptionId = subResult.insertId;

      // Create renewal invoice if subscription data provided
      if (subscriptionData.createInvoice !== false) {
        const invoiceRepo = require('./invoiceRepo');
        const dueDate = new Date(subscriptionData.startDate);
        dueDate.setDate(dueDate.getDate() + 7); // Due 7 days after start
        
        await invoiceRepo.createInvoice(
          subscriptionId,
          monthlyPrice,
          dueDate.toISOString().split('T')[0],
          'renewal',
          connection
        );
      }
    }

    await connection.commit();
    return { userId, subscriptionId };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

/**
 * Update customer
 */
async function updateCustomer(userId, updates) {
  const connection = await pool.getConnection();
  
  try {
    await connection.beginTransaction();

    // Update users table
    if (updates.email || updates.firstName || updates.lastName || updates.phone) {
      const updateFields = [];
      const updateValues = [];

      if (updates.email) {
        updateFields.push('email = ?');
        updateValues.push(updates.email);
      }
      if (updates.firstName) {
        updateFields.push('first_name = ?');
        updateValues.push(updates.firstName);
      }
      if (updates.lastName) {
        updateFields.push('last_name = ?');
        updateValues.push(updates.lastName);
      }
      if (updates.phone) {
        updateFields.push('phone = ?');
        updateValues.push(updates.phone);
      }

      updateValues.push(userId);
      await connection.query(
        `UPDATE users SET ${updateFields.join(', ')}, updated_at = NOW() WHERE id = ?`,
        updateValues
      );
    }

    // Update customer_profiles if needed
    if (updates.dateOfBirth || updates.preferredLanguage || updates.marketingConsent !== undefined) {
      const updateFields = [];
      const updateValues = [];

      if (updates.dateOfBirth !== undefined) {
        updateFields.push('date_of_birth = ?');
        updateValues.push(updates.dateOfBirth);
      }
      if (updates.preferredLanguage) {
        updateFields.push('preferred_language = ?');
        updateValues.push(updates.preferredLanguage);
      }
      if (updates.marketingConsent !== undefined) {
        updateFields.push('marketing_consent = ?');
        updateValues.push(updates.marketingConsent);
      }

      updateValues.push(userId);
      await connection.query(
        `UPDATE customer_profiles SET ${updateFields.join(', ')} WHERE user_id = ?`,
        updateValues
      );
    }

    await connection.commit();
    return true;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

/**
 * Get full customer details (with all related data)
 */
async function getCustomerFull(customerId, ispId) {
  // Get user and profile
  // Verify customer belongs to ISP through subscriptions -> bundles -> isps
  const [users] = await pool.query(
    `SELECT DISTINCT u.*, cp.date_of_birth, cp.preferred_language, cp.marketing_consent
     FROM users u
     JOIN customer_profiles cp ON cp.user_id = u.id
     JOIN subscriptions s ON s.user_id = u.id
     JOIN bundles b ON b.id = s.bundle_id
     WHERE u.id = ? AND b.isp_id = ?
     LIMIT 1`,
    [customerId, ispId]
  );

  if (users.length === 0) {
    return null;
  }

  const customer = users[0];

  // Get addresses
  const [addresses] = await pool.query(
    'SELECT * FROM addresses WHERE user_id = ? ORDER BY is_primary DESC',
    [customerId]
  );
  customer.addresses = addresses;

  // Get current subscription (based on current date being between start and end)
  const [subscriptions] = await pool.query(
    `SELECT s.*, b.name as bundle_name, b.monthly_price, i.name as isp_name
     FROM subscriptions s
     JOIN bundles b ON b.id = s.bundle_id
     JOIN isps i ON i.id = b.isp_id
     WHERE s.user_id = ?
       AND CURDATE() BETWEEN s.start_date AND s.end_date
     ORDER BY s.start_date DESC
     LIMIT 1`,
    [customerId]
  );
  customer.currentSubscription = subscriptions.length > 0 ? subscriptions[0] : null;

  // Get subscription history (ALL subscriptions: past, current, and future)
  const [history] = await pool.query(
    `SELECT s.*, b.name as bundle_name, b.monthly_price
     FROM subscriptions s
     JOIN bundles b ON b.id = s.bundle_id
     WHERE s.user_id = ?
     ORDER BY s.start_date DESC`,
    [customerId]
  );
  customer.subscriptionHistory = history;

  // Get invoices
  const [invoices] = await pool.query(
    `SELECT i.*, b.name as bundle_name
     FROM invoices i
     JOIN subscriptions s ON s.id = i.subscription_id
     JOIN bundles b ON b.id = s.bundle_id
     WHERE s.user_id = ?
     ORDER BY i.issue_date DESC`,
    [customerId]
  );
  customer.invoices = invoices;

  // Get service requests
  const [requests] = await pool.query(
    `SELECT sr.*, b.name as bundle_name
     FROM service_requests sr
     LEFT JOIN bundles b ON b.id = sr.bundle_id_requested
     WHERE sr.target_user_id = ?
     ORDER BY sr.created_at DESC`,
    [customerId]
  );
  customer.serviceRequests = requests;

  return customer;
}

/**
 * Get customer by ISP (validate ownership)
 */
async function getCustomerByIsp(customerId, ispId) {
  // Verify customer belongs to ISP through subscriptions -> bundles -> isps
  const [rows] = await pool.query(
    `SELECT DISTINCT u.*
     FROM users u
     JOIN subscriptions s ON s.user_id = u.id
     JOIN bundles b ON b.id = s.bundle_id
     WHERE u.id = ? AND b.isp_id = ?
     LIMIT 1`,
    [customerId, ispId]
  );

  return rows.length > 0 ? rows[0] : null;
}

/**
 * List customers for ISP with subscription and billing info
 */
async function listCustomersForIsp(ispId, filters = {}) {
  let query = `
    SELECT 
      u.id, 
      u.email, 
      u.first_name, 
      u.last_name, 
      u.phone,
      COALESCE(addr.location, 'N/A') as location,
      CASE 
        WHEN unpaid_invoices.has_unpaid = 1 THEN 'UNPAID'
        ELSE 'PAID'
      END as payment_status
    FROM users u
    JOIN customer_profiles cp ON cp.user_id = u.id
    LEFT JOIN (
      SELECT 
        a.user_id,
        CONCAT(
          COALESCE(MAX(a.street_address), ''), 
          CASE WHEN MAX(a.street_address) IS NOT NULL AND MAX(a.city) IS NOT NULL THEN ', ' ELSE '' END,
          COALESCE(MAX(a.city), ''),
          CASE WHEN MAX(a.city) IS NOT NULL AND MAX(a.state_province) IS NOT NULL THEN ', ' ELSE '' END,
          COALESCE(MAX(a.state_province), ''),
          CASE WHEN (MAX(a.city) IS NOT NULL OR MAX(a.state_province) IS NOT NULL) AND MAX(a.postal_code) IS NOT NULL THEN ' ' ELSE '' END,
          COALESCE(MAX(a.postal_code), '')
        ) as location
      FROM addresses a
      WHERE a.is_primary = 1
      AND a.user_id IN (
        SELECT DISTINCT s_check.user_id
        FROM subscriptions s_check
        JOIN bundles b_check ON b_check.id = s_check.bundle_id
        WHERE b_check.isp_id = ?
      )
      GROUP BY a.user_id
    ) addr ON addr.user_id = u.id
    LEFT JOIN (
      SELECT
        s_all.user_id,
        CASE WHEN COUNT(CASE WHEN i.status = 'due' THEN 1 END) > 0 THEN 1 ELSE 0 END as has_unpaid
      FROM subscriptions s_all
      JOIN bundles b_all ON b_all.id = s_all.bundle_id AND b_all.isp_id = ?
      JOIN invoices i ON i.subscription_id = s_all.id
      WHERE i.status = 'due'
      GROUP BY s_all.user_id
    ) unpaid_invoices ON unpaid_invoices.user_id = u.id
    WHERE EXISTS (
      SELECT 1 
      FROM subscriptions s_check
      JOIN bundles b_check ON b_check.id = s_check.bundle_id
      WHERE s_check.user_id = u.id AND b_check.isp_id = ?
    )
    GROUP BY u.id
  `;
  
  const params = [ispId, ispId, ispId];  // First for address subquery, second for unpaid_invoices, third for WHERE EXISTS

  if (filters.search) {
    query += ' AND (u.email LIKE ? OR u.first_name LIKE ? OR u.last_name LIKE ? OR u.phone LIKE ?)';
    const searchTerm = `%${filters.search}%`;
    params.push(searchTerm, searchTerm, searchTerm, searchTerm);
  }

  query += ' ORDER BY u.id DESC';

  if (filters.limit) {
    query += ' LIMIT ?';
    params.push(filters.limit);
  }

  const [rows] = await pool.query(query, params);
  return rows;
}

/**
 * Delete customer (preserves invoices)
 * Note: Subscriptions with invoices are kept by updating their user_id to break the foreign key
 */
async function deleteCustomer(customerId, ispId) {
  const connection = await pool.getConnection();
  
  try {
    await connection.beginTransaction();

    // Verify ownership
    const customer = await getCustomerByIsp(customerId, ispId);
    if (!customer) {
      throw new Error('Customer not found or not owned by ISP');
    }

    // Get subscriptions for this user
    const [subscriptions] = await connection.query(
      'SELECT id FROM subscriptions WHERE user_id = ?',
      [customerId]
    );

    // Separate subscriptions with and without invoices
    const subsWithInvoices = [];
    const subsWithoutInvoices = [];
    
    for (const sub of subscriptions) {
      const [invoices] = await connection.query(
        'SELECT COUNT(*) as count FROM invoices WHERE subscription_id = ?',
        [sub.id]
      );
      
      if (invoices[0].count > 0) {
        subsWithInvoices.push(sub.id);
      } else {
        subsWithoutInvoices.push(sub.id);
      }
    }

    // Temporarily disable foreign key checks to handle CASCADE constraint
    await connection.query('SET FOREIGN_KEY_CHECKS = 0');

    // Delete subscriptions without invoices (safe to delete)
    if (subsWithoutInvoices.length > 0) {
      await connection.query(
        `DELETE FROM subscriptions WHERE id IN (${subsWithoutInvoices.join(',')})`
      );
    }

    // For subscriptions with invoices, we need to break the foreign key relationship
    // Since user_id is NOT NULL and has a foreign key, we'll update them to point to a system user
    // First, check if a system/deleted user exists (ID 1 is usually admin, so we'll use a high ID like 999999)
    // Or we can create one, but for now we'll try to update to a non-existent user and handle the error
    // Actually, better: Update to point to the first admin user (ID 1) as a system user
    // But that might cause issues. Let's use a workaround: set user_id to the customer's ID temporarily,
    // then delete the user, then update subscriptions back (but user is deleted, so that won't work)
    
    // Best approach: Update subscriptions with invoices to point to admin user (ID 1) as system user
    // This preserves the subscription and invoices while breaking the link to the deleted customer
    if (subsWithInvoices.length > 0) {
      // Check if admin user (ID 1) exists
      const [adminCheck] = await connection.query('SELECT id FROM users WHERE id = 1');
      if (adminCheck.length > 0) {
        // Update subscriptions to point to admin user (system user)
        await connection.query(
          `UPDATE subscriptions SET user_id = 1, status = 'EXPIRED' WHERE id IN (${subsWithInvoices.join(',')})`
        );
      } else {
        // No admin user - create a system user or use a different approach
        // For now, we'll just keep the subscriptions linked to the customer
        // and the delete will fail, which we'll handle
        throw new Error('Cannot delete customer: subscriptions with invoices exist and no system user available.');
      }
    }

    // Delete addresses
    await connection.query('DELETE FROM addresses WHERE user_id = ?', [customerId]);

    // Delete customer profile
    await connection.query('DELETE FROM customer_profiles WHERE user_id = ?', [customerId]);

    // Delete user (subscriptions with invoices now point to system user, so CASCADE won't affect them)
    await connection.query('DELETE FROM users WHERE id = ?', [customerId]);
    
    // Re-enable foreign key checks
    await connection.query('SET FOREIGN_KEY_CHECKS = 1');

    await connection.commit();
    return true;
  } catch (error) {
    await connection.rollback();
    // Re-enable foreign key checks in case of error
    try {
      await connection.query('SET FOREIGN_KEY_CHECKS = 1');
    } catch (e) {
      // Ignore
    }
    throw error;
  } finally {
    connection.release();
  }
}

module.exports = {
  createCustomer,
  updateCustomer,
  getCustomerFull,
  getCustomerByIsp,
  listCustomersForIsp,
  deleteCustomer
};

