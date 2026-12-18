/**
 * Draws a MapQuest API response on a map, for the try-it client of the developer docs. The docs frame this page from
 * their own origin, wait for `mapquest:embed-ready`, then post each response (lib/apiResponseMessage.ts), which
 * lib/apiResponseFeatures.ts turns into pins, a route and areas. Tiles and styles load straight from MapQuest with the
 * key the visitor entered in the docs; no key is read from the URL and no server route is used.
 */

import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import MapQuestMap from '@/components/widgets/MapQuestMap';
import { apiResponseToMap, featurePoints, type LatLng } from '@/lib/apiResponseFeatures';
import {
  EMBED_READY_MESSAGE_TYPE,
  parseApiResponseMessage,
  type ApiResponseMessage,
} from '@/lib/apiResponseMessage';

const ACCENT_COLOR = '#2563eb';

const STATUS_STYLE: CSSProperties = {
  display: 'flex',
  height: '100vh',
  alignItems: 'center',
  justifyContent: 'center',
  padding: '0 24px',
  textAlign: 'center',
  fontSize: 14,
  color: '#6b7280',
};

const NOTE_STYLE: CSSProperties = {
  position: 'absolute',
  left: 12,
  right: 12,
  bottom: 12,
  margin: 0,
  padding: '8px 12px',
  borderRadius: 6,
  background: 'rgba(255, 255, 255, 0.92)',
  boxShadow: '0 1px 3px rgba(0, 0, 0, 0.2)',
  fontSize: 12,
  color: '#374151',
};

type Received = { message: ApiResponseMessage; sequence: number };

function boundsOf(points: LatLng[]) {
  const lats = points.map((p) => p.lat);
  const lngs = points.map((p) => p.lng);
  return {
    north: Math.max(...lats),
    south: Math.min(...lats),
    east: Math.max(...lngs),
    west: Math.min(...lngs),
  };
}

export default function ApiResponseEmbed() {
  const [received, setReceived] = useState<Received>();

  useEffect(() => {
    let sequence = 0;
    const onMessage = (event: MessageEvent) => {
      // The docs site serves this page, so only its own parent page, on the same origin, may send responses.
      if (event.source !== window.parent || event.origin !== window.location.origin) return;
      const message = parseApiResponseMessage(event.data);
      if (message) setReceived({ message, sequence: ++sequence });
    };
    window.addEventListener('message', onMessage);
    window.parent.postMessage({ type: EMBED_READY_MESSAGE_TYPE }, window.location.origin);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const view = useMemo(
    () => (received ? apiResponseToMap(received.message.operationId, received.message.body) : undefined),
    [received],
  );

  if (!received || !view) return <div style={STATUS_STYLE}>Send a request to see the response on a map.</div>;
  if (view.kind === 'unsupported') return <div style={STATUS_STYLE}>No map preview for this operation</div>;
  if (view.kind === 'empty') return <div style={STATUS_STYLE}>Nothing in this response to draw on a map.</div>;

  const { features } = view;
  const points = featurePoints(features);
  return (
    <main style={{ position: 'relative', height: '100vh' }}>
      <MapQuestMap
        clientApiKey={received.message.apiKey}
        center={points[0]}
        height="100vh"
        accentColor={ACCENT_COLOR}
        markers={features.pins.map((p) => ({ lat: p.lat, lng: p.lng, label: p.label || undefined, color: ACCENT_COLOR }))}
        polygons={features.areas.map((coordinates) => ({ coordinates, color: ACCENT_COLOR, fillOpacity: 0.2 }))}
        showRoute={features.route.length >= 2}
        routePolyline={features.route}
        routeColor={ACCENT_COLOR}
        trafficRibbon={false}
        fitBounds={{ ...boundsOf(points), maxZoom: 13, padding: 48, durationMs: 0, fitKey: received.sequence }}
      />
      {features.note && <p style={NOTE_STYLE}>{features.note}</p>}
    </main>
  );
}
