export const checkForMobileSimulator = async () => {
  try {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    if (tab?.id == null) return false;

    // Execute script to check for the attribute
    const result = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => {
        const body = document.querySelector('body');
        const hasSimAttr = body?.getAttribute('data-js') === 'simulateur-mobile-first';
        const hasTerminal = Boolean(document.querySelector('.terminal'));
        return hasSimAttr || hasTerminal;
      },
    });

    return result && result[0] && result[0].result;
  } catch {
    // Attribute check is best-effort; treat any failure as "not a simulator".
    return false;
  }
};
