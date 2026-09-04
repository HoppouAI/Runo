import { config, ensureDirs, paths } from "./config";
import { openDatabase, type Db } from "./db/database";
import { SettingsRepo } from "./db/repos/settings";
import { EventBus } from "./events";
import { EngineSupervisor } from "./engine/supervisor";
import { Downloader } from "./setup/downloads";

export type AppContext = {
  db: Db;
  events: EventBus;
  settings: SettingsRepo;
  engine: EngineSupervisor;
  downloader: Downloader;
};

export function createContext(): AppContext {
  ensureDirs();
  const db = openDatabase(paths.db);
  const events = new EventBus();
  const settings = new SettingsRepo(db);
  const engine = new EngineSupervisor(events, settings);
  const downloader = new Downloader(events);
  console.log(`data dir ${config.dataDir}`);
  return { db, events, settings, engine, downloader };
}
