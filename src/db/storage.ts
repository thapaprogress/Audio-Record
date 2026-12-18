import {
  DEFAULT_SETTINGS,
  DEFAULT_SPEAKER_PROFILE,
  RecordedClip,
  ScriptPrompt,
  StudioSettings,
} from '../types/studio';

const DB_NAME = 'clonedeck_studio_db';
const DB_VERSION = 1;

const STORE_CLIPS = 'clips';
const STORE_PROMPTS = 'prompts';
const STORE_SETTINGS = 'settings';
const SETTINGS_KEY = 'studio_settings';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_CLIPS)) {
        const clipStore = db.createObjectStore(STORE_CLIPS, { keyPath: 'id' });
        clipStore.createIndex('promptId', 'promptId', { unique: false });
        clipStore.createIndex('createdAt', 'createdAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_PROMPTS)) {
        const promptStore = db.createObjectStore(STORE_PROMPTS, {
          keyPath: 'id',
        });
        promptStore.createIndex('order', 'order', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_SETTINGS)) {
        db.createObjectStore(STORE_SETTINGS);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function loadSettings(): Promise<StudioSettings> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_SETTINGS, 'readonly');
    const store = tx.objectStore(STORE_SETTINGS);
    const req = store.get(SETTINGS_KEY);
    req.onsuccess = () => {
      const raw = (req.result ?? {}) as Partial<StudioSettings>;
      resolve({
        ...DEFAULT_SETTINGS,
        ...raw,
        speakerProfile: {
          ...DEFAULT_SPEAKER_PROFILE,
          ...(raw.speakerProfile ?? {}),
          speakerId:
            raw.speakerProfile?.speakerId ??
            raw.speakerName ??
            DEFAULT_SPEAKER_PROFILE.speakerId,
          defaultSampleRate:
            raw.speakerProfile?.defaultSampleRate ??
            raw.sampleRate ??
            DEFAULT_SPEAKER_PROFILE.defaultSampleRate,
        },
      });
    };
    req.onerror = () => reject(req.error);
  });
}

export async function saveSettings(settings: StudioSettings): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_SETTINGS, 'readwrite');
    tx.objectStore(STORE_SETTINGS).put(settings, SETTINGS_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadPrompts(): Promise<ScriptPrompt[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PROMPTS, 'readonly');
    const req = tx.objectStore(STORE_PROMPTS).getAll();
    req.onsuccess = () => {
      const list = (req.result as ScriptPrompt[]) ?? [];
      list.sort((a, b) => a.order - b.order);
      resolve(list);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function replaceAllPrompts(prompts: ScriptPrompt[]): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PROMPTS, 'readwrite');
    const store = tx.objectStore(STORE_PROMPTS);
    store.clear();
    for (const p of prompts) {
      store.put(p);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function upsertPrompt(prompt: ScriptPrompt): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PROMPTS, 'readwrite');
    tx.objectStore(STORE_PROMPTS).put(prompt);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadClips(): Promise<RecordedClip[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_CLIPS, 'readonly');
    const req = tx.objectStore(STORE_CLIPS).getAll();
    req.onsuccess = () => {
      const list = (req.result as RecordedClip[]) ?? [];
      list.sort((a, b) => a.createdAt - b.createdAt);
      resolve(list);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function saveClip(clip: RecordedClip): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_CLIPS, 'readwrite');
    tx.objectStore(STORE_CLIPS).put(clip);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveAllClips(clips: RecordedClip[]): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_CLIPS, 'readwrite');
    const store = tx.objectStore(STORE_CLIPS);
    for (const clip of clips) {
      store.put(clip);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteClip(id: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_CLIPS, 'readwrite');
    tx.objectStore(STORE_CLIPS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearAllClips(): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_CLIPS, 'readwrite');
    tx.objectStore(STORE_CLIPS).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
