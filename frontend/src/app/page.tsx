import type { Metadata } from "next";
import { LoginForm } from "@/components/LoginForm";

// In full, as the title template in layout.tsx only applies to nested routes.
export const metadata: Metadata = { title: "Sign in | Prelegal" };

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-8">
      <div className="w-full max-w-sm rounded border-t-4 border-brand-yellow bg-white p-8 shadow">
        <h1 className="text-3xl font-bold text-brand-navy">Prelegal</h1>
        <p className="mt-2 mb-6 text-sm text-brand-gray">
          Accounts aren&apos;t available yet. Enter anything, or nothing, to continue.
        </p>
        <LoginForm />
      </div>
    </main>
  );
}
