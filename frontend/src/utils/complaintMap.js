export const DEFAULT_CENTER = [76.3869, 30.3398];
export const SOURCE = "civic-complaints";
export const CIRCLES = "civic-complaint-circles";

export function toGeoJSON(complaints) {
  return {
    type: "FeatureCollection",
    features: complaints.map(({ id, category, priority, status, lat, lng }) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: [lng, lat] },
      properties: { id, category, priority, status },
    })),
  };
}

export function addComplaintLayers(map, data) {
  if (!map.getSource(SOURCE)) map.addSource(SOURCE, { type: "geojson", data });
  if (!map.getLayer("civic-complaint-heat")) {
    map.addLayer({
      id: "civic-complaint-heat",
      type: "heatmap",
      source: SOURCE,
      maxzoom: 14,
      paint: {
        "heatmap-weight": ["match", ["get", "priority"], "Critical", 1, "High", 0.75, "Medium", 0.5, 0.25],
        "heatmap-radius": ["interpolate", ["linear"], ["zoom"], 4, 12, 13, 40],
        "heatmap-color": ["interpolate", ["linear"], ["heatmap-density"],
          0, "rgba(16,185,129,0)", 0.15, "#10b981", 0.5, "#fbbf24", 1, "#dc2626"],
        "heatmap-opacity": ["interpolate", ["linear"], ["zoom"], 12, 0.9, 14, 0],
      },
    });
  }
  if (!map.getLayer(CIRCLES)) {
    const opacity = ["interpolate", ["linear"], ["zoom"], 12, 0, 13, 1];
    map.addLayer({
      id: CIRCLES,
      type: "circle",
      source: SOURCE,
      minzoom: 12,
      paint: {
        "circle-radius": 7,
        "circle-color": ["match", ["get", "priority"],
          "Critical", "#b91c1c", "High", "#f97316", "Medium", "#eab308", "#10b981"],
        "circle-stroke-width": 2,
        "circle-stroke-color": "#fff",
        "circle-stroke-opacity": opacity,
        "circle-opacity": opacity,
      },
    });
  }
}
