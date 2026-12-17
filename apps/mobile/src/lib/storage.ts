/** Penyimpanan lokal cepat (MMKV) untuk Zustand persist. */
import { createMMKV } from "react-native-mmkv";
import type { StateStorage } from "zustand/middleware";

const mmkv = createMMKV({ id: "moodis" });

export const kv = {
  get: (key: string) => mmkv.getString(key) ?? null,
  set: (key: string, value: string) => mmkv.set(key, value),
  remove: (key: string) => void mmkv.remove(key),
};

export const zustandStorage: StateStorage = {
  getItem: (name) => kv.get(name),
  setItem: (name, value) => kv.set(name, value),
  removeItem: (name) => kv.remove(name),
};
