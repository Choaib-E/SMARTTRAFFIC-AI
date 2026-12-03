# SmartTraffic AI - Dataset Documentation

## 1. Raw Data

All original resources are stored untouched inside `dataset/raw/` (ignored by Git).

### 1.1 Waze Historical Traffic Data
- Source: Mendeley Data (`https://data.mendeley.com/`)
- Resource: `Dataset for traffic analysis in Casablanca, Morocco/Dataset for traffic analysis in Casablanca, Morocco/Dataset for traffic analysis in Casablanca, Morocco.xlsx` (1,720,067 bytes; created `2022-09-12`, modified `2023-10-05`)
- Structure: 13 worksheets (`Summary`, `Table 0. Coordinates`, `Table 1..4` commune attributes, and `Table 5..11` `Monday` through `Sunday`).
- Content: 110 points (`0..109`, lat `33.4815..33.6479`, lon `-7.7064..-7.3953`) across 22 Casablanca communes; 440 directed intra-commune trajectories per weekday sheet across 24 hours (`0..23`) with `Distance (Km)`, `Travel real-time (min)`, and `Travel Time Index (TTI)`.
- Purpose: Historical travel-time and congestion pattern analysis and baseline historical ML modeling.
- Status: Original dataset copied without modification.

### 1.2 Road Accidents Statistics
- Source: `https://data.gov.ma/`
- Files (exact filenames):
  - `statistiqes_accidents_2022.xlsx` (8,532 bytes)
  - `statistiqes_accidents_2023.xlsx` (9,868 bytes)
  - `statistiqes_accidents_2024.xlsx` (9,912 bytes)
- Structure: 1 worksheet (`Feuil1`) with 6 rows per file (`Agglomération`, `Hors agglomération`, `Total` across `Total Accidents`, `Tués`, `Blessés Graves`, `Blessés légers`, `Total Victimes`). National totals: `113,625` (2022), `123,274` (2023), `143,272` (2024).
- Purpose: Annual macro-level accident trend statistics.
- Limitation: Contains national aggregate totals only, with no geographic coordinates, no timestamps, and no Casablanca-specific breakdown. Do not infer geographic accident hotspots or join as road-segment ML features.

### 1.3 Weather Data
- Source: Open-Meteo (`https://open-meteo.com/`)
- File: `open-meteo-33.57N7.58W44m.csv` (302,613 bytes)
- Content: Location `33.56766, -7.5836487` (elevation `44.0 m`, timezone `Africa/Casablanca`, `GMT`); 8,784 hourly observations from `2024-01-01T00:00` to `2024-12-31T23:00` covering `temperature_2m (°C)`, `relative_humidity_2m (%)`, `precipitation (mm)`, and `wind_speed_10m (km/h)`.
- Purpose: Historical meteorological analysis for Casablanca (2024).
- Limitation: Covers calendar year 2024 only, whereas the Waze dataset has no calendar dates (`YYYY-MM-DD`); temporal joins with Waze must not be fabricated.

### 1.4 OpenStreetMap
- Source: Geofabrik (`https://download.geofabrik.de/africa/morocco.html`)
- File: `morocco-261126.osm.pbf` (244,801,210 bytes; generated with `osmium/1.16.0`)
- Purpose: Casablanca road-network extraction (road segments, hierarchy, intersections).
- Limitation: Covers all of Morocco; extract the Casablanca bounding box only during the Big Data phase.

### 1.5 Tramway & Busway GTFS
- Source: CasaTransport GTFS (`SpaghettDev/CasaTransport-GTFS`)
- Folder: `gtfs-tramway/` (10 `.txt` files: `agency.txt`, `calendar.txt`, `calendar_dates.txt`, `feed_info.txt`, `frequencies.txt`, `routes.txt`, `shapes.txt`, `stop_times.txt`, `stops.txt`, `trips.txt`)
- Content: 2 agencies (`Casatramway` lines `T1..T4`, `route_type=0`; `Casabusway` lines `BW1..BW2`, `route_type=3`), 154 stops, 36 trip templates, 231 frequency intervals (`300s..1800s`), 4,333 shape points, 906 `stop_times.txt` rows, 204 `calendar_dates.txt` entries; `feed_info.txt` validity `20260531` to `20260630`.
- Purpose: Public transit routes, stops, planned frequency visualization, and spatial proximity analysis with road segments.
- Limitation: Static GTFS provides planned schedules only (no real-time GPS vehicle positions).

## 2. Data Governance

- Raw datasets must never be modified.
- Processed data belongs in `dataset/processed/` (and HDFS `/smarttraffic/processed/` and `/smarttraffic/analytics/`).
- Large datasets and raw files must not be committed to GitHub.
- Dataset licenses and terms of use must be respected.
- Always document source, extraction date, and transformations.

## 3. Data Quality (Verified Findings)

- **Waze Excel (`Dataset for traffic analysis in Casablanca, Morocco.xlsx`)**:
  - Contains typical day-of-week (`Monday..Sunday`) × hour (`0..23`) profiles without calendar dates.
  - Three-decimal numbers in `Distance (Km)` and `Travel real-time (min)` lost their decimal separator on export (e.g., `9.954` stored as `9954`, `10.283` stored as `10283`, while 1–2 decimal values such as `6.53` and `12.85`, or values `< 1` such as `0.617`, retained the decimal point).
  - `COMMUNE` and `ZIP code` columns use vertically merged cells (appearing blank on 19 of 20 rows per commune).
  - `Table 5. Monday` headers start at rows 9–10 (`data rows 11..450`, with `22` in cells `B448..B450`), whereas `Table 6..11` start headers at rows 11–12 (`data rows 13..452`).
  - *Moulay Youssef* uses point indices `110..114` in `Table 5..11` vs `105..109` in `Table 0. Coordinates`.
- **Accidents Excel files**: Actual filenames on disk are spelled `statistiqes_accidents_2022.xlsx`, `statistiqes_accidents_2023.xlsx`, and `statistiqes_accidents_2024.xlsx`.
- **Open-Meteo CSV**: Zero missing values across all 8,784 hourly rows (`2024-01-01` to `2024-12-31`).
- **GTFS `stop_times.txt`**: Uses uniform 1-minute increments between consecutive stops (`05:00:00`, `05:01:00`, ...), so running times in `stop_times.txt` are schematic placeholders rather than measured inter-station travel times.
