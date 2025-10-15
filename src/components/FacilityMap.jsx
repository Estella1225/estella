import React, { useEffect, useMemo, useState } from "react";
import { MapContainer, Marker, TileLayer, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import FacilityModal from "./FacilityModal";
import { COUNTRY_OPTIONS, findCountryByCode } from "../shared/countries";

const SAMPLE_BY_COUNTRY = {
  Cambodia: {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        geometry: { type: "Point", coordinates: [104.916, 11.5564] },
        properties: {
          name: "Royal Phnom Penh Eye Unit",
          level: "Tertiary",
          services: ["Cataract", "Retina"],
          location: "Phnom Penh, Cambodia",
        },
      },
      {
        type: "Feature",
        geometry: { type: "Point", coordinates: [103.199, 13.366] },
        properties: {
          name: "Siem Reap Eye Clinic",
          level: "Secondary",
          services: ["Cataract"],
          location: "Siem Reap, Cambodia",
        },
      },
      {
        type: "Feature",
        geometry: { type: "Point", coordinates: [105.3188, 12.25] },
        properties: {
          name: "Kampong Cham Vision Center",
          level: "Primary",
          services: ["Screening", "Refraction"],
          location: "Kampong Cham, Cambodia",
        },
      },
      {
        type: "Feature",
        geometry: { type: "Point", coordinates: [106.0, 13.1] },
        properties: {
          name: "Kratie Provincial Hospital Eye Dept.",
          level: "Secondary",
          services: ["Cataract"],
          location: "Kratie, Cambodia",
        },
      },
    ],
  },
  Bangladesh: {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        geometry: { type: "Point", coordinates: [90.4125, 23.8103] },
        properties: {
          name: "Dhaka Eye Hospital",
          level: "Tertiary",
          services: ["Cataract", "Retina", "Glaucoma"],
          location: "Dhaka, Bangladesh",
        },
      },
      {
        type: "Feature",
        geometry: { type: "Point", coordinates: [91.7832, 22.3569] },
        properties: {
          name: "Chittagong Vision Centre",
          level: "Primary",
          services: ["Screening", "Refraction"],
          location: "Chattogram, Bangladesh",
        },
      },
    ],
  },
  Ethiopia: {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        geometry: { type: "Point", coordinates: [38.7578, 8.9806] },
        properties: {
          name: "Addis Ababa Eye Care Center",
          level: "Secondary",
          services: ["Cataract", "Glaucoma"],
          location: "Addis Ababa, Ethiopia",
        },
      },
    ],
  },
  Kenya: {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        geometry: { type: "Point", coordinates: [36.8219, -1.2921] },
        properties: {
          name: "Nairobi National Eye Hospital",
          level: "Tertiary",
          services: ["Cataract", "Retina", "Glaucoma"],
          location: "Nairobi, Kenya",
        },
      },
    ],
  },
  Nigeria: {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        geometry: { type: "Point", coordinates: [7.3986, 9.0765] },
        properties: {
          name: "Abuja Eye Centre",
          level: "Secondary",
          services: ["Cataract", "Glaucoma"],
          location: "Abuja, Nigeria",
        },
      },
    ],
  },
};

const DEFAULT_CENTER = [15, 30];
const DEFAULT_ZOOM = 3;

const levelColor = (level) => {
  switch (level) {
    case "Primary":
      return "blue";
    case "Secondary":
      return "green";
    case "Tertiary":
      return "red";
    default:
      return "gray";
  }
};

const createIcon = (level) => {
  const color = levelColor(level);
  const size = 24;
  const scale =
    level === "Tertiary" ? 1.2 : level === "Secondary" ? 1.0 : 0.8;
  const viewBox = `0 0 ${size} ${size}`;
  let svg;
  if (level === "Primary") {
    svg = `<circle cx="${size / 2}" cy="${size / 2}" r="${
      size / 2 - 2
    }" fill="${color}" stroke="dark${color}" stroke-width="2"/>`;
  } else if (level === "Secondary") {
    svg = `<rect x="2" y="2" width="${size - 4}" height="${
      size - 4
    }" fill="${color}" stroke="dark${color}" stroke-width="2"/>`;
  } else if (level === "Tertiary") {
    svg =
      '<path d="M12 2 L15 9 H22 L17 13.5 L18 21 L12 17.5 L6 21 L7 13.5 L2 9 H9 Z" fill="' +
      color +
      `" stroke="dark${color}" stroke-width="1.5"/>`;
  } else {
    svg = `<circle cx="${size / 2}" cy="${size / 2}" r="${
      size / 2 - 2
    }" fill="${color}" stroke="dark${color}" stroke-width="2"/>`;
  }
  return L.divIcon({
    className: "custom-marker",
    html: `<svg width="${size * scale}" height="${size * scale}" viewBox="${viewBox}">${svg}</svg>`,
    iconSize: [size * scale, size * scale],
    iconAnchor: [size * scale * 0.5, size * scale * 0.5],
    popupAnchor: [0, -size * scale * 0.5],
  });
};

function FitToFeatures({ features }) {
  const map = useMap();
  useEffect(() => {
    if (!Array.isArray(features) || !features.length) return;
    const points = features
      .filter((feature) => feature.geometry?.type === "Point")
      .map((feature) => {
        const [lng, lat] = feature.geometry.coordinates;
        return [lat, lng];
      });
    if (points.length) {
      const bounds = L.latLngBounds(points);
      map.fitBounds(bounds.pad(0.2), { animate: true });
    }
  }, [features, map]);
  return null;
}

const toFacility = (properties, lat, lng) => ({
  name: properties?.name || "Unknown facility",
  category: properties?.level || properties?.category || "Unclassified",
  services: Array.isArray(properties?.services)
    ? properties.services
    : (properties?.services_provided || properties?.service_list || "")
        .toString()
        .split(/[|,;]\s*/)
        .filter(Boolean),
  location:
    properties?.location ||
    (lat != null && lng != null
      ? `${lat.toFixed(4)}, ${lng.toFixed(4)}`
      : "Unknown"),
});

function LegendControl() {
  return (
    <div className="leaflet-top leaflet-right" style={{ margin: "10px", zIndex: 1000 }}>
      <div
        className="leaflet-control"
        style={{
          background: "white",
          padding: "8px",
          borderRadius: "4px",
          boxShadow: "0 1px 5px rgba(0,0,0,0.65)",
          fontSize: "12px",
        }}
      >
        <div style={{ fontWeight: "bold", marginBottom: "4px" }}>Facility Levels</div>
        <div>
          Primary: Blue Circle{" "}
          <svg
            width="12"
            height="12"
            viewBox="0 0 24 24"
            style={{ verticalAlign: "middle", marginLeft: 4 }}
          >
            <circle cx="12" cy="12" r="10" fill="blue" />
          </svg>
        </div>
        <div>
          Secondary: Green Square{" "}
          <svg
            width="12"
            height="12"
            viewBox="0 0 24 24"
            style={{ verticalAlign: "middle", marginLeft: 4 }}
          >
            <rect x="2" y="2" width="20" height="20" fill="green" />
          </svg>
        </div>
        <div>
          Tertiary: Red Star{" "}
          <svg
            width="12"
            height="12"
            viewBox="0 0 24 24"
            style={{ verticalAlign: "middle", marginLeft: 4 }}
          >
            <path
              d="M12 2 L15 9 H22 L17 13.5 L18 21 L12 17.5 L6 21 L7 13.5 L2 9 H9 Z"
              fill="red"
            />
          </svg>
        </div>
      </div>
    </div>
  );
}

function buildFeaturesFromCollection(collection, countryName) {
  const features = Array.isArray(collection?.features) ? collection.features : [];
  return features.map((feature, index) => {
    return {
      type: "Feature",
      geometry: feature.geometry,
      properties: {
        ...feature.properties,
        id: feature.properties?.id || `${countryName}_${index}`,
        country: countryName,
      },
    };
  });
}

export default function FacilityMap({ countryCode = "KHM" }) {
  const countryMeta = useMemo(
    () => findCountryByCode(countryCode) || COUNTRY_OPTIONS[0],
    [countryCode]
  );
  const countryName = countryMeta?.label || countryCode;
  const [features, setFeatures] = useState([]);
  const [loading, setLoading] = useState(true);
  const [note, setNote] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const fallbackCollection =
      SAMPLE_BY_COUNTRY[countryName] || { type: "FeatureCollection", features: [] };
    const fallbackFeatures = buildFeaturesFromCollection(fallbackCollection, countryName);

    const loadFacilities = async () => {
      setLoading(true);
      setNote("");
      setModalOpen(false);
      setSelected(null);
      try {
        const response = await fetch(
          `/api/facilities?country=${encodeURIComponent(countryName)}`
        );
        if (!response.ok) {
          throw new Error(`${response.status} ${response.statusText}`);
        }
        const json = await response.json();
        if (cancelled) return;
        if (
          !json ||
          json.type !== "FeatureCollection" ||
          !Array.isArray(json.features)
        ) {
          setFeatures(fallbackFeatures);
          setNote("Showing sample data until the facilities API is available.");
          return;
        }
        const nextFeatures = buildFeaturesFromCollection(json, countryName);
        setFeatures(nextFeatures);
        if (!nextFeatures.length) {
          setNote("No facilities returned by the API.");
        }
      } catch (error) {
        if (cancelled) return;
        console.error("Failed to load facilities:", error);
        setFeatures(fallbackFeatures);
        setNote("Showing sample data until the facilities API is available.");
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadFacilities();
    return () => {
      cancelled = true;
    };
  }, [countryName]);

  const handleMarkerClick = (feature) => {
    const [lng, lat] = feature.geometry.coordinates;
    const facility = toFacility(feature.properties, lat, lng);
    setSelected(facility);
    setModalOpen(true);
  };

  return (
    <div style={{ position: "relative", width: "100%", height: "calc(100vh - 160px)" }}>
      <MapContainer
        center={DEFAULT_CENTER}
        zoom={DEFAULT_ZOOM}
        minZoom={3}
        maxZoom={18}
        scrollWheelZoom
        style={{ width: "100%", height: "100%", borderRadius: 16 }}
      >
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution="&copy; OpenStreetMap contributors"
        />

        <LegendControl />

        {features.map((feature) => {
          if (feature.geometry?.type !== "Point") return null;
          const [lng, lat] = feature.geometry.coordinates;
          return (
            <Marker
              key={feature.properties?.id || `${lng}_${lat}`}
              position={[lat, lng]}
              icon={createIcon(feature.properties?.level || "Unknown")}
              eventHandlers={{ click: () => handleMarkerClick(feature) }}
            />
          );
        })}

        <FitToFeatures features={features} />
      </MapContainer>

      <div
        style={{
          position: "absolute",
          top: 12,
          left: 12,
          background: "rgba(255,255,255,0.92)",
          borderRadius: 12,
          boxShadow: "0 2px 8px rgba(0,0,0,0.15)",
          padding: "8px 12px",
          fontSize: 12,
        }}
      >
        {loading
          ? `Loading facilities for ${countryName}...`
          : note || `${features.length} facilities in ${countryName}`}
      </div>

      <FacilityModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        facility={selected}
      />
    </div>
  );
}
