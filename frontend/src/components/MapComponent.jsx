import { useEffect, useMemo, useRef, useState } from "react";
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import { useTheme } from "../hooks/useTheme";
import {
  addComplaintLayers,
  CIRCLES,
  CITY_VIEW_PRESETS,
  DEFAULT_CENTER,
  DEFAULT_ZOOM,
  SOURCE,
  toGeoJSON,
} from "../utils/complaintMap";

const token = import.meta.env.VITE_MAPBOX_TOKEN?.trim();
const missingToken = "Map unavailable: VITE_MAPBOX_TOKEN is not configured";
let warnedAboutToken = false;

export default function MapComponent({
  markers,
  emptyMessage,
  selectedCity = "patiala",
  citySelectionTick = 0,
}) {
  const { isDark } = useTheme();
  const style = isDark ? "mapbox://styles/mapbox/dark-v11" : "mapbox://styles/mapbox/streets-v12";
  const data = useMemo(() => toGeoJSON(markers), [markers]);
  const container = useRef(null);
  const mapRef = useRef(null);
  const popupRef = useRef(null);
  const currentStyle = useRef(style);
  const latestData = useRef(data);
  const [mapError, setMapError] = useState("");

  useEffect(() => {
    if (!token) {
      if (!warnedAboutToken) console.warn(missingToken);
      warnedAboutToken = true;
      return;
    }

    let map;
    try {
      map = new mapboxgl.Map({
        container: container.current,
        accessToken: token,
        style: currentStyle.current,
        center: DEFAULT_CENTER,
        zoom: DEFAULT_ZOOM,
      });
    } catch {
      // Mapbox reports WebGL initialization failures synchronously, before listeners can be attached.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setMapError("Map unavailable. Check that this browser supports WebGL.");
      return;
    }

    mapRef.current = map;
    map.addControl(new mapboxgl.NavigationControl(), "top-right");
    map.on("style.load", () => {
      addComplaintLayers(map, latestData.current);
      setMapError("");
    });
    map.on("error", ({ error }) => {
      if (error?.status === 401 || error?.status === 403) {
        setMapError("Map unavailable. Check the Mapbox token and its allowed URLs.");
      }
    });
    map.on("click", CIRCLES, ({ features, lngLat }) => {
      if (!features?.length) return;
      const { id, category, status } = features[0].properties;
      popupRef.current?.remove();
      popupRef.current = new mapboxgl.Popup({ offset: 10 })
        .setLngLat(lngLat)
        .setText([id, category, status].join(" · "))
        .addTo(map);
    });
    map.on("mouseenter", CIRCLES, () => { map.getCanvas().style.cursor = "pointer"; });
    map.on("mouseleave", CIRCLES, () => { map.getCanvas().style.cursor = ""; });

    return () => {
      popupRef.current?.remove();
      popupRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (currentStyle.current !== style) {
      currentStyle.current = style;
      mapRef.current?.setStyle(style, { diff: false });
    }
  }, [style]);

  useEffect(() => {
    latestData.current = data;
    const map = mapRef.current;
    if (!map) return;
    popupRef.current?.remove();
    map.getSource(SOURCE)?.setData(data);
  }, [data]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || citySelectionTick === 0) return;
    const preset = CITY_VIEW_PRESETS[selectedCity];
    if (selectedCity === "patiala") {
      map.jumpTo({ center: DEFAULT_CENTER, zoom: DEFAULT_ZOOM });
      return;
    }
    if (latestData.current.features.length) {
      const bounds = new mapboxgl.LngLatBounds();
      latestData.current.features.forEach(({ geometry }) => bounds.extend(geometry.coordinates));
      map.fitBounds(bounds, {
        padding: 48,
        maxZoom: preset?.maxFitZoom || 12.5,
        duration: 400,
      });
    } else if (preset) {
      map.jumpTo({ center: preset.center, zoom: preset.zoom });
    }
  }, [selectedCity, citySelectionTick]);

  if (!token) return <div className="map-token-missing" role="status">{missingToken}</div>;

  return (
    <>
      <div ref={container} className="map-container" aria-label="Complaint heatmap" />
      {(mapError || !markers.length) && (
        <p className="map-notice" role="status">{mapError || emptyMessage}</p>
      )}
    </>
  );
}
