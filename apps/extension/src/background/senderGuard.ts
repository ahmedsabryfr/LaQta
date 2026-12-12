// True when the message came from one of this extension's own pages (popup, editor,
// welcome, ...) and not from a content script running alongside page scripts.
export const isExtensionPageSender = (sender: chrome.runtime.MessageSender): boolean => {
  if (sender.id !== chrome.runtime.id) return false;
  if (!sender.tab) return true;
  return typeof sender.url === 'string' && sender.url.startsWith(chrome.runtime.getURL(''));
};
