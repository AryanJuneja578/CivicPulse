const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { randomUUID, createHash, randomInt } = require("node:crypto");
const mongoose = require("mongoose");
const { SEED } = require("./data");
const { check } = require("./checks");

const digest = value => createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0, 16);

function targetInfo(uri) {
  check(uri, "MONGO_URI is missing. Configure access locally and rerun the dry run.");
  const options = new mongoose.mongo.MongoClient(uri).options;
  const hosts = options.srvHost ? [options.srvHost.toLowerCase()] : options.hosts.map(h => h.toString().toLowerCase()).sort();
  const db = options.dbName;
  check(
    /^mongodb(?:\+srv)?:\/\/[^/]+\/[^?/#]+(?:\?|$)/i.test(uri) &&
      /^[\w.-]+$/.test(db) &&
      !["admin", "config", "local"].includes(db),
    "Configure an explicit named application database in MONGO_URI."
  );
  const local = !options.srvHost && options.hosts.every(h => ["127.0.0.1", "localhost", "::1"].includes(h.host));
  const target = digest([hosts, db, options.replicaSet || ""]);
  const baseCredentialsDir = path.resolve(__dirname, "../../demo-credentials");
  const directory = path.join(baseCredentialsDir, SEED + "-" + target);
  return {
    target,
    db,
    display: (local ? "[loopback]" : "[redacted host]") + "/" + db,
    directory,
    file: path.join(directory, "logins-and-manifest.json"),
    credentialsFile: path.join(baseCredentialsDir, "seed-credentials.local.json"),
  };
}

function regular(file, directory = false) {
  const stat = fs.lstatSync(file);
  check(directory ? stat.isDirectory() : stat.isFile() && stat.nlink === 1, "Unsafe manifest path. Review local files.");
}

function secureDirectory(directory) {
  const parent = path.dirname(directory);
  fs.mkdirSync(parent, { recursive: true, mode: 0o700 });
  regular(parent, true);
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  regular(directory, true);
  if (process.platform === "win32") {
    const who = execFileSync("whoami.exe", ["/user", "/fo", "csv", "/nh"], { encoding: "utf8", windowsHide: true });
    const sid = who.match(/S-1-[\d-]+/i)?.[0];
    check(sid, "Could not identify the Windows account for the credentials ACL.");
    execFileSync("icacls.exe", [directory, "/inheritance:r", "/grant:r", "*" + sid + ":(OI)(CI)F"], {
      stdio: "pipe",
      windowsHide: true,
    });
  } else {
    fs.chmodSync(directory, 0o700);
  }
}

function isStrongStaffPassword(pw) {
  return (
    typeof pw === "string" &&
    pw.length >= 12 &&
    /[A-Z]/.test(pw) &&
    /[a-z]/.test(pw) &&
    /\d/.test(pw) &&
    /[^A-Za-z0-9]/.test(pw)
  );
}

function generateStrongPassword(length = 16) {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  const symbols = "@#$%&*!?";
  const all = upper + lower + digits + symbols;
  const chars = [
    upper[randomInt(upper.length)],
    lower[randomInt(lower.length)],
    digits[randomInt(digits.length)],
    symbols[randomInt(symbols.length)],
  ];
  while (chars.length < length) chars.push(all[randomInt(all.length)]);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

function resolveSeedPasswords(info) {
  let saved = {};
  if (info.credentialsFile && fs.existsSync(info.credentialsFile)) {
    regular(info.credentialsFile);
    saved = JSON.parse(fs.readFileSync(info.credentialsFile, "utf8"));
  }
  const citizenPassword = process.env.SEED_CITIZEN_PASSWORD || saved.citizenPassword;
  check(
    typeof citizenPassword === "string" && citizenPassword.length >= 6,
    "Set SEED_CITIZEN_PASSWORD (or citizenPassword in backend/demo-credentials/seed-credentials.local.json) before seeding."
  );
  const staffPassword = process.env.SEED_STAFF_PASSWORD || saved.staffPassword || generateStrongPassword(16);
  check(
    isStrongStaffPassword(staffPassword) && staffPassword !== citizenPassword,
    "Staff password must be at least 12 characters with uppercase, lowercase, digit, and symbol, and differ from citizen password."
  );
  return { citizenPassword, staffPassword };
}

function load(info) {
  if (!fs.existsSync(info.file)) return null;
  regular(path.dirname(info.directory), true);
  regular(info.directory, true);
  regular(info.file);
  const m = JSON.parse(fs.readFileSync(info.file, "utf8"));
  check(m.seed === SEED && m.target === info.target && /^[a-f0-9]{48}$/.test(m.nonce), "The local manifest does not match this target and seed.");
  return m;
}

function writeAtomic(targetFile, payload, { overwrite = false } = {}) {
  const dir = path.dirname(targetFile);
  const temp = path.join(dir, randomUUID() + ".pending");
  fs.writeFileSync(temp, JSON.stringify(payload, null, 2), { flag: "wx", mode: 0o600, flush: true });
  if (!overwrite) {
    check(!fs.existsSync(targetFile), "An export already exists. Reload its manifest before continuing.");
  }
  fs.renameSync(temp, targetFile);
  if (process.platform !== "win32") {
    const directory = fs.openSync(dir, "r");
    try { fs.fsyncSync(directory); } finally { fs.closeSync(directory); }
  }
}

function saveNew(info, m) {
  writeAtomic(info.file, m);
  if (info.credentialsFile) {
    const citizenPassword = m.accounts.find(a => a.role === "citizen")?.password;
    const staffPassword = m.accounts.find(a => a.role !== "citizen")?.password;
    writeAtomic(
      info.credentialsFile,
      {
        seed: m.seed,
        target: m.target,
        generatedAt: m.anchor,
        citizenPassword,
        staffPassword,
        accounts: m.accounts,
      },
      { overwrite: true }
    );
  }
}

async function locked(info, work) {
  secureDirectory(info.directory);
  const file = path.join(info.directory, "operator.lock");
  try {
    fs.writeFileSync(file, String(process.pid), { flag: "wx", mode: 0o600 });
  } catch (e) {
    if (e.code === "EEXIST") {
      check(false, "Another operation holds operator.lock. After an interruption verify its process has exited before removing only that lock.");
    }
    throw e;
  }
  try {
    return await work();
  } finally {
    fs.unlinkSync(file);
  }
}

module.exports = {
  targetInfo,
  digest,
  load,
  saveNew,
  locked,
  resolveSeedPasswords,
  generateStrongPassword,
  isStrongStaffPassword,
};
