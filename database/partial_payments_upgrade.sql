-- ============================================================================
-- EDVONEST MULTI-PARTIAL PAYMENTS & MID-CYCLE FEE REVISIONS UPGRADE (schoolerp)
-- ============================================================================

USE `schoolerp`;

-- 1. Add adjustment_amount and credit_balance to student_fees
ALTER TABLE `student_fees`
  ADD COLUMN IF NOT EXISTS `adjustment_amount` DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER `late_fee_amount`,
  ADD COLUMN IF NOT EXISTS `credit_balance` DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER `balance_amount`;

-- 2. Add installment tracking & running balance snapshots to fee_payments
ALTER TABLE `fee_payments`
  ADD COLUMN IF NOT EXISTS `installment_number` INT UNSIGNED NOT NULL DEFAULT 1 AFTER `student_id`,
  ADD COLUMN IF NOT EXISTS `balance_before` DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER `amount_paid`,
  ADD COLUMN IF NOT EXISTS `balance_after` DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER `balance_before`;

-- 3. Create normalized fee_adjustments table for mid-cycle fee revisions
CREATE TABLE IF NOT EXISTS `fee_adjustments` (
  `adjustment_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `school_id` INT UNSIGNED NOT NULL,
  `fee_id` INT UNSIGNED NOT NULL,
  `student_id` INT UNSIGNED NOT NULL,
  `fee_structure_id` INT UNSIGNED NULL,
  `adjustment_type` VARCHAR(40) NOT NULL,
  `delta_amount` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `previous_net` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `new_net` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `reason` VARCHAR(255) NOT NULL,
  `approved_by_user_id` INT UNSIGNED NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`adjustment_id`),
  KEY `idx_fa_school` (`school_id`),
  KEY `idx_fa_fee` (`fee_id`),
  KEY `idx_fa_student` (`student_id`),
  CONSTRAINT `fk_fa_school` FOREIGN KEY (`school_id`) REFERENCES `schools` (`school_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_fa_fee` FOREIGN KEY (`fee_id`) REFERENCES `student_fees` (`fee_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_fa_student` FOREIGN KEY (`student_id`) REFERENCES `students` (`student_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_fa_structure` FOREIGN KEY (`fee_structure_id`) REFERENCES `fee_structures` (`fee_structure_id`) ON DELETE SET NULL,
  CONSTRAINT `fk_fa_approver` FOREIGN KEY (`approved_by_user_id`) REFERENCES `users` (`user_id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
