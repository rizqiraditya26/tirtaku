export default function SuperadminLoading() {
  return (
    <div className="space-y-6 animate-pulse">
      {/* Skeleton Banner */}
      <div className="h-44 bg-slate-200 rounded-2xl" />

      {/* Skeleton Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-28 bg-slate-200 rounded-2xl" />
        ))}
      </div>

      {/* Skeleton Map */}
      <div className="h-[520px] bg-slate-200 rounded-2xl" />
    </div>
  );
}
