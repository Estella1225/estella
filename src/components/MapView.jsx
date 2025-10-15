import React, { useEffect, useMemo, useState } from "react";
import "leaflet/dist/leaflet.css";
import { MapContainer, TileLayer, GeoJSON, useMap } from "react-leaflet";
import FacilityModal from "./FacilityModal";
import { normalizeFacilityProps } from "../adapters";

// Helper to fit bounds after data loads
function FitBounds({ geojson }) {
  const map = useMap();
  useEffect(() => {
    if (!geojson) return;
    try {
      const layer = new L.GeoJSON(geojson);
      const b = layer.getBounds();
      if (b.isValid()) map.fitBounds(b, { padding: [30, 30] });
    } catch {}
  }, [geojson, map]);
  return null;
}

export default function MapView() {
  const [fc, setFc] = useState(null);               // FeatureCollection
  const [selected, setSelected] = useState(null);   // normalized props for modal
  const [open, setOpen] = useState(false);

  useEffect(() => {
    fetch("/data/facilities.geojson")
      .then(r => r.json())
      .then(setFc)
      .catch(console.error);
  }, []);

  const pointStyle = useMemo(() => ({
    radius: 6, weight: 2, color: "#0b6efd", fillColor: "#cfe2ff", fillOpacity: 0.9
  }), []);

  return (
    <>
      <MapContainer
        id="map"
        center={[-1.2921, 36.8219]}
        zoom={6}
        scrollWheelZoom
        style={{ height: "100vh", width: "100%" }}
      >
        <TileLayer
          attribution='&copy; OpenStreetMap'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {fc && (
          <GeoJSON
            data={fc}
            pointToLayer={(feature, latlng) => L.circleMarker(latlng, pointStyle)}
            onEachFeature={(feature, layer) => {
              const props = normalizeFacilityProps(feature.properties || {});
              layer.bindTooltip(props.name);
              layer.on("click", () => {
                setSelected(props);
                setOpen(true);
              });
            }}
          />
        )}
        <FitBounds geojson={fc} />
      </MapContainer>

      <FacilityModal open={open} onClose={()=>setOpen(false)} facility={selected} />
    </>
  );
}
