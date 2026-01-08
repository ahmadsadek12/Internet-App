const pool = require('../config/sql');

/**
 * Invoice Repository - SQL queries for invoices
 */

/**
 * Create a new invoice
 */
async function createInvoice(subscriptionId, amountDue, dueDate, reasonForInvoice = 'renewal', connection = null) {
  const conn = connection || pool;
  
  // Generate unique invoice number
  const invoiceNumber = await generateInvoiceNumber(subscriptionId, conn);
  
  const [result] = await conn.query(
    `INSERT INTO invoices (subscription_id, invoice_number, amount_due, reason_for_invoice, status, issue_date, due_date)
     VALUES (?, ?, ?, ?, ?, CURDATE(), ?)`,
    [subscriptionId, invoiceNumber, amountDue, reasonForInvoice, 'due', dueDate]
  );

  return result.insertId;
}

/**
 * Generate unique invoice number
 */
async function generateInvoiceNumber(subscriptionId, connection = null) {
  const conn = connection || pool;
  const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  
  // Use milliseconds timestamp + random component for uniqueness
  // Format: INV-{subscriptionId}-{YYYYMMDD}-{timestamp}{random}
  const now = Date.now();
  const timestamp = now.toString().slice(-8); // Last 8 digits of timestamp
  const random = Math.floor(Math.random() * 1000).toString().padStart(3, '0'); // 3-digit random
  
  let invoiceNumber = `INV-${String(subscriptionId).padStart(6, '0')}-${dateStr}-${timestamp}${random}`;
  
  // Check if exists (extremely rare with timestamp+random), increment if needed
  let [existing] = await conn.query(
    'SELECT COUNT(*) as count FROM invoices WHERE invoice_number = ?',
    [invoiceNumber]
  );
  
  // If somehow still exists (virtually impossible), add sequence
  let sequence = 1;
  while (existing[0].count > 0) {
    const newRandom = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
    invoiceNumber = `INV-${String(subscriptionId).padStart(6, '0')}-${dateStr}-${timestamp}${newRandom}-${sequence}`;
    [existing] = await conn.query(
      'SELECT COUNT(*) as count FROM invoices WHERE invoice_number = ?',
      [invoiceNumber]
    );
    sequence++;
    
    // Safety limit to prevent infinite loop
    if (sequence > 100) {
      throw new Error('Unable to generate unique invoice number after 100 attempts');
    }
  }
  
  return invoiceNumber;
}

/**
 * List invoices by customer
 */
async function listInvoicesByCustomer(customerId) {
  const [rows] = await pool.query(
    `SELECT i.*, s.status as subscription_status, b.name as bundle_name,
            CASE WHEN i.status = 'paid' THEN i.amount_due ELSE 0 END as total_paid,
            CASE WHEN i.status = 'paid' THEN 0 ELSE i.amount_due END as remaining_balance
     FROM invoices i
     JOIN subscriptions s ON s.id = i.subscription_id
     JOIN bundles b ON b.id = s.bundle_id
     WHERE s.user_id = ?
     ORDER BY i.issue_date DESC`,
    [customerId]
  );

  return rows;
}

/**
 * List invoices by ISP
 */
async function listInvoicesByIsp(ispId) {
  const [rows] = await pool.query(
    `SELECT i.*, s.user_id, u.first_name, u.last_name, u.email, b.name as bundle_name,
            CASE WHEN i.status = 'paid' THEN i.amount_due ELSE 0 END as total_paid,
            CASE WHEN i.status = 'paid' THEN 0 ELSE i.amount_due END as remaining_balance
     FROM invoices i
     JOIN subscriptions s ON s.id = i.subscription_id
     JOIN users u ON u.id = s.user_id
     JOIN bundles b ON b.id = s.bundle_id
     JOIN isps i2 ON i2.id = b.isp_id
     WHERE i2.id = ?
     ORDER BY i.issue_date DESC`,
    [ispId]
  );

  return rows;
}

/**
 * Recompute invoice status based on paid_date
 */
async function recomputeInvoiceStatus(invoiceId, connection = null) {
  const conn = connection || pool;
  
  const [invoice] = await conn.query(
    'SELECT paid_date FROM invoices WHERE id = ?',
    [invoiceId]
  );

  if (invoice.length === 0) {
    return null;
  }

  const paidDate = invoice[0].paid_date;
  const status = paidDate !== null ? 'paid' : 'due';

  await conn.query(
    'UPDATE invoices SET status = ?, updated_at = NOW() WHERE id = ?',
    [status, invoiceId]
  );

  return status;
}

/**
 * Record a payment (updates invoice directly)
 */
async function recordPayment(invoiceId, amount, date, connection = null) {
  const conn = connection || pool;
  
  // Update invoice paid_date and status
  await conn.query(
    `UPDATE invoices
     SET paid_date = ?, status = ?, updated_at = NOW()
     WHERE id = ?`,
    [date, 'paid', invoiceId]
  );

  return invoiceId;
}

/**
 * Update invoice status (paid/due)
 */
async function updateInvoiceStatus(invoiceId, status, connection = null) {
  const conn = connection || pool;
  
  if (!['paid', 'due'].includes(status)) {
    throw new Error('Invalid invoice status. Must be "paid" or "due"');
  }
  
  const updateData = { status };
  
  // If marking as paid, set paid_date to today if not already set
  if (status === 'paid') {
    updateData.paid_date = new Date();
  } else {
    // If marking as due, clear paid_date
    updateData.paid_date = null;
  }
  
  await conn.query(
    `UPDATE invoices 
     SET status = ?, paid_date = ?, updated_at = NOW()
     WHERE id = ?`,
    [updateData.status, updateData.paid_date, invoiceId]
  );

  return invoiceId;
}

/**
 * Get invoice by ID
 */
async function getInvoiceById(invoiceId) {
  const [rows] = await pool.query(
    `SELECT i.*, s.user_id, s.status as subscription_status, b.name as bundle_name,
            CASE WHEN i.status = 'paid' THEN i.amount_due ELSE 0 END as total_paid,
            CASE WHEN i.status = 'paid' THEN 0 ELSE i.amount_due END as remaining_balance
     FROM invoices i
     JOIN subscriptions s ON s.id = i.subscription_id
     JOIN bundles b ON b.id = s.bundle_id
     WHERE i.id = ?`,
    [invoiceId]
  );

  return rows.length > 0 ? rows[0] : null;
}

module.exports = {
  createInvoice,
  generateInvoiceNumber,
  listInvoicesByCustomer,
  listInvoicesByIsp,
  recomputeInvoiceStatus,
  getInvoiceById,
  updateInvoiceStatus
};

