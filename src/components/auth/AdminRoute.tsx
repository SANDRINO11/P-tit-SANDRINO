import React from 'react';
import { Navigate, useLocation, Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { ShieldAlert, Loader2, ArrowLeft, LogOut } from 'lucide-react';
import { Button } from '../ui/Button';

interface AdminRouteProps {
  children: React.ReactNode;
}

export const AdminRoute: React.FC<AdminRouteProps> = ({ children }) => {
  const { user, profile, loading, isConfigured, signOut } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  if (loading || (isConfigured && user && !profile)) {
    return (
      <div className="min-h-screen bg-brand-grey flex flex-col items-center justify-center p-6 text-center">
        <Loader2 className="animate-spin text-brand-green mb-4" size={36} />
        <p className="text-sm font-bold uppercase tracking-wider text-brand-navy/60">
          Vérification des autorisations administrateur...
        </p>
      </div>
    );
  }

  // Must sign in with email and password first
  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Private admin check: only authorized admin role may enter
  if (profile?.role !== 'admin') {
    const handleSwitchAccount = async () => {
      await signOut();
      navigate('/login', { state: { from: location } });
    };

    return (
      <div className="min-h-screen bg-brand-grey pt-20 pb-20 px-4 sm:px-6 flex items-center justify-center">
        <div className="max-w-lg w-full bg-white rounded-[2.5rem] border border-brand-grey shadow-xl p-6 sm:p-10 text-center">
          <div className="h-16 w-16 rounded-full bg-red-50 text-red-600 flex items-center justify-center mx-auto mb-6 border border-red-100">
            <ShieldAlert size={32} />
          </div>

          <span className="text-[10px] font-black uppercase tracking-widest text-red-600 bg-red-50 border border-red-200 px-3 py-1 rounded-full inline-block mb-4">
            Espace Privé
          </span>

          <h1 className="text-xl sm:text-2xl font-black text-brand-navy uppercase tracking-tight mb-4 leading-tight">
            Accès Réservé à l&apos;Administrateur
          </h1>

          <p className="text-xs sm:text-sm text-brand-navy/70 leading-relaxed max-w-md mx-auto mb-8">
            Vous êtes connecté avec <strong>{user.email}</strong>. Cet espace est privé et réservé uniquement au compte administrateur.
          </p>

          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Button
              type="button"
              onClick={handleSwitchAccount}
              variant="primary"
              size="md"
              className="w-full sm:w-auto rounded-xl text-xs font-bold"
            >
              <LogOut size={16} className="mr-2" />
              Changer de compte
            </Button>
            <Link to="/dashboard">
              <Button variant="secondary" size="md" className="w-full sm:w-auto rounded-xl text-xs font-bold">
                <ArrowLeft size={16} className="mr-2" />
                Espace membre
              </Button>
            </Link>
            <Link to="/">
              <Button variant="outline" size="md" className="w-full sm:w-auto rounded-xl text-xs font-bold">
                Accueil
              </Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};
