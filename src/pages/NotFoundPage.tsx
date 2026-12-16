import { Link } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';

export function NotFoundPage() {
  return (
    <div className="flex min-h-[80vh] items-center justify-center px-6 pb-20 pt-32">
      <div className="max-w-xl text-center">
        <span className="eyebrow justify-center">Error 404</span>
        <p className="display mt-5 text-[clamp(5rem,16vw,11rem)] leading-[0.8] text-lime">404</p>
        <h1 className="display mt-5 text-4xl uppercase text-mist">Off the pitch.</h1>
        <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-ash">
          The page you were looking for has been substituted. Head back to the homepage or find your next match on the calendar.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link to="/" className="btn btn-primary"><ArrowLeft size={16} /> Back home</Link>
          <Link to="/events" className="btn btn-secondary"><Compass size={16} /> Explore matches</Link>
        </div>
      </div>
    </div>
  );
}
