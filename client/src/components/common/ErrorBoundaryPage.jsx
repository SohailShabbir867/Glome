import { useRouteError, isRouteErrorResponse, Link } from 'react-router-dom';
import { Sparkles, ArrowLeft, RefreshCw, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui';

export default function ErrorBoundaryPage() {
  const error = useRouteError();
  const is404 = isRouteErrorResponse(error) && error.status === 404;

  const errorMessage =
    isRouteErrorResponse(error)
      ? `${error.status} ${error.statusText}`
      : error?.message || 'An unexpected error occurred while loading this page.';

  return (
    <div className="min-h-screen bg-[#faf7f2] flex flex-col justify-between p-6 sm:p-12">
      {/* Header Logo */}
      <header className="flex items-center justify-between max-w-5xl mx-auto w-full">
        <Link to="/" className="inline-flex items-center gap-2.5 group">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0b3b2c] text-white shadow-md group-hover:scale-105 transition-transform">
            <Sparkles className="h-5 w-5 text-[#dce7e2]" />
          </div>
          <div className="flex flex-col">
            <span className="font-serif text-2xl font-bold tracking-tight text-[#0b3b2c] leading-none">
              GLOME
            </span>
            <span className="text-[9px] uppercase tracking-[0.25em] text-[#596b63] font-semibold mt-0.5">
              Online Mall
            </span>
          </div>
        </Link>
      </header>

      {/* Main Content Card */}
      <main className="max-w-xl mx-auto w-full my-auto py-12 text-center">
        <div className="rounded-3xl border border-[#e5dfd5] bg-white p-8 sm:p-12 shadow-sm space-y-6">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
            {is404 ? (
              <span className="font-serif text-2xl font-bold">404</span>
            ) : (
              <AlertTriangle className="h-8 w-8 text-[#0b3b2c]" />
            )}
          </div>

          <div className="space-y-2">
            <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#0b3b2c]">
              {is404 ? 'Page Not Found' : 'Something went wrong'}
            </h1>
            <p className="text-sm text-[#596b63] max-w-md mx-auto leading-relaxed">
              {is404
                ? "The page or item you're looking for doesn't exist or has been relocated."
                : 'We ran into an unexpected issue while rendering this page. Please try refreshing or return to the storefront.'}
            </p>
          </div>

          {!is404 && (
            <div className="rounded-xl bg-[#faf7f2] border border-[#e5dfd5] p-3 text-xs text-left font-mono text-[#596b63] max-h-24 overflow-y-auto">
              {errorMessage}
            </div>
          )}

          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Button
              onClick={() => window.location.reload()}
              variant="outline"
              className="w-full sm:w-auto flex items-center justify-center gap-2"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Refresh Page</span>
            </Button>
            <Link to="/" className="w-full sm:w-auto">
              <Button className="w-full flex items-center justify-center gap-2">
                <ArrowLeft className="h-4 w-4" />
                <span>Return to Shop</span>
              </Button>
            </Link>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="text-center text-xs text-[#596b63] max-w-5xl mx-auto w-full">
        &copy; {new Date().getFullYear()} Glome Luxury Mall. All rights reserved.
      </footer>
    </div>
  );
}
