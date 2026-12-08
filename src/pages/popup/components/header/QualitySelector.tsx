import { useState, useRef, useEffect, type ReactNode } from 'react';
import { Icon } from '@iconify/react/offline';
import { useOverlay } from '@/pages/popup/context/OverlayContext';
import InfoTooltip from '../Tooltip';
import useSettingsStore from '@/store/settingsStore';
import type { Settings } from '@/types/settings';
import type { QualityPreset } from '@/types/common';
import { QUALITY_PRESET_TABLE, formatPresetScaleLabel } from '@/shared/quality';

type QualityOption = {
  value: QualityPreset;
  label: string;
  scaleLabel: string;
  description: string | ReactNode;
};

const QUALITY_OPTION_META: { value: QualityPreset; label: string; description: string }[] = [
  { value: 'standard', label: 'Standard', description: 'Fastest capture with smaller file size.' },
  { value: 'good', label: 'Good', description: 'Balanced quality and speed. Recommended.' },
  { value: 'super', label: 'Max', description: 'Highest quality for detailed pages.' },
];

type QualityGroup = {
  name: string;
  options: QualityOption[];
};

const QualitySelector = () => {
  const { settings, updateSetting } = useSettingsStore();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const { showOverlay, hideOverlay } = useOverlay();
  const menuRef = useRef<HTMLDivElement | null>(null);
  const toggleRef = useRef<HTMLButtonElement | null>(null);

  const qualityGroups: QualityGroup[] = [
    {
      name: 'ALL',
      options: QUALITY_OPTION_META.map(({ value, label, description }) => ({
        value,
        label,
        scaleLabel: formatPresetScaleLabel(QUALITY_PRESET_TABLE[value]),
        description,
      })),
    },
  ];

  // Flatten for current selection lookup
  const allOptions = qualityGroups.flatMap((g) => g.options);
  const currentOption =
    allOptions.find((opt) => opt.value === settings.qualityPreset) || allOptions[1];

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (
        isMenuOpen &&
        menuRef.current &&
        toggleRef.current &&
        target &&
        !menuRef.current.contains(target) &&
        !toggleRef.current.contains(target)
      ) {
        setIsMenuOpen(false);
      }
    };

    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, [isMenuOpen]);

  // Toggle global overlay with menu open state
  useEffect(() => {
    if (isMenuOpen) {
      showOverlay('quality-menu');
    } else {
      hideOverlay('quality-menu');
    }
    return () => hideOverlay('quality-menu');
  }, [isMenuOpen, showOverlay, hideOverlay]);

  const handleToggle = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    setIsMenuOpen(!isMenuOpen);
  };

  const handleOptionClick = (value: string) => {
    updateSetting('qualityPreset', value as Settings['qualityPreset']);
    setIsMenuOpen(false);
  };

  return (
    <div className="flex items-center w-full gap-2">
      <span className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wide">
        Quality
      </span>
      <div className="relative flex-1">
        <button
          ref={toggleRef}
          onClick={handleToggle}
          className="btn btn-outline relative z-30 w-full flex items-center justify-between gap-4"
          aria-haspopup="menu"
          aria-expanded={isMenuOpen}
        >
          <span className="flex items-center gap-1">
            <span>{currentOption.label}</span>
          </span>
          {isMenuOpen ? (
            <Icon
              key="up"
              icon="line-md:chevron-small-up"
              width="20"
              height="20"
              className="shrink-0"
            />
          ) : (
            <Icon
              key="down"
              icon="line-md:chevron-small-down"
              width="20"
              height="20"
              className="shrink-0"
            />
          )}
        </button>

        {isMenuOpen && (
          <div
            ref={menuRef}
            className={`absolute right-0 z-30 mt-2 w-full overflow-hidden bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 shadow `}
            role="menu"
          >
            {qualityGroups.map((group) => (
              <div key={group.name} role="group" aria-label={group.name}>
                <div className="px-3 pt-3 pb-1 text-xs font-semibold tracking-wide text-slate-500 dark:text-slate-400 uppercase select-none">
                  {group.name}
                </div>
                {group.options.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className={`w-full text-left px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-700 flex justify-between items-center ${
                      option.value === settings.qualityPreset
                        ? 'bg-slate-100 dark:bg-slate-700/50'
                        : ''
                    }`}
                    onClick={() => handleOptionClick(option.value)}
                    role="menuitemradio"
                    aria-checked={option.value === settings.qualityPreset}
                  >
                    <div className="flex items-center gap-2">{option.label}</div>
                    <InfoTooltip menuRef={menuRef}>
                      <div className="flex flex-col gap-0.5 max-w-[220px] p-3">
                        <div className="font-semibold pb-1 text-center border-b-2 mb-1">
                          {option.label}
                        </div>
                        <div className="opacity-80 text-right font-semibold mb-2">
                          {option.scaleLabel}
                        </div>
                        {option.description && (
                          <div className="text-gray-700">{option.description}</div>
                        )}
                      </div>
                    </InfoTooltip>
                  </button>
                ))}
                {/* Divider between groups */}
                {group !== qualityGroups[qualityGroups.length - 1] && (
                  <div className="h-px mx-3 bg-slate-200 dark:bg-slate-700" />
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default QualitySelector;
