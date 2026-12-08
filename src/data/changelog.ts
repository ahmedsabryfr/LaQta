import changelogData from './changelog.json';

export type ChangeTag = 'added' | 'fixed' | 'changed' | 'removed';

export interface ChangeEntry {
  tag: ChangeTag;
  text: string;
}

export interface SpotlightData {
  badge: string;
  title: string;
  description: string;
}

export interface FeatureGridItem {
  iconName: string;
  title: string;
  description: string;
}

export interface VersionEntry {
  version: string;
  date: string;
  headline: string;
  spotlight?: SpotlightData;
  featureGrid?: FeatureGridItem[];
  highlights: ChangeEntry[];
  fullNotes: ChangeEntry[];
}

// Canonical release notes. The JSON file is also read by the LaQta website at
// build time, so keep it plain data and add new versions at the beginning.
export const changelog = changelogData as VersionEntry[];

export const getVersionEntry = (version: string): VersionEntry | undefined =>
  changelog.find((entry) => entry.version === version);
