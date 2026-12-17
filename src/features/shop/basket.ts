"use client";

// The ARUKAH CLASSIC basket lives in the buyer's own browser (localStorage).
// Prices here are for display only: the database works out every price again
// when the order is placed.

export interface ShopBasketItem {
  productId: string;
  name: string;
  size: string;
  colour: string;
  unitPrice: number;
  quantity: number;
  photo: string | null;
}

const KEY = "arukah-classic-basket";
const EVENT = "arukah-classic-basket-change";

export function readShopBasket(): ShopBasketItem[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    const items = raw ? (JSON.parse(raw) as ShopBasketItem[]) : [];
    return Array.isArray(items) ? items.filter((i) => i && i.productId && i.quantity > 0) : [];
  } catch {
    return [];
  }
}

export function writeShopBasket(items: ShopBasketItem[]) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(items));
  } catch {
    // Storage blocked (private mode etc.): the basket just won't be kept.
  }
  window.dispatchEvent(new Event(EVENT));
}

export function addToShopBasket(item: ShopBasketItem) {
  const items = readShopBasket();
  const same = items.find((i) => i.productId === item.productId && i.size === item.size && i.colour === item.colour);
  if (same) same.quantity = Math.min(50, same.quantity + item.quantity);
  else items.push(item);
  writeShopBasket(items);
}

export function onShopBasketChange(callback: () => void) {
  window.addEventListener(EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

export function shopBasketCount(items: ShopBasketItem[]) {
  return items.reduce((n, i) => n + i.quantity, 0);
}
