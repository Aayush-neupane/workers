import { Link } from "react-router-dom";
import { Button, Card } from "../components/ui";

export default function NotFound() {
  return (
    <div className="wrap py-16 text-center">
      <p className="font-display text-5xl font-semibold">404</p>
      <p className="mt-2 text-on-surface-variant">This corner of Damak doesn't exist.</p>
      <div className="mx-auto mt-6 flex max-w-md flex-col gap-2 sm:flex-row sm:justify-center">
        <Link to="/" className="inline-flex items-center justify-center gap-1.5 rounded-md bg-pine-950 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-pine-800 active:scale-[0.98]">Back home</Link>
        <Link to="/services" className="inline-flex items-center justify-center gap-1.5 rounded-md border border-outline bg-white px-4 py-2.5 text-sm font-bold transition hover:border-pine-800 active:scale-[0.98]">Browse services</Link>
      </div>
      <Card className="mx-auto mt-8 max-w-md p-5 text-left">
        <p className="font-bold">Popular right now</p>
        <ul className="mt-2 space-y-1.5 text-sm">
          <li><Link to="/services?category=electrical" className="font-semibold text-primary hover:underline">Electrical repairs</Link></li>
          <li><Link to="/services?category=plumbing" className="font-semibold text-primary hover:underline">Plumbing repairs</Link></li>
          <li><Link to="/quotes/new" className="font-semibold text-primary hover:underline">Request a custom quote</Link></li>
          <li><Link to="/support" className="font-semibold text-primary hover:underline">Ask support</Link></li>
        </ul>
      </Card>
    </div>
  );
}
