const HeatmapZone = require("../models/HeatmapZone");
const Complaint = require("../models/Complaint");
const {
  buildHeatmapZonesFromComplaints,
} = require("../utils/heatmapGenerator");

const regenerateHeatmapZones = async () => {
  const zones = await buildHeatmapZonesFromComplaints();

  await HeatmapZone.deleteMany({});

  if (zones.length === 0) {
    return [];
  }

  const createdZones = await HeatmapZone.insertMany(zones);

  return createdZones;
};

const getPublicHeatmapData = async () => {
  const markers = await Complaint.aggregate([
    {
      $match: {
        "location.lat": { $gte: -90, $lte: 90 },
        "location.lng": { $gte: -180, $lte: 180 },
        $expr: { $and: [{ $isNumber: "$location.lat" }, { $isNumber: "$location.lng" }] },
      },
    },
    {
      $project: {
        _id: 0,
        id: "$complaintId",
        category: { $ifNull: ["$category", "other"] },
        priority: { $ifNull: ["$urgency", "Medium"] },
        status: { $ifNull: ["$status", "Submitted"] },
        lat: { $toDouble: "$location.lat" },
        lng: { $toDouble: "$location.lng" },
      },
    },
  ]);
  return { markers };
};

module.exports = {
  regenerateHeatmapZones,
  getPublicHeatmapData,
};
