// Release notes, copied from the extension repo's src/data/changelog.json by scripts/sync-extension.mjs.
import data from './changelog.json'

export type ChangeTag = 'added' | 'fixed' | 'changed' | 'removed'

export interface ChangeEntry {
  tag: ChangeTag
  text: string
}

export interface SpotlightData {
  badge: string
  title: string
  description: string
}

export interface FeatureGridItem {
  iconName: string
  title: string
  description: string
}

export interface VersionEntry {
  version: string
  date: string
  headline: string
  spotlight?: SpotlightData
  featureGrid?: FeatureGridItem[]
  highlights: ChangeEntry[]
  fullNotes: ChangeEntry[]
}

/** Newest release first. */
export const changelog = data as VersionEntry[]
