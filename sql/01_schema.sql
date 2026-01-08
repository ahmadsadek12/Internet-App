-- Internet Service Provider Management System
-- SQL Schema Definition
-- Database: MySQL
-- Database Name: `Internet App`

USE `Internet App`;

-- Drop existing tables if they exist (in reverse dependency order)
SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS payments;
DROP TABLE IF EXISTS invoices;
DROP TABLE IF EXISTS subscriptions;
DROP TABLE IF EXISTS addresses;
DROP TABLE IF EXISTS customer_profiles;
DROP TABLE IF EXISTS bundles;
DROP TABLE IF EXISTS isps;
DROP TABLE IF EXISTS users;
SET FOREIGN_KEY_CHECKS = 1;

-- ============================================================================
-- CORE TABLES
-- ============================================================================

-- Users table (all roles)
CREATE TABLE users (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    email VARCHAR(255) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role ENUM('ADMIN', 'ISP_OWNER', 'ISP_STAFF', 'CUSTOMER') NOT NULL,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    phone VARCHAR(20),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ISPs table
CREATE TABLE isps (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL UNIQUE,
    registration_number VARCHAR(100) UNIQUE,
    contact_email VARCHAR(255) NOT NULL,
    contact_phone VARCHAR(20),
    address TEXT,
    is_active TINYINT(1) DEFAULT 1,
    monthly_renewal_fees DECIMAL(10, 2) DEFAULT 0.00 COMMENT 'Accumulated renewal fees for current month ($1.50 per renewal)',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Customer profiles (extends users for customer-specific data)
CREATE TABLE customer_profiles (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT NOT NULL UNIQUE,
    date_of_birth DATE,
    preferred_language VARCHAR(10) DEFAULT 'en',
    marketing_consent TINYINT(1) DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_customer_user FOREIGN KEY (user_id) 
        REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Addresses table (multivalued addresses for users)
CREATE TABLE addresses (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    street_address VARCHAR(255) NOT NULL,
    city VARCHAR(100) NOT NULL,
    state_province VARCHAR(100),
    postal_code VARCHAR(20) NOT NULL,
    country VARCHAR(2) NOT NULL DEFAULT 'US',
    is_primary TINYINT(1) DEFAULT 0,
    address_type ENUM('BILLING', 'SERVICE', 'MAILING'),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_address_user FOREIGN KEY (user_id) 
        REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Bundles table (service packages)
CREATE TABLE bundles (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    isp_id BIGINT NOT NULL,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    download_speed_mbps INT NOT NULL CHECK (download_speed_mbps > 0),
    upload_speed_mbps INT NOT NULL CHECK (upload_speed_mbps > 0),
    monthly_price DECIMAL(10, 2) NOT NULL CHECK (monthly_price >= 0),
    daily_addition_price DECIMAL(10, 2) DEFAULT 0 CHECK (daily_addition_price >= 0),
    cost DECIMAL(10, 2) DEFAULT 0 CHECK (cost >= 0) COMMENT 'ISP cost for this bundle (ISP-only field)',
    daily_cost DECIMAL(10, 2) DEFAULT 0 CHECK (daily_cost >= 0) COMMENT 'ISP daily cost for daily additions (ISP-only field)',
    fup_refill_cost DECIMAL(10, 2) DEFAULT 0 CHECK (fup_refill_cost >= 0) COMMENT 'ISP cost for FUP refill (ISP-only field)',
    data_cap_gb INT CHECK (data_cap_gb IS NULL OR data_cap_gb > 0),
    is_active TINYINT(1) DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_bundle_isp FOREIGN KEY (isp_id) 
        REFERENCES isps(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Subscriptions table (1:M with users - subscription history)
CREATE TABLE subscriptions (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    bundle_id BIGINT NOT NULL,
    status ENUM('ACTIVE', 'CANCELLED', 'SUSPENDED', 'EXPIRED') NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE,
    cancellation_date DATE,
    cancellation_reason TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_subscription_user FOREIGN KEY (user_id) 
        REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_subscription_bundle FOREIGN KEY (bundle_id) 
        REFERENCES bundles(id) ON DELETE RESTRICT,
    CONSTRAINT chk_subscription_dates CHECK (
        end_date IS NULL OR end_date >= start_date
    )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Service requests table (request state management and audit trail)
CREATE TABLE service_requests (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    request_type VARCHAR(50) NOT NULL CHECK (request_type IN ('RENEWAL', 'ADD_DAYS', 'STOP_SUBSCRIPTION', 'CHANGE_BUNDLE', 'REPORT', 'CUSTOM_REQUEST')),
    status VARCHAR(50) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'ACCEPTED', 'DENIED', 'CANCELLED')),
    created_by_user_id BIGINT NOT NULL,
    target_user_id BIGINT NOT NULL,
    isp_id BIGINT NOT NULL,
    bundle_id_requested BIGINT,
    start_date DATE,
    end_date DATE,
    days_requested INT,
    message TEXT,
    quote_months INT DEFAULT 0 CHECK (quote_months >= 0),
    quote_extra_days INT DEFAULT 0 CHECK (quote_extra_days >= 0),
    quote_amount DECIMAL(10, 2) DEFAULT 0.00 CHECK (quote_amount >= 0),
    processed_by_user_id BIGINT,
    processed_at TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_request_created_by FOREIGN KEY (created_by_user_id) 
        REFERENCES users(id) ON DELETE RESTRICT,
    CONSTRAINT fk_request_target_user FOREIGN KEY (target_user_id) 
        REFERENCES users(id) ON DELETE RESTRICT,
    CONSTRAINT fk_request_isp FOREIGN KEY (isp_id) 
        REFERENCES isps(id) ON DELETE RESTRICT,
    CONSTRAINT fk_request_bundle FOREIGN KEY (bundle_id_requested) 
        REFERENCES bundles(id) ON DELETE RESTRICT,
    CONSTRAINT fk_request_processed_by FOREIGN KEY (processed_by_user_id) 
        REFERENCES users(id) ON DELETE RESTRICT,
    CONSTRAINT chk_request_dates CHECK (
        end_date IS NULL OR start_date IS NULL OR end_date >= start_date
    )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Indexes for service_requests
CREATE INDEX idx_service_request_status ON service_requests(status);
CREATE INDEX idx_service_request_target_user ON service_requests(target_user_id, status);
CREATE INDEX idx_service_request_isp ON service_requests(isp_id, status);
CREATE INDEX idx_service_request_created_by ON service_requests(created_by_user_id);
CREATE INDEX idx_service_request_type ON service_requests(request_type, status);

-- Invoices table
CREATE TABLE invoices (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    subscription_id BIGINT NOT NULL,
    invoice_number VARCHAR(50) NOT NULL UNIQUE,
    amount_due DECIMAL(10, 2) NOT NULL CHECK (amount_due >= 0),
    reason_for_invoice ENUM('renewal', 'daily_additions', 'FUP_refill') NOT NULL,
    status ENUM('paid', 'due') NOT NULL,
    issue_date DATE NOT NULL,
    due_date DATE NOT NULL,
    paid_date DATE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_invoice_subscription FOREIGN KEY (subscription_id) 
        REFERENCES subscriptions(id) ON DELETE RESTRICT,
    CONSTRAINT chk_invoice_dates CHECK (due_date >= issue_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- INDEXES
-- ============================================================================

-- Users indexes
-- Email index removed - email is not unique

-- Customer profiles indexes (isp_id removed - customers no longer directly linked to ISP)

-- Addresses indexes
CREATE INDEX idx_addresses_user_id ON addresses(user_id);

-- Bundles indexes
CREATE INDEX idx_bundles_isp_active ON bundles(isp_id, is_active);

-- Subscriptions indexes
CREATE INDEX idx_subscriptions_user_status ON subscriptions(user_id, status);

-- Invoices indexes
CREATE INDEX idx_invoices_status_due_date ON invoices(status, due_date);

-- ============================================================================
-- TRIGGERS FOR MONTHLY RENEWAL FEES
-- ============================================================================

-- Trigger to add $1.50 to ISP monthly_renewal_fees when subscription is created/renewed this month
DELIMITER $$

CREATE TRIGGER after_subscription_insert_renewal_fee
AFTER INSERT ON subscriptions
FOR EACH ROW
BEGIN
    -- Check if subscription start_date is in the current month
    IF YEAR(NEW.start_date) = YEAR(CURDATE()) AND MONTH(NEW.start_date) = MONTH(CURDATE()) THEN
        -- Get the ISP ID from the bundle
        UPDATE isps i
        INNER JOIN bundles b ON b.id = NEW.bundle_id
        SET i.monthly_renewal_fees = i.monthly_renewal_fees + 1.50
        WHERE i.id = b.isp_id;
    END IF;
END$$

-- Trigger to handle subscription updates (if start_date changes to current month)
CREATE TRIGGER after_subscription_update_renewal_fee
AFTER UPDATE ON subscriptions
FOR EACH ROW
BEGIN
    -- Only process if start_date changed and is now in current month
    IF NEW.start_date != OLD.start_date THEN
        -- Remove fee if old date was in current month
        IF YEAR(OLD.start_date) = YEAR(CURDATE()) AND MONTH(OLD.start_date) = MONTH(CURDATE()) THEN
            UPDATE isps i
            INNER JOIN bundles b ON b.id = OLD.bundle_id
            SET i.monthly_renewal_fees = GREATEST(0, i.monthly_renewal_fees - 1.50)
            WHERE i.id = b.isp_id;
        END IF;
        
        -- Add fee if new date is in current month
        IF YEAR(NEW.start_date) = YEAR(CURDATE()) AND MONTH(NEW.start_date) = MONTH(CURDATE()) THEN
            UPDATE isps i
            INNER JOIN bundles b ON b.id = NEW.bundle_id
            SET i.monthly_renewal_fees = i.monthly_renewal_fees + 1.50
            WHERE i.id = b.isp_id;
        END IF;
    END IF;
END$$

DELIMITER ;

-- ============================================================================
-- PROCEDURE TO RESET MONTHLY RENEWAL FEES
-- ============================================================================

-- Procedure to reset monthly_renewal_fees to 0 (should be run at beginning of each month)
DELIMITER $$

CREATE PROCEDURE reset_monthly_renewal_fees()
BEGIN
    UPDATE isps SET monthly_renewal_fees = 0.00;
    SELECT 'Monthly renewal fees reset to 0 for all ISPs' AS message;
END$$

DELIMITER ;

-- Note: To automate monthly reset, create an event:
-- CREATE EVENT IF NOT EXISTS reset_renewal_fees_monthly
-- ON SCHEDULE EVERY 1 MONTH
-- STARTS DATE_FORMAT(DATE_ADD(CURDATE(), INTERVAL 1 MONTH), '%Y-%m-01 00:00:00')
-- DO
--   CALL reset_monthly_renewal_fees();
