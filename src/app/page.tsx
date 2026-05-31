import dynamic from 'next/dynamic';

const HomePageClient = dynamic(() => import('@/components/home/home-page-client'), {
  loading: () => (
    <div
      className="min-h-screen bg-nb-bg"
      aria-busy="true"
      aria-label="Loading"
    />
  ),
});

export default function Home() {
  return <HomePageClient />;
}
