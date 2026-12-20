import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Wordmark } from '@/components/ui/brand';

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <Wordmark />
      <h1 className="mt-8 text-2xl">Page not found</h1>
      <p className="mt-2 max-w-sm text-sm text-muted-foreground">The address may be mistyped, or the page may have moved.</p>
      <Button asChild variant="primary" className="mt-6"><Link to="/">Go to the home page</Link></Button>
    </div>
  );
}
