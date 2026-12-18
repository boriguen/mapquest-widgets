/**
 * Turns a MapQuest API response into what the API-response embed draws: pins, a route line and areas.
 * Pure: the embed page (app/embed/api-response) passes the operationId and the body the docs try-it client received.
 */

export type LatLng = { lat: number; lng: number };
export type MapPin = LatLng & { label: string };

export type ApiResponseFeatures = {
  pins: MapPin[];
  route: LatLng[];
  areas: LatLng[][];
  /** Shown over the map when the drawing is partial, such as a route without its shape. */
  note?: string;
};

export type ApiResponseMap =
  | { kind: 'features'; features: ApiResponseFeatures }
  | { kind: 'empty' }
  | { kind: 'unsupported' };

type Converter = (body: unknown) => ApiResponseFeatures;

function record(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function point(lat: unknown, lng: unknown): LatLng | undefined {
  if (typeof lat !== 'number' || typeof lng !== 'number') return undefined;
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return undefined;
  return { lat, lng };
}

/** `{ lat, lng }` objects, as in the legacy APIs. */
function latLng(value: unknown): LatLng | undefined {
  const { lat, lng } = record(value);
  return point(lat, lng);
}

/** A GeoJSON position, `[lng, lat]`. */
function position(value: unknown): LatLng | undefined {
  const [lng, lat] = list(value);
  return point(lat, lng);
}

/** A flat `[lat, lng, lat, lng, …]` list, as in `shapePoints`. */
function flatLatLngs(value: unknown): LatLng[] {
  const numbers = list(value);
  const points: LatLng[] = [];
  for (let i = 0; i + 1 < numbers.length; i += 2) {
    const next = point(numbers[i], numbers[i + 1]);
    if (next) points.push(next);
  }
  return points;
}

function pin(location: LatLng | undefined, label: string): MapPin[] {
  return location ? [{ ...location, label }] : [];
}

function nothing(): ApiResponseFeatures {
  return { pins: [], route: [], areas: [] };
}

/** Geocoding: `results[].locations[].latLng`. */
function geocodingFeatures(body: unknown): ApiResponseFeatures {
  const pins = list(record(body).results).flatMap(result =>
    list(record(result).locations).flatMap(item => {
      const location = record(item);
      const label = [location.street, location.adminArea5, location.adminArea3, location.postalCode]
        .map(text)
        .filter(Boolean)
        .join(', ');
      return pin(latLng(location.latLng) ?? latLng(location.displayLatLng), label);
    }),
  );
  return { ...nothing(), pins };
}

/** Directions: the stops, and `route.shape.shapePoints` when the request asked for a shape. */
function routeFeatures(body: unknown): ApiResponseFeatures {
  const route = record(record(body).route);
  const pins = list(route.locations).flatMap((item, index) => {
    const location = record(item);
    const label = [location.street, location.adminArea5].map(text).filter(Boolean).join(', ');
    return pin(latLng(location.latLng) ?? latLng(location.displayLatLng), label || `Stop ${index + 1}`);
  });
  const shape = flatLatLngs(record(route.shape).shapePoints);
  if (shape.length >= 2) return { ...nothing(), pins, route: shape };

  const maneuverPoints = list(route.legs).flatMap(leg =>
    list(record(leg).maneuvers).flatMap(maneuver => {
      const start = latLng(record(maneuver).startPoint);
      return start ? [start] : [];
    }),
  );
  if (maneuverPoints.length < 2) return { ...nothing(), pins };
  return {
    ...nothing(),
    pins,
    route: maneuverPoints,
    note: 'Straight lines join the turns. Add fullShape=true to the request to draw the road shape.',
  };
}

function polygonRings(geometry: Record<string, unknown>): LatLng[][] {
  const outerRings =
    geometry.type === 'Polygon'
      ? [list(geometry.coordinates)[0]]
      : geometry.type === 'MultiPolygon'
        ? list(geometry.coordinates).map(polygon => list(polygon)[0])
        : [];
  return outerRings
    .map(ring => list(ring).flatMap(coordinates => {
      const next = position(coordinates);
      return next ? [next] : [];
    }))
    .filter(ring => ring.length >= 3);
}

/** Isoline: the `isolines` GeoJSON FeatureCollection, and the starting point. */
function isolineFeatures(body: unknown): ApiResponseFeatures {
  const response = record(body);
  const collection = response.type === 'FeatureCollection' ? response : record(response.isolines);
  const areas = list(collection.features).flatMap(feature => polygonRings(record(record(feature).geometry)));
  return { ...nothing(), pins: pin(latLng(record(response.from).latLng), 'Start'), areas };
}

/** Place search and search ahead: `results[].place`, a GeoJSON Point feature. */
function placeFeatures(body: unknown): ApiResponseFeatures {
  const pins = list(record(body).results).flatMap(item => {
    const result = record(item);
    const geometry = record(record(result.place).geometry);
    if (geometry.type !== 'Point') return [];
    return pin(position(geometry.coordinates), text(result.displayString) || text(result.name));
  });
  return { ...nothing(), pins };
}

/** Search v2: `searchResults[].shapePoints` (`[lat, lng]`). */
function searchFeatures(body: unknown): ApiResponseFeatures {
  const pins = list(record(body).searchResults).flatMap(item => {
    const result = record(item);
    const fields = record(result.fields);
    const label = [result.name, fields.address, fields.city].map(text).filter(Boolean).join(', ');
    return pin(flatLatLngs(result.shapePoints)[0] ?? point(fields.lat, fields.lng), label);
  });
  return { ...nothing(), pins };
}

/** Traffic incidents: `incidents[].lat` and `lng`. */
function incidentFeatures(body: unknown): ApiResponseFeatures {
  const pins = list(record(body).incidents).flatMap(item => {
    const incident = record(item);
    return pin(point(incident.lat, incident.lng), text(incident.shortDesc));
  });
  return { ...nothing(), pins };
}

const CONVERTERS: Record<string, Converter> = {
  geocodeAddress: geocodingFeatures,
  geocodeAddressPost: geocodingFeatures,
  reverseGeocode: geocodingFeatures,
  reverseGeocodePost: geocodingFeatures,
  batchGeocode: geocodingFeatures,
  batchGeocodePost: geocodingFeatures,
  calculateRoute: routeFeatures,
  calculateRoutePost: routeFeatures,
  optimizeRoute: routeFeatures,
  optimizeRoutePost: routeFeatures,
  calculateAlternateRoutes: routeFeatures,
  calculateAlternateRoutesPost: routeFeatures,
  getRouteShape: routeFeatures,
  calculateTimeIsoline: isolineFeatures,
  calculateTimeIsolinePost: isolineFeatures,
  calculateDistanceIsoline: isolineFeatures,
  calculateDistanceIsolinePost: isolineFeatures,
  searchPlacesV4: placeFeatures,
  searchPlacesV5: placeFeatures,
  searchPlacesV5Post: placeFeatures,
  getPredictionsV3: placeFeatures,
  getPredictionsV5: placeFeatures,
  getPredictionsV5Post: placeFeatures,
  searchRadius: searchFeatures,
  searchRadiusPost: searchFeatures,
  searchRectangle: searchFeatures,
  searchRectanglePost: searchFeatures,
  searchPolygon: searchFeatures,
  searchPolygonPost: searchFeatures,
  searchCorridor: searchFeatures,
  searchCorridorPost: searchFeatures,
  searchBase: searchFeatures,
  searchBasePost: searchFeatures,
  getTrafficIncidents: incidentFeatures,
  getTrafficIncidentsPost: incidentFeatures,
};

/** What to draw for one operation's response: features, nothing (no results), or no preview for this operation. */
export function apiResponseToMap(operationId: string, body: unknown): ApiResponseMap {
  const converter = Object.hasOwn(CONVERTERS, operationId) ? CONVERTERS[operationId] : undefined;
  if (!converter) return { kind: 'unsupported' };
  const features = converter(body);
  const isEmpty = features.pins.length === 0 && features.route.length === 0 && features.areas.length === 0;
  return isEmpty ? { kind: 'empty' } : { kind: 'features', features };
}

/** Every drawn point, for fitting the map to the response. */
export function featurePoints(features: ApiResponseFeatures): LatLng[] {
  return [...features.pins, ...features.route, ...features.areas.flat()];
}
