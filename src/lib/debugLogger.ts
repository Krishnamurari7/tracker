import Constants from 'expo-constants';
import { Platform } from 'react-native';

type DebugPayload = {
  sessionId: string;
  runId: string;
  hypothesisId: string;
  location: string;
  message: string;
  data: Record<string, unknown>;
  timestamp: number;
};

const DEBUG_SESSION_ID = 'e9c0b6';

const DEBUG_ENDPOINTS = [
  'http://127.0.0.1:7368/ingest/f2be0ad0-61f7-47a7-a071-3d87e1d7501c',
  'http://10.0.2.2:7368/ingest/f2be0ad0-61f7-47a7-a071-3d87e1d7501c',
];

function resolveDynamicHostEndpoint(): string | null {
  const expoHostUri =
    ((Constants as unknown as { expoConfig?: { hostUri?: string } }).expoConfig?.hostUri ?? null) ||
    null;
  if (!expoHostUri) return null;
  const host = expoHostUri.split(':')[0]?.trim();
  if (!host) return null;
  return `http://${host}:7368/ingest/f2be0ad0-61f7-47a7-a071-3d87e1d7501c`;
}

export function sendDebugLog(payload: Omit<DebugPayload, 'sessionId' | 'timestamp'> & { timestamp?: number }) {
  const body = JSON.stringify({
    sessionId: DEBUG_SESSION_ID,
    timestamp: payload.timestamp ?? Date.now(),
    ...payload,
  });

  const endpoints = [...DEBUG_ENDPOINTS];
  const dynamicEndpoint = resolveDynamicHostEndpoint();
  if (dynamicEndpoint && !endpoints.includes(dynamicEndpoint)) {
    endpoints.push(dynamicEndpoint);
  }

  if (Platform.OS === 'web' && typeof navigator !== 'undefined' && 'sendBeacon' in navigator) {
    const blob = new Blob([body], { type: 'application/json' });
    for (const endpoint of endpoints) {
      try {
        navigator.sendBeacon(endpoint, blob);
      } catch {
        // ignore and let fetch fallback run
      }
    }
  }

  for (const endpoint of endpoints) {
    fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Debug-Session-Id': DEBUG_SESSION_ID,
      },
      // Helps avoid dropped requests during screen transitions/unmounts on web.
      ...(Platform.OS === 'web' ? { keepalive: true as const, mode: 'no-cors' as const } : {}),
      body,
    }).catch(() => {});
  }
}
