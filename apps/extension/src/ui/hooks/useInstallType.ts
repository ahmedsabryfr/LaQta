import { useEffect, useState } from 'react';

export type InstallType = 'development' | 'store' | null;

/**
 * `development` for unpacked/local builds, `store` for everything else (web store, policy or
 * OS installs), `null` until `chrome.management.getSelf()` answers. getSelf needs no
 * permission. If it is unavailable we treat the install as `store`, the conservative choice.
 */
export function useInstallType(): InstallType {
  const [installType, setInstallType] = useState<InstallType>(null);

  useEffect(() => {
    let isDisposed = false;
    const resolve = async (): Promise<InstallType> => {
      try {
        const self = await chrome.management.getSelf();
        return self.installType === 'development' ? 'development' : 'store';
      } catch {
        return 'store';
      }
    };
    void resolve().then((type) => {
      if (!isDisposed) setInstallType(type);
    });
    return () => {
      isDisposed = true;
    };
  }, []);

  return installType;
}
