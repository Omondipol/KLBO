import { useEffect, useRef, useState, type FormEvent } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Crosshair, ExternalLink, MapPin, Navigation, Search } from 'lucide-react';
import { Button, TextField } from '../ds/Primitives';
import {
  DEFAULT_KENYA_CENTER,
  KENYA_COUNTY_CENTERS,
  buildGeoUri,
  buildGoogleMapsDirectionsUrl,
  buildGoogleMapsPinUrl,
  buildOpenStreetMapUrl,
  isValidCoords,
  searchKenyaPlaces,
  type PlaceSearchResult,
} from '../../lib/mapLinks';

interface FarmMapPickerProps {
  lat: string;
  lng: string;
  onChange: (lat: string, lng: string) => void;
  readOnly?: boolean;
  label?: string;
  county?: string;
  placeLabel?: string;
}

const FARM_PIN_ICON = L.divIcon({
  className: 'klba-farm-pin',
  html: `<div style="position:relative;width:30px;height:38px;display:flex;align-items:center;justify-content:center;">
    <svg width="30" height="38" viewBox="0 0 30 38" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M15 1C7.268 1 1 7.268 1 15C1 24.8 15 37 15 37C15 37 29 24.8 29 15C29 7.268 22.732 1 15 1Z" fill="#7B1113" stroke="#FFFFFF" stroke-width="2"/>
      <circle cx="15" cy="14.5" r="5.5" fill="#B0E888" stroke="#3E7D1F" stroke-width="1.8"/>
    </svg>
  </div>`,
  iconSize: [30, 38],
  iconAnchor: [15, 37],
  popupAnchor: [0, -34],
});

const COUNTY_OPTIONS = [
  'Nakuru',
  'Laikipia',
  'Nyeri',
  'Kiambu',
  'Uasin Gishu',
  'Kericho',
  'Nairobi',
  'Meru',
  'Kisumu',
  'Kilifi',
  'Nyandarua',
  'Muranga',
  'Kirinyaga',
  'Embu',
  'Machakos',
  'Kajiado',
  'Narok',
  'Bomet',
  'Nandi',
  'Trans Nzoia',
  'Bungoma',
  'Kakamega',
  'Baringo',
  'Mombasa',
];

export function FarmMapPicker({
  lat,
  lng,
  onChange,
  readOnly = false,
  label = 'Farm Location Pin',
  county,
  placeLabel,
}: FarmMapPickerProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const onChangeRef = useRef(onChange);
  const readOnlyRef = useRef(readOnly);
  const tileErrorsRef = useRef(0);

  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [tileOffline, setTileOffline] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<PlaceSearchResult[]>([]);
  const [searchNotice, setSearchNotice] = useState<string | null>(null);
  const [selectedCountyJump, setSelectedCountyJump] = useState(county || '');

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    readOnlyRef.current = readOnly;
  }, [readOnly]);

  const parsedLat = Number(lat);
  const parsedLng = Number(lng);
  const hasValidPin =
    lat.trim() !== '' && lng.trim() !== '' && isValidCoords(parsedLat, parsedLng);

  const pinPosition = hasValidPin ? { lat: parsedLat, lng: parsedLng } : DEFAULT_KENYA_CENTER;

  // Initialize Leaflet map once
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container || mapRef.current) return;

    const map = L.map(container, {
      center: [pinPosition.lat, pinPosition.lng],
      zoom: hasValidPin ? 13 : 7,
      scrollWheelZoom: true,
      zoomControl: true,
    });

    const tileLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
    });

    tileLayer.on('tileerror', () => {
      tileErrorsRef.current += 1;
      if (tileErrorsRef.current >= 4) {
        setTileOffline(true);
      }
    });
    tileLayer.on('tileload', () => {
      tileErrorsRef.current = 0;
      setTileOffline(false);
    });

    tileLayer.addTo(map);

    const marker = L.marker([pinPosition.lat, pinPosition.lng], {
      icon: FARM_PIN_ICON,
      draggable: !readOnlyRef.current,
      title: placeLabel || 'Farm location pin',
    }).addTo(map);

    marker.on('dragend', () => {
      if (readOnlyRef.current) return;
      const pos = marker.getLatLng();
      onChangeRef.current(pos.lat.toFixed(6), pos.lng.toFixed(6));
      setGeoError(null);
    });

    map.on('click', (event: L.LeafletMouseEvent) => {
      if (readOnlyRef.current) return;
      marker.setLatLng(event.latlng);
      onChangeRef.current(event.latlng.lat.toFixed(6), event.latlng.lng.toFixed(6));
      setGeoError(null);
    });

    mapRef.current = map;
    markerRef.current = marker;

    // Ensure tiles render accurately inside accordions, tabs, or flex containers
    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 120);

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            map.invalidateSize();
          })
        : null;
    resizeObserver?.observe(container);

    return () => {
      window.clearTimeout(resizeTimer);
      resizeObserver?.disconnect();
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep marker draggable state synced if readOnly toggles
  useEffect(() => {
    const marker = markerRef.current;
    if (!marker) return;
    if (readOnly) marker.dragging?.disable();
    else marker.dragging?.enable();
  }, [readOnly]);

  // Sync map view & marker when lat/lng props change externally
  useEffect(() => {
    const map = mapRef.current;
    const marker = markerRef.current;
    if (!map || !marker || !hasValidPin) return;

    const current = marker.getLatLng();
    const moved =
      Math.abs(current.lat - parsedLat) > 0.000005 ||
      Math.abs(current.lng - parsedLng) > 0.000005;

    if (moved) {
      marker.setLatLng([parsedLat, parsedLng]);
      map.setView([parsedLat, parsedLng], Math.max(map.getZoom(), 13), {
        animate: true,
      });
    }
  }, [hasValidPin, parsedLat, parsedLng]);

  const handleUseMyGps = () => {
    if (readOnly || !navigator.geolocation) {
      setGeoError(
        'GPS location is unavailable on this browser. Click the map or enter coordinates manually.'
      );
      return;
    }
    setLocating(true);
    setGeoError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextLat = pos.coords.latitude;
        const nextLng = pos.coords.longitude;
        onChange(nextLat.toFixed(6), nextLng.toFixed(6));
        if (mapRef.current && markerRef.current) {
          markerRef.current.setLatLng([nextLat, nextLng]);
          mapRef.current.setView([nextLat, nextLng], 15, { animate: true });
        }
        setLocating(false);
      },
      () => {
        setGeoError(
          'Could not read GPS location. Check location permissions, click the map, or enter coordinates.'
        );
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handlePlaceSearch = async (e?: FormEvent) => {
    e?.preventDefault();
    if (readOnly) return;
    const q = searchQuery.trim();
    if (!q) {
      setSearchNotice('Enter a town, ward, sub-county, or landmark in Kenya.');
      setSearchResults([]);
      return;
    }
    setSearching(true);
    setSearchNotice(null);
    try {
      const results = await searchKenyaPlaces(q);
      setSearchResults(results);
      if (results.length === 0) {
        setSearchNotice('No matching places found in Kenya. Try a nearby town or county.');
      }
    } catch {
      setSearchResults([]);
      setSearchNotice(
        'Online place search is unavailable right now. Use county jump, GPS, or click directly on the map.'
      );
    } finally {
      setSearching(false);
    }
  };

  const handleSelectSearchResult = (place: PlaceSearchResult) => {
    onChange(place.lat.toFixed(6), place.lng.toFixed(6));
    if (mapRef.current && markerRef.current) {
      markerRef.current.setLatLng([place.lat, place.lng]);
      mapRef.current.setView([place.lat, place.lng], 14, { animate: true });
    }
    setSearchResults([]);
    setSearchNotice(null);
    setGeoError(null);
  };

  const handleJumpCounty = (countyName: string) => {
    setSelectedCountyJump(countyName);
    const coords = KENYA_COUNTY_CENTERS[countyName];
    if (!coords) return;
    onChange(coords.lat.toFixed(6), coords.lng.toFixed(6));
    if (mapRef.current && markerRef.current) {
      markerRef.current.setLatLng([coords.lat, coords.lng]);
      mapRef.current.setView([coords.lat, coords.lng], 11, { animate: true });
    }
    setGeoError(null);
  };

  const farmLinkInput = {
    name: placeLabel,
    county,
    locationCoords: hasValidPin ? { lat: parsedLat, lng: parsedLng } : null,
  };
  const osmUrl = buildOpenStreetMapUrl(farmLinkInput);
  const googlePinUrl = buildGoogleMapsPinUrl(farmLinkInput);
  const googleDirectionsUrl = buildGoogleMapsDirectionsUrl(farmLinkInput);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[14px] font-bold text-[var(--text-primary)]">
          <MapPin className="w-4 h-4 text-[var(--maroon)]" aria-hidden="true" />
          {label}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          {!readOnly && (
            <Button
              type="button"
              variant="secondary"
              onClick={handleUseMyGps}
              disabled={locating}
              className="text-[13px] px-3 min-h-[38px]"
            >
              <Crosshair className="w-4 h-4" aria-hidden="true" />
              {locating ? 'Locating...' : 'Use my GPS'}
            </Button>
          )}
          <a
            href={googlePinUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-[8px] border border-[var(--line)] bg-[var(--bg-surface)] text-[13px] font-bold text-[var(--text-link)] hover:bg-[var(--bg-zebra)]"
          >
            <MapPin className="w-3.5 h-3.5 text-[#7B1113]" aria-hidden="true" />
            Google Maps Pin
          </a>
          <a
            href={googleDirectionsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-[8px] border border-[var(--green-700)] bg-[var(--green-50)] text-[13px] font-bold text-[#111111] hover:opacity-90"
          >
            <Navigation className="w-3.5 h-3.5 text-[#3E7D1F]" aria-hidden="true" />
            Directions
          </a>
          <a
            href={osmUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-[8px] border border-[var(--line)] bg-[var(--bg-surface)] text-[13px] font-bold text-[var(--text-primary)] hover:bg-[var(--bg-zebra)]"
          >
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            OpenStreetMap
          </a>
          {hasValidPin && (
            <a
              href={buildGeoUri(parsedLat, parsedLng, placeLabel || 'Farm location')}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-[8px] border border-[var(--line)] bg-[var(--bg-surface)] text-[13px] font-bold text-[var(--text-primary)] hover:bg-[var(--bg-zebra)]"
            >
              <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
              Maps app
            </a>
          )}
        </div>
      </div>

      {!readOnly && (
        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_200px] gap-2 items-end">
          <div className="space-y-1">
            <label
              htmlFor="farm-place-search"
              className="block text-[13px] font-bold text-[var(--text-primary)]"
            >
              Search town or area in Kenya (free map lookup)
            </label>
            <input
              id="farm-place-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handlePlaceSearch();
                }
              }}
              placeholder="e.g. Naivasha, Nanyuki, Eldoret, Gilgil..."
              className="w-full min-h-[42px] rounded-[8px] border border-[var(--line)] bg-[var(--bg-surface)] px-3 text-[14px] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--green-700)]"
            />
          </div>
          <Button
            type="button"
            variant="secondary"
            onClick={() => void handlePlaceSearch()}
            disabled={searching}
            className="min-h-[42px] px-4"
          >
            <Search className="w-4 h-4" aria-hidden="true" />
            {searching ? 'Searching...' : 'Find'}
          </Button>
          <div className="space-y-1">
            <label
              htmlFor="farm-county-jump"
              className="block text-[13px] font-bold text-[var(--text-primary)]"
            >
              Jump to county
            </label>
            <select
              id="farm-county-jump"
              value={selectedCountyJump}
              onChange={(e) => handleJumpCounty(e.target.value)}
              className="w-full min-h-[42px] rounded-[8px] border border-[var(--line)] bg-[var(--bg-surface)] px-3 text-[14px] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--green-700)]"
            >
              <option value="">Select county...</option>
              {COUNTY_OPTIONS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {searchResults.length > 0 && (
        <ul
          aria-label="Matching locations in Kenya"
          className="divide-y divide-[var(--line)] rounded-[10px] border border-[var(--line)] bg-[var(--bg-surface)] overflow-hidden"
        >
          {searchResults.map((place) => (
            <li key={place.placeId}>
              <button
                type="button"
                onClick={() => handleSelectSearchResult(place)}
                className="w-full text-left px-3 py-2.5 text-[13px] hover:bg-[var(--bg-zebra)] flex items-start gap-2"
              >
                <MapPin className="w-4 h-4 mt-0.5 shrink-0 text-[var(--maroon)]" aria-hidden="true" />
                <span>
                  <span className="block font-semibold text-[var(--text-primary)]">
                    {place.displayName}
                  </span>
                  <span className="text-[12px] font-mono text-[var(--text-muted)]">
                    {place.lat.toFixed(5)}, {place.lng.toFixed(5)}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {searchNotice && (
        <p role="status" className="text-[13px] text-[var(--text-muted)]">
          {searchNotice}
        </p>
      )}

      {geoError && (
        <p role="alert" className="text-[13px] font-bold text-[var(--status-error-fg)]">
          {geoError}
        </p>
      )}

      <div className="relative z-0 w-full h-[300px] rounded-[12px] overflow-hidden border border-[var(--line)] bg-[var(--bg-zebra)]">
        <div
          ref={mapContainerRef}
          className="w-full h-full"
          aria-label={readOnly ? 'Farm location map preview' : 'Interactive farm location map'}
        />
        {tileOffline && (
          <div className="absolute inset-x-2 bottom-2 z-[500] rounded-[8px] border border-amber-300 bg-amber-50/95 px-3 py-2 text-[12px] text-amber-900 shadow-sm">
            Map tiles are currently offline. You can still tap <strong>Use my GPS</strong>, pick a county, or enter coordinates below.
          </div>
        )}
      </div>

      {!readOnly && (
        <p className="text-[12px] text-[var(--text-muted)]">
          Free interactive map powered by OpenStreetMap &mdash; no API key required. Search a town, tap the map, or drag the red pin to mark your farm.
        </p>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <TextField
          id="farm-gps-lat"
          label="Latitude"
          type="number"
          step="any"
          disabled={readOnly}
          placeholder="-0.303100"
          value={lat}
          onChange={(e) => onChange(e.target.value, lng)}
        />
        <TextField
          id="farm-gps-lng"
          label="Longitude"
          type="number"
          step="any"
          disabled={readOnly}
          placeholder="36.080000"
          value={lng}
          onChange={(e) => onChange(lat, e.target.value)}
        />
      </div>
    </div>
  );
}
