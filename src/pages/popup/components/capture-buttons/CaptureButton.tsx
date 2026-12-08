import type { MouseEvent, ReactNode } from 'react';

interface CaptureCardProps {
  onClick: (event: MouseEvent<HTMLButtonElement>) => void;
  isDisabled?: boolean;
  icon: ReactNode;
  title: string;
  subtitle: string;
  className?: string;
}

const CaptureCard = ({
  onClick,
  isDisabled = false,
  icon,
  title,
  subtitle,
  className = '',
}: CaptureCardProps) => {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={isDisabled}
      className={`btn w-full m-0 border-1 border-dashed border-indigo-300 hover:border-indigo-500 hover:bg-indigo-800 hover:border-solid cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 flex flex-col text-center gap-2 items-center ${className}`}
    >
      <div className="flex h-7 w-7 shrink-0 items-center justify-center text-indigo-500 dark:text-indigo-400">
        {icon}
      </div>
      <div className="flex flex-col">
        <span className="font-medium">{title}</span>
        <span className="text-[10px] text-slate-500 dark:text-slate-400">{subtitle}</span>
      </div>
    </button>
  );
};

export default CaptureCard;
