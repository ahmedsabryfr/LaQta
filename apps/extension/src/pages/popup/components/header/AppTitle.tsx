const AppTitle = ({ className = '' }: { className?: string }) => {
  return (
    <div className={className}>
      <h1 className="text-5xl font-semibold">LaQta</h1>
      <h2 className="text-sm mt-2 font-semibold text-slate-500 dark:text-slate-400">
        High-Quality Screenshots
      </h2>
    </div>
  );
};

export default AppTitle;
