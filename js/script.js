
/* =========================
   CONFIG
========================= */
const API_BASE = "http://localhost:4000/api";
const LAYER_ID = "pci_web";
const TILE_URL = `http://localhost:3000/${LAYER_ID}/{z}/{x}/{y}`;
const TILEJSON_URL = `http://localhost:3000/${LAYER_ID}`;
const SOURCE_LAYER = LAYER_ID;
const VECTOR_SOURCE = "pci";
const LINE_LAYER = "pci-line";

/* Column names */
const COL_PCI = "pci";
const COL_DISTRICT = "district";
const COL_ROAD = "road_name";
const COL_RATING = "pci_rating";
const COL_LENKM = "length_km";
const COL_BRANCH = "branch_use";
const COL_SURFACE = "surface_ty";

/* =========================
   DOM ELEMENTS
========================= */
const pciSlider = document.getElementById("pciSlider");
const pciVal = document.getElementById("pciVal");
const districtSelect = document.getElementById("districtSelect");
const lenSelect = document.getElementById("lenSelect");
const roadQuery = document.getElementById("roadQuery");
const roadSelect = document.getElementById("roadSelect");

/* Legend counters */
const countGood = document.getElementById("count-good");
const countSat = document.getElementById("count-sat");
const countFair = document.getElementById("count-fair");
const countPoor = document.getElementById("count-poor");
const countVpoor = document.getElementById("count-vpoor");

/* =========================
   UTILITIES
========================= */
const throttle = (fn, ms = 250) => {
  let last = 0, t = null, saved = null;
  return (...args) => {
    const now = Date.now();
    if (now - last >= ms) {
      last = now;
      fn(...args);
    } else {
      saved = args;
      if (!t) {
        t = setTimeout(() => {
          t = null;
          last = Date.now();
          fn(...saved);
        }, ms - (now - last));
      }
    }
  };
};

function safeNum(v) {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function normalizeRating(r) {
  const s = String(r || "").trim().toUpperCase();
  if (!s) return "OTHER";
  if (s.includes("GOOD")) return "GOOD";
  if (s.includes("SAT")) return "SATISFACTORY";
  if (s.includes("FAIR")) return "FAIR";
  if (s.includes("VERY")) return "VERY POOR";
  if (s.includes("POOR")) return "POOR";
  if (s.includes("SERIOUS")) return "SERIOUS";
  if (s.includes("FAIL")) return "FAILED";
  return "OTHER";
}

/* =========================
   MAP INITIALIZATION
========================= */
const map = new maplibregl.Map({
  container: "map",
  style: {
    version: 8,
    sources: {
      osm: {
  type: "raster",
  tiles: [
    "https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png",
    "https://b.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png",
    "https://c.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png",
    "https://d.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png"
  ],
  tileSize: 256,
  attribution: "© OpenStreetMap © CARTO"
},

      [VECTOR_SOURCE]: {
        type: "vector",
        tiles: [TILE_URL],
        minzoom: 0,
        maxzoom: 14,
        attribution: "Pavement Condition Data"
      }
    },
    layers: [
      {
        id: "osm",
        type: "raster",
        source: "osm",
        layout: { visibility: "visible" }
      },
      {
        id: LINE_LAYER,
        type: "line",
        source: VECTOR_SOURCE,
        "source-layer": SOURCE_LAYER,
        paint: {
          "line-width": ["interpolate", ["linear"], ["zoom"], 6, 1.2, 10, 2.5, 14, 6],
          "line-color": [
            "case",
            ["!", ["has", COL_PCI]], "#999999",
            [">=", ["to-number", ["get", COL_PCI]], 80], "#00b894",
            [">=", ["to-number", ["get", COL_PCI]], 60], "#2ed573",
            [">=", ["to-number", ["get", COL_PCI]], 40], "#ffd166",
            [">=", ["to-number", ["get", COL_PCI]], 20], "#ff9f43",
            "#ff6b6b"
          ],
          "line-opacity": 0.95,
          "line-blur": 0.2
        }
      }
    ]
  },
  center: [68, 27],
  zoom: 5,
  pitch: 0,
  bearing: 0
});

// Add navigation controls with Vite style
map.addControl(new maplibregl.NavigationControl({
  showCompass: true,
  showZoom: true,
  visualizePitch: true
}), 'top-right');

// Add scale control
map.addControl(new maplibregl.ScaleControl({
  maxWidth: 200,
  unit: 'metric'
}), 'bottom-left');

/* =========================
   CHARTS INITIALIZATION
========================= */
const commonChartOpts = {
  responsive: true,
  maintainAspectRatio: false,
  animation: {
    duration: 750,
    easing: 'easeOutQuart'
  },
  plugins: {
    legend: {
      labels: {
        color: "#a8a8a8",
        font: {
          family: "'Inter', sans-serif",
          size: 11
        }
      }
    },
    tooltip: {
      backgroundColor: 'rg(36, 36, 36, 0.95)',
      titleColor: '#ffffff',
      bodyColor: '#a8a8a8',
      borderColor: '#363636',
      borderWidth: 1,
      cornerRadius: 8,
      displayColors: true
    }
  }
};

const pieChart = new Chart(document.getElementById("pieChart"), {
  type: "doughnut",
  data: {
    labels: ["GOOD", "SATISFACTORY", "FAIR", "POOR", "VERY POOR"],
    datasets: [{
      data: [0, 0, 0, 0, 0],
      backgroundColor: [
        "#00b894",
        "#2ed573",
        "#ffd166",
        "#ff9f43",
        "#ff6b6b"
      ],
      borderColor: "#111111",
      borderWidth: 2,
      borderRadius: 6,
      hoverOffset: 12
    }]
  },
  options: {
    ...commonChartOpts,
    cutout: '65%',
    plugins: {
      legend: {
        position: 'bottom',
        labels: {
          padding: 20,
          usePointStyle: true,
          pointStyle: 'circle'
        }
      }
    }
  }
});

const classChart = new Chart(document.getElementById("classChart"), {
  type: "bar",
  data: {
    labels: ["ARTERIAL", "COLLECTOR", "LOCAL"],
    datasets: [{
      label: "Road Count",
      data: [0, 0, 0],
      backgroundColor: [
        "rgba(100, 108, 255, 0.8)",
        "rgba(100, 108, 255, 0.6)",
        "rgba(100, 108, 255, 0.4)"
      ],
      borderColor: "#646cff",
      borderWidth: 1,
      borderRadius: 6
    }]
  },
  options: {
    ...commonChartOpts,
    plugins: {
      legend: { display: false }
    },
    scales: {
      x: {
        grid: {
          color: "rgba(54, 54, 54, 0.5)"
        },
        ticks: {
          color: "#a8a8a8"
        }
      },
      y: {
        beginAtZero: true,
        grid: {
          color: "rgba(54, 54, 54, 0.5)"
        },
        ticks: {
          color: "#a8a8a8",
          callback: function(value) {
            return value.toLocaleString();
          }
        }
      }
    }
  }
});

/* =========================
   DATA LOADING
========================= */
async function loadDistricts() {
  try {
    const response = await fetch(`${API_BASE}/districts`);
    const districts = await response.json();
    
    districtSelect.innerHTML = '<option value="">All Districts</option>';
    districts.forEach(district => {
      const option = document.createElement("option");
      option.value = district;
      option.textContent = district;
      districtSelect.appendChild(option);
    });
  } catch (error) {
    console.error("Failed to load districts:", error);
  }
}

async function loadRoads() {
  const district = (districtSelect.value || "").trim();
  const query = (roadQuery.value || "").trim();

  if (!district && query.length < 2) {
    roadSelect.innerHTML = "";
    return;
  }

  try {
    const url = new URL(`${API_BASE}/roads`);
    if (district) url.searchParams.set("district", district);
    if (query) url.searchParams.set("q", query);
    url.searchParams.set("limit", "500");

    const response = await fetch(url.toString());
    const roads = await response.json();

    const selected = new Set(Array.from(roadSelect.selectedOptions).map(o => o.value));
    roadSelect.innerHTML = "";

    roads.forEach(road => {
      const option = document.createElement("option");
      option.value = road;
      option.textContent = road;
      if (selected.has(road)) option.selected = true;
      roadSelect.appendChild(option);
    });
  } catch (error) {
    console.error("Failed to load roads:", error);
  }
}

/* =========================
   FILTER FUNCTIONS
========================= */
function buildFilter() {
  const filters = ["all"];

  // PCI filter
  const minPCI = Number(pciSlider.value);
  if (minPCI > 0) {
    filters.push([">=", ["to-number", ["get", COL_PCI]], minPCI]);
  }

  // District filter
  const district = (districtSelect.value || "").trim();
  if (district) {
    filters.push(["==", ["get", COL_DISTRICT], district]);
  }

  // Length filter
  const maxLength = lenSelect.value ? Number(lenSelect.value) : null;
  if (maxLength !== null && Number.isFinite(maxLength)) {
    filters.push(["<=", ["to-number", ["get", COL_LENKM]], maxLength]);
  }

  // Road selection filter
  const selectedRoads = Array.from(roadSelect.selectedOptions).map(o => o.value);
  if (selectedRoads.length > 0) {
    filters.push(["in", ["get", COL_ROAD], ["literal", selectedRoads]]);
  }

  return filters.length > 1 ? filters : null;
}

function applyFilter() {
  const filter = buildFilter();
  map.setFilter(LINE_LAYER, filter);
  updateDashboardThrottled();
}

/* =========================
   DASHBOARD UPDATES
========================= */
function updateDashboardFromViewport() {
  const features = map.queryRenderedFeatures({ layers: [LINE_LAYER] });
  
  let totalKm = 0;
  const ratingCounts = {
    GOOD: 0,
    SATISFACTORY: 0,
    FAIR: 0,
    POOR: 0,
    "VERY POOR": 0,
    SERIOUS: 0,
    FAILED: 0
  };
  
  const classificationCounts = {
    ARTERIAL: 0,
    COLLECTOR: 0,
    LOCAL: 0
  };

  features.forEach(feature => {
    const properties = feature.properties || {};
    
    // Total length
    const length = safeNum(properties[COL_LENKM]);
    if (length !== null) totalKm += length;
    
    // Rating counts
    const rating = normalizeRating(properties[COL_RATING]);
    if (ratingCounts[rating] !== undefined) ratingCounts[rating]++;
    
    // Classification counts
    const classification = String(properties[COL_BRANCH] || "").trim().toUpperCase();
    if (classificationCounts[classification] !== undefined) {
      classificationCounts[classification]++;
    }
  });

  // Update KPI
  document.getElementById("kpiKm").textContent = totalKm.toLocaleString(undefined, {
    maximumFractionDigits: 1,
    minimumFractionDigits: 1
  });

  // Update legend counters
  countGood.textContent = ratingCounts.GOOD;
  countSat.textContent = ratingCounts.SATISFACTORY;
  countFair.textContent = ratingCounts.FAIR;
  countPoor.textContent = ratingCounts.POOR;
  countVpoor.textContent = ratingCounts["VERY POOR"];

  // Update charts
  pieChart.data.datasets[0].data = [
    ratingCounts.GOOD,
    ratingCounts.SATISFACTORY,
    ratingCounts.FAIR,
    ratingCounts.POOR,
    ratingCounts["VERY POOR"]
  ];
  pieChart.update();

  classChart.data.datasets[0].data = [
    classificationCounts.ARTERIAL,
    classificationCounts.COLLECTOR,
    classificationCounts.LOCAL
  ];
  classChart.update();
}

const updateDashboardThrottled = throttle(updateDashboardFromViewport, 350);

/* =========================
   DISTRICT ZOOM
========================= */
async function zoomToDistrict(district) {
  try {
    const response = await fetch(`${API_BASE}/district-bbox?district=${encodeURIComponent(district)}`);
    const bbox = await response.json();
    
    if (bbox && bbox.length === 4) {
      map.fitBounds([[bbox[0], bbox[1]], [bbox[2], bbox[3]]], {
        padding: { top: 60, bottom: 60, left: 60, right: 60 },
        duration: 800,
        essential: true
      });
    }
  } catch (error) {
    console.error("Failed to zoom to district:", error);
  }
}

/* =========================
   POPUP TOOLTIP
========================= */
const popup = new maplibregl.Popup({
  closeButton: true,
  closeOnClick: false,
  className: 'custom-popup'
});

map.on("mousemove", LINE_LAYER, (e) => {
  const feature = e.features?.[0];
  if (!feature) return;
  
  const properties = feature.properties || {};
  map.getCanvas().style.cursor = "pointer";

  popup
    .setLngLat(e.lngLat)
    .setHTML(`
      <div class="popup-content">
        <div class="popup-title">${properties[COL_ROAD] || "Unnamed Road"}</div>
        <div class="popup-details">
          <div><strong>District:</strong> ${properties[COL_DISTRICT] || "N/A"}</div>
          <div><strong>PCI Score:</strong> ${properties[COL_PCI] || "N/A"}</div>
          <div><strong>Rating:</strong> ${properties[COL_RATING] || "N/A"}</div>
          <div><strong>Length:</strong> ${properties[COL_LENKM] || "N/A"} km</div>
        </div>
      </div>
    `)
    .addTo(map);
});

map.on("mouseleave", LINE_LAYER, () => {
  map.getCanvas().style.cursor = "";
  popup.remove();
});

/* =========================
   EVENT LISTENERS
========================= */
pciSlider.addEventListener("input", () => {
  pciVal.textContent = pciSlider.value;
  applyFilter();
});

districtSelect.addEventListener("change", async () => {
  await loadRoads();
  applyFilter();
  
  const district = (districtSelect.value || "").trim();
  if (district) {
    await zoomToDistrict(district);
  }
});

lenSelect.addEventListener("change", applyFilter);

roadQuery.addEventListener("input", () => {
  clearTimeout(window.roadQueryTimeout);
  window.roadQueryTimeout = setTimeout(loadRoads, 300);
});

roadSelect.addEventListener("change", applyFilter);

// Map controls
document.querySelectorAll('.map-control').forEach((control, index) => {
  control.addEventListener('click', () => {
    if (index === 0) {
      map.zoomIn();
    } else if (index === 1) {
      map.zoomOut();
    }
  });
});

/* =========================
   INITIALIZATION
========================= */
async function init() {
  // Load initial bounds from TileJSON
  try {
    const response = await fetch(TILEJSON_URL);
    const tilejson = await response.json();
    
    if (tilejson && Array.isArray(tilejson.bounds) && tilejson.bounds.length === 4) {
      const [west, south, east, north] = tilejson.bounds;
      map.fitBounds([[west, south], [east, north]], {
        padding: 60,
        duration: 1000
      });
    }
  } catch (error) {
    console.warn("Could not load TileJSON bounds:", error);
  }

  // Set up map load handler
  map.once("load", async () => {
    // Load initial data
    await loadDistricts();
    await loadRoads();
    
    // Apply initial filter
    applyFilter();
    
    // Set up dashboard updates on map movement
    map.on("moveend", updateDashboardThrottled);
    map.on("zoomend", updateDashboardThrottled);
    
    // Initial dashboard update
    updateDashboardFromViewport();
  });
}

// Start the application
init();