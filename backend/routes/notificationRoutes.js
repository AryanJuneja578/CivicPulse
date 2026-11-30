const router = require("express").Router();
const { protect } = require("../middleware/authMiddleware");
const { complaintScope } = require("../services/access");
const Complaint = require("../models/Complaint");
const Timeline = require("../models/StatusTimeline");

// The immutable timeline event also serves as the in-app notification.
router.get("/", protect, async (req, res) => {
  const notifications = await Complaint.aggregate([
    { $match: complaintScope(req.user) },
    { $lookup: { from: Timeline.collection.name, localField: "_id", foreignField: "complaint", as: "events" } },
    { $unwind: "$events" },
    { $sort: { "events.createdAt": -1, "events._id": -1 } }, { $limit: 50 },
    { $project: { _id: "$events._id", complaint: "$_id", complaintId: 1, title: "$events.title",
      message: "$events.message", status: "$events.status", createdAt: "$events.createdAt" } },
  ]);
  res.json({ success: true, notifications });
});
module.exports = router;
