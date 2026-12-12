import { Link } from 'react-router';
import { Empty } from '@/components/shared';
import { Card } from '@/components/ui/primitives';

export function NotFoundPage() {
  return (
    <Card>
      <Empty title="Page not found">
        <Link to="/" className="text-primary-strong hover:underline">
          Go to the start page
        </Link>
      </Empty>
    </Card>
  );
}
