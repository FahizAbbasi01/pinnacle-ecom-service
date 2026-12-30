/** Shown by Next.js while a page is still being fetched. */
export default function Loading() {
  return (
    <div className="grid min-h-[50vh] place-items-center" role="status" aria-label="Loading">
      <div className="h-11 w-11 animate-spin rounded-full border-4 border-brand-600 border-r-transparent" />
    </div>
  );
}
