import React, { createContext, useContext, useEffect, useState } from 'react';
import type { CartItem, FavoriteItem } from '../types/sandrino';

const CART_KEY = 'sandrino_cart_items';
const FAV_KEY = 'sandrino_favorite_items';

function readStored<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as T[];
    }
  } catch {
    // ignore
  }
  return [];
}

interface ShopCartContextValue {
  cart: CartItem[];
  favorites: FavoriteItem[];
  drawerOpen: boolean;
  drawerTab: 'cart' | 'favorites';
  setDrawerOpen: (open: boolean) => void;
  openDrawer: (tab: 'cart' | 'favorites') => void;
  addToCart: (item: Omit<CartItem, 'quantity'>) => void;
  removeFromCart: (type: 'product' | 'service', id: string) => void;
  clearCart: () => void;
  isInCart: (type: 'product' | 'service', id: string) => boolean;
  cartTotal: number;
  cartCount: number;
  toggleFavorite: (item: FavoriteItem) => void;
  isFavorite: (type: 'product' | 'service', id: string) => boolean;
  favoritesCount: number;
}

const ShopCartContext = createContext<ShopCartContextValue | null>(null);

export const ShopCartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [cart, setCart] = useState<CartItem[]>(() => readStored<CartItem>(CART_KEY));
  const [favorites, setFavorites] = useState<FavoriteItem[]>(() => readStored<FavoriteItem>(FAV_KEY));
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'cart' | 'favorites'>('cart');

  useEffect(() => {
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(cart));
    } catch {
      // ignore
    }
  }, [cart]);

  useEffect(() => {
    try {
      localStorage.setItem(FAV_KEY, JSON.stringify(favorites));
    } catch {
      // ignore
    }
  }, [favorites]);

  const openDrawer = (tab: 'cart' | 'favorites') => {
    setDrawerTab(tab);
    setDrawerOpen(true);
  };

  const addToCart = (item: Omit<CartItem, 'quantity'>) => {
    setCart((prev) => {
      if (prev.some((c) => c.type === item.type && c.id === item.id)) {
        return prev;
      }
      return [{ ...item, quantity: 1 }, ...prev];
    });
  };

  const removeFromCart = (type: 'product' | 'service', id: string) => {
    setCart((prev) => prev.filter((c) => !(c.type === type && c.id === id)));
  };

  const clearCart = () => setCart([]);

  const isInCart = (type: 'product' | 'service', id: string) =>
    cart.some((c) => c.type === type && c.id === id);

  const toggleFavorite = (item: FavoriteItem) => {
    setFavorites((prev) => {
      const exists = prev.some((f) => f.type === item.type && f.id === item.id);
      if (exists) {
        return prev.filter((f) => !(f.type === item.type && f.id === item.id));
      }
      return [item, ...prev];
    });
  };

  const isFavorite = (type: 'product' | 'service', id: string) =>
    favorites.some((f) => f.type === type && f.id === id);

  const cartTotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const cartCount = cart.length;
  const favoritesCount = favorites.length;

  return (
    <ShopCartContext.Provider
      value={{
        cart,
        favorites,
        drawerOpen,
        drawerTab,
        setDrawerOpen,
        openDrawer,
        addToCart,
        removeFromCart,
        clearCart,
        isInCart,
        cartTotal,
        cartCount,
        toggleFavorite,
        isFavorite,
        favoritesCount,
      }}
    >
      {children}
    </ShopCartContext.Provider>
  );
};

export function useShopCart(): ShopCartContextValue {
  const ctx = useContext(ShopCartContext);
  if (!ctx) {
    throw new Error('useShopCart must be used within ShopCartProvider');
  }
  return ctx;
}
