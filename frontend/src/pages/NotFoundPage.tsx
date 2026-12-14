import { PageLink as Link } from '../components/PageLink';

export function NotFoundPage() {
  return (
    <section className="not-found">
      <p className="eyebrow">404</p>
      <h1>That page is not part of the system.</h1>
      <p className="lede">
        The route does not exist, or the frontend build is out of date. The API is still available
        at <code>/api</code>.
      </p>
      <div className="hero-actions">
        <Link className="button button-primary" to="/tank-master">
          Back to Tank Master
        </Link>
      </div>
    </section>
  );
}
