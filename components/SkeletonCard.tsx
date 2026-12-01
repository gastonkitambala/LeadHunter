export default function SkeletonCard() {
  const bar = "bg-bg-raised rounded";
  return (
    <div className="bg-bg-card border border-line rounded-xl p-4 space-y-4 animate-pulse">
      <div className="space-y-2">
        <div className={`${bar} h-5 w-3/4`} />
        <div className={`${bar} h-3 w-1/3`} />
      </div>
      <div className="space-y-2">
        <div className={`${bar} h-3 w-full`} />
        <div className={`${bar} h-3 w-5/6`} />
        <div className={`${bar} h-3 w-2/3`} />
      </div>
      <div className={`${bar} h-24 w-full rounded-lg`} />
      <div className="flex gap-2">
        <div className={`${bar} h-9 flex-1 rounded-lg`} />
        <div className={`${bar} h-9 w-20 rounded-lg`} />
        <div className={`${bar} h-9 w-9 rounded-lg`} />
      </div>
    </div>
  );
}
