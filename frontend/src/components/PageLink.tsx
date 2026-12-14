import { Link, type LinkProps } from 'react-router-dom';
import { PAGE_LABELS, useAuth, type Page } from '../features/auth/AuthProvider';

/** Keep links to restricted pages out of permitted workflows. APIs still enforce access. */
export function PageLink(props: LinkProps) {
  const { can } = useAuth();
  const path = (typeof props.to === 'string' ? props.to.split(/[?#]/)[0] : props.to.pathname) ?? '';
  const page = path.replace(/^\//, '');
  if (page in PAGE_LABELS && !can(page as Page)) return null;
  return <Link {...props} />;
}
