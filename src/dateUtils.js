// src/dateUtils.js
// OpenF1 returns ISO-8601 UTC timestamps (e.g. "2024-03-24T14:00:00Z"), but MySQL
// DATETIME columns carry no timezone. We always store/read them as UTC wall-clock
// values, converting explicitly at each boundary so comparisons stay correct
// regardless of the host machine's local timezone.

export function toMysqlDateTime(isoString) {
  if (!isoString) return null;
  return new Date(isoString).toISOString().slice(0, 19).replace('T', ' ');
}

export function nowMysqlDateTime() {
  return new Date().toISOString().slice(0, 19).replace('T', ' ');
}

export function fromMysqlDateTime(mysqlString) {
  if (!mysqlString) return null;
  return new Date(`${mysqlString.replace(' ', 'T')}Z`);
}
