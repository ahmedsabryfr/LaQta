// Empties dist/ before a build. Parcel does not, so hashed files from an earlier build (possibly
// the other channel's) would otherwise ship and fail `pnpm release:verify --dist`.
import { rm } from 'node:fs/promises';

await rm(new URL('../dist/', import.meta.url), { recursive: true, force: true });
