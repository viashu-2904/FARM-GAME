const LOCAL_DEBUG_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

export function isDebugModeAvailable(locationLike) {
  return locationLike !== null
    && typeof locationLike === "object"
    && LOCAL_DEBUG_HOSTS.has(locationLike.hostname)
    && new URLSearchParams(locationLike.search).get("debug") === "1";
}
