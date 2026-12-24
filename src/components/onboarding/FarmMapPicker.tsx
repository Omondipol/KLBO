import { useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  Map as GoogleMap,
  type MapMouseEvent,
} from '@vis.gl/react-google-maps';
import { Crosshair, MapPin } from 'lucide-react';
import { Button, TextField } from '../ds/Primitives';

interface FarmMapPickerProps {
  lat: string;
  lng: string;
  onChange: (lat: string, lng: string) => void;
  readOnly?: boolean;
  label?: string;
}

// Default map center: Nakuru, Kenya (KLBA headquarters)
const DEFAULT_CENTER = { lat: -0.3031, lng: 36.08 };
const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';

export function FarmMapPicker({
  lat,
  lng,
  onChange,
  readOnly = false,
  label = 'Farm Location Pin',
}: FarmMapPickerProps) {
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);

  const parsedLat = Number(lat);
  const parsedLng = Number(lng);
  const hasValidPin =
    lat.trim() !== '' &&
    lng.trim() !== '' &&
    Number.isFinite(parsedLat) &&
    Number.isFinite(parsedLng) &&
    parsedLat >= -90 &&
    parsedLat <= 90 &&
    parsedLng >= -180 &&
    parsedLng <= 180;

  const pinPosition = hasValidPin ? { lat: parsedLat, lng: parsedLng } : DEFAULT_CENTER;

  const handleMapClick = (event: MapMouseEvent) => {
    if (readOnly) return;
    const latLng = event.detail.latLng;
    if (!latLng) return;
    onChange(latLng.lat.toFixed(6), latLng.lng.toFixed(6));
    setGeoError(null);
  };

  const handleUseMyGps = () => {
    if (readOnly || !navigator.geolocation) {
      setGeoError('GPS location is unavailable on this browser. Click the map or enter coordinates.');
      return;
    }
    setLocating(true);
    setGeoError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        onChange(pos.coords.latitude.toFixed(6), pos.coords.longitude.toFixed(6));
        setLocating(false);
      },
      () => {
        setGeoError('Could not read GPS location. Click the map or enter coordinates manually.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[14px] font-bold text-[var(--text-primary)]">
          <MapPin className="w-4 h-4 text-[var(--maroon)]" aria-hidden="true" />
          {label}
        </span>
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
      </div>

      {geoError && (
        <p role="alert" className="text-[13px] font-bold text-[var(--status-error-fg)]">
          {geoError}
        </p>
      )}

      {MAPS_API_KEY ? (
        <div className="w-full h-[280px] rounded-[12px] overflow-hidden border border-[var(--line)] bg-[var(--bg-zebra)]">
          <APIProvider apiKey={MAPS_API_KEY} libraries={['marker']} language="en" region="KE">
            <GoogleMap
              mapId="DEMO_MAP_ID"
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              defaultCenter={pinPosition}
              center={hasValidPin ? pinPosition : undefined}
              defaultZoom={hasValidPin ? 12 : 7}
              gestureHandling="greedy"
              onClick={handleMapClick}
              style={{ width: '100%', height: '100%' }}
            >
              <AdvancedMarker
                position={pinPosition}
                draggable={!readOnly}
                title={hasValidPin ? `Farm pin (${pinPosition.lat}, ${pinPosition.lng})` : 'Click map to place farm pin'}
                onDragEnd={(e) => {
                  if (readOnly || !e.latLng) return;
                  onChange(e.latLng.lat().toFixed(6), e.latLng.lng().toFixed(6));
                }}
              />
            </GoogleMap>
          </APIProvider>
        </div>
      ) : (
        <div className="rounded-[12px] border border-[var(--line)] bg-[var(--bg-zebra)] p-4 text-[14px] text-[var(--text-muted)]">
          Interactive map is unavailable without a map connection. Enter GPS coordinates below or tap <strong>Use my GPS</strong>.
        </div>
      )}

      {!readOnly && (
        <p className="text-[12px] text-[var(--text-muted)]">
          Click anywhere on the map or drag the pin to set your farm&rsquo;s GPS coordinates.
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
