const PLATFORM_MAP: Record<string, string> = {
  "spotify.com": "spotify",
  "open.spotify.com": "spotify",
  "youtube.com": "youtube",
  "www.youtube.com": "youtube",
  "youtu.be": "youtube",
  "medium.com": "medium",
  "substack.com": "substack",
};

export function detectPlatform(url: string): string {
  try {
    const hostname = new URL(url).hostname.replace(/^www\./, "");
    // Check exact match first
    if (PLATFORM_MAP[hostname]) return PLATFORM_MAP[hostname];
    // Check if hostname ends with a known domain (e.g. user.substack.com)
    for (const [domain, platform] of Object.entries(PLATFORM_MAP)) {
      if (hostname.endsWith(`.${domain}`) || hostname === domain) {
        return platform;
      }
    }
    return "generic";
  } catch {
    return "generic";
  }
}
