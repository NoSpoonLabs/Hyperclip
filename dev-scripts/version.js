// The version format, shared by bump-version.js and check.js so both accept exactly the same versions.
// <year>.<month>.<increment>, the month without a leading zero: Chrome rejects leading zeros.
const VERSION_PATTERN = /^(\d{4})\.([1-9]|1[0-2])\.([1-9]\d*)$/;

module.exports = { VERSION_PATTERN };
