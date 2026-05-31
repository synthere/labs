export default function DashboardSegmentLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="nb-page-shell min-h-full px-0 py-4 md:py-5">{children}</div>
  );
}
