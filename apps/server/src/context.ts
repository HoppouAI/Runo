import { config, ensureDirs, paths } from "./config";
import { openDatabase, type Db } from "./db/database";
import { SettingsRepo } from "./db/repos/settings";
import { SongsRepo } from "./db/repos/songs";
import { JobsRepo } from "./db/repos/jobs";
import { WorkspacesRepo } from "./db/repos/workspaces";
import { PlaylistsRepo } from "./db/repos/playlists";
import { VoicesRepo } from "./db/repos/voices";
import { StylesRepo } from "./db/repos/styles";
import { EventBus } from "./events";
import { EngineSupervisor } from "./engine/supervisor";
import { Pipeline } from "./engine/pipeline";
import { Ingest } from "./engine/ingest";
import { ProgressTracker } from "./engine/progress";
import { Downloader } from "./setup/downloads";
import { refreshAvailability } from "./setup/availability";
import { Assist } from "./assist/assist";

export type AppContext = {
  db: Db;
  events: EventBus;
  settings: SettingsRepo;
  songs: SongsRepo;
  jobs: JobsRepo;
  workspaces: WorkspacesRepo;
  playlists: PlaylistsRepo;
  voices: VoicesRepo;
  styles: StylesRepo;
  engine: EngineSupervisor;
  progress: ProgressTracker;
  pipeline: Pipeline;
  ingest: Ingest;
  downloader: Downloader;
  assist: Assist;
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
  const voices = new VoicesRepo(db);
  const styles = new StylesRepo(db);
  songs.markStaleAsFailed();
  jobs.markStaleAsFailed();
  const progress = new ProgressTracker(events);
  const engine = new EngineSupervisor(events, settings, progress);
  const pipeline = new Pipeline(engine, events, songs, jobs, progress);
  const ingest = new Ingest(engine, events, songs, jobs, progress, settings);
  const downloader = new Downloader(events, () => engine.modelsChanged());
  const assist = new Assist(engine, settings);
  void refreshAvailability();
  console.log(`data dir ${config.dataDir}`);
  return { db, events, settings, songs, jobs, workspaces, playlists, voices, styles, engine, progress, pipeline, ingest, downloader, assist };
}
