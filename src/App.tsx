/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Component, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { MainLayout } from './components/layout/MainLayout';
import { Home } from './pages/Home';
import { About } from './pages/About';
import { Domains } from './pages/Domains';
import { Shop } from './pages/Shop';
import { ProductDetail } from './pages/ProductDetail';
import { Services } from './pages/Services';
import { ServiceDetail } from './pages/ServiceDetail';
import { SandrinoDocs } from './pages/SandrinoDocs';
import { SandrinoDocsCatalog } from './pages/SandrinoDocsCatalog';
import { SandrinoDocsAssistant } from './pages/SandrinoDocsAssistant';
import { SandrinoDocPrepare } from './pages/SandrinoDocPrepare';
import { SandrinoDocResult } from './pages/SandrinoDocResult';
import { ReferralProgramPage } from './pages/ReferralProgramPage';
import { SandrinoAffiliation } from './pages/SandrinoAffiliation';
import { Subscriptions } from './pages/Subscriptions';
import { Checkout } from './pages/Checkout';
import { Login } from './pages/Login';
import { Register } from './pages/Register';
import { ResetPassword } from './pages/ResetPassword';
import { Dashboard } from './pages/Dashboard';
import { Contact } from './pages/Contact';
import { Legal } from './pages/Legal';
import { AdminPage } from './pages/Admin';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { AdminRoute } from './components/auth/AdminRoute';
import { ScrollToTop } from './components/common/ScrollToTop';
import { AuthProvider, useAuth } from './context/AuthContext';
import { referralLoyaltyService } from './lib/referralLoyaltyService';
import { affiliationService } from './lib/affiliationService';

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
        const affRes = await affiliationService.trackAffiliateVisit({
          code: cleanCode,
          pathname: location.pathname,
          search: location.search,
          viewerUserId: user?.id,
        });
        if (!affRes.matchedAffiliate) {
          await referralLoyaltyService.trackVisitCode(cleanCode);
        }
        if (location.pathname === '/' && targetType && targetId) {
          const cleanType = targetType.trim();
          const cleanId = encodeURIComponent(targetId.trim());
          if (cleanType === 'product') {
            navigate(`/shop/${cleanId}`, { replace: true });
          } else if (cleanType === 'service') {
            navigate(`/services/${cleanId}`, { replace: true });
          } else if (cleanType === 'subscription') {
            navigate(`/checkout?type=subscription&id=${cleanId}`, { replace: true });
          }
        }
      })();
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
  const cleanCode = String(code || '').trim();
  if (!cleanCode) {
    return <Navigate to="/" replace />;
  }
  return <Navigate to={`/?ref=${encodeURIComponent(cleanCode)}`} replace />;
};

export default function App() {
  return (
    <AuthProvider>
      <Router>
        <ScrollToTop />
        <PrivacyRobotsMeta />
        <ReferralUrlCapture />
        <MainLayout>
          <RouteErrorBoundary>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/about" element={<About />} />
              <Route path="/domains" element={<Domains />} />
              <Route path="/shop" element={<Shop />} />
              <Route path="/shop/:id" element={<ProductDetail />} />
              <Route path="/produit/:id" element={<ProductDetail />} />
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
              <Route path="*" element={<Home />} />
            </Routes>
          </RouteErrorBoundary>
        </MainLayout>
      </Router>
    </AuthProvider>
  );
}
