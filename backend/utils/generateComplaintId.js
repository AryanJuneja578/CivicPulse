const mongoose = require("mongoose");
const Counter = mongoose.model("Counter", new mongoose.Schema({
  _id: String, value: Number,
}));

module.exports = async function generateComplaintId() {
  const year = new Date().getUTCFullYear();
  const counter = await Counter.findOneAndUpdate(
    { _id: "complaint-" + year }, { $inc: { value: 1 } }, { upsert: true, new: true }
  );
  return "CP-" + year + "-" + String(counter.value).padStart(4, "0");
};
