import { Link } from 'react-router-dom';
import { Logo } from '../../components/common/Logo';

export default function NotFound() {
  return (
    <div className="grid min-h-screen place-items-center px-6 text-center">
      <div>
        <Logo className="mb-8" />
        <p className="text-sm font-semibold text-brand-700">404</p>
        <h1 className="mt-2 text-2xl font-semibold text-ink-900">We couldn't find that page</h1>
        <p className="mt-2 text-sm text-ink-500">The link may be broken or the page may have moved.</p>
        <Link to="/" className="mt-6 inline-flex h-10 items-center rounded-lg bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-hover">Back to home</Link>
      </div>
    </div>
  );
}
