const express = require("express");
const cors = require("cors");
const { Pool } = require("pg");

const app = express();

// If you use JSON later
app.use(express.json());

// ✅ CORS (only your front-end)
app.use(
  cors({
    origin: [
      "http://127.0.0.1:5500",
      "http://localhost:5500",
    ],
    methods: ["GET", "POST", "OPTIONS"],
  })
);

// ✅ Change port if your docker mapping differs
// If docker is "5433:5432" => port 5433
// If docker is "5432:5432" => port 5432
const DATABASE_URL =
  process.env.DATABASE_URL ||
  "postgres://gisuser:gispass@localhost:5433/gisdb";

const pool = new Pool({
  connectionString: DATABASE_URL,
  // optional safety defaults
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
});

pool.on("error", (err) => {
  console.error("PG Pool error:", err);
});

/* -------------------------
   HEALTH
-------------------------- */
app.get("/api/health", async (req, res) => {
  try {
    const r = await pool.query("SELECT 1 as ok");
    res.json({ ok: true, db: r.rows[0].ok, db_url: DATABASE_URL });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message, db_url: DATABASE_URL });
  }
});

/* -------------------------
   1) DISTRICTS
-------------------------- */
app.get("/api/districts", async (req, res) => {
  try {
    const q = `
      SELECT DISTINCT district
      FROM public.pci_web
      WHERE district IS NOT NULL AND btrim(district) <> ''
      ORDER BY district
    `;
    const r = await pool.query(q);
    res.json(r.rows.map((x) => x.district));
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

/* -------------------------
   2) ROADS (district + q + limit)
   - Performance guard:
     If district is empty, require q length >= 2
-------------------------- */
app.get("/api/roads", async (req, res) => {
  try {
    const district = String(req.query.district || "").trim();
    const qtext = String(req.query.q || "").trim();
    const limit = Math.min(Number(req.query.limit || 200), 2000);

    // ✅ guard: if no district selected, require 2+ chars
    if (!district && qtext.length < 2) {
      return res.json([]);
    }

    const params = [];
    let where = `WHERE road_name IS NOT NULL AND btrim(road_name) <> ''`;

    if (district) {
      params.push(district);
      where += ` AND district = $${params.length}`;
    }

    if (qtext) {
      params.push(`%${qtext}%`);
      where += ` AND road_name ILIKE $${params.length}`;
    }

    params.push(limit);

    const q = `
      SELECT DISTINCT road_name
      FROM public.pci_web
      ${where}
      ORDER BY road_name
      LIMIT $${params.length}
    `;

    const r = await pool.query(q, params);
    res.json(r.rows.map((x) => x.road_name));
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

/* -------------------------
   3) DISTRICT BBOX (zoom)
-------------------------- */
app.get("/api/district-bbox", async (req, res) => {
  try {
    const district = String(req.query.district || "").trim();
    if (!district) return res.status(400).json({ error: "district required" });

    const q = `
      SELECT
        ST_XMin(b)::float8 AS minx,
        ST_YMin(b)::float8 AS miny,
        ST_XMax(b)::float8 AS maxx,
        ST_YMax(b)::float8 AS maxy
      FROM (
        SELECT ST_Extent(geom)::box2d AS b
        FROM public.pci_web
        WHERE district = $1
      ) s
    `;

    const r = await pool.query(q, [district]);
    const row = r.rows[0];

    if (!row || row.minx == null) return res.json(null);
    res.json([row.minx, row.miny, row.maxx, row.maxy]);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => {
  console.log(`PCI API running on http://localhost:${PORT}`);
  console.log(`Using DB: ${DATABASE_URL}`);
});
