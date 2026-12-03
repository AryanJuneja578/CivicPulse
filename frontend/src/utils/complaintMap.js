export const DEFAULT_CENTER = [76.3869, 30.3398];
export const DEFAULT_ZOOM = 12.8;
export const SOURCE = "civic-complaints";
export const CIRCLES = "civic-complaint-circles";

export const CITY_VIEW_PRESETS = {
  patiala: {
    label: "Patiala",
    center: [76.3869, 30.3398],
    zoom: 12.8,
    maxFitZoom: 13.2,
    bounds: { latMin: 30.28, latMax: 30.39, lngMin: 76.33, lngMax: 76.45 },
  },
  ludhiana: {
    label: "Ludhiana",
    center: [75.8573, 30.9010],
    zoom: 12,
    maxFitZoom: 12.8,
    bounds: { latMin: 30.84, latMax: 30.98, lngMin: 75.77, lngMax: 75.93 },
  },
  amritsar: {
    label: "Amritsar",
    center: [74.8723, 31.6340],
    zoom: 12.2,
    maxFitZoom: 12.8,
    bounds: { latMin: 31.58, latMax: 31.69, lngMin: 74.81, lngMax: 74.94 },
  },
  bathinda: {
    label: "Bathinda", center: [74.945, 30.21], zoom: 12, maxFitZoom: 13,
    bounds: { latMin: 30.17, latMax: 30.25, lngMin: 74.9, lngMax: 74.99 },
  },
  fazilka: {
    label: "Fazilka", center: [74.027, 30.404], zoom: 12, maxFitZoom: 13,
    bounds: { latMin: 30.375, latMax: 30.43, lngMin: 74, lngMax: 74.055 },
  },
  jalandhar: {
    label: "Jalandhar", center: [75.575, 31.325], zoom: 12, maxFitZoom: 13,
    bounds: { latMin: 31.28, latMax: 31.37, lngMin: 75.52, lngMax: 75.63 },
  },
  punjab: {
    label: "All Punjab",
    center: [75.50, 31.05],
    zoom: 7.5,
    maxFitZoom: 9,
    bounds: { latMin: 29.50, latMax: 32.60, lngMin: 73.80, lngMax: 77.00 },
  },
};

export function filterMarkersByCity(markers, cityKey) {
  const preset = CITY_VIEW_PRESETS[cityKey];
  if (!preset) return markers;
  const { latMin, latMax, lngMin, lngMax } = preset.bounds;
  return markers.filter(
    ({ lat, lng }) => lat >= latMin && lat <= latMax && lng >= lngMin && lng <= lngMax
  );
}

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
      maxzoom: 15,
      paint: {
        "heatmap-weight": ["match", ["get", "priority"], "Critical", 1, "High", 0.78, "Medium", 0.52, 0.28],
        "heatmap-intensity": ["interpolate", ["linear"], ["zoom"], 6, 0.65, 11, 1.1, 13, 1.35, 15, 1.5],
        "heatmap-radius": ["interpolate", ["linear"], ["zoom"], 6, 10, 10, 20, 13, 28, 15, 34],
        "heatmap-color": [
          "interpolate",
          ["linear"],
          ["heatmap-density"],
          0, "rgba(16,185,129,0)",
          0.15, "#10b981",
          0.45, "#fbbf24",
          0.75, "#f97316",
          1, "#dc2626",
        ],
        "heatmap-opacity": ["interpolate", ["linear"], ["zoom"], 13.5, 0.92, 15, 0.25],
      },
    });
  }
  if (!map.getLayer(CIRCLES)) {
    const opacity = ["interpolate", ["linear"], ["zoom"], 12.2, 0, 13.5, 0.9];
    map.addLayer({
      id: CIRCLES,
      type: "circle",
      source: SOURCE,
      minzoom: 12,
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 12, 4, 14, 7],
        "circle-color": [
          "match",
          ["get", "priority"],
          "Critical", "#b91c1c",
          "High", "#f97316",
          "Medium", "#eab308",
          "#10b981",
        ],
        "circle-stroke-width": 1.5,
        "circle-stroke-color": "#fff",
        "circle-stroke-opacity": opacity,
        "circle-opacity": opacity,
      },
    });
  }
}
