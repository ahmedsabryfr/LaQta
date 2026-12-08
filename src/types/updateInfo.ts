export const UPDATE_INFO_STORAGE_KEY = 'supershot-update-info';

export interface UpdateInfo {
  previousVersion?: string;
  currentVersion: string;
  updatedAt: number;
}

export const isUpdateInfo = (value: unknown): value is UpdateInfo => {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Record<string, unknown>;
  const hasValidPreviousVersion =
    candidate.previousVersion === undefined || typeof candidate.previousVersion === 'string';

  return (
    hasValidPreviousVersion &&
    typeof candidate.currentVersion === 'string' &&
    typeof candidate.updatedAt === 'number' &&
    Number.isFinite(candidate.updatedAt)
  );
};
