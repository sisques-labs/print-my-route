import Link from 'next/link';
import { Mountain } from 'lucide-react';

export default function Header() {
  return (
    <header className="border-b">
      <div className="container mx-auto px-4 py-4 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2 font-bold text-xl">
          <Mountain className="h-6 w-6" />
          <span>Print My Route</span>
        </Link>
        <nav className="flex items-center gap-4">
          {/* Navigation items will be added here */}
        </nav>
      </div>
    </header>
  );
}
