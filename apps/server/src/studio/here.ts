import type { StudioHere, StudioPerson, StudioSpot } from "@runo/shared";

const quietMs = 25_000;
type Seen = StudioHere & { at: number };

export class StudioPresence {
  private rooms = new Map<string, Map<string, Seen>>();

  constructor(private changed: (projectId: string, here: StudioHere[]) => void) {
    setInterval(() => this.tidy(), 5000).unref();
  }

  here(projectId: string): StudioHere[] {
    return [...(this.rooms.get(projectId)?.values() ?? [])].map(({ at: _, ...here }) => here);
  }

  note(projectId: string, person: StudioPerson, { clientId, trackId = "", beat = 0, playing = false, sync = false, gone = false }: StudioSpot) {
    const room = this.rooms.get(projectId) ?? new Map<string, Seen>();
    const old = room.get(clientId);
    if (old && old.id !== person.id) return;
    if (gone) room.delete(clientId);
    else room.set(clientId, { ...person, clientId, trackId, beat, playing, sync, at: Date.now() });
    this.keep(projectId, room);
    if (gone ? old : !old || old.trackId !== trackId || old.beat !== beat || old.playing !== playing || old.sync !== sync) this.changed(projectId, this.here(projectId));
  }

  others(projectId: string, personId: string, clientId: string): string[] | null {
    const room = this.rooms.get(projectId);
    if (room?.get(clientId)?.id !== personId) return null;
    return [...new Set([...room.values()].filter((seen) => seen.clientId !== clientId).map((seen) => seen.id))];
  }

  synced(projectId: string, personId: string, clientId: string): string[] {
    const room = this.rooms.get(projectId);
    const from = room?.get(clientId);
    if (!room || from?.id !== personId || !from.sync) return [];
    return [...new Set([...room.values()].filter((seen) => seen.sync && seen.clientId !== clientId).map((seen) => seen.id))];
  }

  drop(projectId: string, personId: string) {
    const room = this.rooms.get(projectId);
    if (!room) return;
    for (const [key, seen] of room) if (seen.id === personId) room.delete(key);
    this.keep(projectId, room);
    this.changed(projectId, this.here(projectId));
  }

  private keep(projectId: string, room: Map<string, Seen>) {
    if (room.size > 0) this.rooms.set(projectId, room);
    else this.rooms.delete(projectId);
  }

  private tidy() {
    for (const [projectId, room] of this.rooms) {
      const before = room.size;
      for (const [key, seen] of room) if (Date.now() - seen.at > quietMs) room.delete(key);
      if (room.size === before) continue;
      this.keep(projectId, room);
      this.changed(projectId, this.here(projectId));
    }
  }
}
