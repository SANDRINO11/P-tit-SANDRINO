/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Component, Suspense, lazy, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Loader2, RefreshCw } from 'lucide-react';
import { MainLayout } from './components/layout/MainLayout';
import { Home } from './pages/Home';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { AdminRoute } from './components/auth/AdminRoute';
import { ScrollToTop } from './components/common/ScrollToTop';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ShopCartProvider } from './context/ShopCartContext';
import { CartFavoritesDrawer } from './components/shop/CartFavoritesDrawer';

function lazyNamed<T extends Record<string, React.ComponentType<any>>, K extends keyof T>(
  loader: () => Promise<T>,
  exportName: K
): React.LazyExoticComponent<T[K]> {
  return lazy(async () => {
    try {
      const mod = await loader();
      return { default: mod[exportName] };
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 250));
      const mod = await loader();
      return { default: mod[exportName] };
    }
  });
}

const About = lazyNamed(() => import('./pages/About'), 'About');
const Domains = lazyNamed(() => import('./pages/Domains'), 'Domains');
const Shop = lazyNamed(() => import('./pages/Shop'), 'Shop');
const Services = lazyNamed(() => import('./pages/Services'), 'Services');
const Subscriptions = lazyNamed(() => import('./pages/Subscriptions'), 'Subscriptions');
const Contact = lazyNamed(() => import('./pages/Contact'), 'Contact');
const Legal = lazyNamed(() => import('./pages/Legal'), 'Legal');
const Login = lazyNamed(() => import('./pages/Login'), 'Login');
const Register = lazyNamed(() => import('./pages/Register'), 'Register');
const ProductDetail = lazyNamed(() => import('./pages/ProductDetail'), 'ProductDetail');
const ServiceDetail = lazyNamed(() => import('./pages/ServiceDetail'), 'ServiceDetail');
const SandrinoDocs = lazyNamed(() => import('./pages/SandrinoDocs'), 'SandrinoDocs');
const SandrinoDocsCatalog = lazyNamed(() => import('./pages/SandrinoDocsCatalog'), 'SandrinoDocsCatalog');
const SandrinoDocsAssistant = lazyNamed(() => import('./pages/SandrinoDocsAssistant'), 'SandrinoDocsAssistant');
const SandrinoDocPrepare = lazyNamed(() => import('./pages/SandrinoDocPrepare'), 'SandrinoDocPrepare');
const SandrinoDocResult = lazyNamed(() => import('./pages/SandrinoDocResult'), 'SandrinoDocResult');
const ReferralProgramPage = lazyNamed(() => import('./pages/ReferralProgramPage'), 'ReferralProgramPage');
const SandrinoAffiliation = lazyNamed(() => import('./pages/SandrinoAffiliation'), 'SandrinoAffiliation');
const Checkout = lazyNamed(() => import('./pages/Checkout'), 'Checkout');
const ResetPassword = lazyNamed(() => import('./pages/ResetPassword'), 'ResetPassword');
const Dashboard = lazyNamed(() => import('./pages/Dashboard'), 'Dashboard');
const AdminPage = lazyNamed(() => import('./pages/Admin'), 'AdminPage');
const Blog = lazyNamed(() => import('./pages/Blog'), 'Blog');
const BlogArticlePage = lazyNamed(() => import('./pages/BlogArticle'), 'BlogArticlePage');
const FreeTools = lazyNamed(() => import('./pages/FreeTools'), 'FreeTools');
const CommunityHub = lazyNamed(() => import('./pages/CommunityHub'), 'CommunityHub');
const NewsBoard = lazyNamed(() => import('./pages/NewsBoard'), 'NewsBoard');
const FeaturedOffersPage = lazyNamed(() => import('./pages/FeaturedOffersPage'), 'FeaturedOffersPage');
const BusinessIdeaGenerator = lazyNamed(() => import('./pages/BusinessIdeaGenerator'), 'BusinessIdeaGenerator');
const QuizzesPage = lazyNamed(() => import('./pages/QuizzesPage'), 'QuizzesPage');
const CurrencyConverter = lazyNamed(() => import('./pages/CurrencyConverter'), 'CurrencyConverter');
const EventsPage = lazyNamed(() => import('./pages/EventsPage'), 'EventsPage');

const PageLoader = () => (
  <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 bg-brand-grey/40 px-6">
    <Loader2 size={28} className="animate-spin text-brand-green" />
    <p className="text-xs font-bold uppercase tracking-wider text-brand-navy/60">
      Chargement...
    </p>
  </div>
);

interface RouteErrorBoundaryState {
  hasError: boolean;
}

class RouteErrorBoundary extends Component<
  { children: React.ReactNode },
  RouteErrorBoundaryState
> {
  state: RouteErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): RouteErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[60vh] bg-brand-grey flex flex-col items-center justify-center p-6 text-center">
          <div className="bg-white p-8 rounded-3xl border border-brand-grey shadow-sm max-w-md space-y-4">
            <h2 className="text-lg font-extrabold text-brand-navy uppercase">
              Chargement interrompu
            </h2>
            <p className="text-xs sm:text-sm text-brand-navy/70 leading-relaxed">
              La page n&apos;a pas pu être affichée suite à une interruption passagère.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-green text-white text-xs font-extrabold hover:bg-brand-navy transition-colors"
            >
              <RefreshCw size={14} />
              Actualiser la page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const ReferralUrlCapture = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const refCode = params.get('ref') || params.get('parrain');
    if (refCode && refCode.trim()) {
      const cleanCode = refCode.trim();
      const targetType = params.get('type');
      const targetId = params.get('id');
      void (async () => {
        const [{ affiliationService }, { referralLoyaltyService }] = await Promise.all([
          import('./lib/affiliationService'),
          import('./lib/referralLoyaltyService'),
        ]);
        const affRes = await affiliationService.trackAffiliateVisit({
          code: cleanCode,
          pathname: location.pathname,
          search: location.search,
          viewerUserId: user?.id,
        });
        if (!affRes.matchedAffiliate) {
          await referralLoyaltyService.trackVisitCode(cleanCode);
        }
        const encodedRef = encodeURIComponent(cleanCode);
        if (location.pathname === '/' && targetType && targetId) {
          const cleanType = targetType.trim();
          const cleanId = encodeURIComponent(targetId.trim());
          if (cleanType === 'product') {
            navigate(`/shop/${cleanId}?ref=${encodedRef}`, { replace: true });
          } else if (cleanType === 'service') {
            navigate(`/services/${cleanId}?ref=${encodedRef}`, { replace: true });
          } else if (cleanType === 'subscription') {
            navigate(`/checkout?type=subscription&id=${cleanId}&ref=${encodedRef}`, { replace: true });
          }
        } else if (location.pathname === '/services' && params.get('service')) {
          const serviceId = encodeURIComponent(params.get('service')!.trim());
          navigate(`/services/${serviceId}?ref=${encodedRef}`, { replace: true });
        }
      })();
    } else if (location.pathname === '/services' && params.get('service')) {
      const serviceId = encodeURIComponent(params.get('service')!.trim());
      navigate(`/services/${serviceId}`, { replace: true });
    }
  }, [location.pathname, location.search, user?.id, navigate]);

  return null;
};

const PRIVATE_ROUTE_PREFIXES = [
  '/dashboard',
  '/profile',
  '/admin',
  '/docs/document',
  '/checkout',
];

const PrivacyRobotsMeta = () => {
  const location = useLocation();

  useEffect(() => {
    const isPrivate = PRIVATE_ROUTE_PREFIXES.some((prefix) =>
      location.pathname.startsWith(prefix)
    );
    let meta = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'robots');
      document.head.appendChild(meta);
    }
    meta.setAttribute('content', isPrivate ? 'noindex, nofollow, noarchive' : 'index, follow');
  }, [location.pathname]);

  return null;
};

const AffiliateShortRedirect = () => {
  const { code } = useParams<{ code: string }>();
  const location = useLocation();
  const cleanCode = String(code || '').trim();
  if (!cleanCode) {
    return <Navigate to="/" replace />;
  }
  const params = new URLSearchParams(location.search);
  const encodedRef = encodeURIComponent(cleanCode);
  const targetType = params.get('type')?.trim();
  const targetId = params.get('id')?.trim();
  const explicitTo = params.get('to')?.trim();

  if (targetType && targetId) {
    const encodedId = encodeURIComponent(targetId);
    if (targetType === 'product') {
      return <Navigate to={`/shop/${encodedId}?ref=${encodedRef}`} replace />;
    }
    if (targetType === 'service') {
      return <Navigate to={`/services/${encodedId}?ref=${encodedRef}`} replace />;
    }
    if (targetType === 'subscription') {
      return <Navigate to={`/checkout?type=subscription&id=${encodedId}&ref=${encodedRef}`} replace />;
    }
  }
  if (explicitTo && explicitTo.startsWith('/') && !explicitTo.startsWith('//')) {
    const sep = explicitTo.includes('?') ? '&' : '?';
    return <Navigate to={`${explicitTo}${sep}ref=${encodedRef}`} replace />;
  }
  return <Navigate to={`/?ref=${encodedRef}`} replace />;
};

const LegacyProductRedirect = () => {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  return <Navigate to={`/shop/${encodeURIComponent(id || '')}${location.search}`} replace />;
};

const LegacySubscriptionsRedirect = () => {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const planId = params.get('plan')?.trim() || params.get('id')?.trim();
  const ref = params.get('ref')?.trim() || params.get('parrain')?.trim();
  if (planId) {
    const next = new URLSearchParams({ type: 'subscription', id: planId });
    if (ref) next.set('ref', ref);
    return <Navigate to={`/checkout?${next.toString()}`} replace />;
  }
  return <Navigate to={`/subscriptions${location.search}`} replace />;
};

const LegacyShopRedirect = () => {
  const location = useLocation();
  return <Navigate to={`/shop${location.search}`} replace />;
};

export default function App() {
  return (
    <AuthProvider>
      <ShopCartProvider>
        <Router>
          <ScrollToTop />
          <PrivacyRobotsMeta />
          <ReferralUrlCapture />
          <CartFavoritesDrawer />
          <MainLayout>
          <RouteErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/about" element={<About />} />
                <Route path="/domains" element={<Domains />} />
                <Route path="/shop" element={<Shop />} />
                <Route path="/shop/:id" element={<ProductDetail />} />
                <Route path="/produit/:id" element={<ProductDetail />} />
                <Route path="/boutique" element={<LegacyShopRedirect />} />
                <Route path="/boutique/:id" element={<LegacyProductRedirect />} />
                <Route path="/abonnements" element={<LegacySubscriptionsRedirect />} />
                <Route path="/services" element={<Services />} />
                <Route path="/services/:id" element={<ServiceDetail />} />
                <Route path="/docs" element={<SandrinoDocs />} />
                <Route path="/docs/catalogue" element={<SandrinoDocsCatalog />} />
                <Route path="/docs/assistant" element={<SandrinoDocsAssistant />} />
                <Route path="/docs/creer/:docId" element={<SandrinoDocPrepare />} />
                <Route path="/docs/document/:generatedId" element={<SandrinoDocResult />} />
                <Route path="/parrainage" element={<ReferralProgramPage />} />
                <Route path="/docs/parrainage" element={<ReferralProgramPage />} />
                <Route path="/affiliation" element={<SandrinoAffiliation />} />
                <Route path="/a/:code" element={<AffiliateShortRedirect />} />
                <Route path="/subscriptions" element={<Subscriptions />} />
                <Route path="/checkout" element={<Checkout />} />
                <Route path="/contact" element={<Contact />} />
                <Route path="/legal" element={<Legal />} />
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />
                <Route path="/reset-password" element={<ResetPassword />} />
                <Route
                  path="/dashboard"
                  element={
                    <ProtectedRoute>
                      <Dashboard />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/profile"
                  element={
                    <ProtectedRoute>
                      <Dashboard />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin"
                  element={
                    <AdminRoute>
                      <AdminPage />
                    </AdminRoute>
                  }
                />
                <Route path="/blog" element={<Blog />} />
                <Route path="/blog/:slug" element={<BlogArticlePage />} />
                <Route path="/outils" element={<FreeTools />} />
                <Route path="/communaute" element={<CommunityHub />} />
                <Route path="/nouveautes" element={<NewsBoard />} />
                <Route path="/offres" element={<FeaturedOffersPage />} />
                <Route path="/idees-business" element={<BusinessIdeaGenerator />} />
                <Route path="/tests" element={<QuizzesPage />} />
                <Route path="/convertisseur" element={<CurrencyConverter />} />
                <Route path="/evenements" element={<EventsPage />} />
                <Route path="*" element={<Home />} />
              </Routes>
            </Suspense>
          </RouteErrorBoundary>
        </MainLayout>
      </Router>
      </ShopCartProvider>
    </AuthProvider>
  );
}
