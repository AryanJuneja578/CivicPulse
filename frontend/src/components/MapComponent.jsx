import { useEffect, useRef } from "react";
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import { useTheme } from "../hooks/useTheme";

const getMarkerColor = (markerColor) => {
  if (markerColor === "red") return "#ef4444";
  if (markerColor === "yellow") return "#f59e0b";
  return "#10b981";
};

const MapComponent = ({ markers = [] }) => {
  const { isDark } = useTheme();

  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const markerRefs = useRef([]);
  const initialDark = useRef(isDark);

  useEffect(() => {
    const token = import.meta.env.VITE_MAPBOX_TOKEN;

    if (!token || !mapContainerRef.current) return;

    mapboxgl.accessToken = token;

    mapRef.current = new mapboxgl.Map({
      container: mapContainerRef.current,
      style: initialDark.current
        ? "mapbox://styles/mapbox/dark-v11"
        : "mapbox://styles/mapbox/streets-v12",
      center: [88.3639, 22.5726],
      zoom: 10,
    });

    mapRef.current.addControl(new mapboxgl.NavigationControl(), "top-right");

    return () => {
      markerRefs.current.forEach((marker) => marker.remove());
      markerRefs.current = [];

      if (mapRef.current) {
        mapRef.current.remove();
      }
    };
  }, []);

  useEffect(() => {
    if (!mapRef.current) return;

    mapRef.current.setStyle(
      isDark
        ? "mapbox://styles/mapbox/dark-v11"
        : "mapbox://styles/mapbox/streets-v12"
    );
  }, [isDark]);

  useEffect(() => {
    if (!mapRef.current) return;

    markerRefs.current.forEach((marker) => marker.remove());
    markerRefs.current = [];

    markers.forEach((marker) => {
      if (!marker.location?.lng || !marker.location?.lat) return;

      const markerElement = document.createElement("div");
      markerElement.className = "custom-map-marker";
      markerElement.style.backgroundColor = getMarkerColor(marker.markerColor);

      const popup = document.createElement("div");
      popup.className = "map-popup";
      const heading = document.createElement("h3");
      heading.textContent = marker.title;
      popup.append(heading);
      for (const [label, value] of Object.entries({
        ID: marker.complaintId, Status: marker.status, Urgency: marker.urgency,
        "AI Score": marker.aiScore + "/100", Department: marker.department,
        Address: marker.location?.address || "N/A",
      })) {
        const row = document.createElement("p");
        row.textContent = label + ": " + value;
        popup.append(row);
      }

      const mapMarker = new mapboxgl.Marker(markerElement)
        .setLngLat([marker.location.lng, marker.location.lat])
        .setPopup(new mapboxgl.Popup({ offset: 18 }).setDOMContent(popup))
        .addTo(mapRef.current);

      markerRefs.current.push(mapMarker);
    });

    const validMarkers = markers.filter(
      (marker) => marker.location?.lng && marker.location?.lat
    );

    if (validMarkers.length > 0) {
      const bounds = new mapboxgl.LngLatBounds();

      validMarkers.forEach((marker) => {
        bounds.extend([marker.location.lng, marker.location.lat]);
      });

      mapRef.current.fitBounds(bounds, {
        padding: 80,
        maxZoom: 13,
      });
    }
  }, [markers, isDark]);

  const token = import.meta.env.VITE_MAPBOX_TOKEN;

  if (!token) {
    return (
      <div className="map-token-missing">
        <h3>Mapbox token missing</h3>
        <p>
          Add <b>VITE_MAPBOX_TOKEN</b> in frontend/.env to show the map.
        </p>
      </div>
    );
  }

  return <div ref={mapContainerRef} className="map-container"></div>;
};

export default MapComponent;