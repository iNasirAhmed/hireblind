import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Wordmark } from '@/components/ui/brand';
import { usePageTitle } from '@/lib/usePageTitle';
import { BarAskew } from '@/components/illustrations/Redaction';

export default function NotFound() {
  usePageTitle('Page not found');
  return (
    <div className="flex min-h-screen flex-col bg-card items-center justify-center px-6 text-center">
      <Wordmark />
      <BarAskew className="mt-10 h-32 w-auto" />
      <h1 className="mt-8 font-serif text-4xl font-normal">Page not found</h1>
      <p className="mt-2 max-w-sm text-sm text-muted-foreground">The address may be mistyped, or the page may have moved.</p>
      <Button asChild variant="primary" className="mt-6"><Link to="/">Go to the home page</Link></Button>
    </div>
  );
}
