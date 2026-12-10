import type { GameState } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";
import type { CampaignSettings, CampaignStatus } from "@warforge/shared";

export interface LocalCampaignRecord {
  id: string;
  name: string;
  modeId: string;
  status: CampaignStatus;
  settings: CampaignSettings;
  modeSnapshot: ModeData;
  state: GameState;
  /** Pass & Play: players take turns on this device. */
  passAndPlay?: boolean;
  /** Pass & Play: SHA-256 (hex) of campaign id, player id and PIN, per player with a PIN. */
  pins?: Record<string, string>;
  createdAt: string;
  updatedAt: string;
}

const DB_NAME = "warforge-local";
const STORE = "campaigns";

function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

let dbPromise: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => {
      if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE, { keyPath: "id" });
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => {
      dbPromise = null;
      reject(r.error);
    };
  });
  return dbPromise;
}

async function store(mode: IDBTransactionMode): Promise<IDBObjectStore> {
  return (await open()).transaction(STORE, mode).objectStore(STORE);
}

/** Campaign storage of the offline Test mode (IndexedDB on this device). */
export const localDb = {
  async all(): Promise<LocalCampaignRecord[]> {
    return req((await store("readonly")).getAll() as IDBRequest<LocalCampaignRecord[]>);
  },
  async get(id: string): Promise<LocalCampaignRecord | undefined> {
    return req((await store("readonly")).get(id) as IDBRequest<LocalCampaignRecord | undefined>);
  },
  async put(rec: LocalCampaignRecord): Promise<void> {
    await req((await store("readwrite")).put(rec));
  },
  async delete(id: string): Promise<void> {
    await req((await store("readwrite")).delete(id));
  },
};
