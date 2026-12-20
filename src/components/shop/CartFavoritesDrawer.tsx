import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Heart, ShoppingBag, Trash2, X } from 'lucide-react';
import { useShopCart } from '../../context/ShopCartContext';
import { resolveMediaUrl } from '../../lib/mediaAssets';
import { Button } from '../ui/Button';

export const CartFavoritesDrawer: React.FC = () => {
  const {
    cart,
    favorites,
    drawerOpen,
    drawerTab,
    setDrawerOpen,
    openDrawer,
    addToCart,
    removeFromCart,
    clearCart,
    cartTotal,
    toggleFavorite,
  } = useShopCart();

  if (!drawerOpen) return null;

  return (
    <div className="fixed inset-0 z-[70] flex justify-end bg-brand-navy/50 backdrop-blur-xs">
      <div
        className="flex-1"
        onClick={() => setDrawerOpen(false)}
        aria-hidden="true"
      />
      <aside className="w-full max-w-md bg-white h-full shadow-2xl flex flex-col">
        <div className="p-5 border-b border-brand-grey flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openDrawer('cart')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer transition-colors ${
                drawerTab === 'cart'
                  ? 'bg-brand-navy text-white'
                  : 'bg-brand-grey/60 text-brand-navy/70 hover:bg-brand-grey'
              }`}
            >
              <ShoppingBag size={14} />
              Panier ({cart.length})
            </button>
            <button
              type="button"
              onClick={() => openDrawer('favorites')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer transition-colors ${
                drawerTab === 'favorites'
                  ? 'bg-brand-navy text-white'
                  : 'bg-brand-grey/60 text-brand-navy/70 hover:bg-brand-grey'
              }`}
            >
              <Heart size={14} />
              Favoris ({favorites.length})
            </button>
          </div>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            className="p-2 rounded-xl hover:bg-brand-grey text-brand-navy cursor-pointer"
            aria-label="Fermer le panneau"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {drawerTab === 'cart' ? (
            cart.length === 0 ? (
              <div className="py-16 text-center space-y-3">
                <ShoppingBag size={36} className="mx-auto text-brand-navy/20" />
                <p className="text-sm font-bold text-brand-navy">Votre panier est vide</p>
                <p className="text-xs text-brand-navy/60">
                  Ajoutez plusieurs produits ou services pour les régler en une seule commande Mobile Money.
                </p>
                <Link to="/shop" onClick={() => setDrawerOpen(false)}>
                  <Button variant="outline" size="sm" className="rounded-xl text-xs mt-2">
                    Explorer la boutique
                  </Button>
                </Link>
              </div>
            ) : (
              cart.map((item) => (
                <div
                  key={`${item.type}-${item.id}`}
                  className="p-3 rounded-2xl bg-brand-grey/35 border border-brand-grey flex items-center gap-3"
                >
                  {item.image && (
                    <img
                      src={resolveMediaUrl(item.image)}
                      alt={item.title}
                      className="w-14 h-14 rounded-xl object-contain bg-white border border-brand-grey shrink-0"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <span className="text-[10px] font-bold uppercase text-brand-green block">
                      {item.type === 'service' ? 'Service' : 'Produit'}
                    </span>
                    <div className="text-xs font-extrabold text-brand-navy truncate">
                      {item.title}
                    </div>
                    <div className="text-xs font-black text-brand-navy tabular-nums mt-0.5">
                      {item.price.toLocaleString('fr-FR')} FCFA
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeFromCart(item.type, item.id)}
                    className="p-2 rounded-xl text-red-500 hover:bg-red-50 shrink-0 cursor-pointer"
                    title="Retirer du panier"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))
            )
          ) : favorites.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <Heart size={36} className="mx-auto text-brand-navy/20" />
              <p className="text-sm font-bold text-brand-navy">Aucun favori enregistré</p>
              <p className="text-xs text-brand-navy/60">
                Cliquez sur le cœur d&apos;un produit ou service pour le retrouver facilement ici.
              </p>
            </div>
          ) : (
            favorites.map((fav) => (
              <div
                key={`${fav.type}-${fav.id}`}
                className="p-3 rounded-2xl bg-brand-grey/35 border border-brand-grey flex items-center gap-3"
              >
                {fav.image && (
                  <img
                    src={resolveMediaUrl(fav.image)}
                    alt={fav.title}
                    className="w-14 h-14 rounded-xl object-contain bg-white border border-brand-grey shrink-0"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <Link
                    to={fav.type === 'service' ? `/services/${fav.id}` : `/shop/${fav.id}`}
                    onClick={() => setDrawerOpen(false)}
                    className="text-xs font-extrabold text-brand-navy hover:text-brand-green truncate block"
                  >
                    {fav.title}
                  </Link>
                  <div className="text-xs font-black text-brand-navy tabular-nums mt-0.5">
                    {fav.price.toLocaleString('fr-FR')} FCFA
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      addToCart({
                        type: fav.type,
                        id: fav.id,
                        title: fav.title,
                        price: fav.price,
                        image: fav.image,
                      });
                      openDrawer('cart');
                    }}
                    className="px-2.5 py-1.5 rounded-xl bg-brand-green text-white text-[10px] font-bold hover:bg-emerald-700 cursor-pointer"
                  >
                    + Panier
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleFavorite(fav)}
                    className="p-1.5 rounded-xl text-red-500 hover:bg-red-50 cursor-pointer"
                    title="Retirer des favoris"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {drawerTab === 'cart' && cart.length > 0 && (
          <div className="p-5 border-t border-brand-grey space-y-3 bg-brand-grey/25">
            <div className="flex items-center justify-between text-sm font-black text-brand-navy">
              <span>Total du panier</span>
              <span className="tabular-nums text-brand-green">
                {cartTotal.toLocaleString('fr-FR')} FCFA
              </span>
            </div>
            <Link
              to="/checkout?mode=cart"
              onClick={() => setDrawerOpen(false)}
              className="block"
            >
              <Button variant="secondary" size="lg" className="w-full rounded-2xl text-xs font-black uppercase">
                Commander en une fois
                <ArrowRight size={15} className="ml-2" />
              </Button>
            </Link>
            <button
              type="button"
              onClick={clearCart}
              className="w-full text-[11px] font-bold text-brand-navy/50 hover:text-red-500 cursor-pointer"
            >
              Vider le panier
            </button>
          </div>
        )}
      </aside>
    </div>
  );
};
