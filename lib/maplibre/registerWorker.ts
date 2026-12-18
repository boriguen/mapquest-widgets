import { setWorkerUrl } from 'maplibre-gl';
import { publicAssetUrl } from '@/lib/publicAssetUrl';

let registered = false;

/** MapLibre v6 requires an explicit worker URL when bundled by Next.js/webpack. */
export function registerMaplibreWorker() {
  if (registered || typeof window === 'undefined') return;
  registered = true;
  setWorkerUrl(new URL(publicAssetUrl('maplibre-gl-worker.mjs'), window.location.origin).href);
}
