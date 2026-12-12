// Resolves page title / domain / URL for a tab, used for filenames and frame chrome.

export interface CapturePageMetadata {
  pageTitle?: string;
  domain?: string;
  url?: string;
  filenameTitle: string;
  filenameHost: string;
}

const normalizeMetadataText = (value?: string): string | undefined => {
  const normalized = value?.trim().replace(/\s+/g, ' ');
  return normalized || undefined;
};

export const getCapturePageMetadata = async (tabId?: number): Promise<CapturePageMetadata> => {
  if (!tabId) {
    return {
      filenameTitle: 'page',
      filenameHost: 'page',
    };
  }
  try {
    const tab = await chrome.tabs.get(tabId);
    const pageTitle = normalizeMetadataText(tab.title);
    const rawUrl = tab.url || undefined;
    if (!rawUrl) {
      return {
        pageTitle,
        filenameTitle: pageTitle || 'page',
        filenameHost: pageTitle || 'page',
      };
    }
    const isHttp = rawUrl.startsWith('http://') || rawUrl.startsWith('https://');
    if (!isHttp) {
      return {
        pageTitle,
        filenameTitle: pageTitle || 'page',
        filenameHost: pageTitle || 'page',
      };
    }
    const parsed = new URL(rawUrl);
    const domain = parsed.hostname.replace(/^www\./, '') || undefined;
    return {
      pageTitle,
      domain,
      url: rawUrl,
      filenameTitle: pageTitle || domain || 'page',
      filenameHost: domain || pageTitle || 'page',
    };
  } catch (error) {
    console.warn('Could not resolve tab metadata for capture:', error);
    return {
      filenameTitle: 'page',
      filenameHost: 'page',
    };
  }
};
