export default function OfficerLoading() {
  return (
    <div className="space-y-6 animate-pulse">
      {/* Banner Skeleton */}
      <div className="h-36 bg-slate-200 rounded-2xl" />

      {/* Grid Cards Skeleton */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="h-28 bg-slate-100 rounded-xl border border-slate-200" />
        <div className="h-28 bg-slate-100 rounded-xl border border-slate-200" />
        <div className="h-28 bg-slate-100 rounded-xl border border-slate-200" />
      </div>
    </div>
  );
}
