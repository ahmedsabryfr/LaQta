// Builds the floating action toolbar (download / copy / edit / cancel) with tooltips.

export interface ToolbarElements {
  toolbar: HTMLDivElement;
  btnDownload: HTMLButtonElement;
  btnCopy: HTMLButtonElement;
  btnEdit: HTMLButtonElement | null;
  btnCancel: HTMLButtonElement;
}

export const createToolbar = (allowEdit: boolean): ToolbarElements => {
  const toolbar = document.createElement('div');
  toolbar.dataset.lOverlay = 'true';
  Object.assign(toolbar.style, {
    direction: 'ltr',
    position: 'absolute',
    display: 'flex',
    gap: '8px',
    background: 'rgba(15, 23, 42, 0.8)',
    padding: '8px',
    borderRadius: '9999px',
    alignItems: 'center',
    boxShadow: '0 8px 32px rgba(0,0,0,0.3)',
    backdropFilter: 'blur(12px)',
    WebkitBackdropFilter: 'blur(12px)',
    border: '1px solid rgba(255,255,255,0.1)',
    pointerEvents: 'auto',
    zIndex: '10',
  });

  const tooltip = document.createElement('div');
  Object.assign(tooltip.style, {
    position: 'absolute',
    top: '-36px',
    left: '50%',
    transform: 'translateX(-50%)',
    background: 'rgba(0,0,0,0.8)',
    color: 'white',
    padding: '4px 8px',
    borderRadius: '6px',
    fontSize: '12px',
    fontFamily: 'system-ui, -apple-system, sans-serif',
    whiteSpace: 'nowrap',
    pointerEvents: 'none',
    opacity: '0',
    transition: 'opacity 0.2s',
  });
  toolbar.appendChild(tooltip);

  const mkBtn = (svgPath: string, label: string, isPrimary: boolean): HTMLButtonElement => {
    const b = document.createElement('button');
    Object.assign(b.style, {
      all: 'unset',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      width: '32px',
      height: '32px',
      background: isPrimary ? '#4f46e5' : 'transparent',
      color: isPrimary ? 'white' : '#cbd5e1',
      borderRadius: '50%',
      cursor: 'pointer',
      transition: 'all 0.2s',
    });
    b.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${svgPath}</svg>`;
    b.onmouseenter = () => {
      b.style.background = isPrimary ? '#4338ca' : 'rgba(255,255,255,0.1)';
      b.style.color = 'white';
      tooltip.textContent = label;
      tooltip.style.opacity = '1';
    };
    b.onmouseleave = () => {
      b.style.background = isPrimary ? '#4f46e5' : 'transparent';
      b.style.color = isPrimary ? 'white' : '#cbd5e1';
      tooltip.style.opacity = '0';
    };
    return b;
  };

  const icons = {
    download:
      '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/>',
    copy: '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    cancel: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  };

  const btnDownload = mkBtn(icons.download, 'Download (Enter)', true);
  const btnCopy = mkBtn(icons.copy, 'Copy (C)', false);
  const btnEdit = allowEdit ? mkBtn(icons.edit, 'Edit (E)', false) : null;
  const btnCancel = mkBtn(icons.cancel, 'Cancel (Esc)', false);

  toolbar.append(btnDownload, btnCopy);
  if (btnEdit) toolbar.append(btnEdit);
  toolbar.append(btnCancel);

  return { toolbar, btnDownload, btnCopy, btnEdit, btnCancel };
};
