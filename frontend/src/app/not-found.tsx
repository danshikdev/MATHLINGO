import Link from "next/link";

export default function NotFound() {
  return (
    <div className="card mx-auto flex max-w-md flex-col items-center p-8 text-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/images/mascot/curious.webp" alt="" className="h-32" />
      <h1 className="mt-3 text-2xl font-black">Бет табылмады</h1>
      <p className="mt-1 text-mute">Бұл жол картада жоқ сияқты.</p>
      <Link href="/" className="btn-primary mt-5">Басты бетке</Link>
    </div>
  );
}
