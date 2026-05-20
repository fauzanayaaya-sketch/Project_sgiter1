// =====================================================
// WEBGIS EVAKUASI LONGSOR KULON PROGO - PRO TEMPLATE
// Struktur folder tetap: index.html, style.css, script.js, geojson/
// =====================================================

const $ = (id) => document.getElementById(id);
const studyBounds = L.latLngBounds([[-7.61, 110.10], [-7.86, 110.29]]);
let lastUserLocation = null;
let hazardGeoJsonLayer = null;
let emergencyMode = false;
const reports = [];
const searchable = [];

const map = L.map("map", {
  center: [-7.72, 110.19],
  zoom: 12,
  zoomControl: true,
});

const baseOSM = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 19,
  attribution: "© OpenStreetMap contributors",
}).addTo(map);

const baseLight = L.tileLayer("https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png", {
  maxZoom: 19,
  attribution: "© OpenStreetMap © CARTO",
});

const baseTopo = L.tileLayer("https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png", {
  maxZoom: 17,
  attribution: "© OpenTopoMap contributors",
});

const baseSatellite = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
  maxZoom: 19,
  attribution: "Tiles © Esri",
});

L.control.layers({
  "OpenStreetMap": baseOSM,
  "Peta Terang": baseLight,
  "Topografi": baseTopo,
  "Citra Satelit": baseSatellite,
}, null, { collapsed: true, position: "topright" }).addTo(map);

// -------------------------------
// Layer Group
// -------------------------------
const boundaryLayer = L.layerGroup().addTo(map);
const hazardLayer = L.layerGroup().addTo(map);
const settlementLayer = L.layerGroup().addTo(map);
const facilityLayer = L.layerGroup().addTo(map);
const shelterLayer = L.layerGroup().addTo(map);
const routeLayer = L.layerGroup().addTo(map);
const reportLayer = L.layerGroup().addTo(map);
const customRouteLayer = L.layerGroup().addTo(map);
const userLayer = L.layerGroup().addTo(map);

const layerControls = [
  ["layerBoundary", boundaryLayer],
  ["layerHazard", hazardLayer],
  ["layerSettlement", settlementLayer],
  ["layerFacility", facilityLayer],
  ["layerShelter", shelterLayer],
  ["layerRoute", routeLayer],
  ["layerReport", reportLayer],
];

function createPopup(title, attrs) {
  const rows = Object.entries(attrs)
    .map(([key, value]) => `<tr><td>${key}</td><td>${value}</td></tr>`)
    .join("");
  return `<h3 class="popup-title">${title}</h3><table class="popup-table">${rows}</table>`;
}

function updateSelectedInfo(title, attrs) {
  const rows = Object.entries(attrs)
    .map(([key, value]) => `<tr><td>${key}</td><td>${value}</td></tr>`)
    .join("");
  $("selectedInfo").innerHTML = `<b style="display:block;color:#006b68;margin-bottom:6px;">${title}</b><table>${rows}</table>`;
}

function bindInfo(layer, title, attrs) {
  layer.bindPopup(createPopup(title, attrs));
  layer.on("click", () => updateSelectedInfo(title, attrs));
  return layer;
}

function addSearch(name, layer, coord) {
  searchable.push({ name: name.toLowerCase(), layer, coord });
}

function distanceKm(a, b) {
  const R = 6371;
  const dLat = (b[0] - a[0]) * Math.PI / 180;
  const dLon = (b[1] - a[1]) * Math.PI / 180;
  const lat1 = a[0] * Math.PI / 180;
  const lat2 = b[0] * Math.PI / 180;
  const x = Math.sin(dLat / 2) ** 2 + Math.sin(dLon / 2) ** 2 * Math.cos(lat1) * Math.cos(lat2);
  return 2 * R * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

// -------------------------------
// Placeholder batas wilayah
// Nanti bisa diganti dengan batas_administrasi.geojson
// -------------------------------
const koridorStudi = [
  [-7.620, 110.125], [-7.620, 110.268], [-7.685, 110.275],
  [-7.800, 110.250], [-7.802, 110.135], [-7.720, 110.115], [-7.620, 110.125]
];

bindInfo(L.polygon(koridorStudi, {
  color: "#006b68", weight: 3, fillColor: "#006b68", fillOpacity: 0.04,
}), "Batas Koridor Studi", {
  "Status data": "Placeholder",
  "Wilayah": "Girimulyo – Samigaluh – Kalibawang",
  "Catatan": "Ganti dengan batas administrasi final jika sudah ada.",
}).addTo(boundaryLayer);

// -------------------------------
// Load GeoJSON kerawanan aktual
// -------------------------------
function hazardClass(gridcode) {
  const code = Number(gridcode);
  if (code >= 4) return { label: "Gridcode 4 / Sangat tinggi", color: "#dc2626", fill: "#ef4444", opacity: 0.56 };
  if (code === 3) return { label: "Gridcode 3 / Tinggi", color: "#ea580c", fill: "#f97316", opacity: 0.45 };
  if (code === 2) return { label: "Gridcode 2 / Sedang", color: "#ca8a04", fill: "#facc15", opacity: 0.34 };
  return { label: "Gridcode 1 / Rendah", color: "#15803d", fill: "#22c55e", opacity: 0.26 };
}

function styleHazard(feature) {
  const cls = hazardClass(feature.properties.gridcode);
  return {
    color: cls.color,
    fillColor: cls.fill,
    fillOpacity: cls.opacity,
    weight: 0.55,
  };
}

fetch("geojson/zona_kerawanan_longsor.geojson")
  .then((response) => {
    if (!response.ok) throw new Error(`GeoJSON tidak ditemukan. Status: ${response.status}`);
    return response.json();
  })
  .then((data) => {
    hazardGeoJsonLayer = L.geoJSON(data, {
      style: styleHazard,
      onEachFeature: (feature, layer) => {
        const props = feature.properties || {};
        const cls = hazardClass(props.gridcode);
        bindInfo(layer, "Zona Kerawanan Longsor", {
          "FID": props.FID ?? "-",
          "ID": props.Id ?? "-",
          "Gridcode": props.gridcode ?? "-",
          "Interpretasi": `<span class="tag">${cls.label}</span>`,
          "Sumber": "GeoJSON hasil pengolahan",
        });
      },
    }).addTo(hazardLayer);

    const count = data.features?.length || 0;
    $("hazardCount").textContent = count.toLocaleString("id-ID");
    $("dataStatus").textContent = `Zona kerawanan berhasil dimuat: ${count.toLocaleString("id-ID")} fitur polygon.`;

    if (hazardGeoJsonLayer.getBounds().isValid()) {
      map.fitBounds(hazardGeoJsonLayer.getBounds(), { padding: [24, 24] });
    }
  })
  .catch((error) => {
    console.error(error);
    $("dataStatus").textContent = "GeoJSON belum termuat. Jalankan dengan Live Server dan cek folder geojson.";
    $("hazardCount").textContent = "0";
  });

// -------------------------------
// Data demo untuk titik, fasilitas, dan jalur
// -------------------------------
const nodes = {
  samigaluh: [-7.655, 110.155],
  girimulyo: [-7.745, 110.150],
  kalibawang: [-7.675, 110.255],
  shelterSamigaluh: [-7.648, 110.165],
  shelterGirimulyo: [-7.755, 110.145],
  shelterKalibawang: [-7.665, 110.265],
};

const settlements = [
  { name: "Permukiman Samigaluh", coord: nodes.samigaluh, wilayah: "Samigaluh" },
  { name: "Permukiman Girimulyo", coord: nodes.girimulyo, wilayah: "Girimulyo" },
  { name: "Permukiman Kalibawang", coord: nodes.kalibawang, wilayah: "Kalibawang" },
];

settlements.forEach((item) => {
  const marker = bindInfo(L.circleMarker(item.coord, {
    radius: 8, color: "#ffffff", weight: 2, fillColor: "#9a5b22", fillOpacity: 0.95,
  }), item.name, {
    "Jenis": "Permukiman terdampak demo",
    "Wilayah": item.wilayah,
    "Status": "Perlu diganti dengan GeoJSON permukiman final",
  }).addTo(settlementLayer);
  addSearch(item.name, marker, item.coord);
  addSearch(item.wilayah, marker, item.coord);
});

const facilityIcon = L.divIcon({
  className: "facility-icon",
  html: `<div style="background:#2563eb;color:#fff;width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;border:3px solid #fff;box-shadow:0 3px 10px rgba(0,0,0,.28);font-weight:900;font-size:12px;">F</div>`,
  iconSize: [28, 28], iconAnchor: [14, 14],
});

const shelterIcon = L.divIcon({
  className: "shelter-icon",
  html: `<div style="background:#16a34a;color:#fff;width:32px;height:32px;border-radius:50%;display:flex;align-items:center;justify-content:center;border:3px solid #fff;box-shadow:0 3px 10px rgba(0,0,0,.28);font-weight:900;font-size:13px;">T</div>`,
  iconSize: [32, 32], iconAnchor: [16, 16],
});

const shelters = {
  samigaluh: { name: "Titik Kumpul Samigaluh", coord: nodes.shelterSamigaluh },
  girimulyo: { name: "Titik Kumpul Girimulyo", coord: nodes.shelterGirimulyo },
  kalibawang: { name: "Titik Kumpul Kalibawang", coord: nodes.shelterKalibawang },
};

Object.values(shelters).forEach((item) => {
  const f = bindInfo(L.marker(item.coord, { icon: facilityIcon }), `Fasilitas Umum - ${item.name.replace("Titik Kumpul ", "")}`, {
    "Jenis": "Fasilitas umum demo",
    "Fungsi": "Kandidat titik kumpul",
    "Catatan": "Ganti dengan fasilitas_umum.geojson jika sudah ada",
  }).addTo(facilityLayer);

  const s = bindInfo(L.marker(item.coord, { icon: shelterIcon }), item.name, {
    "Status": `<span class="tag">Kandidat</span>`,
    "Kelayakan": "Belum tervalidasi lapangan",
    "Catatan": "Perlu cek kapasitas, keamanan, dan aksesibilitas",
  }).addTo(shelterLayer);

  addSearch(item.name, s, item.coord);
});

const routeData = [
  { name: "Jalur Utama Samigaluh", coords: [nodes.samigaluh, [-7.650, 110.160], nodes.shelterSamigaluh], type: "Utama" },
  { name: "Jalur Utama Girimulyo", coords: [nodes.girimulyo, [-7.750, 110.148], nodes.shelterGirimulyo], type: "Utama" },
  { name: "Jalur Alternatif Kalibawang", coords: [nodes.kalibawang, [-7.670, 110.260], nodes.shelterKalibawang], type: "Alternatif" },
];

routeData.forEach((route) => {
  bindInfo(L.polyline(route.coords, {
    color: route.type === "Utama" ? "#f28c28" : "#7c3aed",
    weight: route.type === "Utama" ? 5 : 4,
    opacity: 0.95,
    dashArray: route.type === "Alternatif" ? "8 8" : null,
  }), route.name, {
    "Tipe": route.type,
    "Status": "Rute demo",
    "Catatan": "Ganti dengan jalur_evakuasi.geojson final",
  }).addTo(routeLayer);
});

// -------------------------------
// Controls
// -------------------------------
function setLayerState(inputId, layer, show) {
  $(inputId).checked = show;
  if (show && !map.hasLayer(layer)) layer.addTo(map);
  if (!show && map.hasLayer(layer)) map.removeLayer(layer);
}

layerControls.forEach(([inputId, layer]) => {
  $(inputId).addEventListener("change", (event) => {
    if (event.target.checked) layer.addTo(map);
    else map.removeLayer(layer);
  });
});

function fitStudy() { map.fitBounds(studyBounds, { padding: [24, 24] }); }
function fitHazard() {
  if (hazardGeoJsonLayer && hazardGeoJsonLayer.getBounds().isValid()) {
    map.fitBounds(hazardGeoJsonLayer.getBounds(), { padding: [24, 24] });
  } else {
    alert("Layer kerawanan belum termuat. Jalankan melalui Live Server dan cek nama file GeoJSON.");
  }
}

$("fitStudyBtn").addEventListener("click", fitStudy);
$("fitHazardBtn").addEventListener("click", fitHazard);
$("resetMapBtn").addEventListener("click", () => {
  layerControls.forEach(([id, layer]) => setLayerState(id, layer, true));
  customRouteLayer.clearLayers();
  userLayer.clearLayers();
  fitHazard();
});

$("focusSelect").addEventListener("change", (event) => {
  const value = event.target.value;
  if (value === "all") return fitStudy();
  map.setView(nodes[value], 14);
});

function searchLocation() {
  const keyword = $("searchInput").value.toLowerCase().trim();
  if (!keyword) return alert("Masukkan kata kunci lokasi.");
  const item = searchable.find((x) => x.name.includes(keyword));
  if (!item) return alert("Lokasi belum tersedia. Coba: Samigaluh, Girimulyo, Kalibawang.");
  map.setView(item.coord, 14);
  setTimeout(() => item.layer.openPopup(), 250);
}
$("searchBtn").addEventListener("click", searchLocation);
$("searchInput").addEventListener("keydown", (event) => { if (event.key === "Enter") searchLocation(); });

$("mobileMenuBtn").addEventListener("click", () => $("sidebar").classList.toggle("open"));
map.on("click", () => { if (window.innerWidth <= 980) $("sidebar").classList.remove("open"); });

$("locateBtn").addEventListener("click", () => {
  if (!navigator.geolocation) return alert("Browser tidak mendukung geolocation.");
  navigator.geolocation.getCurrentPosition((pos) => {
    const coord = [pos.coords.latitude, pos.coords.longitude];
    lastUserLocation = coord;
    userLayer.clearLayers();
    const marker = bindInfo(L.circleMarker(coord, {
      radius: 9, color: "#111827", weight: 2, fillColor: "#38bdf8", fillOpacity: 0.95,
    }), "Lokasi Saya", {
      "Latitude": coord[0].toFixed(6),
      "Longitude": coord[1].toFixed(6),
      "Catatan": "Dapat dipakai sebagai asal rute evakuasi",
    }).addTo(userLayer);
    map.setView(coord, 15);
    marker.openPopup();
  }, () => alert("Gagal membaca lokasi. Pastikan izin lokasi aktif."));
});

function nearestShelter(origin) {
  return Object.values(shelters)
    .map((s) => ({ ...s, distance: distanceKm(origin, s.coord) }))
    .sort((a, b) => a.distance - b.distance)[0];
}

$("nearestShelterBtn").addEventListener("click", () => {
  const c = lastUserLocation || [map.getCenter().lat, map.getCenter().lng];
  const nearest = nearestShelter(c);
  customRouteLayer.clearLayers();
  L.polyline([c, nearest.coord], { color: "#111827", weight: 3, dashArray: "5 7" }).addTo(customRouteLayer);
  map.fitBounds([c, nearest.coord], { padding: [60, 60] });
  updateSelectedInfo("Titik Kumpul Terdekat", {
    "Nama": nearest.name,
    "Jarak lurus": `${nearest.distance.toFixed(2)} km`,
    "Catatan": "Ini jarak lurus demo, bukan network analysis final.",
  });
});

function getRouteOrigin() {
  const value = $("routeOrigin").value;
  if (value === "map") return [map.getCenter().lat, map.getCenter().lng];
  if (value === "user") {
    if (!lastUserLocation) {
      alert("Klik Lokasi Saya dulu, atau pilih asal lain.");
      return null;
    }
    return lastUserLocation;
  }
  return nodes[value];
}

function getRouteDestination(origin) {
  const value = $("routeDestination").value;
  if (value === "nearest") return nearestShelter(origin);
  return shelters[value];
}

$("buildRouteBtn").addEventListener("click", () => {
  const origin = getRouteOrigin();
  if (!origin) return;
  const dest = getRouteDestination(origin);
  customRouteLayer.clearLayers();
  const line = L.polyline([origin, dest.coord], { color: "#16a34a", weight: 7, opacity: 0.92 }).addTo(customRouteLayer);
  L.circleMarker(origin, { radius: 7, color: "#111827", fillColor: "#38bdf8", fillOpacity: 1 }).addTo(customRouteLayer);
  L.circleMarker(dest.coord, { radius: 8, color: "#166534", fillColor: "#22c55e", fillOpacity: 1 }).addTo(customRouteLayer);

  const jarak = distanceKm(origin, dest.coord);
  const waktu = Math.round((jarak / 4) * 60);
  line.bindPopup(createPopup("Rute Evakuasi Cepat", {
    "Tujuan": dest.name,
    "Jarak lurus": `${jarak.toFixed(2)} km`,
    "Estimasi jalan kaki": `${waktu} menit`,
    "Status": `<span class="tag">Simulasi</span>`,
  })).openPopup();
  map.fitBounds(line.getBounds(), { padding: [60, 60] });

  $("routeSummary").innerHTML = `
    <b style="display:block;color:#166534;margin-bottom:6px;">Rute simulasi dibuat</b>
    <table>
      <tr><td>Tujuan</td><td>${dest.name}</td></tr>
      <tr><td>Jarak lurus</td><td>${jarak.toFixed(2)} km</td></tr>
      <tr><td>Estimasi</td><td>${waktu} menit jalan kaki</td></tr>
      <tr><td>Catatan</td><td>Untuk final, rute perlu diganti dengan network analysis jalan aktual.</td></tr>
    </table>
  `;
});

$("clearRouteBtn").addEventListener("click", () => {
  customRouteLayer.clearLayers();
  $("routeSummary").innerHTML = "Rute sudah dibersihkan.";
});

$("emergencyBtn").addEventListener("click", () => {
  emergencyMode = !emergencyMode;
  if (emergencyMode) {
    setLayerState("layerBoundary", boundaryLayer, true);
    setLayerState("layerHazard", hazardLayer, false);
    setLayerState("layerSettlement", settlementLayer, true);
    setLayerState("layerFacility", facilityLayer, false);
    setLayerState("layerShelter", shelterLayer, true);
    setLayerState("layerRoute", routeLayer, true);
    setLayerState("layerReport", reportLayer, true);
    alert("Mode Darurat aktif: fokus pada permukiman, titik kumpul, jalur evakuasi, dan laporan warga.");
  } else {
    layerControls.forEach(([id, layer]) => setLayerState(id, layer, true));
    alert("Mode normal aktif.");
  }
});

$("copyCoordBtn").addEventListener("click", async () => {
  const c = map.getCenter();
  const text = `${c.lat.toFixed(6)}, ${c.lng.toFixed(6)}`;
  try { await navigator.clipboard.writeText(text); alert(`Koordinat disalin: ${text}`); }
  catch { alert(`Koordinat tengah peta: ${text}`); }
});

const reportIcon = L.divIcon({
  className: "report-icon",
  html: `<div style="background:#dc2626;color:#fff;width:29px;height:29px;border-radius:50%;display:flex;align-items:center;justify-content:center;border:3px solid #fff;box-shadow:0 3px 10px rgba(0,0,0,.3);font-weight:900;">!</div>`,
  iconSize: [29, 29], iconAnchor: [14.5, 14.5],
});

$("addReportBtn").addEventListener("click", () => {
  const center = map.getCenter();
  const item = {
    waktu: new Date().toLocaleString("id-ID"),
    jenis: $("reportType").value,
    urgensi: $("reportUrgency").value,
    deskripsi: $("reportDesc").value || "Tanpa deskripsi",
    latitude: center.lat,
    longitude: center.lng,
  };
  reports.push(item);
  bindInfo(L.marker([item.latitude, item.longitude], { icon: reportIcon }), "Laporan Warga Simulasi", {
    "Waktu": item.waktu,
    "Jenis": item.jenis,
    "Urgensi": item.urgensi,
    "Deskripsi": item.deskripsi,
  }).addTo(reportLayer).openPopup();
  $("reportDesc").value = "";
});

$("exportReportBtn").addEventListener("click", () => {
  if (!reports.length) return alert("Belum ada laporan untuk diexport.");
  const header = "waktu,jenis,urgensi,deskripsi,latitude,longitude\n";
  const body = reports.map((r) => [r.waktu, r.jenis, r.urgensi, r.deskripsi, r.latitude, r.longitude]
    .map((v) => `"${String(v).replaceAll('"', '""')}"`).join(",")).join("\n");
  const blob = new Blob([header + body], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "laporan_warga_simulasi.csv";
  a.click();
  URL.revokeObjectURL(url);
});

fitStudy();
