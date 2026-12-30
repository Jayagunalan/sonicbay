import { Link, useLocation } from 'react-router-dom';

export const SUBNAV_LINKS = [
  { label: 'Wireless', to: '/headphones?connectivity=Wireless' },
  { label: 'Wired 3.5mm', to: '/headphones?connector=3.5mm+TRS' },
  { label: 'USB-C', to: '/headphones?connector=USB-C+Digital' },
  { label: 'TWS Earbuds', to: '/headphones?type=TWS+Earbuds' },
  { label: 'Studio Monitor', to: '/headphones?category=Studio+Monitor' },
  { label: 'Gaming', to: '/headphones?type=Gaming+Headset' },
  { label: 'Neckbands', to: '/headphones?type=Neckband' },
  { label: 'Open-Back', to: '/headphones?category=Open-Back' },
];

export default function SubNav() {
  const location = useLocation();
  const currentParams = new URLSearchParams(location.search);
  const isDeals = currentParams.get('deals') === 'true';

  const isActiveLink = (to) => {
    if (location.pathname !== '/headphones') return false;
    const targetParams = new URLSearchParams(to.split('?')[1] || '');
    for (const [key, value] of targetParams.entries()) {
      const actual = (currentParams.get(key) || '').split(',').filter(Boolean);
      if (!actual.includes(value)) return false;
    }
    return true;
  };

  return (
    <nav className="subnav" aria-label="Headphone categories">
      <div className="subnav__inner">
        {SUBNAV_LINKS.map((item) => (
          <Link
            key={item.label}
            to={item.to}
            className={`subnav__link${isActiveLink(item.to) ? ' subnav__link--active' : ''}`}
          >
            {item.label}
          </Link>
        ))}
        <Link to="/headphones?deals=true" className={`subnav__deals${isDeals ? ' subnav__link--active' : ''}`}>
          Deals
        </Link>
      </div>
    </nav>
  );
}
