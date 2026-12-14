CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(36) PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  email VARCHAR(254) UNIQUE,
  password_hash VARCHAR(255),
  created_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash CHAR(64) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  expires_at BIGINT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS user_preferences (
  user_id VARCHAR(36) PRIMARY KEY,
  style VARCHAR(20) NOT NULL,
  answer_length VARCHAR(20) NOT NULL,
  occupation VARCHAR(100) NOT NULL,
  interests VARCHAR(300) NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS conversations (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  title VARCHAR(100) NOT NULL,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL,
  UNIQUE (user_id, updated_at, id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS messages (
  conversation_id VARCHAR(36) NOT NULL,
  seq_no INT NOT NULL,
  speaker VARCHAR(15) NOT NULL,
  content MEDIUMTEXT NOT NULL,
  engine VARCHAR(20) NOT NULL,
  created_at BIGINT NOT NULL,
  PRIMARY KEY (conversation_id, seq_no),
  FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS usage_logs (
  user_id VARCHAR(36) NOT NULL,
  request_id VARCHAR(36) NOT NULL,
  attempt_id VARCHAR(36) NOT NULL,
  fingerprint CHAR(64) NOT NULL,
  conversation_id VARCHAR(36) NOT NULL,
  request_type VARCHAR(15) NOT NULL,
  engine VARCHAR(20) NOT NULL,
  state VARCHAR(12) NOT NULL,
  tokens_used INT NOT NULL DEFAULT 0,
  created_at BIGINT NOT NULL,
  PRIMARY KEY (user_id, request_id),
  UNIQUE (user_id, created_at, request_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS study_results (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  activity VARCHAR(12) NOT NULL,
  topic VARCHAR(100) NOT NULL,
  score INT NOT NULL,
  total INT NOT NULL,
  created_at BIGINT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS review_items (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  activity VARCHAR(12) NOT NULL,
  topic VARCHAR(100) NOT NULL,
  front VARCHAR(1200) NOT NULL,
  back VARCHAR(1500) NOT NULL,
  fingerprint CHAR(64) NOT NULL,
  box INT NOT NULL DEFAULT 0,
  due_at BIGINT NOT NULL,
  created_at BIGINT NOT NULL,
  reviewed_at BIGINT,
  lapses INT NOT NULL DEFAULT 0,
  UNIQUE (user_id, fingerprint),
  UNIQUE (user_id, due_at, id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
