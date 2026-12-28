export interface LatLng {
  lat: number;
  lng: number;
}

// Default map center: Nakuru, Kenya (KLBA headquarters)
export const DEFAULT_KENYA_CENTER: LatLng = { lat: -0.3031, lng: 36.08 };

export const KENYA_COUNTY_CENTERS: Record<string, LatLng> = {
  Nakuru: { lat: -0.3031, lng: 36.08 },
  Laikipia: { lat: 0.3606, lng: 36.7819 },
  Nyeri: { lat: -0.4169, lng: 36.9514 },
  Kiambu: { lat: -1.1714, lng: 36.8356 },
  'Uasin Gishu': { lat: 0.5143, lng: 35.2698 },
  Kericho: { lat: -0.3689, lng: 35.2863 },
  Nairobi: { lat: -1.2864, lng: 36.8172 },
  Meru: { lat: 0.047, lng: 37.6559 },
  Kisumu: { lat: -0.0917, lng: 34.768 },
  Kilifi: { lat: -3.6305, lng: 39.8499 },
  Nyandarua: { lat: -0.1804, lng: 36.523 },
  Muranga: { lat: -0.7839, lng: 37.04 },
  "Murang'a": { lat: -0.7839, lng: 37.04 },
  Kirinyaga: { lat: -0.4989, lng: 37.2803 },
  Embu: { lat: -0.5388, lng: 37.4596 },
  Machakos: { lat: -1.5177, lng: 37.2634 },
  Kajiado: { lat: -1.8524, lng: 36.7768 },
  Narok: { lat: -1.0783, lng: 35.8601 },
  Bomet: { lat: -0.7813, lng: 35.3416 },
  Nandi: { lat: 0.1836, lng: 35.1269 },
  'Trans Nzoia': { lat: 1.0191, lng: 35.0023 },
  Bungoma: { lat: 0.5635, lng: 34.5606 },
  Kakamega: { lat: 0.2827, lng: 34.7519 },
  Baringo: { lat: 0.4919, lng: 35.743 },
  Mombasa: { lat: -4.0435, lng: 39.6682 },
  Eldoret: { lat: 0.5143, lng: 35.2698 },
};

export interface PlaceSearchResult {
  placeId: string;
  displayName: string;
  lat: number;
  lng: number;
}

interface NominatimItem {
  place_id?: number | string;
  display_name?: string;
  lat?: string;
  lon?: string;
}

export function isValidCoords(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

/**
 * Free OpenStreetMap link for a farm (no API key or billing required).
 */
export function buildOpenStreetMapUrl(farm?: {
  name?: string;
  physicalLocation?: string;
  subCounty?: string;
  county?: string;
  locationCoords?: { lat: number; lng: number } | null;
} | null): string {
  if (!farm) return 'https://www.openstreetmap.org/#map=7/-0.3031/36.0800';
  const coords = farm.locationCoords;
  if (coords && isValidCoords(coords.lat, coords.lng)) {
    const latStr = coords.lat.toFixed(6);
    const lngStr = coords.lng.toFixed(6);
    return `https://www.openstreetmap.org/?mlat=${latStr}&mlon=${lngStr}#map=16/${latStr}/${lngStr}`;
  }
  const query = [farm.name, farm.physicalLocation, farm.subCounty, farm.county, 'Kenya']
    .filter(Boolean)
    .join(', ');
  return `https://www.openstreetmap.org/search?query=${encodeURIComponent(query || 'Kenya')}`;
}

/**
 * Free Google Maps pin link (standard web URL — zero API key or billing required).
 */
export function buildGoogleMapsPinUrl(farm?: {
  name?: string;
  physicalLocation?: string;
  subCounty?: string;
  county?: string;
  locationCoords?: { lat: number; lng: number } | null;
} | null): string {
  if (!farm) return 'https://www.google.com/maps?q=-0.303100,36.080000';
  const coords = farm.locationCoords;
  if (coords && isValidCoords(coords.lat, coords.lng)) {
    return `https://www.google.com/maps?q=${coords.lat.toFixed(6)},${coords.lng.toFixed(6)}`;
  }
  const query = [farm.name, farm.physicalLocation, farm.subCounty, farm.county, 'Kenya']
    .filter(Boolean)
    .join(', ');
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query || 'Kenya')}`;
}

/**
 * Free Google Maps turn-by-turn directions link (standard web URL — zero API key or billing required).
 */
export function buildGoogleMapsDirectionsUrl(farm?: {
  name?: string;
  physicalLocation?: string;
  subCounty?: string;
  county?: string;
  locationCoords?: { lat: number; lng: number } | null;
} | null): string {
  if (!farm) return 'https://www.google.com/maps';
  const coords = farm.locationCoords;
  if (coords && isValidCoords(coords.lat, coords.lng)) {
    return `https://www.google.com/maps/dir/?api=1&destination=${coords.lat.toFixed(6)},${coords.lng.toFixed(6)}&travelmode=driving`;
  }
  const query = [farm.name, farm.physicalLocation, farm.subCounty, farm.county, 'Kenya']
    .filter(Boolean)
    .join(', ');
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(query || 'Kenya')}&travelmode=driving`;
}

/**
 * Native device geo: URI so Android/iOS phones can open the pin in any installed map app.
 */
export function buildGeoUri(lat: number, lng: number, label = 'Farm location'): string {
  const latStr = lat.toFixed(6);
  const lngStr = lng.toFixed(6);
  return `geo:${latStr},${lngStr}?q=${latStr},${lngStr}(${encodeURIComponent(label)})`;
}

/**
 * Free geocoding search within Kenya via OpenStreetMap Nominatim (no API key required).
 */
export async function searchKenyaPlaces(
  query: string,
  signal?: AbortSignal
): Promise<PlaceSearchResult[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=ke&limit=5&addressdetails=0&q=${encodeURIComponent(trimmed)}`;
  const res = await fetch(url, {
    signal,
    headers: { 'Accept-Language': 'en' },
  });
  if (!res.ok) {
    throw new Error('Location search is temporarily unavailable.');
  }
  const data = (await res.json()) as NominatimItem[];
  return data
    .map((item) => {
      const lat = Number(item.lat);
      const lng = Number(item.lon);
      if (!isValidCoords(lat, lng) || !item.display_name) return null;
      return {
        placeId: String(item.place_id ?? `${lat},${lng}`),
        displayName: item.display_name,
        lat,
        lng,
      };
    })
    .filter((x): x is PlaceSearchResult => x !== null);
}
