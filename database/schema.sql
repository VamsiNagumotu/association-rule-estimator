-- ============================================================
-- Scalable Association-Rule Mining Estimator with Apriori Baseline
-- MySQL 8.0+ Relational Database Schema
-- ============================================================

CREATE DATABASE IF NOT EXISTS apriori_estimator
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE apriori_estimator;

-- 1. Users table (secure BCrypt password hashes only)
CREATE TABLE IF NOT EXISTS users (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(180) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  institution VARCHAR(160) DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Datasets table
CREATE TABLE IF NOT EXISTS datasets (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT NOT NULL,
  name VARCHAR(180) NOT NULL,
  original_filename VARCHAR(255) NOT NULL,
  stored_path VARCHAR(500) NOT NULL,
  format_type VARCHAR(60) DEFAULT 'AUTO',
  file_size_bytes BIGINT NOT NULL DEFAULT 0,
  row_count INT NOT NULL DEFAULT 0,
  status VARCHAR(30) NOT NULL DEFAULT 'UPLOADED',
  validation_notes TEXT DEFAULT NULL,
  column_mapping_json LONGTEXT DEFAULT NULL,
  preview_json LONGTEXT DEFAULT NULL,
  uploaded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_datasets_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_datasets_user (user_id),
  INDEX idx_datasets_uploaded (uploaded_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Dataset Features table (statistical characterization)
CREATE TABLE IF NOT EXISTS dataset_features (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  dataset_id BIGINT NOT NULL UNIQUE,
  total_transactions INT NOT NULL,
  unique_items INT NOT NULL,
  total_item_occurrences INT NOT NULL,
  avg_transaction_length DOUBLE NOT NULL,
  min_transaction_length INT NOT NULL,
  max_transaction_length INT NOT NULL,
  std_transaction_length DOUBLE NOT NULL DEFAULT 0.0,
  density DOUBLE NOT NULL,
  missing_values INT NOT NULL DEFAULT 0,
  duplicate_transactions INT NOT NULL DEFAULT 0,
  item_frequency_json LONGTEXT DEFAULT NULL,
  length_distribution_json LONGTEXT DEFAULT NULL,
  analyzed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_features_dataset FOREIGN KEY (dataset_id) REFERENCES datasets(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Experiments table
CREATE TABLE IF NOT EXISTS experiments (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT NOT NULL,
  dataset_id BIGINT NOT NULL,
  name VARCHAR(200) NOT NULL,
  min_support DOUBLE NOT NULL,
  min_confidence DOUBLE NOT NULL,
  selected_model VARCHAR(80) NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'CREATED',
  notes TEXT DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_experiments_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_experiments_dataset FOREIGN KEY (dataset_id) REFERENCES datasets(id) ON DELETE CASCADE,
  INDEX idx_experiments_user (user_id),
  INDEX idx_experiments_dataset (dataset_id),
  INDEX idx_experiments_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Model Predictions table (strictly pre-execution ML estimates)
CREATE TABLE IF NOT EXISTS model_predictions (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  experiment_id BIGINT NOT NULL UNIQUE,
  model_name VARCHAR(80) NOT NULL,
  model_version VARCHAR(40) DEFAULT '1.0',
  predicted_runtime_ms DOUBLE NOT NULL,
  predicted_memory_mb DOUBLE NOT NULL,
  predicted_candidates DOUBLE NOT NULL,
  predicted_frequent_itemsets DOUBLE NOT NULL,
  training_samples_used INT NOT NULL DEFAULT 0,
  is_low_confidence TINYINT(1) NOT NULL DEFAULT 0,
  warning_message TEXT DEFAULT NULL,
  feature_snapshot_json LONGTEXT DEFAULT NULL,
  all_models_json LONGTEXT DEFAULT NULL,
  predicted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_predictions_experiment FOREIGN KEY (experiment_id) REFERENCES experiments(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Apriori Results table (strictly actual execution measurements)
CREATE TABLE IF NOT EXISTS apriori_results (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  experiment_id BIGINT NOT NULL UNIQUE,
  actual_runtime_ms DOUBLE NOT NULL,
  encoding_runtime_ms DOUBLE NOT NULL DEFAULT 0.0,
  actual_memory_peak_mb DOUBLE NOT NULL,
  actual_memory_delta_mb DOUBLE NOT NULL DEFAULT 0.0,
  actual_candidates INT NOT NULL DEFAULT 0,
  actual_frequent_itemsets INT NOT NULL DEFAULT 0,
  total_rules INT NOT NULL DEFAULT 0,
  max_itemset_length INT NOT NULL DEFAULT 0,
  runtime_error_pct DOUBLE DEFAULT NULL,
  memory_error_pct DOUBLE DEFAULT NULL,
  candidate_error_pct DOUBLE DEFAULT NULL,
  frequent_error_pct DOUBLE DEFAULT NULL,
  hardware_info_json TEXT DEFAULT NULL,
  measurement_notes TEXT DEFAULT NULL,
  executed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_apriori_experiment FOREIGN KEY (experiment_id) REFERENCES experiments(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Association Rules table
CREATE TABLE IF NOT EXISTS association_rules (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  experiment_id BIGINT NOT NULL,
  antecedents VARCHAR(500) NOT NULL,
  consequents VARCHAR(500) NOT NULL,
  support DOUBLE NOT NULL,
  confidence DOUBLE NOT NULL,
  lift DOUBLE NOT NULL,
  leverage DOUBLE DEFAULT NULL,
  conviction DOUBLE DEFAULT NULL,
  CONSTRAINT fk_rules_experiment FOREIGN KEY (experiment_id) REFERENCES experiments(id) ON DELETE CASCADE,
  INDEX idx_rules_experiment (experiment_id),
  INDEX idx_rules_lift (lift)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. Model Evaluations table (regression metrics from genuine train/test split)
CREATE TABLE IF NOT EXISTS model_evaluations (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  model_name VARCHAR(80) NOT NULL,
  target_name VARCHAR(60) NOT NULL,
  mae DOUBLE NOT NULL,
  rmse DOUBLE NOT NULL,
  r2_score DOUBLE NOT NULL,
  train_samples INT NOT NULL,
  test_samples INT NOT NULL,
  dataset_count INT NOT NULL DEFAULT 0,
  feature_importance_json LONGTEXT DEFAULT NULL,
  model_version VARCHAR(40) DEFAULT '1.0',
  trained_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_eval_model_target (model_name, target_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
