import { config, ensureDirs, paths } from "./config";
import { openDatabase, type Db } from "./db/database";
import { SettingsRepo } from "./db/repos/settings";
import { EventBus } from "./events";

export type AppContext = {
  db: Db;
  events: EventBus;
  settings: SettingsRepo;
};

export function createContext(): AppContext {
  ensureDirs();
  const db = openDatabase(paths.db);
  const events = new EventBus();
  const settings = new SettingsRepo(db);
  console.log(`data dir ${config.dataDir}`);
  return { db, events, settings };
}
