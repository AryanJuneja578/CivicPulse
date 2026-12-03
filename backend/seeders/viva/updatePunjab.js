// In-place migration for the original 12-citizen viva dataset. Newer fixtures use cli.js.
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { isDeepStrictEqual } = require("node:util");
const mongoose = require("mongoose");
mongoose.set("autoCreate", false);
mongoose.set("autoIndex", false);
const { SEED, COMPLAINT_SPECS, CITIZEN_SEEDS, OFFICER_SEEDS, models, departments } = require("./data");
const { targetInfo, load, locked, digest } = require("./local");
const { check, SeedError } = require("./checks");

async function run() {
  const [mode = "dry-run", token] = process.argv.slice(2);
  check(["dry-run", "apply", "verify"].includes(mode), "Use dry-run, apply or verify.");
  const info = targetInfo(process.env.MONGO_URI);
  const m = load(info);
  check(m?.admin && m.accounts.length === 22 && m.accounts.filter(a => a.role === "citizen").length === 12,
    "This migration requires the original 22-account ownership manifest.");
  const id = key => new mongoose.Types.ObjectId(createHash("sha256").update([SEED,m.nonce,key].join("/")).digest("hex").slice(0,24));
  const backup = path.join(info.directory, "punjab-update-" + digest(m.nonce) + ".json");
  await mongoose.connect(process.env.MONGO_URI, { autoIndex: false, autoCreate: false, serverSelectionTimeoutMS: 6000 });
  await locked(info, async () => {
    const updates = [];
    const caseIds = Array.from({length:100}, (_,i)=>id("complaint/"+i));
    const users = await models.User.find({_id:{$in:m.accounts.map(a=>id(a.email))}});
    const cases = await models.Complaint.find({_id:{$in:caseIds}});
    const docs = new Map([...users,...cases].map(doc=>[String(doc._id),doc]));
    const old = fs.existsSync(backup) ? JSON.parse(fs.readFileSync(backup, "utf8")) : null;
    async function stage(model, identity, original, desired) {
      const doc = docs.get(String(identity._id));
      check(doc && Object.entries(identity).every(([k,v])=>String(doc.get(k))===String(v)), "Missing manifest-owned " + model);
      const before = {};
      for (const field of Object.keys(desired)) before[field] = doc.get(field);
      const current = JSON.parse(JSON.stringify(before));
      const prior = old?.find(r => r.model === model && r.id === String(doc._id))?.before || original(current);
      check(isDeepStrictEqual(prior,current) || isDeepStrictEqual(current,desired), "Detected conflicting edits to a " + model);
      doc.set(desired);
      await doc.validate({ pathsToSkip: ["password"] });
      updates.push({model, id:String(doc._id), identity, before:prior, after:desired, pending:!isDeepStrictEqual(current,desired)});
    }
    let citizen = 0;
    for (const a of m.accounts) {
      const key = departments.find(([,name])=>name === a.department)?.[0];
      const person = a.role === "citizen" ? CITIZEN_SEEDS[citizen++] : OFFICER_SEEDS.find(o=>o[0]===key);
      const name = a.role === "citizen" ? person[0] : person[1];
      const city = a.role === "citizen" ? person[2] : "Patiala";
      await stage("User", {_id:id(a.email),email:a.email,role:a.role}, () => ({name:a.name,city:"Bengaluru"}), {name,city});
    }
    const cities = {};
    for (let i=0; i<100; i++) {
      const identity = {_id:id("complaint/"+i), complaintId:"DEMO-VIVA-"+String(i+1).padStart(3,"0")};
      const existing=docs.get(String(identity._id));
      const source = old?.find(r=>r.id===String(identity._id))?.before || (existing && {
        title:existing.title,description:existing.description,location:existing.toObject().location
      });
      check(source?.location?.city==="Bengaluru" && source.title.startsWith("[Viva demo] ") && source.description.startsWith("[Viva demo] "),
        "The original complaint fields are unavailable. Review the recovery snapshot.");
      const spec = COMPLAINT_SPECS[i*37%100];
      const oldArea = source.location.address.split(",")[0];
      const suffix = " in "+oldArea;
      check(source.title.endsWith(suffix) && source.description.includes(" Location: "), "Unexpected original complaint wording.");
      const title = source.title.slice("[Viva demo] ".length,-suffix.length)+" near "+spec.loc+" in "+spec.city;
      const description = source.description.slice("[Viva demo] ".length).split(" Location: ")[0]+
        " Location: "+spec.loc+", "+spec.city+", Punjab. Synthetic report.";
      const location = {address:[spec.loc,spec.city,"Punjab "+spec.pin].join(", "),city:spec.city,state:"Punjab",lat:spec.lat,lng:spec.lng};
      cities[spec.city]=(cities[spec.city]||0)+1;
      await stage("Complaint",identity,()=>source,{title,description,location});
    }
    const snapshot = updates.map(({model,id,before,after})=>({model,id,before,after}));
    const confirmation = info.target+"-punjab-"+digest(snapshot);
    console.log("Target",info.display,"Pending profiles",updates.filter(u=>u.pending&&u.model==="User").length,
      "Pending complaints",updates.filter(u=>u.pending&&u.model==="Complaint").length,"Cities",cities,"Confirmation",confirmation);
    if(mode==="verify") { check(updates.every(u=>!u.pending),"Updates remain pending.");return; }
    if(mode==="dry-run") {
      // Export just the teacher-facing complaint fields, including the proposed locations.
      const directory=path.resolve(__dirname,"../../../tmp/pdfs/viva-report");
      fs.mkdirSync(directory,{recursive:true});
      fs.writeFileSync(path.join(directory,"punjab-cases.json"),JSON.stringify(cases.map(c=>({
        complaintId:c.complaintId,title:c.title,location:c.location,category:c.topLevelCategory,department:c.department,
        urgency:c.urgency,status:c.status,submitted:c.createdAt,feedback:c.citizenFeedbackGiven
      })).sort((a,b)=>a.complaintId.localeCompare(b.complaintId))));
      return;
    }
    check(token===confirmation,"Confirm the reviewed target and update plan.");
    if(!old) fs.writeFileSync(backup,JSON.stringify(snapshot),{flag:"wx",mode:0o600,flush:true});
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async()=>{
        for(const u of updates.filter(u=>u.pending)){
          const filter={...u.identity};
          for(const [k,v] of Object.entries(u.before)){
            if(k==="location") for(const [field,val] of Object.entries(v)) filter["location."+field]=val;
            else filter[k]=v;
          }
          const result=await models[u.model].updateOne(filter,{$set:u.after},{session,timestamps:false,runValidators:true});
          check(result.matchedCount===1,"Concurrent change. Transaction cancelled.");
        }
      },{writeConcern:{w:"majority"}});
    } finally { await session.endSession(); }
    console.log("Profile and complaint update committed. Original field values retained in private recovery snapshot.");
  });
}
run().catch(e=>{ console.error(e instanceof SeedError ? e.message : "Update failed ("+e.name+").");process.exitCode=1; })
  .finally(()=>mongoose.disconnect());
