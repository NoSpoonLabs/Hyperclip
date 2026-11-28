// Checks that the project is a loadable extension, without testing a single button: every script parses,
// the two version fields agree, and the build finds every file the manifest references.
const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const { VERSION_PATTERN } = require("./version");

const ROOT_DIR = path.join(__dirname, "..");
const SCRIPT_DIRS = ["scripts", "dev-scripts"];
const MANIFEST_VERSION = 3;

const readJson = (file) => JSON.parse(fs.readFileSync(path.join(ROOT_DIR, file), "utf8"));

// All .js files below `dir`, as paths relative to the project root.
function scriptsIn(dir) {
  return fs.readdirSync(path.join(ROOT_DIR, dir), { withFileTypes: true }).flatMap((entry) => {
    const file = path.posix.join(dir, entry.name);
    if (entry.isDirectory()) return scriptsIn(file);
    return entry.name.endsWith(".js") ? [file] : [];
  });
}

// Runs a Node script from the project root and returns its error output, or null if it succeeded.
function nodeError(...args) {
  const result = spawnSync(process.execPath, args, { cwd: ROOT_DIR, encoding: "utf8" });
  return result.status === 0 ? null : (result.stderr || result.stdout).trim();
}

function syntaxErrors() {
  return SCRIPT_DIRS.flatMap(scriptsIn)
    .map((file) => nodeError("--check", file))
    .filter(Boolean);
}

function versionErrors() {
  const manifest = readJson("manifest.json");
  const packageJson = readJson("package.json");
  const errors = [];

  if (manifest.manifest_version !== MANIFEST_VERSION) {
    errors.push(`manifest.json: manifest_version is ${manifest.manifest_version}, expected ${MANIFEST_VERSION}`);
  }
  if (!VERSION_PATTERN.test(manifest.version)) {
    errors.push(`manifest.json: version "${manifest.version}" is not <year>.<month>.<increment>`);
  }
  if (packageJson.version !== manifest.version) {
    errors.push(`package.json: version "${packageJson.version}" differs from manifest.json "${manifest.version}"`);
  }
  return errors;
}

// The build fails on a manifest that is not valid JSON or references a missing file or one outside the project.
function buildErrors() {
  const error = nodeError(path.join("dev-scripts", "publish.js"));
  return error ? [error] : [];
}

const checks = [
  ["syntax", syntaxErrors],
  ["versions", versionErrors],
  ["build", buildErrors],
];

let failed = false;
for (const [name, run] of checks) {
  const errors = run();
  console.log(`${errors.length ? "FAIL" : "ok  "} ${name}`);
  for (const line of errors.flatMap((error) => error.split(/\r?\n/))) console.log(`     ${line}`);
  failed = failed || errors.length > 0;
}
process.exit(failed ? 1 : 0);
