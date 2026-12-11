export default function Loading() {
  return (
    <div aria-busy="true" className="p-8">
      <div className="h-7 w-56 animate-pulse rounded bg-line" />
      <div className="mt-6 grid gap-4 md:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-28 animate-pulse rounded-xl bg-card" />
        ))}
      </div>
    </div>
  );
}
