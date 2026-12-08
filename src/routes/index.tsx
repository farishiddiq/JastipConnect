import { createFileRoute } from '@tanstack/react-router';

/** Placeholder: the workstreams port the landing page and listing browse here (legacy/src/pages/HomePage.tsx). */
export const Route = createFileRoute('/')({ component: Home });

function Home() {
  return (
    <div className="container py-12">
      <h1 className="text-3xl font-extrabold">JastipConnect</h1>
      <p className="mt-2 text-slate-600">Fondasi go-live. Halaman sedang dipindahkan dari versi demo.</p>
    </div>
  );
}
