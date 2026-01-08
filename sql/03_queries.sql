-- Internet Service Provider Management System
-- SQL Queries Pack
-- Includes: CRUD operations, Business Logic, and Advanced Queries
-- Database: MySQL

USE `Internet App`;

-- ============================================================================
-- A) CRUD OPERATIONS
-- ============================================================================

-- A1) Create user (customer)
-- Insert a new customer user
INSERT INTO users (email, password_hash, role, first_name, last_name, phone)
VALUES ('newcustomer@email.com', '$2b$10$example_hash', 'CUSTOMER', 'New', 'Customer', '555-9999');
-- Get the inserted ID: SELECT LAST_INSERT_ID();

-- A2) Update user phone/email
-- Update customer contact information
UPDATE users
SET 
    phone = '555-8888',
    email = 'updated@email.com',
    updated_at = NOW()
WHERE id = 13;
-- Verify: SELECT id, email, phone, updated_at FROM users WHERE id = 13;

-- A3) Add address + set primary
-- Add a new address for a user and set it as primary
-- First, unset existing primary addresses
UPDATE addresses
SET is_primary = 0
WHERE user_id = 13 AND is_primary = 1;

-- Then insert new primary address
INSERT INTO addresses (user_id, street_address, city, state_province, postal_code, country, is_primary, address_type)
VALUES (13, '123 New Street', 'New City', 'CA', '12345', 'US', 1, 'SERVICE');
-- Verify: SELECT id, user_id, street_address, city, is_primary FROM addresses WHERE user_id = 13;

-- A4) Create bundle
-- ISP creates a new service bundle
INSERT INTO bundles (isp_id, name, description, download_speed_mbps, upload_speed_mbps, monthly_price, setup_fee, daily_addition_price, data_cap_gb, is_active)
VALUES (1, 'Super Plan', 'Ultra-fast internet for power users', 500, 50, 89.99, 49.99, 1.15, NULL, 1);
-- Verify: SELECT id, name, monthly_price, daily_addition_price, download_speed_mbps FROM bundles WHERE name = 'Super Plan';

-- A5) Update bundle (price/speed/active)
-- Update bundle pricing and status
UPDATE bundles
SET 
    monthly_price = 79.99,
    daily_addition_price = 1.00,
    download_speed_mbps = 400,
    upload_speed_mbps = 40,
    is_active = 1,
    updated_at = NOW()
WHERE id = 1;
-- Verify: SELECT id, name, monthly_price, daily_addition_price, download_speed_mbps, upload_speed_mbps, is_active FROM bundles WHERE id = 1;

-- A6) Create service request
-- Customer creates a service request (e.g., add days, change bundle)
INSERT INTO service_requests (
    request_type, status, created_by_user_id, target_user_id, isp_id, 
    bundle_id_requested, days_requested, message, quote_amount
)
VALUES (
    'ADD_DAYS', 'PENDING', 13, 13, 1, NULL, 7, 
    'I need 7 extra days of service', 5.25
);
-- Verify: SELECT * FROM service_requests WHERE created_by_user_id = 13 ORDER BY created_at DESC LIMIT 1;

-- A7) Update service request (accept/deny)
-- ISP staff processes a service request
UPDATE service_requests
SET 
    status = 'ACCEPTED',
    processed_by_user_id = 2,
    processed_at = NOW(),
    updated_at = NOW()
WHERE id = 1 AND status = 'PENDING';
-- Verify: SELECT id, status, processed_by_user_id, processed_at FROM service_requests WHERE id = 1;

-- A8) Cancel service request
-- User cancels their own pending request
UPDATE service_requests
SET 
    status = 'CANCELLED',
    updated_at = NOW()
WHERE id = 1 AND created_by_user_id = 13 AND status = 'PENDING';

-- A9) Cancel subscription (status change)
-- Cancel a customer subscription
UPDATE subscriptions
SET 
    status = 'CANCELLED',
    end_date = CURDATE(),
    cancellation_date = CURDATE(),
    cancellation_reason = 'Customer requested cancellation',
    updated_at = NOW()
WHERE id = 1 AND status = 'ACTIVE';
-- Verify: SELECT id, user_id, status, cancellation_date, cancellation_reason FROM subscriptions WHERE id = 1;

-- ============================================================================
-- B) BUSINESS LOGIC QUERIES
-- ============================================================================

-- B1) Create subscription for customer
-- Create a new subscription for a customer
INSERT INTO subscriptions (user_id, bundle_id, status, start_date)
SELECT 
    13,  -- customer user_id
    1,   -- bundle_id
    'ACTIVE',
    CURDATE();
-- Verify: SELECT id, user_id, bundle_id, status, start_date FROM subscriptions WHERE user_id = 13 ORDER BY id DESC LIMIT 1;

-- B2) List pending service requests for ISP
-- Get all pending service requests that need processing
SELECT 
    sr.id AS request_id,
    sr.request_type,
    sr.status,
    CONCAT(u1.first_name, ' ', u1.last_name) AS created_by,
    CONCAT(u2.first_name, ' ', u2.last_name) AS target_customer,
    i.name AS isp_name,
    b.name AS requested_bundle,
    sr.days_requested,
    sr.quote_amount,
    sr.message,
    sr.created_at
FROM service_requests sr
JOIN users u1 ON u1.id = sr.created_by_user_id
JOIN users u2 ON u2.id = sr.target_user_id
JOIN isps i ON i.id = sr.isp_id
LEFT JOIN bundles b ON b.id = sr.bundle_id_requested
WHERE sr.status = 'PENDING'
ORDER BY sr.created_at ASC;

-- B3) Process service request (with state transition check)
-- Accept a service request (prevents double-processing)
UPDATE service_requests
SET 
    status = 'ACCEPTED',
    processed_by_user_id = 2,
    processed_at = NOW(),
    updated_at = NOW()
WHERE id = 1 
    AND status = 'PENDING'  -- Only process if still pending
    AND processed_at IS NULL;  -- Prevent double-processing
-- Verify: SELECT id, status, processed_by_user_id, processed_at FROM service_requests WHERE id = 1;

-- B4) Generate invoice for a subscription period
-- Create an invoice for a subscription's billing period
INSERT INTO invoices (subscription_id, invoice_number, amount_due, status, issue_date, due_date)
SELECT 
    s.id,
    CONCAT('INV-', LPAD(s.id, 6, '0'), '-', DATE_FORMAT(CURDATE(), '%Y%m%d')),
    b.monthly_price,
    'DUE',
    CURDATE(),
    DATE_ADD(CURDATE(), INTERVAL 15 DAY)
FROM subscriptions s
JOIN bundles b ON s.bundle_id = b.id
WHERE s.id = 1 AND s.status = 'ACTIVE';
-- Verify: SELECT id, invoice_number, amount_due, status, due_date FROM invoices WHERE subscription_id = 1 ORDER BY id DESC LIMIT 1;

-- B3) Record payment against invoice
-- Record a payment for an invoice
INSERT INTO payments (invoice_id, amount, payment_method, payment_date, transaction_id, status, notes)
VALUES (1, 49.99, 'CREDIT_CARD', CURDATE(), CONCAT('TXN-', DATE_FORMAT(CURDATE(), '%Y%m%d'), '-', LPAD(FLOOR(RAND() * 10000), 6, '0')), 'COMPLETED', 'Monthly subscription payment');
-- Verify: SELECT id, invoice_id, amount, payment_date, status FROM payments WHERE invoice_id = 1 ORDER BY id DESC LIMIT 1;

-- B4) Update invoice status based on total paid vs amount_due
-- Manual query to update all invoice statuses (can be run periodically)
UPDATE invoices i
SET 
    status = CASE
        WHEN COALESCE((
            SELECT SUM(p.amount)
            FROM payments p
            WHERE p.invoice_id = i.id AND p.status = 'COMPLETED'
        ), 0) >= i.amount_due THEN 'PAID'
        WHEN COALESCE((
            SELECT SUM(p.amount)
            FROM payments p
            WHERE p.invoice_id = i.id AND p.status = 'COMPLETED'
        ), 0) > 0 THEN 
            CASE 
                WHEN CURDATE() > i.due_date THEN 'OVERDUE'
                ELSE 'PARTIALLY_PAID'
            END
        ELSE
            CASE 
                WHEN CURDATE() > i.due_date THEN 'OVERDUE'
                ELSE 'DUE'
            END
    END,
    paid_date = CASE
        WHEN COALESCE((
            SELECT SUM(p.amount)
            FROM payments p
            WHERE p.invoice_id = i.id AND p.status = 'COMPLETED'
        ), 0) >= i.amount_due AND i.paid_date IS NULL THEN CURDATE()
        ELSE i.paid_date
    END,
    updated_at = NOW()
WHERE i.status != 'CANCELLED';

-- ============================================================================
-- C) ADVANCED QUERIES (Marks)
-- ============================================================================

-- C1) Monthly revenue per ISP (JOIN + GROUP BY month)
-- Calculate total revenue per ISP per month
SELECT 
    i.id AS isp_id,
    i.name AS isp_name,
    DATE_FORMAT(p.payment_date, '%Y-%m') AS month,
    COUNT(DISTINCT inv.id) AS invoice_count,
    COUNT(p.id) AS payment_count,
    SUM(p.amount) AS total_revenue
FROM isps i
JOIN bundles b ON b.isp_id = i.id
JOIN subscriptions s ON s.bundle_id = b.id
JOIN invoices inv ON inv.subscription_id = s.id
JOIN payments p ON p.invoice_id = inv.id
WHERE p.status = 'COMPLETED'
    AND p.payment_date >= DATE_SUB(CURDATE(), INTERVAL 12 MONTH)
GROUP BY i.id, i.name, DATE_FORMAT(p.payment_date, '%Y-%m')
ORDER BY i.name, month DESC;

-- C2) Overdue invoices per ISP
-- List all overdue invoices grouped by ISP
SELECT 
    i.id AS isp_id,
    i.name AS isp_name,
    COUNT(DISTINCT inv.id) AS overdue_invoice_count,
    SUM(inv.amount_due - COALESCE(paid.total_paid, 0)) AS total_overdue_amount,
    AVG(DATEDIFF(CURDATE(), inv.due_date)) AS avg_days_overdue
FROM isps i
JOIN bundles b ON b.isp_id = i.id
JOIN subscriptions s ON s.bundle_id = b.id
JOIN invoices inv ON inv.subscription_id = s.id
LEFT JOIN (
    SELECT 
        invoice_id,
        SUM(amount) AS total_paid
    FROM payments
    WHERE status = 'COMPLETED'
    GROUP BY invoice_id
) paid ON paid.invoice_id = inv.id
WHERE inv.status IN ('DUE', 'OVERDUE', 'PARTIALLY_PAID')
    AND CURDATE() > inv.due_date
    AND COALESCE(paid.total_paid, 0) < inv.amount_due
GROUP BY i.id, i.name
ORDER BY total_overdue_amount DESC;

-- C3) Top bundles by active subscribers
-- Find the most popular bundles by number of active subscribers
SELECT 
    b.id AS bundle_id,
    b.name AS bundle_name,
    i.name AS isp_name,
    b.monthly_price,
    b.download_speed_mbps,
    COUNT(s.id) AS active_subscriber_count,
    SUM(b.monthly_price) AS potential_monthly_revenue
FROM bundles b
JOIN isps i ON i.id = b.isp_id
LEFT JOIN subscriptions s ON s.bundle_id = b.id AND s.status = 'ACTIVE'
WHERE b.is_active = 1
GROUP BY b.id, b.name, i.name, b.monthly_price, b.download_speed_mbps
ORDER BY active_subscriber_count DESC, potential_monthly_revenue DESC
LIMIT 10;

-- C4) Customer billing history (invoices + payments)
-- Get complete billing history for a specific customer
SELECT 
    u.id AS user_id,
    CONCAT(u.first_name, ' ', u.last_name) AS customer_name,
    u.email,
    inv.id AS invoice_id,
    inv.invoice_number,
    inv.issue_date,
    inv.due_date,
    inv.amount_due,
    inv.status AS invoice_status,
    COALESCE(paid.total_paid, 0) AS total_paid,
    (inv.amount_due - COALESCE(paid.total_paid, 0)) AS remaining_balance,
    p.id AS payment_id,
    p.amount AS payment_amount,
    p.payment_date,
    p.payment_method,
    p.status AS payment_status,
    b.name AS bundle_name,
    s.status AS subscription_status
FROM users u
JOIN subscriptions s ON s.user_id = u.id
JOIN bundles b ON b.id = s.bundle_id
JOIN invoices inv ON inv.subscription_id = s.id
LEFT JOIN (
    SELECT 
        invoice_id,
        SUM(amount) AS total_paid
    FROM payments
    WHERE status = 'COMPLETED'
    GROUP BY invoice_id
) paid ON paid.invoice_id = inv.id
LEFT JOIN payments p ON p.invoice_id = inv.id
WHERE u.id = 13  -- Replace with specific customer ID
ORDER BY inv.issue_date DESC, p.payment_date DESC;

-- ============================================================================
-- ADDITIONAL USEFUL QUERIES
-- ============================================================================

-- Get all active subscriptions with customer and bundle details
SELECT 
    s.id AS subscription_id,
    CONCAT(u.first_name, ' ', u.last_name) AS customer_name,
    u.email,
    i.name AS isp_name,
    b.name AS bundle_name,
    b.monthly_price,
    s.start_date,
    s.status
FROM subscriptions s
JOIN users u ON u.id = s.user_id
JOIN bundles b ON b.id = s.bundle_id
JOIN isps i ON i.id = b.isp_id
WHERE s.status = 'ACTIVE'
ORDER BY s.start_date DESC;

-- Find customers with overdue invoices
SELECT DISTINCT
    u.id AS user_id,
    CONCAT(u.first_name, ' ', u.last_name) AS customer_name,
    u.email,
    u.phone,
    COUNT(inv.id) AS overdue_count,
    SUM(inv.amount_due - COALESCE(paid.total_paid, 0)) AS total_overdue
FROM users u
JOIN subscriptions s ON s.user_id = u.id
JOIN invoices inv ON inv.subscription_id = s.id
LEFT JOIN (
    SELECT 
        invoice_id,
        SUM(amount) AS total_paid
    FROM payments
    WHERE status = 'COMPLETED'
    GROUP BY invoice_id
) paid ON paid.invoice_id = inv.id
WHERE inv.status IN ('DUE', 'OVERDUE', 'PARTIALLY_PAID')
    AND CURDATE() > inv.due_date
    AND COALESCE(paid.total_paid, 0) < inv.amount_due
GROUP BY u.id, u.first_name, u.last_name, u.email, u.phone
ORDER BY total_overdue DESC;

-- Revenue summary by ISP
SELECT 
    i.id AS isp_id,
    i.name AS isp_name,
    COUNT(DISTINCT s.id) AS total_subscriptions,
    COUNT(DISTINCT CASE WHEN s.status = 'ACTIVE' THEN s.id END) AS active_subscriptions,
    COUNT(DISTINCT inv.id) AS total_invoices,
    COUNT(DISTINCT CASE WHEN inv.status = 'PAID' THEN inv.id END) AS paid_invoices,
    SUM(CASE WHEN p.status = 'COMPLETED' THEN p.amount ELSE 0 END) AS total_revenue,
    AVG(CASE WHEN p.status = 'COMPLETED' THEN p.amount ELSE NULL END) AS avg_payment_amount
FROM isps i
LEFT JOIN bundles b ON b.isp_id = i.id
LEFT JOIN subscriptions s ON s.bundle_id = b.id
LEFT JOIN invoices inv ON inv.subscription_id = s.id
LEFT JOIN payments p ON p.invoice_id = inv.id
GROUP BY i.id, i.name
ORDER BY total_revenue DESC;

-- View monthly renewal fees per ISP
SELECT 
    i.id AS isp_id,
    i.name AS isp_name,
    i.monthly_renewal_fees,
    COUNT(s.id) AS current_month_renewals,
    i.monthly_renewal_fees / 1.50 AS expected_renewals
FROM isps i
LEFT JOIN bundles b ON b.isp_id = i.id
LEFT JOIN subscriptions s ON s.bundle_id = b.id 
    AND YEAR(s.start_date) = YEAR(CURDATE()) 
    AND MONTH(s.start_date) = MONTH(CURDATE())
GROUP BY i.id, i.name, i.monthly_renewal_fees
ORDER BY i.monthly_renewal_fees DESC;

-- Bundle pricing with daily addition price
SELECT 
    b.id AS bundle_id,
    b.name AS bundle_name,
    i.name AS isp_name,
    b.monthly_price,
    b.daily_addition_price,
    b.setup_fee,
    CONCAT('$', FORMAT(b.monthly_price / 30, 2), '/day') AS daily_equivalent,
    CONCAT('$', FORMAT(b.daily_addition_price, 2), '/day') AS daily_extension_cost,
    b.download_speed_mbps,
    b.upload_speed_mbps
FROM bundles b
JOIN isps i ON i.id = b.isp_id
WHERE b.is_active = 1
ORDER BY i.name, b.monthly_price;

-- Service requests statistics by type and status
SELECT 
    sr.request_type,
    sr.status,
    COUNT(*) AS request_count,
    AVG(DATEDIFF(COALESCE(sr.processed_at, NOW()), sr.created_at)) AS avg_processing_days,
    SUM(sr.quote_amount) AS total_quoted_amount,
    AVG(sr.quote_amount) AS avg_quote_amount
FROM service_requests sr
GROUP BY sr.request_type, sr.status
ORDER BY sr.request_type, sr.status;

-- Service requests audit trail (with user details)
SELECT 
    sr.id AS request_id,
    sr.request_type,
    sr.status,
    CONCAT(u1.first_name, ' ', u1.last_name) AS created_by,
    CONCAT(u2.first_name, ' ', u2.last_name) AS target_customer,
    CONCAT(u3.first_name, ' ', u3.last_name) AS processed_by,
    i.name AS isp_name,
    sr.quote_amount,
    sr.created_at,
    sr.processed_at,
    DATEDIFF(COALESCE(sr.processed_at, NOW()), sr.created_at) AS days_to_process
FROM service_requests sr
JOIN users u1 ON u1.id = sr.created_by_user_id
JOIN users u2 ON u2.id = sr.target_user_id
LEFT JOIN users u3 ON u3.id = sr.processed_by_user_id
JOIN isps i ON i.id = sr.isp_id
ORDER BY sr.created_at DESC
LIMIT 20;
