# ephemeral-data-store

Redis-based solution to temporarily store data.

## Installation

Using npm `npm i ephemeral-data-store`

Using yarn `yarn add ephemeral-data-store`

## Usage

In CommonJS env

```javascript
const { EphemeralStore } = require('ephemeral-data-store');
```

Using imports

```javascript
import { EphemeralStore } from 'ephemeral-data-store';
```

### Typed values

`EphemeralStore` is generic. By default it stores strings, but you can store any
JSON-serializable value by passing a type parameter:

```typescript
interface Session {
  userId: number;
  roles: string[];
}

const store = new EphemeralStore<Session>({
  redis: { url: 'redis://localhost:6379' },
  namespace: 'sessions',
  expirationMs: 60_000,
});

const id = await store.save({ userId: 1, roles: ['admin'] });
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

For values that are not JSON-serializable (e.g. `Date`, `Map`), pass a custom
`serializer: { serialize(value): string; deserialize(raw): T }`.

## Documentation

See [DOCS](./docs/modules.md)
