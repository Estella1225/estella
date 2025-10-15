import React, { useEffect, useState } from "react";
import { MapContainer, TileLayer, Marker, Popup, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

const SAMPLE_FC = {
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      geometry: { type: "Point", coordinates: [104.9160, 11.5564] },
      properties: { name: "Royal Phnom Penh Eye Unit", level: "Tertiary", services: ["Cataract", "Retina"] }
    },
    {
      type: "Feature",
      geometry: { type: "Point", coordinates: [103.1990, 13.3660] },
      properties: { name: "Siem Reap Eye Clinic", level: "Secondary", services: ["Cataract"] }
    },
    {
      type: "Feature",
      geometry: { type: "Point", coordinates: [105.3188, 12.2500] },
      properties: { name: "Kampong Cham Vision Center", level: "Primary", services: ["Screening", "Refraction"] }
    },
    {
      type: "Feature",
      geometry: { type: "Point", coordinates: [106.0000, 13.1000] },
      properties: { name: "Kratie Provincial Hospital Eye Dept.", level: "Secondary", services: ["Cataract"] }
    },
  ],
};

const DEFAULT_CENTER = [12.5657, 104.991];
const DEFAULT_ZOOM = 6;

// 新: 级别到颜色的映射
const levelColor = (level) => {
  switch (level) {
    case "Primary": return "blue";
    case "Secondary": return "green";
    case "Tertiary": return "red";
    default: return "gray";
  }
};

// 新: 创建自定义 SVG 图标函数 (无额外依赖)
const createIcon = (level) => {
  let svg = '';
  const color = levelColor(level);
  const size = 24;  // 基础大小
  const scale = level === "Tertiary" ? 1.2 : level === "Secondary" ? 1.0 : 0.8;
  const viewBox = `0 0 ${size} ${size}`;

  switch (level) {
    case "Primary":  // 圆圈
      svg = `<circle cx="${size/2}" cy="${size/2}" r="${size/2 - 2}" fill="${color}" stroke="dark${color}" stroke-width="2"/>`;
      break;
    case "Secondary":  // 方形
      svg = `<rect x="2" y="2" width="${size-4}" height="${size-4}" fill="${color}" stroke="dark${color}" stroke-width="2"/>`;
      break;
    case "Tertiary":  // 星星
      svg = `<path d="M12 2 L15 9 H22 L17 13.5 L18 21 L12 17.5 L6 21 L7 13.5 L2 9 H9 Z" fill="${color}" stroke="dark${color}" stroke-width="1.5"/>`;
      break;
    default:  // 默认圆圈
      svg = `<circle cx="${size/2}" cy="${size/2}" r="${size/2 - 2}" fill="${color}" stroke="dark${color}" stroke-width="2"/>`;
  }

  return L.divIcon({
    className: "custom-marker",
    html: `<svg width="${size * scale}" height="${size * scale}" viewBox="${viewBox}">${svg}</svg>`,
    iconSize: [size * scale, size * scale],
    iconAnchor: [(size * scale)/2, (size * scale)/2],  // 锚点居中
    popupAnchor: [0, -(size * scale)/2],  // Popup 上方
  });
};

function FitToFeatures({ fc }) {
  const map = useMap();
  useEffect(() => {
    if (!fc?.features?.length) return;
    const pts = fc.features
      .filter((f) => f.geometry?.type === "Point")
      .map((f) => { const [lng, lat] = f.geometry.coordinates; return [lat, lng]; });
    if (pts.length) {
      const bounds = L.latLngBounds(pts);
      map.fitBounds(bounds.pad(0.2), { animate: true });
    }
  }, [fc, map]);
  return null;
}

// 新: 图例组件 (添加小 SVG 示例，类似截图)
function LegendControl() {
  return (
    <div className="leaflet-top leaflet-left" style={{ margin: '10px' }}>
      <div className="leaflet-control" style={{ background: 'white', padding: '8px', borderRadius: '4px', boxShadow: '0 1px 5px rgba(0,0,0,0.65)', fontSize: '12px' }}>
        <div style={{ fontWeight: 'bold', marginBottom: '4px' }}>Facility Levels</div>
        <div>
          Primary: Blue Circle
          <svg width="12" height="12" viewBox="0 0 24 24" style={{ verticalAlign: 'middle', marginLeft: '4px' }}>
            <circle cx="12" cy="12" r="10" fill="blue" />
          </svg>
        </div>
        <div>
          Secondary: Green Square
          <svg width="12" height="12" viewBox="0 0 24 24" style={{ verticalAlign: 'middle', marginLeft: '4px' }}>
            <rect x="2" y="2" width="20" height="20" fill="green" />
          </svg>
        </div>
        <div>
          Tertiary: Red Star
          <svg width="12" height="12" viewBox="0 0 24 24" style={{ verticalAlign: 'middle', marginLeft: '4px' }}>
            <path d="M12 2 L15 9 H22 L17 13.5 L18 21 L12 17.5 L6 21 L7 13.5 L2 9 H9 Z" fill="red" />
          </svg>
        </div>
      </div>
    </div>
  );
}

export default function FacilityMap({ country = "Cambodia" }) {
  const [features, setFeatures] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errMsg, setErrMsg] = useState("");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setErrMsg("");
    fetch(`/api/facilities?country=${encodeURIComponent(country)}`)
      .then((r) => {
        if (!r.ok) throw new Error(`${r.status} ${r.statusText}`);
        return r.json();
      })
      .then((json) => {
        if (cancelled) return;
        if (!json || json.type !== "FeatureCollection" || !Array.isArray(json.features)) {
          setFeatures(SAMPLE_FC);
        } else {
          setFeatures(json);
        }
      })
      .catch((e) => {
        if (!cancelled) {
          setErrMsg(e.message || "Failed to load facilities, using sample data.");
          setFeatures(SAMPLE_FC);  // 强制使用 sample 测试
        }
      })
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, [country]);

  // 新: 调试日志
  useEffect(() => {
    console.log("Features loaded:", features);
  }, [features]);

  return (
    <div style={{ position: "relative", width: "100%", height: "calc(100vh - 120px)" }}>
      <MapContainer center={DEFAULT_CENTER} zoom={DEFAULT_ZOOM} minZoom={3} maxZoom={18} scrollWheelZoom style={{ width: "100%", height: "100%", borderRadius: 16 }}>
        <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution='&copy; OpenStreetMap contributors' />

        <LegendControl />  {/* 图例 */}

        {features?.features?.map((f, idx) => {
          if (f.geometry?.type !== "Point") return null;
          const [lng, lat] = f.geometry.coordinates;
          const p = f.properties || {};
          return (
            <Marker key={idx} position={[lat, lng]} icon={createIcon(p.level || "Unknown")}>
              <Popup>
                <div style={{ fontSize: 12, lineHeight: 1.4 }}>
                  <div style={{ fontWeight: 600 }}>{p.name || "Unnamed Facility"}</div>
                  <div>Level: {p.level || "Unknown"}</div>
                  {Array.isArray(p.services) && p.services.length > 0 && <div>Services: {p.services.join(", ")}</div>}
                  <div>Lat/Lng: {lat.toFixed(4)}, {lng.toFixed(4)}</div>
                </div>
              </Popup>
            </Marker>
          );
        })}
        <FitToFeatures fc={features || SAMPLE_FC} />  {/* 如果 features null，用 sample */}
      </MapContainer>
      <div style={{ position: "absolute", top: 8, left: 8, background: "rgba(255,255,255,0.9)", borderRadius: 12, boxShadow: "0 2px 8px rgba(0,0,0,0.15)", padding: "6px 10px", fontSize: 12 }}>
        {loading ? "Loading facilities…" : errMsg ? `Note: ${errMsg}` : `${features?.features?.length ?? 0} facilities`}
      </div>
    </div>
  );
}