import { config, ensureDirs, paths } from "./config";
import { openDatabase, type Db } from "./db/database";
import { SettingsRepo } from "./db/repos/settings";
import { SongsRepo } from "./db/repos/songs";
import { JobsRepo } from "./db/repos/jobs";
import { WorkspacesRepo } from "./db/repos/workspaces";
import { PlaylistsRepo } from "./db/repos/playlists";
import { EventBus } from "./events";
import { EngineSupervisor } from "./engine/supervisor";
import { Pipeline } from "./engine/pipeline";
import { Ingest } from "./engine/ingest";
import { Downloader } from "./setup/downloads";

export type AppContext = {
  db: Db;
  events: EventBus;
  settings: SettingsRepo;
  songs: SongsRepo;
  jobs: JobsRepo;
  workspaces: WorkspacesRepo;
  playlists: PlaylistsRepo;
  engine: EngineSupervisor;
  pipeline: Pipeline;
  ingest: Ingest;
  downloader: Downloader;
};

export function createContext(): AppContext {
  ensureDirs();
  const db = openDatabase(paths.db);
  const events = new EventBus();
  const settings = new SettingsRepo(db);
  const songs = new SongsRepo(db);
  const jobs = new JobsRepo(db);
  const workspaces = new WorkspacesRepo(db);
  const playlists = new PlaylistsRepo(db);
  songs.markStaleAsFailed();
  jobs.markStaleAsFailed();
  const engine = new EngineSupervisor(events, settings);
  const pipeline = new Pipeline(engine, events, songs, jobs);
  const ingest = new Ingest(engine, events, songs, jobs);
  const downloader = new Downloader(events);
  console.log(`data dir ${config.dataDir}`);
  return { db, events, settings, songs, jobs, workspaces, playlists, engine, pipeline, ingest, downloader };
}
