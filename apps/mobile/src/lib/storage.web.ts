import type { StateStorage } from "zustand/middleware";

const ls = typeof window !== "undefined" ? window.localStorage : undefined;

export const kv = {
  get: (key: string) => ls?.getItem(key) ?? null,
  set: (key: string, value: string) => ls?.setItem(key, value),
  remove: (key: string) => ls?.removeItem(key),
};

export const zustandStorage: StateStorage = {
  getItem: (name) => kv.get(name),
  setItem: (name, value) => kv.set(name, value),
  removeItem: (name) => kv.remove(name),
};
