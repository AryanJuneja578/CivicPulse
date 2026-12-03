import { schedulePageLoad } from "../utils/schedulePageLoad";
import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, MapPinned, RefreshCw, Search } from "lucide-react";
import { getPublicHeatmapData } from "../services/heatmapService";
import MapComponent from "../components/MapComponent";
import HeatmapLegend from "../components/HeatmapLegend";
import Loader from "../components/Loader";
import { CITY_VIEW_PRESETS, filterMarkersByCity } from "../utils/complaintMap";

const areaName = ({ lat, lng }) => `Area ${lat.toFixed(2)}, ${lng.toFixed(2)}`;

function summarizeAreas(markers) {
  const areas = new Map();
  for (const marker of markers) {
    const zoneName = areaName(marker);
    const zone = areas.get(zoneName) || { zoneName, count: 0, high: 0 };
    zone.count++;
    if (marker.priority === "High" || marker.priority === "Critical") zone.high++;
    areas.set(zoneName, zone);
  }
  return Array.from(areas.values(), (zone) => ({
    ...zone,
    heatLevel: zone.high >= 3 || zone.count >= 8 ? "Red" : zone.high > 0 || zone.count >= 4 ? "Yellow" : "Green",
  })).sort((a, b) => b.count - a.count);
}

const MapView = () => {
  const [markers, setMarkers] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [keyword, setKeyword] = useState("");
  const [selectedCity, setSelectedCity] = useState("patiala");
  const [citySelectionTick, setCitySelectionTick] = useState(0);

  const fetchHeatmap = async () => {
    setLoading(true);
    setError("");

    try {
      const data = await getPublicHeatmapData();
      setMarkers(data.markers);
    } catch {
      setError("Complaint locations could not be loaded. Refresh to try again.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    return schedulePageLoad(fetchHeatmap);
  }, []);

  const cityMarkers = useMemo(
    () => filterMarkersByCity(markers, selectedCity),
    [markers, selectedCity]
  );
  const zones = useMemo(() => summarizeAreas(cityMarkers), [cityMarkers]);
  const search = keyword.trim().toLowerCase();
  const filteredMarkers = useMemo(() => cityMarkers.filter((marker) =>
    [marker.id, marker.category, marker.status, areaName(marker)].some((value) =>
      value.toLowerCase().includes(search))), [cityMarkers, search]);

  const handleCityChange = (event) => {
    setSelectedCity(event.target.value);
    setCitySelectionTick((tick) => tick + 1);
  };

  const redZones = zones.filter((zone) => zone.heatLevel === "Red").length;
  const yellowZones = zones.filter((zone) => zone.heatLevel === "Yellow").length;
  const greenZones = zones.filter((zone) => zone.heatLevel === "Green").length;

  if (loading) {
    return <Loader text="Loading public heatmap..." />;
  }

  return (
    <main className="map-page">
      <section className="map-header">
        <div>
          <span>Public Civic Heatmap</span>
          <h1>Live Civic Issue Map</h1>
          <p>
            Explore complaint hotspots weighted by priority. Zoom in and select
            a point to see its complaint ID, category, and status.
          </p>
        </div>

        <button className="secondary-action-btn" onClick={fetchHeatmap}>
          <RefreshCw size={18} />
          Refresh
        </button>
      </section>

      {error && <p role="alert">{error}</p>}
      {!error && <>
      <section className="map-summary-grid">
        <div className="map-summary-card red-zone-card">
          <strong>{redZones}</strong>
          <span>Red Zones</span>
        </div>

        <div className="map-summary-card yellow-zone-card">
          <strong>{yellowZones}</strong>
          <span>Yellow Zones</span>
        </div>

        <div className="map-summary-card green-zone-card">
          <strong>{greenZones}</strong>
          <span>Green Zones</span>
        </div>

        <div className="map-summary-card">
          <strong>{cityMarkers.length}</strong>
          <span>Total Markers</span>
        </div>
      </section>

      <section className="map-toolbar">
        <div className="search-box">
          <Search size={18} />
          <input
            type="text"
            aria-label="Search complaints or map areas"
            placeholder="Search by ID, category, status, or area"
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
          />
        </div>

        <select
          aria-label="Select city view"
          value={selectedCity}
          onChange={handleCityChange}
        >
          {Object.entries(CITY_VIEW_PRESETS).map(([key, preset]) => (
            <option key={key} value={key}>
              {preset.label}
            </option>
          ))}
        </select>
      </section>

      <section className="map-layout">
        <div className="map-card">
          <MapComponent
            markers={filteredMarkers}
            selectedCity={selectedCity}
            citySelectionTick={citySelectionTick}
            emptyMessage={cityMarkers.length
              ? "No complaints match your search." : "No complaints in this area yet"}
          />
        </div>

        <aside className="map-side">
          <HeatmapLegend />

          <div className="zone-list-card">
            <h3>Area Zones</h3>

            {zones.length === 0 ? (
              <div className="zone-empty">
                <AlertTriangle size={24} />
                <p>No zone data yet. Submit complaints with location.</p>
              </div>
            ) : (
              <div className="zone-list">
                {zones.slice(0, 8).map((zone) => (
                  <div className="zone-item" key={zone.zoneName}>
                    <div>
                      <h4>{zone.zoneName}</h4>
                      <p>{zone.count} {zone.count === 1 ? "report" : "reports"}</p>
                    </div>

                    <span className={`zone-pill zone-${zone.heatLevel.toLowerCase()}`}>
                      {zone.heatLevel}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      </section>

      <section className="marker-list-section">
        <h2>
          <MapPinned size={24} />
          Located complaints
        </h2>

        {filteredMarkers.length === 0 ? (
          <p className="marker-empty">No markers found.</p>
        ) : (
          <div className="marker-list-grid">
            {filteredMarkers.slice(0, 12).map((marker) => (
              <div className="marker-card" key={marker.id}>
                <h3>{marker.id}</h3>
                <p>{marker.category} · {marker.status}</p>
              </div>
            ))}
          </div>
        )}
      </section>
      </>}
    </main>
  );
};

export default MapView;
