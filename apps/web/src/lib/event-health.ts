const staleAfterMs = 12000;
let lastSeen = 0;

export function markEventsSeen() {
  lastSeen = Date.now();
}

export function eventsLive() {
  return Date.now() - lastSeen < staleAfterMs;
}
