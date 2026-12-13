import { describe, it, expect } from "vite-plus/test";
import { nanoid } from "nanoid";
import { EphemeralStore, type DataStoreOptions, type Serializer } from "../src/index.ts";

const REDIS_URL = process.env.REDIS_URL ?? "redis://localhost:6380";

function createStore<T = string>(overrides: Partial<DataStoreOptions<T>> = {}) {
  return new EphemeralStore<T>({
    redis: { url: REDIS_URL },
    namespace: `test-${nanoid(8)}`,
    encryptionPassword: "secret",
    expirationMs: 60_000,
    ...overrides,
  });
}

const sleep = (ms: number) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

describe("EphemeralStore", () => {
  it("saves and gets a string", async () => {
    const store = createStore();
    const id = await store.save("hello");

    expect(await store.get(id)).toBe("hello");
  });

  it("saves and gets a typed object", async () => {
    interface Session {
      userId: number;
      roles: string[];
    }
    const store = createStore<Session>();
    const session: Session = { userId: 1, roles: ["admin"] };

    const id = await store.save(session);

    expect(await store.get(id)).toEqual(session);
  });

  it("uses a custom id", async () => {
    const store = createStore();
    const id = await store.save("value", "my-id");

    expect(id).toBe("my-id");
    expect(await store.get("my-id")).toBe("value");
  });

  it("respects idLength", async () => {
    const store = createStore({ idLength: 10 });

    expect(await store.save("value")).toHaveLength(10);
  });

  it("returns undefined for a missing id", async () => {
    const store = createStore();

    expect(await store.get("does-not-exist")).toBeUndefined();
  });

  it("expires values after expirationMs", async () => {
    const store = createStore({ expirationMs: 200 });
    const id = await store.save("short-lived");

    await sleep(400);

    expect(await store.get(id)).toBeUndefined();
  });

  it("stores values encrypted", async () => {
    const namespace = `test-${nanoid(8)}`;
    const writer = createStore({ namespace, encryptionPassword: "right" });
    const reader = createStore({ namespace, encryptionPassword: "wrong" });

    const id = await writer.save("top secret");

    await expect(reader.get(id)).rejects.toThrow();
  });

  it("uses a custom serializer", async () => {
    const dateSerializer: Serializer<Date> = {
      serialize: (value) => value.toISOString(),
      deserialize: (raw) => new Date(raw),
    };
    const store = createStore<Date>({ serializer: dateSerializer });
    const date = new Date("2026-01-01T00:00:00.000Z");

    const id = await store.save(date);
    const result = await store.get(id);

    expect(result).toBeInstanceOf(Date);
    expect(result?.toISOString()).toBe(date.toISOString());
  });

  describe("take", () => {
    it("returns the value only once", async () => {
      const store = createStore();
      const id = await store.save("one-time");

      expect(await store.take(id)).toBe("one-time");
      expect(await store.take(id)).toBeUndefined();
      expect(await store.get(id)).toBeUndefined();
    });

    it("returns undefined for a missing id", async () => {
      const store = createStore();

      expect(await store.take("does-not-exist")).toBeUndefined();
    });

    it("gives the value to only one of several concurrent takes", async () => {
      const store = createStore();
      const id = await store.save("contested");

      const results = await Promise.all(Array.from({ length: 10 }, () => store.take(id)));

      expect(results.filter((r) => r === "contested")).toHaveLength(1);
      expect(results.filter((r) => r === undefined)).toHaveLength(9);
    });
  });
});
