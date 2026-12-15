# Runtime Performance & Stress Benchmark Results (Subphase 7F)

Measured via `tests/unit/phase7Benchmarks.test.ts` on realistic mixed constructions (free points, segments, midpoints, circles, measurements, numeric expressions, sliders, `k * sin(x)` function plot, and dynamic labels) across **100 to 2,000 objects**:

| Objects | Eval Median | Eval P95 | Serialize (`.thaigeo`) | Full Security Validate Import | JSON Size | SVG Export | Vector PDF Export | TikZ Export |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **100** | `0.96 ms` | `5.08 ms` | `2.09 ms` | `26.10 ms` | `63.4 KB` | `1.57 ms` | `15.13 ms` | `1.47 ms` |
| **200** | `0.76 ms` | `3.26 ms` | `3.81 ms` | `11.12 ms` | `126.4 KB` | `0.85 ms` | `9.46 ms` | `0.49 ms` |
| **500** | `1.34 ms` | `2.47 ms` | `10.16 ms` | `25.79 ms` | `315.4 KB` | `1.70 ms` | `10.07 ms` | `0.86 ms` |
| **1,000** | `1.26 ms` | `2.53 ms` | `17.22 ms` | `46.68 ms` | `633.3 KB` | — | — | — |
| **2,000** | `2.44 ms` | `3.88 ms` | `32.18 ms` | `86.29 ms` | `1.27 MB` | — | — | — |

## Persistence & Repeated Lifecycle Benchmarks
- **IndexedDB 500-object project save**: `30.00 ms` (`fake-indexeddb`)
- **IndexedDB 500-object project load**: `28.63 ms`
- **50× consecutive DAG + evaluation cycles (200 objects)**: `37.83 ms` total (`0.76 ms/cycle`, linear scaling, zero memory growth)
- **60 FPS Budget Check**: Even at the `MAX_OBJECTS_PER_DOCUMENT` cap of **2,000 objects**, pure evaluation P95 is **`3.88 ms`** (well below the `16.67 ms` 60 FPS frame budget).


## Phase A6 Browser Performance Measurements (`v1.1.0-rc.1`, Chromium 1280×720)
- **Board Initialization (`goto('/')` → visible SVG board)**: `361 ms`
- **12-Command Workload (5-pt conic, 4-pt parabola, dilated circle intersection, function plot)**: median = `52 ms`, p95 = `77 ms`, page errors = `0`
- **Vitest Full Suite (33 files, 136 tests, 1,960+ seeded scenarios)**: ~`10 s`
- **Production Bundle (`vite build`)**: `index-*.js` = `617.35 kB` raw (`146.12 kB` gzip); `vendor-jsxgraph` = `1,037.31 kB` raw (`259.14 kB` gzip); `vendor-pdf` lazy-loaded.
