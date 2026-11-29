-- PostGIS coverage column + spatial index for the zones table.
-- Prisma cannot model a geometry column directly, so apply this once after the base
-- migration that creates the `zones` table (or paste it into that migration's SQL).
--
--   psql "$DATABASE_URL" -f prisma/sql/zones_postgis.sql
--
-- The ZoneService point-in-polygon query (ST_Contains) depends on this column.

CREATE EXTENSION IF NOT EXISTS postgis;

ALTER TABLE zones
  ADD COLUMN IF NOT EXISTS coverage geometry(Polygon, 4326);

CREATE INDEX IF NOT EXISTS zones_coverage_gix
  ON zones USING GIST (coverage);
