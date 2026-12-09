# Apron3D — Airport Apron Stand Sign 3D Modeling & Multi-Color Printing Workshop

**[简体中文](README.md) | [English](README.en.md)**

Apron3D is a web app for aviation enthusiasts and 3D printing users that connects mobile sensor capture, global airport lookup, and multi-color 3D manufacturing. It generates ICAO Annex 14 compliant (yellow background, black legend) airport stand signs in real time in the browser, and exports `.3mf` files ready for multi-color printing in Bambu Studio.

## Core Features

### 1. Live Mobile Sensor Capture

Open on a phone to read GPS plus gyroscope/compass data and automatically capture latitude, longitude, elevation, and aircraft nose parking heading. Supports reading lock, manual compass dragging, and magnetic/true heading switching.

### 2. Global Airport Lookup

Ships an offline index of 49,349 civil and general aviation airports worldwide. Filter with a three-level cascade (continent → country → state/region), search by keyword, and get nearby airport suggestions automatically when GPS is enabled.

### 3. Real-Time 3D Solid & Blueprint Preview

Generates watertight 3D meshes with a non-self-intersecting aviation geometric font. Includes a Three.js solid preview (with a Bambu 256×256 PEI build plate reference), an AMS color-layer exploded view, and a 1:1 2D engineering blueprint. Two print structures are supported: relief layering and AMS face-down two-color inlay.

### 4. One-Click Multi-Color 3MF Export

Packages a standard `.3mf` locally in the browser, complete with per-color meshes, AMS filament slot mapping, and filament-change layer hints. A QR code syncs the sign configuration captured on a phone to a desktop for direct import into Bambu Studio.

## Quick Start

```bash
# Install dependencies
npm install        # or: bun install

# Development (Express + Vite HMR)
npm run dev        # http://localhost:3000

# Type check
npm run lint

# Production build
npm run build

# Run in production (build first)
npm run start
```

Environment variables:

| Variable | Description |
| --- | --- |
| `DEFAULT_APP_PORT` | Server port, defaults to `3000` |
| `APP_URL` | Base URL for self-referential links, used for 3MF download and Bambu Studio launch links |

## Project Structure

```
Apron3D/
├── index.html                  # Page entry
├── server.ts                   # Express server (airport APIs, 3MF hosting)
├── server/airportsIndex.ts     # Server-side airport index
├── data/                       # Server-side airport data
├── public/data/airports-db.zip # Client-side offline airport database
├── src/
│   ├── App.tsx                 # Main workbench
│   ├── components/             # 3D viewport, 2D blueprint, compass, export modal, airport picker, language switcher
│   ├── hooks/useSensors.ts     # GPS & gyroscope capture
│   ├── i18n/                   # i18next setup, Geo-IP language detection, 8-language dictionaries
│   ├── lib/                    # Geometry, font, 3MF packaging, config sharing, coordinate formatting
│   └── types/sign.ts           # Sign configuration types
└── vite.config.ts
```

## Tech Stack

- **Frontend:** React 19, TypeScript, Tailwind CSS 4, Three.js, Motion, Lucide Icons
- **Build:** Vite 8
- **Backend:** Express (integrated with Vite middleware in development)
- **Packaging & encoding:** JSZip (3MF and offline airport database), qrcode

## Internationalization

- Eight interface languages are supported: 简体中文, 繁體中文, English, 日本語, 한국어, Español, Français, Deutsch.
- A dropdown in the top-right corner switches the language at any time; a manual choice is stored in `localStorage` and takes priority.
- On first visit, a public Geo-IP service (`ipwho.is`, falling back to `ipapi.co`) resolves the visitor's country and picks the matching language; on failure or timeout it falls back to `navigator.language`.
- Dictionaries live in `src/i18n/locales/*.json`, split into namespaces by module (`app`, `airports`, `export`, `viewport`, `blueprint`, `compass`, `schemes`, `presets`, `sensors`, `core`).
- Country and continent names from the airport database use the Chinese fields in Chinese interfaces and fall back to the English fields for all other languages.

## Notes

- Browsers grant geolocation and sensor permissions only in secure contexts (HTTPS or `localhost`); on-site capture on a phone requires HTTPS.
- `.3mf` and STL files are generated locally in the browser; the server `/api/export-3mf` endpoint only hosts the file so it can be opened via the `bambustudio://` protocol.
