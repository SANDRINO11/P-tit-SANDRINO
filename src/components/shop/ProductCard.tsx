import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, Heart, ShoppingBag } from 'lucide-react';
import { Product } from '../../types/sandrino';
import { resolveMediaUrl } from '../../lib/mediaAssets';
import { useShopCart } from '../../context/ShopCartContext';
import { Button } from '../ui/Button';

interface ProductCardProps {
  product: Product;
}

export const ProductCard: React.FC<ProductCardProps> = ({ product }) => {
  const imageSrc = resolveMediaUrl(product.image);
  const { isFavorite, toggleFavorite, isInCart, addToCart, openDrawer } = useShopCart();
  const fav = isFavorite('product', product.id);
  const inCart = isInCart('product', product.id);

  return (
    <article className="group flex flex-col h-full rounded-3xl bg-white border border-brand-grey overflow-hidden hover:border-brand-green/50 hover:shadow-lg transition-all duration-200">
      <div className="relative bg-white overflow-hidden border-b border-brand-grey/60">
        <Link to={`/shop/${product.id}`} className="block">
          <img
            src={imageSrc}
            alt={product.name}
            referrerPolicy="no-referrer"
            loading="lazy"
            decoding="async"
            className="w-full h-auto max-h-[420px] object-contain mx-auto block group-hover:scale-[1.02] transition-transform duration-300"
          />
        </Link>
        <button
          type="button"
          onClick={() =>
            toggleFavorite({
              type: 'product',
              id: product.id,
              title: product.name,
              price: product.price,
              image: product.image,
              category: product.category,
            })
          }
          aria-label={fav ? 'Retirer des favoris' : 'Ajouter aux favoris'}
          className="absolute top-3 right-3 h-9 w-9 rounded-full bg-white/95 border border-brand-grey shadow-sm flex items-center justify-center hover:scale-105 transition-transform cursor-pointer"
        >
          <Heart
            size={16}
            className={fav ? 'fill-red-500 text-red-500' : 'text-brand-navy/60'}
          />
        </button>
      </div>

      <div className="p-6 flex flex-col flex-grow justify-between gap-5">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-brand-navy/50 mb-2">
            <span className="text-brand-green">{product.category}</span>
            <span aria-hidden="true">·</span>
            <span>{product.format}</span>
          </div>

          <Link to={`/shop/${product.id}`} className="block">
            <h3 className="text-base sm:text-lg font-extrabold text-brand-navy leading-snug group-hover:text-brand-green transition-colors mb-2.5">
              {product.name}
            </h3>
          </Link>

          <p className="text-xs sm:text-sm text-brand-navy/70 leading-relaxed whitespace-pre-wrap break-words">
            {product.shortDescription}
          </p>
        </div>

        <div className="pt-4 border-t border-brand-grey flex flex-col gap-3">
          <div className="flex items-end justify-between gap-3">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-brand-navy/45 block">
                Tarif unique
              </span>
              {product.originalPrice && product.originalPrice > product.price && (
                <div className="flex items-center gap-1.5 leading-none mt-0.5 mb-0.5">
                  <span className="text-xs font-semibold text-brand-navy/45 line-through tabular-nums">
                    {product.originalPrice.toLocaleString('fr-FR')} FCFA
                  </span>
                  <span className="text-[10px] font-black text-red-600 tabular-nums">
                    -{Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100)}%
                  </span>
                </div>
              )}
              <span className="text-lg font-black text-brand-navy tabular-nums">
                {product.price.toLocaleString('fr-FR')} FCFA
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                if (!inCart) {
                  addToCart({
                    type: 'product',
                    id: product.id,
                    title: product.name,
                    price: product.price,
                    originalPrice: product.originalPrice,
                    image: product.image,
                    format: product.format,
                  });
                }
                openDrawer('cart');
              }}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                inCart
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-brand-grey/70 text-brand-navy hover:bg-brand-grey'
              }`}
            >
              {inCart ? <Check size={13} /> : <ShoppingBag size={13} />}
              {inCart ? 'Dans le panier' : '+ Panier'}
            </button>
          </div>

          <div className="flex items-center gap-2">
            <Link to={`/shop/${product.id}`} className="flex-1">
              <Button variant="outline" size="sm" className="w-full rounded-xl text-xs whitespace-nowrap">
                Détails
              </Button>
            </Link>
            <Link to={`/checkout?type=product&id=${encodeURIComponent(product.id)}`} className="flex-1">
              <Button variant="secondary" size="sm" className="w-full rounded-xl text-xs whitespace-nowrap">
                Acheter
                <ArrowRight size={13} className="ml-1" />
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
};
