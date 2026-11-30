const HeatmapZone = require("../models/HeatmapZone");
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
  const Complaint = require("../models/Complaint");
  const cells = await Complaint.aggregate([
    { $match: { "location.lat": { $type: "number" }, "location.lng": { $type: "number" } } },
    { $group: { _id: { lat: { $round: ["$location.lat", 2] }, lng: { $round: ["$location.lng", 2] } },
      count: { $sum: 1 }, high: { $sum: { $cond: [{ $in: ["$urgency", ["High", "Critical"]] }, 1, 0] } } } },
    { $sort: { count: -1 } },
  ]);
  const zones = cells.map(({ _id, count, high }) => ({
    zoneName: "Area " + _id.lat + ", " + _id.lng, area: count + " reports", totalComplaints: count,
    heatLevel: high >= 3 || count >= 8 ? "Red" : high || count >= 4 ? "Yellow" : "Green",
    centerLocation: _id,
  }));
  return { zones, markers: zones.map(z => ({
    id: z.zoneName, title: z.zoneName, location: z.centerLocation, count: z.totalComplaints,
    markerColor: z.heatLevel.toLowerCase(),
  })) };
};

module.exports = {
  regenerateHeatmapZones,
  getPublicHeatmapData,
};