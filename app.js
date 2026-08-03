
    /* =====================================================
   CONFIG (MATCHES pci_web VIEW)
===================================================== */
const TILE_URL = "http://localhost:3000/pci_web/{z}/{x}/{y}";
const SOURCE_LAYER = "pci_web";
const VECTOR_SOURCE = "pci";
const LINE_LAYER = "pci-line";

/* Column names from pci_web */
const COL_PCI = "pci";
const COL_DISTRICT = "district";
const COL_ROAD = "road_name";
const COL_RATING = "pci_rating";
const COL_LENKM = "length_km";

/* =====================================================
   MAP INITIALIZATION
===================================================== */
const map = new maplibregl.Map({
  container: "map",
  style: {
    version: 8,
    sources: {
      osm: {
        type: "raster",
        tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
        tileSize: 256
      },
      [VECTOR_SOURCE]: {
        type: "vector",
        tiles: [TILE_URL],
        minzoom: 0,
        maxzoom: 14
      }
    },
    layers: [
      { id: "osm", type: "raster", source: "osm" },
      {
        id: LINE_LAYER,
        type: "line",
        source: VECTOR_SOURCE,
        "source-layer": SOURCE_LAYER,
        paint: {
          "line-width": ["interpolate", ["linear"], ["zoom"], 6, 1, 12, 4],
          "line-color": [
            "case",
            [">=", ["get", COL_PCI], 80], "#00b050",
            [">=", ["get", COL_PCI], 60], "#92d050",
            [">=", ["get", COL_PCI], 40], "#ffd966",
            [">=", ["get", COL_PCI], 20], "#f4b183",
            "#ff0000"
          ]
        }
      }
    ]
  },
  center: [68, 27],
  zoom: 5
});

map.addControl(new maplibregl.NavigationControl(), "top-right");

/* =====================================================
   UI ELEMENTS
===================================================== */
const pciSlider = document.getElementById("pciSlider");
const pciVal = document.getElementById("pciVal");
const districtSelect = document.getElementById("districtSelect");
const roadSearch = document.getElementById("roadSearch");
const lenSelect = document.getElementById("lenSelect");

/* =====================================================
   CHARTS (STABLE, NO RESIZE LAG)
===================================================== */
const pieChart = new Chart(
  document.getElementById("pieChart"),
  {
    type: "pie",
    data: {
      labels: ["GOOD","SAT","FAIR","POOR","VERY POOR","SERIOUS","FAILED"],
      datasets: [{ data: [0,0,0,0,0,0,0] }]
    },
    options: { responsive: true, maintainAspectRatio: false, animation: false }
  }
);

const classChart = new Chart(
  document.getElementById("classChart"),
  {
    type: "bar",
    data: {
      labels: ["ARTERIAL","COLLECTOR","LOCAL"],
      datasets: [{ data: [0,0,0] }]
    },
    options: { responsive: true, maintainAspectRatio: false, animation: false }
  }
);

const surfaceChart = new Chart(
  document.getElementById("surfaceChart"),
  {
    type: "bar",
    data: {
      labels: ["ASPHALT","PCC","OTHER"],
      datasets: [{ data: [0,0,0] }]
    },
    options: { responsive: true, maintainAspectRatio: false, animation: false }
  }
);

/* =====================================================
   FILTER BUILDER
===================================================== */
function buildFilter() {
  const f = ["all"];

  f.push([">=", ["get", COL_PCI], Number(pciSlider.value)]);

  if (districtSelect.value)
    f.push(["==", ["get", COL_DISTRICT], districtSelect.value]);

  if (lenSelect.value)
    f.push(["<=", ["get", COL_LENKM], Number(lenSelect.value)]);

  return f;
}

/* =====================================================
   APPLY FILTER + UPDATE DASHBOARD
===================================================== */
function applyFilter(zoom = false) {
  map.setFilter(LINE_LAYER, buildFilter());
  updateDashboard();
  if (zoom) zoomToFiltered();
}

/* =====================================================
   ZOOM TO FILTERED FEATURES (DISTRICT)
===================================================== */
function zoomToFiltered() {
  const feats = map.queryRenderedFeatures({ layers: [LINE_LAYER] });
  if (!feats.length) return;

  let minX=Infinity, minY=Infinity, maxX=-Infinity, maxY=-Infinity;

  feats.forEach(f => {
    const g = f.geometry;
    const coords = g.type === "LineString"
      ? [g.coordinates]
      : g.coordinates;

    coords.flat().forEach(c => {
      minX = Math.min(minX, c[0]);
      minY = Math.min(minY, c[1]);
      maxX = Math.max(maxX, c[0]);
      maxY = Math.max(maxY, c[1]);
    });
  });

  map.fitBounds([[minX,minY],[maxX,maxY]], { padding: 60, duration: 800 });
}

/* =====================================================
   UPDATE KPI + CHARTS (THROTTLED)
===================================================== */
function normalizeRating(r) {
  r = String(r || "").toUpperCase();
  if (r.includes("GOOD")) return "GOOD";
  if (r.includes("SAT")) return "SAT";
  if (r.includes("FAIR")) return "FAIR";
  if (r.includes("VERY")) return "VERY POOR";
  if (r.includes("POOR")) return "POOR";
  if (r.includes("SERIOUS")) return "SERIOUS";
  if (r.includes("FAIL")) return "FAILED";
  return "OTHER";
}

function updateDashboard() {
  const feats = map.queryRenderedFeatures({ layers: [LINE_LAYER] });

  let totalKm = 0;
  const pie = {GOOD:0,SAT:0,FAIR:0,POOR:0,"VERY POOR":0,SERIOUS:0,FAILED:0};
  const cls = {ARTERIAL:0,COLLECTOR:0,LOCAL:0};
  const surf = {ASPHALT:0,PCC:0,OTHER:0};

  feats.forEach(f => {
    const p = f.properties || {};

    if (p[COL_LENKM]) totalKm += Number(p[COL_LENKM]);

    const r = normalizeRating(p[COL_RATING]);
    if (pie[r] !== undefined) pie[r]++;

    const bu = String(p.branch_use || "").toUpperCase();
    if (cls[bu] !== undefined) cls[bu]++;

    const st = String(p.surface_ty || "").toUpperCase();
    if (st.includes("ASPHALT")) surf.ASPHALT++;
    else if (st.includes("PCC") || st.includes("CONCRETE")) surf.PCC++;
    else surf.OTHER++;
  });

  document.getElementById("kpiKm").textContent =
    totalKm.toLocaleString(undefined,{maximumFractionDigits:1});

  pieChart.data.datasets[0].data =
    [pie.GOOD,pie.SAT,pie.FAIR,pie.POOR,pie["VERY POOR"],pie.SERIOUS,pie.FAILED];
  pieChart.update();

  classChart.data.datasets[0].data =
    [cls.ARTERIAL,cls.COLLECTOR,cls.LOCAL];
  classChart.update();

  surfaceChart.data.datasets[0].data =
    [surf.ASPHALT,surf.PCC,surf.OTHER];
  surfaceChart.update();

  populateDistricts(feats);
}

/* =====================================================
   POPULATE DISTRICT DROPDOWN (ONCE)
===================================================== */
const seenDistricts = new Set();

function populateDistricts(features) {
  features.forEach(f => {
    const d = f.properties?.[COL_DISTRICT];
    if (!d || seenDistricts.has(d)) return;
    seenDistricts.add(d);
    const o = document.createElement("option");
    o.value = d;
    o.textContent = d;
    districtSelect.appendChild(o);
  });
}

/* =====================================================
   TOOLTIP
===================================================== */
const popup = new maplibregl.Popup({ closeButton:false, closeOnClick:false });

map.on("mousemove", LINE_LAYER, e => {
  const f = e.features[0];
  const p = f.properties;
  map.getCanvas().style.cursor = "pointer";
  popup.setLngLat(e.lngLat).setHTML(`
    <b>${p[COL_ROAD]}</b><br/>
    District: ${p[COL_DISTRICT]}<br/>
    PCI: ${p[COL_PCI]} (${p[COL_RATING]})
  `).addTo(map);
});

map.on("mouseleave", LINE_LAYER, () => {
  map.getCanvas().style.cursor = "";
  popup.remove();
});

/* =====================================================
   UI EVENTS
===================================================== */
pciSlider.oninput = () => {
  pciVal.textContent = pciSlider.value;
  applyFilter();
};

districtSelect.onchange = () => applyFilter(true);
lenSelect.onchange = () => applyFilter();

roadSearch.onkeydown = e => {
  if (e.key === "Enter") {
    map.setFilter(LINE_LAYER, [
      "all",
      buildFilter(),
      ["in", roadSearch.value.toLowerCase(), ["downcase", ["get", COL_ROAD]]]
    ]);
    updateDashboard();
  }
};

/* =====================================================
   INITIAL LOAD
===================================================== */
map.on("load", () => {
  applyFilter();
});

