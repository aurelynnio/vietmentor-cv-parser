export const BACKEND_WARMUP_INTERVAL_MS = 10 * 60 * 1_000;
export const PARSE_REQUEST_TIMEOUT_MS = 120_000;

const LAST_WARMUP_KEY = 'cv-studio:backend-warmed-at:v1';
const WARMUP_TIMEOUT_MS = 75_000;

let pendingWarmup: Promise<boolean> | null = null;

export function getBackendApiAccessToken(): string | null {
  const token = process.env.NEXT_PUBLIC_API_ACCESS_TOKEN?.trim();
  if (!token || /[\r\n]/.test(token)) return null;
  return token;
}

export function getBackendApiBaseUrl(): string | null {
  const configuredUrl = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (!configuredUrl) return null;

  try {
    const url = new URL(configuredUrl);
    if (
      !['http:', 'https:'].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.pathname !== '/' ||
      url.search ||
      url.hash
    ) {
      return null;
    }
    return url.origin;
  } catch {
    return null;
  }
}

function wasWarmedRecently(now: number): boolean {
  try {
    const lastWarmup = Number(window.sessionStorage.getItem(LAST_WARMUP_KEY));
    return (
      Number.isFinite(lastWarmup) &&
      now >= lastWarmup &&
      now - lastWarmup < BACKEND_WARMUP_INTERVAL_MS
    );
  } catch {
    return false;
  }
}

function rememberWarmup(now: number): void {
  try {
    window.sessionStorage.setItem(LAST_WARMUP_KEY, String(now));
  } catch {
    // Storage can be disabled; warm-up still succeeds for this request.
  }
}

export async function warmBackendApi(): Promise<boolean> {
  const baseUrl = getBackendApiBaseUrl();
  if (!baseUrl || typeof window === 'undefined') return false;

  const now = Date.now();
  if (wasWarmedRecently(now)) return true;
  if (pendingWarmup) return pendingWarmup;

  const currentWarmup = fetch(new URL('/health', baseUrl), {
    method: 'GET',
    signal: AbortSignal.timeout(WARMUP_TIMEOUT_MS),
  })
    .then((response) => {
      if (!response.ok) return false;
      rememberWarmup(Date.now());
      return true;
    })
    .catch(() => false);

  pendingWarmup = currentWarmup;
  try {
    return await currentWarmup;
  } finally {
    if (pendingWarmup === currentWarmup) pendingWarmup = null;
  }
}
