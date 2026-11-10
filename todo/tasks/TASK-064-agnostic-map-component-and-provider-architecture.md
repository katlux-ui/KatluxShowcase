# [TASK-064] Service-Agnostic Map Component (`<KMap>`) & Provider Architecture (`AMapProvider`)

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/toolkit` (`components/KMap/**`), `@katlux/providers` (`services/MapProvider/**`, `services/types/map.ts`)
- **Related Files**:
  - `packages/katlux-toolkit/src/runtime/components/KMap/KMap.vue`
  - `packages/katlux-toolkit/src/runtime/components/KMap/KMap.logic.ts`
  - `packages/katlux-providers/services/MapProvider/AMapProvider.ts`
  - `packages/katlux-providers/services/MapProvider/CSVGMapProvider.ts`
  - `packages/katlux-providers/services/MapProvider/COSMMapProvider.ts`
  - `packages/katlux-providers/services/MapProvider/CGoogleMapProvider.ts`
  - `packages/katlux-providers/services/DataProvider/ADataProvider.ts`
- **Assignee**: Unassigned

---

## 1. Problem Statement & Motivation

Katlux currently lacks a dedicated Map component. Developers frequently need to display maps across diverse use cases:
- Interactive geographic maps with markers and routes (Google Maps, OpenStreetMap / MapLibre).
- Choropleth and region-based heatmaps (country/state/district analytics).
- Vector SVG maps for indoor floorplans, warehouse bays, seating charts, and offline-capable territory maps.

### Core Architectural Challenges:
1. **Service-Agnostic Component Contract**:
   Developers should not rewrite template markup, event listeners, or marker logic if switching between Google Maps, OpenStreetMap, or offline SVG maps. `<KMap>` must present a unified, declarative API.
2. **Managing Asymmetric Engine Features**:
   Different map providers support different feature sets:
   - Google Maps provides native Street View, live traffic layers, and 45° 3D tilt.
   - OpenStreetMap/Leaflet provides custom raster/vector tile endpoints, offline tile caching, and WMS layers.
   - SVG Maps provide zero-network rendering, custom floorplan coordinate spaces, and direct CSS variable theming.
   The architecture must gracefully handle feature disparity without crashing or leaking provider-specific code into `<KMap>`.
3. **Zero Mandatory Bundle Bloat**:
   `@katlux/toolkit` must not force large 3rd-party mapping libraries onto applications that only need lightweight SVG maps or simple pins.

---

## 2. Proposed Architecture

```
                  ┌──────────────────────────────────────────────┐
                  │              <KMap> Component                │
                  │  (Agnostic UI: center, zoom, bounds, slots)  │
                  └───────────────┬──────────────────────────────┘
                                  │
                                  ▼
                  ┌──────────────────────────────────────────────┐
                  │         AMapProvider (Abstract Base)         │
                  │   - Capability Matrix: supports(feature)     │
                  │   - Coordinate Projection: coordToPixel()    │
                  │   - Viewport: setCenter(), setZoom()         │
                  └──────┬───────────────┬───────────────┬───────┘
                         │               │               │
       ┌─────────────────┴─┐   ┌─────────┴─────────┐   ┌─┴─────────────────┐
       ▼                   ▼   ▼                   ▼   ▼                   ▼
┌──────────────┐ ┌──────────────┐ ┌────────────────┐ ┌───────────────────────┐
│ CSVGMap      │ │ COSMMap      │ │ CGoogleMap     │ │ Custom Engine Adapter │
│ Provider     │ │ Provider     │ │ Provider       │ │ (MapLibre, Mapbox...) │
│ (Zero-dep)   │ │ (OSM/Tiles)  │ │ (Google API)   │ │ (BYO Client)          │
└──────────────┘ └──────────────┘ └────────────────┘ └───────────────────────┘
```

### 2.1. Component Layer: `<KMap>` (`@katlux/toolkit`)
The template remains 100% identical regardless of which mapping service powers the backend:

```html
<KMap
  :map-provider="mapProvider"
  :data-provider="branchesProvider"
  lat-field="lat"
  lng-field="lng"
  region-field="countryCode"
  v-model:center="center"
  v-model:zoom="zoom"
  @marker-click="onMarkerClick"
  @region-click="onRegionClick"
  @bounds-change="onBoundsChange"
>
  <!-- Unified Vue slot for custom marker pins (projected across all engines) -->
  <template #marker="{ item }">
    <div class="custom-pin">{{ item.name }}</div>
  </template>

  <!-- Unified hover tooltip slot -->
  <template #tooltip="{ item }">
    <KPanel>{{ item.details }}</KPanel>
  </template>
</KMap>
```

### 2.2. Provider Contract: `AMapProvider` (`@katlux/providers`)
An abstract base class managing engine lifecycle, viewport transformations, and capability checks:

```ts
export type TMapCapability =
  | 'traffic'
  | 'streetView'
  | 'tilt3D'
  | 'satellite'
  | 'customTiles'
  | 'choropleth'
  | 'heatmap'
  | 'indoorFloorplan'

export interface IMapCoord {
  lat: number
  lng: number
}

export abstract class AMapProvider {
  abstract init(container: HTMLElement): Promise<void>
  abstract destroy(): void

  // Viewport Control
  abstract setCenter(coord: IMapCoord, animated?: boolean): void
  abstract setZoom(zoom: number, animated?: boolean): void
  abstract fitBounds(bounds: { north: number, south: number, east: number, west: number }): void

  // Coordinate Projection Bridge (Powers universal Katlux overlays)
  abstract coordToPixel(coord: IMapCoord): { x: number, y: number }
  abstract pixelToCoord(pixel: { x: number, y: number }): IMapCoord

  // Capability Matrix
  abstract supports(capability: TMapCapability): boolean

  // Layer & Feature Controls (with graceful fallback)
  abstract setLayer(layer: TMapCapability, enabled: boolean): void

  // Escape hatch for direct native engine access
  abstract getNativeInstance(): unknown
}
```

---

## 3. Strategy for Managing Asymmetric Engine Features

1. **Capability Matrix & Graceful Degradation (`supports(feature)`)**:
   - `<KMap>` queries `mapProvider.supports(feature)` before rendering controls or toolbar buttons (e.g. Street View toggle, Satellite switcher, Traffic layer).
   - If a feature is requested programmatically that the active provider does not support (e.g. requesting `'traffic'` on `CSVGMapProvider`), `<KMap>` logs a non-fatal developer warning and skips execution without throwing runtime errors.
2. **Lifting Shared Visual Features into Katlux's Overlay Layer**:
   - Rather than relying on disparate 3rd-party marker/popup APIs, `<KMap>` renders markers via a lightweight, projected DOM overlay layer using `coordToPixel()`.
   - **Vue `#marker` and `#tooltip` slots** work identically on Google Maps, OSM, and SVG.
   - Built-in TypeScript **marker clustering** and **choropleth color interpolation** (`--primary-500` CSS token gradients) run at the Katlux layer, ensuring identical styling across all engines.
3. **Dual Coordinate Space Support (`lat/lng` vs. `x/y`)**:
   - **Geographic Maps** (Google / OSM): Bound by `latField` & `lngField`.
   - **SVG & Floorplan Maps**: Support both `latField`/`lngField` (auto-projected into SVG `viewBox` using `geoBounds`) and direct `xField`/`yField` for indoor spaces, warehouses, or normalized `0..100%` coordinates.
   - **Regions (`regionField`)**: Matches SVG `<path id="...">` elements on SVG maps, and GeoJSON polygon feature IDs on Google/OSM.
4. **Provider-Scoped Options**:
   - Engine-specific configuration remains in the respective provider subclass constructor:
     - `new CGoogleMapProvider({ apiKey, mapType: 'satellite', tilt: 45, streetViewControl: true })`
     - `new COSMMapProvider({ tileUrl: 'https://...', offlineTileCache: ECacheStrategy.IndexedDB })`
     - `new CSVGMapProvider({ svg: worldMapSvg, projection: 'equirectangular', geoBounds: {...} })`

---

## 4. Third-Party Dependency Strategy

- **`CSVGMapProvider`**: 100% dependency-free, pure SVG/DOM and TypeScript.
- **`COSMMapProvider` & `CGoogleMapProvider`**:
  - Zero mandatory build dependencies in `@katlux/toolkit` or `@katlux/providers`.
  - Lazy dynamic script injection on `init(container)` (or Bring-Your-Own-Client via dependency injection `new CGoogleMapProvider({ client: google.maps })`).
  - Tree-shakable: Unused provider classes do not bloat application bundles.

---

## 5. DataProvider (`ADataProvider`) & Real-Time Sync Integration

- **`ADataProvider` Integration**:
  - `<KMap :dataProvider="myDataProvider">` automatically plots rows as pins or regions.
  - Interactive bounding-box filtering: zooming or panning can dispatch bounding-box filters to the provider (`setFilter(...)`), automatically updating connected components (e.g. `KDatatable`).
- **Real-Time Stream Sync (`TASK-006`)**:
  - Binding `<KMap>` to a real-time provider streams live inserts/updates (e.g. moving vehicle coordinates, IoT device statuses) directly onto the map without full component re-mounts.

---

## 6. Acceptance Criteria

- [ ] **Provider Abstraction (`@katlux/providers`)**:
  - Define `AMapProvider`, `TMapCapability`, `IMapCoord`, and provider event contracts in `services/types/map.ts`.
  - Implement `CSVGMapProvider` supporting SVG paths, regions, custom floorplans, and lat/lng projection via `geoBounds`.
  - Implement `COSMMapProvider` supporting OpenStreetMap/raster/vector tiles with optional `ECacheStrategy` tile caching.
  - Implement `CGoogleMapProvider` supporting Google Maps API integration with dynamic script loading and capability detection.
- [ ] **Component Implementation (`@katlux/toolkit`)**:
  - Implement `<KMap>` component with responsive container, zoom/pan controls, and fullscreen toggle.
  - Implement projected overlay layer for custom Vue `#marker` and `#tooltip` slots.
  - Support `ADataProvider` binding with reactive marker filtering and bounds sync.
  - Implement graceful degradation for unsupported provider capabilities.
- [ ] **Showcase & Tests**:
  - Unit tests for `AMapProvider`, coordinate projection (`coordToPixel`/`pixelToCoord`), capability discovery, and SVG projection.
  - Showcase page (`apps/showcase/pages/components/map.vue`) demonstrating seamless switching between SVG, OpenStreetMap, and Google Maps with the same `<KMap>` template.

