CREATE TABLE IF NOT EXISTS accounts (
  id INT PRIMARY KEY AUTO_INCREMENT,
  username VARCHAR(80) NOT NULL UNIQUE,
  password_hash VARCHAR(200) NOT NULL,
  role ENUM('admin','penilai','pimpinan') NOT NULL
);
CREATE TABLE IF NOT EXISTS places (
  id VARCHAR(20) PRIMARY KEY, name VARCHAR(240) NOT NULL,
  category VARCHAR(100) NOT NULL, address VARCHAR(500) NOT NULL,
  latitude DOUBLE NOT NULL, longitude DOUBLE NOT NULL, distance_m DOUBLE NOT NULL,
  source_url VARCHAR(300) NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS criteria (
  id INT PRIMARY KEY AUTO_INCREMENT, name VARCHAR(100) NOT NULL UNIQUE,
  kind ENUM('benefit','cost') NOT NULL, weight DOUBLE NOT NULL CHECK(weight > 0)
);
CREATE TABLE IF NOT EXISTS scales (
  criterion_id INT NOT NULL, score TINYINT NOT NULL CHECK(score BETWEEN 1 AND 5),
  description VARCHAR(200) NOT NULL, PRIMARY KEY(criterion_id,score),
  FOREIGN KEY(criterion_id) REFERENCES criteria(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS observations (
  id INT PRIMARY KEY AUTO_INCREMENT, place_id VARCHAR(20) NOT NULL,
  respondent VARCHAR(60) NOT NULL, recorded_by INT NOT NULL,
  manual_label ENUM('Prioritas','Nonprioritas') NULL,
  UNIQUE(place_id,respondent), FOREIGN KEY(place_id) REFERENCES places(id),
  FOREIGN KEY(recorded_by) REFERENCES accounts(id)
);
CREATE TABLE IF NOT EXISTS scores (
  observation_id INT NOT NULL, criterion_id INT NOT NULL, score TINYINT NOT NULL,
  PRIMARY KEY(observation_id,criterion_id),
  FOREIGN KEY(observation_id) REFERENCES observations(id) ON DELETE CASCADE,
  FOREIGN KEY(criterion_id,score) REFERENCES scales(criterion_id,score)
);
