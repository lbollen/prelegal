import Link from "next/link";

export function AppHeader() {
  return (
    <header className="border-b-4 border-brand-yellow bg-white">
      <div className="mx-auto flex w-full max-w-7xl items-center justify-between px-4 py-3 sm:px-8">
        <span className="text-xl font-bold text-brand-navy">Prelegal</span>
        <Link href="/" className="text-sm text-brand-blue underline">
          Sign out
        </Link>
      </div>
    </header>
  );
}
