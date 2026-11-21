export default function CitiesLoading() {
  return (
    <div className="space-y-6 animate-pulse">
      {/* Title skeleton */}
      <div className="space-y-2">
        <div className="h-6 bg-slate-200 rounded-lg w-48" />
        <div className="h-8 bg-slate-200 rounded-lg w-72" />
        <div className="h-4 bg-slate-200 rounded w-96" />
      </div>

      {/* 4 Cards skeleton */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-24 bg-slate-200 rounded-2xl" />
        ))}
      </div>

      {/* Toolbar skeleton */}
      <div className="h-14 bg-slate-200 rounded-2xl" />

      {/* Table skeleton */}
      <div className="h-96 bg-slate-100 rounded-2xl border border-slate-200" />
    </div>
  );
}
