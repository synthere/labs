export default function LegacyMarketLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-[1600px] px-4 py-6 md:px-6">
      <div className="nb-page-shell min-h-[calc(100vh-4rem)] p-5 md:p-6">{children}</div>
    </div>
  );
}
