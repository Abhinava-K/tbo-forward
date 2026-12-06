/** Dual History + Hash route resolver with primary and backup route aliases. */

export type AppRoute = 'home' | 'login' | 'signup' | 'dashboard' | 'not_found';

export const ROUTES = {
  home: '/',
  homeBackup: '/#/home',
  login: '/login',
  loginBackup: '/#/login',
  signup: '/signup',
  signupBackup: '/#/signup',
  dashboard: '/dashboard',
  dashboardBackup: '/#/dashboard',
} as const;

const ROUTE_MAP: Record<string, AppRoute> = {
  '/': 'home',
  '/home': 'home',
  '/index.html': 'home',
  '/login': 'login',
  '/signin': 'login',
  '/auth/login': 'login',
  '/signup': 'signup',
  '/register': 'signup',
  '/auth/signup': 'signup',
  '/dashboard': 'dashboard',
  '/app': 'dashboard',
  '/radar': 'dashboard',
};

export function resolveCurrentRoute(): AppRoute {
  if (typeof window === 'undefined') return 'home';

  // Support hash backup routes (e.g. /#/login, /#/dashboard)
  const hash = window.location.hash;
  if (hash.startsWith('#/')) {
    const hashPath = hash.slice(1).split('?')[0].replace(/\/+$/, '') || '/';
    if (hashPath in ROUTE_MAP) {
      return ROUTE_MAP[hashPath];
    }
  }

  const pathname = window.location.pathname.split('?')[0].replace(/\/+$/, '') || '/';
  return ROUTE_MAP[pathname] ?? 'not_found';
}

export function navigateTo(path: string, replace = false): void {
  if (typeof window === 'undefined') return;
  if (path.startsWith('#/')) {
    window.location.hash = path.slice(1);
    return;
  }
  if (replace) {
    window.history.replaceState({}, '', path);
  } else {
    window.history.pushState({}, '', path);
  }
  window.dispatchEvent(new PopStateEvent('popstate'));
}
