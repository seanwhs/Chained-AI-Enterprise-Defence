/** Local persistence: learning mode, mastery progress, notes, decision log, document library. */
import { useCallback, useEffect, useState } from "react";

const PREFIX = "caied:";

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    /* storage full or unavailable — progress simply is not persisted */
  }
}

/** useState synced to localStorage. */
export function useLocal<T>(key: string, initial: T): [T, (v: T | ((prev: T) => T)) => void] {
  const [value, setValue] = useState<T>(() => read(key, initial));
  const set = useCallback((v: T | ((prev: T) => T)) => {
    setValue(prev => {
      const next = typeof v === "function" ? (v as (p: T) => T)(prev) : v;
      write(key, next);
      return next;
    });
  }, [key]);
  return [value, set];
}

export type LearningMode = "applied" | "analytical" | "deep-dive";

export interface MasteryState {
  chaptersRead: string[];
  tutorialsDone: string[];
  labsDone: string[];
  exercisesDone: string[];
  socDone: string[];
  ttxDone: string[];
  simAchievements: string[];
  gameScore: number;
}

export const EMPTY_MASTERY: MasteryState = {
  chaptersRead: [], tutorialsDone: [], labsDone: [], exercisesDone: [],
  socDone: [], ttxDone: [], simAchievements: [], gameScore: 0,
};

export function useMastery() {
  const [mastery, setMastery] = useLocal<MasteryState>("mastery", EMPTY_MASTERY);
  const toggle = (list: keyof MasteryState, id: string) =>
    setMastery(prev => {
      const arr = prev[list] as string[];
      const next = arr.includes(id) ? arr.filter(x => x !== id) : [...arr, id];
      return { ...prev, [list]: next };
    });
  const mark = (list: keyof MasteryState, id: string) =>
    setMastery(prev => (prev[list] as string[]).includes(id) ? prev : { ...prev, [list]: [...(prev[list] as string[]), id] });
  return { mastery, setMastery, toggle, mark };
}

export interface DocEntry {
  id: string; name: string; category: string; addedAt: string; size: number; type: string;
}

/** Minimal IndexedDB wrapper for the local document library (files never leave the browser). */
const DB_NAME = "caied-library";
const STORE = "docs";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function libraryPut(entry: DocEntry, blob: Blob): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put({ ...entry, blob });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function libraryAll(): Promise<DocEntry[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).getAll();
    req.onsuccess = () => resolve(req.result.map(({ blob: _blob, ...meta }) => meta as DocEntry));
    req.onerror = () => reject(req.error);
  });
}

export async function libraryGet(id: string): Promise<{ entry: DocEntry; blob: Blob } | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).get(id);
    req.onsuccess = () => {
      const row = req.result as (DocEntry & { blob: Blob }) | undefined;
      if (!row) return resolve(null);
      const { blob, ...entry } = row;
      resolve({ entry: entry as DocEntry, blob });
    };
    req.onerror = () => reject(req.error);
  });
}

export async function libraryDelete(id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function downloadText(filename: string, text: string, mime = "text/plain"): void {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** WebGL capability probe. */
export function webglAvailable(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => typeof window !== "undefined" && window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const onChange = () => setMatches(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [query]);
  return matches;
}
