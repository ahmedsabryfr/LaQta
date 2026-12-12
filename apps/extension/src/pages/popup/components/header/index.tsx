import AppTitle from './AppTitle';
import QualitySelector from './QualitySelector';
import { Icon } from '@iconify/react/offline';

interface HeaderProps {
  onOpenSettings?: () => void;
}

const Header = ({ onOpenSettings }: HeaderProps) => {
  return (
    <header className="grid grid-cols-8 mb-5">
      <AppTitle className="col-span-4" />
      <div className="flex items-center justify-end gap-3 col-span-4">
        {/* <Counter /> */}
        <QualitySelector />
        {onOpenSettings && (
          <button
            onClick={onOpenSettings}
            className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-200 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-slate-100"
            title="Open Settings"
            aria-label="Settings"
          >
            <Icon icon="line-md:cog-loop" width="22" height="22" />
          </button>
        )}
      </div>
    </header>
  );
};

export default Header;
