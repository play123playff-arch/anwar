const CACHE_NAME = 'al-anwar-offline-v1';

export async function isUrlCachedOffline(url: string): Promise<boolean> {
  if (typeof window === 'undefined' || !('caches' in window)) return false;
  try {
    const cache = await caches.open(CACHE_NAME);
    const match = await cache.match(url);
    return Boolean(match);
  } catch {
    return false;
  }
}

export async function toggleOfflineCache(url: string): Promise<boolean> {
  if (typeof window === 'undefined' || !('caches' in window)) return false;
  const cache = await caches.open(CACHE_NAME);
  const existing = await cache.match(url);
  if (existing) {
    await cache.delete(url);
    return false;
  }
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error('Failed to download file for offline reading.');
  }
  await cache.put(url, response);
  return true;
}
