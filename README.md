# ephemeral-data-store

Redis-based solution to temporarily store data.

## Installation

```sh
npm i ephemeral-data-store
# or
bun add ephemeral-data-store
```

Requires Node.js 20 or later. The package is ESM-only.

## Usage

```typescript
import { EphemeralStore } from "ephemeral-data-store";

const store = new EphemeralStore({
  redis: { url: "redis://localhost:6379" },
  namespace: "my-app",
  encryptionPassword: process.env.STORE_SECRET,
  expirationMs: 60_000,
});

const id = await store.save("some value");
const value = await store.get(id); // string | undefined
```

Values are encrypted before being written to Redis (see [Encryption](#encryption)).

### Typed values

`EphemeralStore` is generic. By default it stores strings, but you can store any
JSON-serializable value by passing a type parameter:

```typescript
interface Session {
  userId: number;
  roles: string[];
}

const store = new EphemeralStore<Session>({
  redis: { url: "redis://localhost:6379" },
  namespace: "sessions",
  expirationMs: 60_000,
});

const id = await store.save({ userId: 1, roles: ["admin"] });
const session = await store.get(id); // Session | undefined
```

### One-time values

`take(id)` reads a value and deletes it, so it can only be retrieved once
(useful for one-time links or tokens). If several `take` calls race for the
same id, only one of them gets the value; the rest resolve to `undefined`.

```typescript
const token = await store.take(id); // Session | undefined
await store.take(id); // undefined
```

### Custom serialization

Values are serialized with JSON by default. For values that are not
JSON-serializable (e.g. `Date`, `Map`), pass a custom serializer:

```typescript
const store = new EphemeralStore<Date>({
  // ...
  serializer: {
    serialize: (date) => date.toISOString(),
    deserialize: (raw) => new Date(raw),
  },
});
```

## API

### `new EphemeralStore<T = string>(options)`

Creates a store for values of type `T`.

| Option               | Type            | Required | Description                                                         |
| -------------------- | --------------- | -------- | ------------------------------------------------------------------- |
| `redis`              | `RedisConfig`   | yes      | Redis connection settings (see below).                              |
| `namespace`          | `string`        | yes      | Prefix for every key, so several stores can share a Redis database. |
| `expirationMs`       | `number`        | yes      | Time to live of each saved value, in milliseconds.                  |
| `encryptionPassword` | `string`        | no       | Secret used to derive the encryption key. Defaults to `""`.         |
| `idLength`           | `number`        | no       | Length of the generated ids. Defaults to 21 (nanoid's default).     |
| `serializer`         | `Serializer<T>` | no       | How values are converted to and from strings. Defaults to JSON.     |

`RedisConfig`:

| Option     | Type     | Required | Description                                    |
| ---------- | -------- | -------- | ---------------------------------------------- |
| `url`      | `string` | yes      | Connection URL, e.g. `redis://localhost:6379`. |
| `password` | `string` | no       | Redis password.                                |
| `db`       | `number` | no       | Database index. Defaults to `0`.               |

### `store.save(value: T, customId?: string): Promise<string>`

Encrypts and saves `value` with the store's expiration time. Resolves to the id
to retrieve it with: `customId` if given, otherwise a random
[nanoid](https://github.com/ai/nanoid). Saving with an existing id overwrites
the value and restarts its expiration.

### `store.get(id: string): Promise<T | undefined>`

Resolves to the value saved under `id`, or `undefined` if it does not exist or
has expired. The value stays in the store until it expires.

Rejects if the value cannot be decrypted, i.e. it was saved with a different
`encryptionPassword` or has been tampered with.

### `store.take(id: string): Promise<T | undefined>`

Like `get`, but deletes the value, so it can only be read once. Resolves to
`undefined` if it does not exist, has expired or was already taken. When
several `take` calls race for the same id, exactly one of them gets the value.

### `Serializer<T>`

```typescript
interface Serializer<T> {
  serialize(value: T): string;
  deserialize(raw: string): T;
}
```

### Encryption

Values are encrypted with AES-256-GCM. The key is derived from
`encryptionPassword` with scrypt, and every value gets a random IV. The
authentication tag is verified on read, so modified data is rejected instead of
returning garbage.

## Development

This project uses [Bun](https://bun.sh) and [Vite+](https://viteplus.dev).

```sh
bun install
docker compose up -d redis   # Redis on localhost:6380
bun run check                # format, lint and type check
bun run test
bun run build
```

Or run everything in containers: `docker compose run --rm test`.
