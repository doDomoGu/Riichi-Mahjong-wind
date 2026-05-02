-- Riichi Mahjong Wind — database bootstrap (run as MySQL root or user with CREATE privilege)
CREATE DATABASE IF NOT EXISTS riichi_mahjong_wind
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE riichi_mahjong_wind;

CREATE TABLE IF NOT EXISTS games (
  id CHAR(36) NOT NULL PRIMARY KEY,
  status ENUM('setup', 'playing', 'finished') NOT NULL DEFAULT 'setup',
  dealer_seat TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '0-3, seat index of current 庄家',
  kyoku_index TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '0=E1 .. 7=S4',
  honba TINYINT UNSIGNED NOT NULL DEFAULT 0,
  riichi_pot INT NOT NULL DEFAULT 0 COMMENT '立直棒场供累计点数',
  scores JSON NOT NULL COMMENT '[s0,s1,s2,s3] 各席当前点数',
  riichi_flags JSON NOT NULL COMMENT '[b,b,b,b] 本局是否已宣告立直',
  initial_east_seat TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '开局时指定的东家座位',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS game_events (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  game_id CHAR(36) NOT NULL,
  event_type VARCHAR(32) NOT NULL,
  payload JSON NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_game_events_game (game_id),
  CONSTRAINT fk_game_events_game FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE
) ENGINE=InnoDB;
