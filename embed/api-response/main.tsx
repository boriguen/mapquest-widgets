/**
 * Entry point of the static API-response embed, built by `npm run build:embed` (scripts/build-embed.mjs) into plain
 * files that the developer docs serve under their own base path. Everything it loads sits next to index.html.
 */

import { createRoot } from 'react-dom/client';
import { setPublicAssetBase } from '@/lib/publicAssetUrl';
import ApiResponseEmbed from './ApiResponseEmbed';

setPublicAssetBase(new URL('./', document.baseURI).href);

const root = document.getElementById('root');
if (!root) throw new Error('embed/api-response: index.html has no #root element');
createRoot(root).render(<ApiResponseEmbed />);
