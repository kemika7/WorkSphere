import { Link } from "react-router-dom";

export default function NotFound() {
  return (
    <div className="grid min-h-screen place-items-center px-4 text-center">
      <div>
        <div className="font-mono text-6xl text-primary">404</div>
        <p className="mt-2 text-text-muted">This page slipped off the sphere.</p>
        <Link
          to="/"
          className="mt-4 inline-flex rounded-xl bg-white/5 px-4 py-2 text-sm hover:bg-white/10"
        >
          Back to dashboard
        </Link>
      </div>
    </div>
  );
}
