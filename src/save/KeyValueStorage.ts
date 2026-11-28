/**
 * Async string storage. The async shape matches Expo's AsyncStorage, so a native build can
 * swap the adapter without touching SaveService. (Spec asks for non-localStorage storage on
 * device; this web build deliberately uses localStorage behind this interface.)
 */
export interface KeyValueStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export class MemoryStorage implements KeyValueStorage {
  readonly data = new Map<string, string>();

  async getItem(key: string): Promise<string | null> {
    return this.data.get(key) ?? null;
  }

  async setItem(key: string, value: string): Promise<void> {
    this.data.set(key, value);
  }

  async removeItem(key: string): Promise<void> {
    this.data.delete(key);
  }
}

type WebStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export class WebStorageAdapter implements KeyValueStorage {
  constructor(private readonly storage: WebStorage | null = typeof localStorage === 'undefined' ? null : localStorage) {}

  async getItem(key: string): Promise<string | null> {
    return this.storage?.getItem(key) ?? null;
  }

  async setItem(key: string, value: string): Promise<void> {
    this.storage?.setItem(key, value);
  }

  async removeItem(key: string): Promise<void> {
    this.storage?.removeItem(key);
  }
}
