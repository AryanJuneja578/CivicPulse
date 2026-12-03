const path = require("node:path");
const fs = require("node:fs");
const mongoose = require("mongoose");
// Import models with automatic collection/index creation disabled, including for dry runs.
mongoose.set("autoCreate", false);
mongoose.set("autoIndex", false);
const { SEED, MAIN, models, departments, makeManifest, buildRows } = require("./data");
const { SeedError, check, tally, validatePlan, inventory, verifyDatabase, ownerFilter, checkDependencies } = require("./checks");
const { targetInfo, digest, load, saveNew, locked, resolveSeedPasswords, generateStrongPassword } = require("./local");
const RoutingRule = require("../../models/RoutingRule");

async function bindings(m) {
  const reused = {};
  const owned = m ? buildRows(m).Department : [];
  for (const [category, name] of departments) {
    const docs = await models.Department.find({ $or: [{ name }, { category }] }).select("name category isActive description").lean();
    const rule = await RoutingRule.findOne({ category }).select("departmentName isActive").lean();
    check(!rule || (rule.departmentName === name && rule.isActive), "Stored routing rule conflicts with the application's route for " + category + ".");
    check(docs.length <= 1 && docs.every(d => d.name === name && d.category === category && d.isActive), "Conflicting or inactive department for " + category + ".");
    const doc = docs[0];
    if (doc && !owned.some(d => d._id.equals(doc._id))) {
      reused[category] = String(doc._id);
    }
    if (m) check(reused[category] === m.reused[category], "Department reuse changed for " + category + ". Review the manifest.");
  }
  return { reused };
}

async function checkUniqueKeys(rows) {
  for (const [name, keys] of Object.entries({ User: ["email"], Complaint: ["complaintId"], Department: ["name", "category"] })) {
    const model = models[name];
    let indexes;
    try {
      indexes = await model.collection.indexes();
    } catch (e) {
      if (e.code !== 26) throw e;
      indexes = [];
    }
    for (const key of keys) {
      check(
        indexes.some(i => i.unique && !i.partialFilterExpression && !i.sparse && Object.keys(i.key).length === 1 && i.key[key] === 1),
        "Missing application unique index " + name + "." + key + ". Initialize the application's indexes before applying."
      );
      const items = rows[name];
      const conflict = await model.exists({
        [key]: { $in: items.map(item => item[key]) },
        _id: { $nin: items.map(item => item._id) },
      });
      check(!conflict, "Reserved " + name + "." + key + " already exists outside this manifest. No records were adopted.");
    }
  }
}

const sizes = groups => Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, v.length]));
const roleOrder = { admin: 0, department_officer: 1, citizen: 2 };

async function plan(info, passwords) {
  const stored = load(info);
  const { reused } = await bindings(stored);
  let manifest = stored;
  if (!manifest) {
    const resolved = passwords || resolveSeedPasswords(info);
    manifest = makeManifest(info.target, reused, resolved);
  }
  const rows = buildRows(manifest);
  await validatePlan(rows, manifest);
  await checkUniqueKeys(rows);
  const missing = await inventory(rows);
  const confirmation = info.target + "-" + digest([SEED, reused]);
  return { manifest, rows, missing, confirmation, stored };
}

function report(p, info) {
  const existing = Object.fromEntries(Object.keys(p.rows).map(k => [k, p.rows[k].length - p.missing[k].length]));
  console.log("To insert", sizes(p.missing));
  console.log("Already owned", existing);
  console.log("User role mix", tally(p.rows.User, "role"));
  console.log("Departments to reuse:", Object.keys(p.manifest.reused).length);
  console.log("Complaint status mix", tally(p.rows.Complaint, "status"));
  console.log("Main citizen:", MAIN, "| Credentials export:", info.credentialsFile);
  console.log("Target/plan confirmation:", p.confirmation);
}

async function insert(p, info) {
  if (!p.stored) saveNew(info, p.manifest);
  for (const [name, items] of Object.entries(p.missing)) {
    if (!items.length) continue;
    if (name === "User") {
      // Create admins first, then officers (approvedBy references seeded admin), then citizens.
      // User.save invokes the existing bcrypt middleware. Never insertMany/updateOne User.
      const ordered = [...items].sort((a, b) => roleOrder[a.role] - roleOrder[b.role]);
      for (const row of ordered) await new models.User(row).save({ timestamps: false, w: "majority", j: true });
    } else {
      await models[name].insertMany(items, { ordered: true, writeConcern: { w: "majority", j: true } });
    }
  }
  await verifyDatabase(p.rows, p.manifest);
  console.log("Verified inserts this run", sizes(p.missing));
  console.log("Verified 100 demo logins (citizens, officers, admins), 10 officer scopes, analytics, 100 map markers and linked histories.");
}

async function cleanup(info, mode, token, paused) {
  const manifest = load(info);
  check(manifest, "No local ownership manifest for this database. No deletion is authorized.");
  const rows = buildRows(manifest);
  await validatePlan(rows, manifest);
  const missing = await inventory(rows, { verifyFields: false });
  await checkDependencies(rows);
  const present = Object.fromEntries(
    Object.entries(rows).map(([name, all]) => {
      const absent = new Set(missing[name].map(d => String(d._id)));
      return [name, all.filter(d => !absent.has(String(d._id)))];
    })
  );
  const confirmation = info.target + "-clean-" + digest([manifest.nonce, sizes(present)]);
  console.log("Owned records to delete", sizes(present));
  console.log("Cleanup confirmation:", confirmation);
  if (mode === "cleanup-plan") return;
  check(token === confirmation && paused, "Run cleanup-plan, quiesce application writers, then supply its --confirm token and --writers-paused.");
  // Foreign keys are application-managed. Keep other writers quiescent throughout this operation.
  for (const name of Object.keys(present).reverse()) {
    if (!present[name].length) continue;
    const filters = present[name].map(row => ownerFilter(name, row));
    const result = await models[name].deleteMany({ $or: filters }, { writeConcern: { w: "majority", j: true } });
    check(result.deletedCount === filters.length, "Cleanup state changed. Keep writers paused and rerun cleanup-plan.");
  }
  const after = await inventory(rows, { verifyFields: false });
  check(Object.keys(rows).every(k => after[k].length === rows[k].length), "Cleanup verification failed. Retain the manifest.");
  fs.unlinkSync(info.file);
  console.log("Verified removal of owned records. Removed their local credential manifest.");
}

async function run(args = process.argv.slice(2)) {
  const { values, positionals } = require("node:util").parseArgs({
    args,
    allowPositionals: true,
    options: { confirm: { type: "string" }, "writers-paused": { type: "boolean" } },
  });
  const mode = positionals[0] || "dry-run";
  check(positionals.length <= 1 && ["preview", "dry-run", "apply", "verify", "cleanup-plan", "cleanup"].includes(mode), "Use preview, dry-run, apply, verify, cleanup-plan or cleanup.");
  if (mode === "preview") {
    const m = makeManifest("offline", {}, {
      citizenPassword: "PreviewCitizen#1",
      staffPassword: generateStrongPassword(16),
    });
    const rows = buildRows(m);
    await validatePlan(rows, m);
    console.log("Offline schema and workflow checks passed. Possible rows before department reuse:", sizes(rows));
    console.log("User role mix", tally(rows.User, "role"));
    console.log("Complaint status mix", tally(rows.Complaint, "status"));
    return;
  }
  require("dotenv").config({ path: path.resolve(__dirname, "../../.env"), quiet: true });
  const uri = process.env.MONGO_URI;
  const info = targetInfo(uri);
  console.log("Configured MongoDB target:", info.display);
  await mongoose.connect(uri, { autoIndex: false, autoCreate: false, readPreference: "primary", serverSelectionTimeoutMS: 5000 });
  check(mongoose.connection.name === info.db, "Connected database name differs from the inspected target.");
  const work = async () => {
    if (mode.startsWith("cleanup")) return cleanup(info, mode, values.confirm, values["writers-paused"]);
    const p = await plan(info);
    report(p, info);
    if (mode === "dry-run") return;
    if (mode === "verify") {
      check(p.stored, "No local manifest exists. Run a dry run first.");
      await verifyDatabase(p.rows, p.manifest);
      console.log("Verified ownership, logins, portal scopes, analytics, public markers and histories.");
      return;
    }
    check(values.confirm === p.confirmation, "Apply requires the --confirm token from the reviewed dry run for this target.");
    return insert(p, info);
  };
  if (mode === "apply" || mode === "cleanup") return locked(info, work);
  return work();
}

if (require.main === module) {
  run().catch(error => {
    // Driver/validation errors can contain Mongo URIs, document values or passwords.
    console.error(
      error instanceof SeedError
        ? error.message
        : "Demo operation failed (" + error.name + "). Retain any manifest. Use preview or dry-run to inspect prerequisites."
    );
    process.exitCode = 1;
  }).finally(() => mongoose.disconnect());
}

module.exports = { plan, insert, cleanup, run };
