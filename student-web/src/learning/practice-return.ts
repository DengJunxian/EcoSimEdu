const loopback = new Set(["localhost", "127.0.0.1", "[::1]"]);

export function practiceReturn(raw: string | null, currentOrigin: string, caseId: string,
  boundary: boolean, configuredClassroom?: string): string | undefined {
  if (!raw || raw.length > 2400) return;
  try {
    const url = new URL(raw);
    const current = new URL(currentOrigin);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.hash) return;
    const knownPath = url.pathname === "/" || url.pathname === "/classroom/";
    const local = loopback.has(current.hostname) && loopback.has(url.hostname);
    let allowed = knownPath && (url.origin === current.origin || local);
    if (!allowed && configuredClassroom) {
      const configured = new URL(configuredClassroom);
      allowed = url.origin === configured.origin && url.pathname === configured.pathname;
    }
    if (!allowed) return;
    const query = url.searchParams;
    const note = query.get("note");
    if (query.get("view") === "notes" && note) {
      const prefix = caseId === "double_auction" ? "double-auction" : caseId === "svb_run" ? "svb" : caseId;
      if (query.size !== 2 || !note.startsWith(prefix + "/") || !/^[a-zA-Z0-9_.:|/-]{1,700}$/.test(note)) return;
    } else if (query.get("lesson") !== caseId || query.size !== (boundary ? 2 : 1) ||
        (boundary && query.get("market") !== "no-overlap")) return;
    return url.href;
  } catch { return; }
}
