/**
 * The postMessage protocol between the MapQuest developer docs and the API-response embed (embed/api-response),
 * which the docs site serves from its own origin: the embed says it is ready, then the docs post each try-it response.
 */

export const API_RESPONSE_MESSAGE_TYPE = 'mapquest:api-response';
export const EMBED_READY_MESSAGE_TYPE = 'mapquest:embed-ready';

/** A try-it response from the docs, with the key the visitor entered there (used for map tiles and styles). */
export type ApiResponseMessage = {
  type: typeof API_RESPONSE_MESSAGE_TYPE;
  operationId: string;
  request: { url: string; method: string };
  body: unknown;
  apiKey: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}

/** The message as an ApiResponseMessage, or undefined when it is anything else. */
export function parseApiResponseMessage(data: unknown): ApiResponseMessage | undefined {
  if (!isRecord(data) || data.type !== API_RESPONSE_MESSAGE_TYPE) return undefined;
  const { operationId, request, body, apiKey } = data;
  if (!isNonEmptyString(operationId) || !isNonEmptyString(apiKey) || !isRecord(request)) return undefined;
  if (!isNonEmptyString(request.url) || !isNonEmptyString(request.method)) return undefined;
  return {
    type: API_RESPONSE_MESSAGE_TYPE,
    operationId,
    request: { url: request.url, method: request.method },
    body,
    apiKey: apiKey.trim(),
  };
}
