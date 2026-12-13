import Keyv from "@keyvhq/core";
import { nanoid } from "nanoid";
import { Encryptor } from "./helpers/encryption.js";
import { createRedisClient, type RedisConfig } from "./helpers/redis.js";

export type { RedisConfig };

/**
 * Converts values to and from the string representation stored in Redis.
 */
export interface Serializer<T> {
  serialize(value: T): string;
  deserialize(raw: string): T;
}

export interface DataStoreOptions<T = string> {
  redis: RedisConfig;
  namespace: string;
  encryptionPassword?: string;
  expirationMs: number;
  idLength?: number;
  /**
   * Custom serializer for stored values. Defaults to JSON.
   */
  serializer?: Serializer<T>;
}

const jsonSerializer: Serializer<any> = {
  serialize: (value) => JSON.stringify(value),
  deserialize: (raw) => JSON.parse(raw),
};

/**
 * Stores values temporarily in Redis, encrypted and with an expiration time.
 *
 * @typeParam T Type of the stored values. Defaults to `string`.
 *
 * @example
 * ```ts
 * interface Session { userId: number; roles: string[] }
 *
 * const store = new EphemeralStore<Session>({ ... });
 * const id = await store.save({ userId: 1, roles: ['admin'] });
 * const session = await store.get(id); // Session | undefined
 * ```
 */
export class EphemeralStore<T = string> {
  private redisClient: Keyv;

  private ttl: number;

  private encryptor: Encryptor;

  private idLength?: number;

  private serializer: Serializer<T>;

  public constructor(options: DataStoreOptions<T>) {
    this.redisClient = createRedisClient(options.redis, options.namespace);

    this.ttl = options.expirationMs;

    this.encryptor = new Encryptor(options.encryptionPassword ?? "");

    this.idLength = options.idLength;

    this.serializer = options.serializer ?? jsonSerializer;
  }

  /**
   * Saves a value and returns the id it can be retrieved with.
   */
  async save(value: T, customId?: string): Promise<string> {
    const id = customId ?? nanoid(this.idLength);

    const encrypted = this.encryptor.encryptString(this.serializer.serialize(value));

    await this.redisClient.set(id, encrypted, this.ttl);

    return id;
  }

  /**
   * Retrieves a value by id. Resolves to `undefined` if it does not exist or has expired.
   */
  async get(id: string): Promise<T | undefined> {
    const stored: string | undefined = await this.redisClient.get(id);

    if (stored === undefined || stored === null) {
      return undefined;
    }

    return this.serializer.deserialize(this.encryptor.decryptString(stored));
  }

  /**
   * Retrieves a value and deletes it, so it can only be read once.
   * Resolves to `undefined` if it does not exist, has expired or was already taken.
   *
   * Safe under concurrency: if several `take` calls race for the same id,
   * only the one whose delete actually removes the key gets the value.
   */
  async take(id: string): Promise<T | undefined> {
    const value = await this.get(id);

    if (value === undefined) {
      return undefined;
    }

    const deleted = await this.redisClient.delete(id);

    return deleted ? value : undefined;
  }
}
