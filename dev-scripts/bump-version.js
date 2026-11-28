// Bumps the extension version in manifest.json and package.json. Format: <year>.<month>.<increment>
//   - same year and month as today: the increment goes up by one      (2026.10.1 -> 2026.10.2)
//   - a new month (or the first CalVer release): the increment restarts (2026.10.7 -> 2026.11.1)
// The month is not zero-padded: Chrome rejects leading zeros in extension versions.
//
// An explicit version instead of the next one:  npm run bump -- 2026.11.5  (the release workflow passes its input)
//
// Afterwards it asks whether to commit the two files and tag the commit (v<version>).
// Pass --no-git to skip the question:  npm run bump -- --no-git
const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const readline = require("readline/promises");
const { VERSION_PATTERN } = require("./version");

const ROOT_DIR = path.join(__dirname, "..");
const MANIFEST_FILE = path.join(ROOT_DIR, "manifest.json");
const PACKAGE_FILE = path.join(ROOT_DIR, "package.json");
const VERSIONED_FILES = ["manifest.json", "package.json"];
const VERSION_FIELD = /("version"\s*:\s*")[^"]*(")/;

function nextVersion(current, today) {
  const match = VERSION_PATTERN.exec(current);
  if (!match) throw new Error(`Cannot bump "${current}": expected <year>.<month>.<increment>`);

  const [year, month, increment] = match.slice(1).map(Number);
  const sameMonth = year === today.getFullYear() && month === today.getMonth() + 1;
  return `${today.getFullYear()}.${today.getMonth() + 1}.${sameMonth ? increment + 1 : 1}`;
}

// Replaces only the version value, so the rest of the file keeps its formatting.
function withVersion(source, version, file) {
  if (!VERSION_FIELD.test(source)) throw new Error(`No "version" field found in ${path.basename(file)}`);
  return source.replace(VERSION_FIELD, `$1${version}$2`);
}

// The explicit version if one is given, otherwise the next one. Fails on an invalid or unchanged version.
function targetVersion(current, wanted) {
  if (!wanted) return nextVersion(current, new Date());
  if (!VERSION_PATTERN.test(wanted)) throw new Error(`Invalid version "${wanted}": expected e.g. 2026.11.2`);
  if (wanted === current) throw new Error(`Version ${wanted} is already in manifest.json`);
  return wanted;
}

// Writes the new version into both files and returns the old one.
function bump(wanted) {
  const manifest = fs.readFileSync(MANIFEST_FILE, "utf8");
  const packageJson = fs.readFileSync(PACKAGE_FILE, "utf8");

  // manifest.json is the source of truth, package.json just follows it
  const current = JSON.parse(manifest).version;
  const version = targetVersion(current, wanted);

  // Compute both results before writing, so a failure cannot leave the two files out of sync
  const updated = [
    [MANIFEST_FILE, withVersion(manifest, version, MANIFEST_FILE)],
    [PACKAGE_FILE, withVersion(packageJson, version, PACKAGE_FILE)],
  ];
  for (const [file, content] of updated) fs.writeFileSync(file, content);

  return { current, version };
}

// Asks a yes/no question, default is no. Without input (closed stdin, CI) the answer is no as well.
async function confirm(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const inputClosed = new Promise((resolve) => rl.once("close", () => resolve("")));
  try {
    const answer = await Promise.race([rl.question(`${question} [y/N] `), inputClosed]);
    return /^y(es)?$/i.test(answer.trim());
  } finally {
    rl.close();
  }
}

const git = (...args) => execFileSync("git", args, { cwd: ROOT_DIR, stdio: "inherit" });

// Runs a silent git command and tells whether it succeeded.
function gitSucceeds(...args) {
  try {
    execFileSync("git", args, { cwd: ROOT_DIR, stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

const isGitRepository = () => gitSucceeds("rev-parse", "--is-inside-work-tree");
const tagExists = (tag) => gitSucceeds("rev-parse", "-q", "--verify", `refs/tags/${tag}`);

// Commits only the two versioned files (other changes in the working tree stay untouched) and tags the commit.
function commitAndTag(version, tag) {
  git("add", ...VERSIONED_FILES);
  git("commit", "-m", `Bump version to ${version}`, "--", ...VERSIONED_FILES);
  git("tag", tag);
  console.log(`Committed and tagged ${tag}. Push with: git push --follow-tags`);
}

async function main() {
  const args = process.argv.slice(2);
  const skipGit = args.includes("--no-git");
  // Rejected rather than ignored: a typo like --no-gti must not bump and then commit after all
  const unknown = args.filter((arg) => arg.startsWith("--") && arg !== "--no-git");
  if (unknown.length) throw new Error(`Unknown option: ${unknown.join(" ")}`);
  const versions = args.filter((arg) => !arg.startsWith("--"));
  if (versions.length > 1) throw new Error(`Expected at most one version, got: ${versions.join(" ")}`);

  const { current, version } = bump(versions[0]);
  console.log(`${current} -> ${version}`);

  if (skipGit) return;
  if (!isGitRepository()) {
    console.log("Not a git repository, skipping commit and tag.");
    return;
  }
  const tag = `v${version}`;
  // Checked up front: failing at `git tag` would leave a commit behind without its tag
  if (tagExists(tag)) {
    console.log(`Tag ${tag} already exists, skipping commit and tag.`);
    return;
  }
  if (await confirm(`Commit ${VERSIONED_FILES.join(" and ")} and tag ${tag}?`)) commitAndTag(version, tag);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
