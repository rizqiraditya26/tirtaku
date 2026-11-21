export default function UsersLoading() {
  return (
    <div className="space-y-6 animate-pulse">
      {/* Header skeleton */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-2">
          <div className="h-7 w-48 bg-slate-200 rounded-md" />
          <div className="h-4 w-72 bg-slate-200 rounded-md" />
        </div>
        <div className="h-10 w-36 bg-slate-200 rounded-lg" />
      </div>

      {/* Stats skeleton */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5 sm:gap-4">
        {[...Array(5)].map((_, i) => (
          <div
            key={i}
            className="h-24 bg-white rounded-xl border border-slate-200 p-4 space-y-2"
          >
            <div className="h-4 w-20 bg-slate-200 rounded-md" />
            <div className="h-6 w-12 bg-slate-200 rounded-md" />
          </div>
        ))}
      </div>

      {/* Filter skeleton */}
      <div className="h-14 bg-white rounded-xl border border-slate-200" />

      {/* Table skeleton */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
        <div className="h-10 bg-slate-100 rounded-md" />
        {[...Array(5)].map((_, i) => (
          <div key={i} className="h-12 bg-slate-50 rounded-md" />
        ))}
      </div>
    </div>
  );
}
