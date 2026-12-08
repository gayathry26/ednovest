-- ============================================================================
-- EDVONEST FINANCE & FEES MODULE + MD AUDIT LOG MONITORING UPGRADE (schoolerp)
-- Pure XAMPP MySQL | InnoDB | ID-based FKs | Zero duplicate student tables
-- ============================================================================

USE `schoolerp`;

-- 1. Enhance fee_structures with section override, due date, installments, concession flag
ALTER TABLE `fee_structures`
  ADD COLUMN IF NOT EXISTS `section_id` INT UNSIGNED NULL AFTER `class_id`,
  ADD COLUMN IF NOT EXISTS `due_date` DATE NULL AFTER `due_day`,
  ADD COLUMN IF NOT EXISTS `installment_count` INT UNSIGNED NOT NULL DEFAULT 1 AFTER `due_date`,
  ADD COLUMN IF NOT EXISTS `allow_concession` TINYINT(1) NOT NULL DEFAULT 1 AFTER `installment_count`,
  ADD COLUMN IF NOT EXISTS `description` VARCHAR(255) NULL AFTER `allow_concession`;

-- Add FK on fee_structures.section_id if not present
SET @fk_exists := (
  SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
  WHERE TABLE_SCHEMA = 'schoolerp' AND TABLE_NAME = 'fee_structures' AND CONSTRAINT_NAME = 'fk_fs_section'
);
SET @sql_fk := IF(@fk_exists = 0,
  'ALTER TABLE `fee_structures` ADD CONSTRAINT `fk_fs_section` FOREIGN KEY (`section_id`) REFERENCES `sections` (`section_id`) ON DELETE SET NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql_fk;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 2. Automatic Class-wise Student Fee Assignments (preserves historical invoices)
CREATE TABLE IF NOT EXISTS `student_fee_assignments` (
  `assignment_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `school_id` INT UNSIGNED NOT NULL,
  `student_id` INT UNSIGNED NOT NULL,
  `academic_year_id` INT UNSIGNED NOT NULL,
  `class_id` INT UNSIGNED NOT NULL,
  `section_id` INT UNSIGNED NOT NULL,
  `fee_structure_id` INT UNSIGNED NOT NULL,
  `fee_category_id` INT UNSIGNED NOT NULL,
  `assigned_amount` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `concession_amount` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `net_amount` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `due_date` DATE NULL,
  `status` VARCHAR(24) NOT NULL DEFAULT 'ASSIGNED',
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `assigned_by_user_id` INT UNSIGNED NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`assignment_id`),
  UNIQUE KEY `uq_sfa_student_structure` (`student_id`, `fee_structure_id`),
  KEY `idx_sfa_school_class` (`school_id`, `class_id`, `section_id`),
  KEY `idx_sfa_student` (`student_id`),
  KEY `idx_sfa_structure` (`fee_structure_id`),
  CONSTRAINT `fk_sfa_school` FOREIGN KEY (`school_id`) REFERENCES `schools` (`school_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_sfa_student` FOREIGN KEY (`student_id`) REFERENCES `students` (`student_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_sfa_year` FOREIGN KEY (`academic_year_id`) REFERENCES `academic_years` (`academic_year_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_sfa_class` FOREIGN KEY (`class_id`) REFERENCES `classes` (`class_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_sfa_section` FOREIGN KEY (`section_id`) REFERENCES `sections` (`section_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_sfa_structure` FOREIGN KEY (`fee_structure_id`) REFERENCES `fee_structures` (`fee_structure_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_sfa_category` FOREIGN KEY (`fee_category_id`) REFERENCES `fee_categories` (`fee_category_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_sfa_assigned_by` FOREIGN KEY (`assigned_by_user_id`) REFERENCES `users` (`user_id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Invoice Line Items (maps student_fees invoices to exact fee categories & assignments)
CREATE TABLE IF NOT EXISTS `invoice_items` (
  `invoice_item_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `school_id` INT UNSIGNED NOT NULL,
  `fee_id` INT UNSIGNED NOT NULL,
  `assignment_id` INT UNSIGNED NULL,
  `fee_category_id` INT UNSIGNED NULL,
  `description` VARCHAR(200) NOT NULL,
  `amount` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`invoice_item_id`),
  KEY `idx_ii_fee` (`fee_id`),
  KEY `idx_ii_school` (`school_id`),
  CONSTRAINT `fk_ii_school` FOREIGN KEY (`school_id`) REFERENCES `schools` (`school_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_ii_fee` FOREIGN KEY (`fee_id`) REFERENCES `student_fees` (`fee_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_ii_assignment` FOREIGN KEY (`assignment_id`) REFERENCES `student_fee_assignments` (`assignment_id`) ON DELETE SET NULL,
  CONSTRAINT `fk_ii_category` FOREIGN KEY (`fee_category_id`) REFERENCES `fee_categories` (`fee_category_id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Immutable Finance Audit Logs (for MD & Super Admin read-only monitoring)
CREATE TABLE IF NOT EXISTS `finance_audit_logs` (
  `audit_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `school_id` INT UNSIGNED NOT NULL,
  `user_id` INT UNSIGNED NULL,
  `user_name` VARCHAR(160) NOT NULL,
  `user_role` VARCHAR(50) NOT NULL,
  `action_type` VARCHAR(80) NOT NULL,
  `module_name` VARCHAR(80) NOT NULL DEFAULT 'Finance & Fees',
  `affected_class_id` INT UNSIGNED NULL,
  `affected_student_id` INT UNSIGNED NULL,
  `record_id` VARCHAR(80) NULL,
  `previous_value` TEXT NULL,
  `new_value` TEXT NULL,
  `reason` VARCHAR(255) NULL,
  `ip_address` VARCHAR(64) NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`audit_id`),
  KEY `idx_fal_school_created` (`school_id`, `created_at`),
  KEY `idx_fal_action` (`school_id`, `action_type`),
  KEY `idx_fal_user` (`school_id`, `user_id`),
  KEY `idx_fal_class` (`school_id`, `affected_class_id`),
  CONSTRAINT `fk_fal_school` FOREIGN KEY (`school_id`) REFERENCES `schools` (`school_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_fal_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`) ON DELETE SET NULL,
  CONSTRAINT `fk_fal_class` FOREIGN KEY (`affected_class_id`) REFERENCES `classes` (`class_id`) ON DELETE SET NULL,
  CONSTRAINT `fk_fal_student` FOREIGN KEY (`affected_student_id`) REFERENCES `students` (`student_id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Granular Finance Permissions + MD Role
INSERT IGNORE INTO `permissions` (`permission_key`, `module`, `action`, `description`) VALUES
  ('fees:admin', 'fees', 'admin', 'Create and modify fixed class-wise fee structures, categories, and concessions'),
  ('finance_audit:read', 'finance_audit', 'read', 'View immutable finance audit logs for MD oversight');

-- Add MD role to every existing school
INSERT IGNORE INTO `roles` (`school_id`, `role_code`, `role_name`, `description`, `is_system_role`, `status`)
SELECT `school_id`, 'MD', 'Managing Director', 'Executive read-only oversight of finance reports, fee structures, and immutable Admin/Accountant audit logs', 1, 'ACTIVE'
FROM `schools`;

-- Grant fees:admin and finance_audit:read to SUPER_ADMIN & SCHOOL_ADMIN
INSERT IGNORE INTO `role_permissions` (`role_id`, `permission_id`)
SELECT r.role_id, p.permission_id
FROM `roles` r
JOIN `permissions` p ON p.permission_key IN ('fees:admin', 'finance_audit:read')
WHERE r.role_code IN ('SUPER_ADMIN', 'SCHOOL_ADMIN');

-- Grant read-only Finance + Dashboard + Audit permissions to MD
INSERT IGNORE INTO `role_permissions` (`role_id`, `permission_id`)
SELECT r.role_id, p.permission_id
FROM `roles` r
JOIN `permissions` p ON p.permission_key IN ('dashboard:read', 'fees:read', 'student_accounts:read', 'finance_audit:read', 'academics:read', 'communication:read')
WHERE r.role_code = 'MD';

-- Seed standard fee categories for school 1 if missing
INSERT IGNORE INTO `fee_categories` (`school_id`, `name`, `code`, `description`, `is_active`) VALUES
  (1, 'Admission Fees', 'ADMISSION', 'One-time admission and enrollment fee', 1),
  (1, 'Term Fees', 'TERM', 'Academic term infrastructure and activity fee', 1),
  (1, 'Examination Fees', 'EXAM', 'Term and annual examination fee', 1),
  (1, 'Other Fees', 'OTHER', 'Miscellaneous academic and campus fees', 1);

-- Seed MD Demo User (md@edvonest.com / password123) copying bcrypt hash from admin@edvonest.com
INSERT IGNORE INTO `users` (`school_id`, `primary_role_id`, `email`, `username`, `password_hash`, `first_name`, `last_name`, `phone`, `is_active`)
SELECT 1, r.role_id, 'md@edvonest.com', 'md_director', u.password_hash, 'Vikramaditya', 'Mehta', '+91 98110 99001', 1
FROM `roles` r
JOIN `users` u ON u.email = 'admin@edvonest.com'
WHERE r.school_id = 1 AND r.role_code = 'MD'
LIMIT 1;

INSERT IGNORE INTO `user_roles` (`user_id`, `role_id`, `school_id`)
SELECT u.user_id, u.primary_role_id, u.school_id
FROM `users` u
WHERE u.email = 'md@edvonest.com';
