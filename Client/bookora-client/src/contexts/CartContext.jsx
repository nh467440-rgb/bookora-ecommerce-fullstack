import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { customerApi } from '../services/customerApi.js';
import { useAuth } from './AuthContext.jsx';

const CartContext = createContext();

const GUEST_CART_KEY = 'bookora_guest_cart';
const GUEST_WISHLIST_KEY = 'bookora_guest_wishlist';

const safeParse = (str, fallback = []) => {
  if (!str || str === 'undefined' || str === 'null') return fallback;
  try {
    const val = JSON.parse(str);
    return val !== null && val !== undefined ? val : fallback;
  } catch {
    return fallback;
  }
};

export const CartProvider = ({ children }) => {
  const { user } = useAuth();
  const [cart, setCart] = useState({ Items: [] });
  const [cartCount, setCartCount] = useState(0);
  const [wishlist, setWishlist] = useState([]);
  const [wishlistCount, setWishlistCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);

  const showToast = (msg, type = 'success') => {
    setToastMessage({ text: msg, type });
    setTimeout(() => {
      setToastMessage(null);
    }, 3500);
  };

  // 1. Tải giỏ hàng từ localStorage cho khách vãng lai
  const loadGuestCart = () => {
    try {
      const raw = localStorage.getItem(GUEST_CART_KEY);
      const items = safeParse(raw, []);
      setCart({ Items: items });
      const count = items.reduce((acc, curr) => acc + (curr.SoLuong || 1), 0);
      setCartCount(count);
    } catch (e) {
      console.error('Lỗi đọc giỏ hàng vãng lai:', e);
      setCart({ Items: [] });
      setCartCount(0);
    }
  };

  // 2. Tải wishlist từ localStorage cho khách vãng lai
  const loadGuestWishlist = () => {
    try {
      const raw = localStorage.getItem(GUEST_WISHLIST_KEY);
      const list = safeParse(raw, []);
      setWishlist(list);
      setWishlistCount(list.length);
    } catch (e) {
      console.error('Lỗi đọc wishlist vãng lai:', e);
      setWishlist([]);
      setWishlistCount(0);
    }
  };

  // 3. Tải giỏ hàng từ Server
  const fetchCart = useCallback(async () => {
    if (!user) {
      loadGuestCart();
      return;
    }
    try {
      const data = await customerApi.getCart(user.NguoiDungId);
      const items = data?.Items || [];
      setCart({ Items: items });
      const count = items.reduce((acc, curr) => acc + curr.SoLuong, 0);
      setCartCount(count);
    } catch (err) {
      console.error('Lỗi tải giỏ hàng:', err);
    }
  }, [user]);

  // 4. Tải Wishlist từ Server
  const fetchWishlist = useCallback(async () => {
    if (!user) {
      loadGuestWishlist();
      return;
    }
    try {
      const data = await customerApi.getWishlist(user.NguoiDungId);
      const list = data || [];
      setWishlist(list);
      setWishlistCount(list.length);
    } catch (err) {
      console.error('Lỗi tải danh sách yêu thích:', err);
    }
  }, [user]);

  // 5. Đồng bộ giỏ hàng & Wishlist vãng lai khi đăng nhập
  useEffect(() => {
    async function syncGuestData() {
      if (user && user.NguoiDungId) {
        // Đồng bộ Giỏ hàng
        try {
          const rawCart = localStorage.getItem(GUEST_CART_KEY);
          const guestItems = safeParse(rawCart, []);
          if (Array.isArray(guestItems) && guestItems.length > 0) {
            for (const item of guestItems) {
              await customerApi.addToCart({
                userId: user.NguoiDungId,
                sanPhamId: item.SanPhamId,
                soLuong: item.SoLuong || 1,
              });
            }
            localStorage.removeItem(GUEST_CART_KEY);
            showToast('Đã đồng bộ giỏ hàng vãng lai vào tài khoản của bạn!');
          }
        } catch (e) {
          console.error('Lỗi đồng bộ giỏ hàng:', e);
        }

        // Đồng bộ Wishlist
        try {
          const rawWish = localStorage.getItem(GUEST_WISHLIST_KEY);
          const guestWish = safeParse(rawWish, []);
          if (Array.isArray(guestWish) && guestWish.length > 0) {
              for (const w of guestWish) {
                const sId = w.SanPhamId || (typeof w === 'number' ? w : null);
                if (sId) {
                  await customerApi.toggleWishlist({
                    userId: user.NguoiDungId,
                    sanPhamId: Number(sId),
                  });
                }
              }
              localStorage.removeItem(GUEST_WISHLIST_KEY);
            }
        } catch (e) {
          console.error('Lỗi đồng bộ wishlist:', e);
        }

        fetchCart();
        fetchWishlist();
      } else {
        loadGuestCart();
        loadGuestWishlist();
      }
    }

    syncGuestData();
  }, [user, fetchCart, fetchWishlist]);

  // 6. Thao tác Wishlist (Toggle)
  const toggleWishlist = async (sanPhamId, productDetails = null) => {
    const pId = Number(sanPhamId);
    if (!user) {
      // Lưu vãng lai
      try {
        const raw = localStorage.getItem(GUEST_WISHLIST_KEY);
        let list = safeParse(raw, []);
        const exists = list.some((w) => (w.SanPhamId || w) === pId);
        if (exists) {
          list = list.filter((w) => (w.SanPhamId || w) !== pId);
          showToast('🤍 Đã xóa khỏi danh sách yêu thích!');
        } else {
          list.push({
            YeuThichId: 'guest_' + Date.now(),
            SanPhamId: pId,
            SanPham: productDetails || { SanPhamId: pId },
          });
          showToast('❤️ Đã thêm vào danh sách truyện yêu thích!');
        }
        localStorage.setItem(GUEST_WISHLIST_KEY, JSON.stringify(list));
        setWishlist(list);
        setWishlistCount(list.length);
        return !exists;
      } catch (e) {
        console.error(e);
        return false;
      }
    }

    try {
      const res = await customerApi.toggleWishlist({
        userId: user.NguoiDungId,
        sanPhamId: pId,
      });
      await fetchWishlist();
      if (res?.isFavorite) {
        showToast('❤️ Đã thêm vào danh sách truyện yêu thích!');
      } else {
        showToast('🤍 Đã xóa khỏi danh sách yêu thích!');
      }
      return res?.isFavorite;
    } catch (err) {
      showToast(err.message || 'Lỗi thao tác yêu thích', 'error');
      return false;
    }
  };

  const removeFromWishlist = async (sanPhamId) => {
    await toggleWishlist(sanPhamId);
  };

  const isWishlisted = (sanPhamId) => {
    const pId = Number(sanPhamId);
    return wishlist.some(
      (w) => w.SanPhamId === pId || w.SanPham?.SanPhamId === pId || w === pId
    );
  };

  // 7. Thao tác Giỏ hàng (Add to cart có hỗ trợ Phân loại Biến thể)
  const addToCart = async (sanPhamId, soLuong = 1, productDetails = null, bienTheId = null, variantDetails = null) => {
    setLoading(true);
    const pId = Number(sanPhamId);
    const bId = bienTheId ? Number(bienTheId) : null;
    const qty = Number(soLuong) || 1;

    try {
      if (!user) {
        // Lưu giỏ hàng vãng lai vào localStorage
        const raw = localStorage.getItem(GUEST_CART_KEY);
        let items = safeParse(raw, []);
        const existingIdx = items.findIndex((i) => i.SanPhamId === pId && (i.BienTheId || null) === bId);

        if (existingIdx >= 0) {
          items[existingIdx].SoLuong += qty;
        } else {
          items.push({
            ChiTietGioHangId: 'guest_' + Date.now(),
            SanPhamId: pId,
            BienTheId: bId,
            BienThe: variantDetails || (bId ? {
              BienTheId: bId,
              TenBienThe: variantDetails?.TenBienThe || 'Phân loại riêng'
            } : null),
            SoLuong: qty,
            SanPham: {
              ...(productDetails || {
                SanPhamId: pId,
                TenSanPham: 'Truyện tranh',
                Gia: 0,
                HinhAnhChinh: 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=500&auto=format&fit=crop&q=80',
              }),
              Gia: variantDetails?.Gia || productDetails?.Gia || 0,
              GiaKhuyenMai: variantDetails?.GiaKhuyenMai || productDetails?.GiaKhuyenMai || null,
              HinhAnhChinh: variantDetails?.HinhAnh || productDetails?.HinhAnhChinh || 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=500&auto=format&fit=crop&q=80'
            },
          });
        }

        localStorage.setItem(GUEST_CART_KEY, JSON.stringify(items));
        setCart({ Items: items });
        const count = items.reduce((acc, curr) => acc + curr.SoLuong, 0);
        setCartCount(count);
        showToast('Đã thêm truyện vào giỏ hàng vãng lai!');
        return true;
      }

      await customerApi.addToCart({
        userId: user.NguoiDungId,
        sanPhamId: pId,
        bienTheId: bId,
        soLuong: qty,
      });
      await fetchCart();
      showToast('Đã thêm truyện vào giỏ hàng thành công!');
      return true;
    } catch (err) {
      showToast(err.message || 'Không thể thêm vào giỏ hàng', 'error');
      return false;
    } finally {
      setLoading(false);
    }
  };

  // 8. Cập nhật số lượng trong giỏ
  const updateQuantity = async (itemId, soLuong) => {
    const qty = Math.max(1, Number(soLuong));
    if (!user) {
      try {
        const raw = localStorage.getItem(GUEST_CART_KEY);
        let items = safeParse(raw, []);
        items = items.map((i) => (i.ChiTietGioHangId === itemId ? { ...i, SoLuong: qty } : i));
        localStorage.setItem(GUEST_CART_KEY, JSON.stringify(items));
        setCart({ Items: items });
        const count = items.reduce((acc, curr) => acc + curr.SoLuong, 0);
        setCartCount(count);
      } catch (e) {
        console.error(e);
      }
      return;
    }

    try {
      await customerApi.updateCartItem(itemId, qty);
      await fetchCart();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  // 9. Xóa sản phẩm khỏi giỏ
  const removeFromCart = async (itemId) => {
    if (!user) {
      try {
        const raw = localStorage.getItem(GUEST_CART_KEY);
        let items = safeParse(raw, []);
        items = items.filter((i) => i.ChiTietGioHangId !== itemId);
        localStorage.setItem(GUEST_CART_KEY, JSON.stringify(items));
        setCart({ Items: items });
        const count = items.reduce((acc, curr) => acc + curr.SoLuong, 0);
        setCartCount(count);
        showToast('Đã xóa truyện khỏi giỏ');
      } catch (e) {
        console.error(e);
      }
      return;
    }

    try {
      await customerApi.removeCartItem(itemId);
      await fetchCart();
      showToast('Đã xóa truyện khỏi giỏ');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  // 10. Mua lại toàn bộ đơn hàng (Re-order)
  const reOrder = async (orderItems) => {
    if (!orderItems || orderItems.length === 0) return;
    setLoading(true);
    try {
      for (const item of orderItems) {
        if (item.SanPhamId) {
          await addToCart(item.SanPhamId, item.SoLuong || 1, {
            SanPhamId: item.SanPhamId,
            TenSanPham: item.TenSanPham,
            Gia: item.DonGia || 0,
            HinhAnhChinh: item.HinhAnhChinh,
          });
        }
      }
      showToast(`Đã thêm ${orderItems.length} sản phẩm của đơn hàng vào giỏ!`);
    } catch (e) {
      showToast('Có lỗi khi thêm lại sản phẩm vào giỏ', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <CartContext.Provider
      value={{
        cart,
        cartCount,
        wishlist,
        wishlistCount,
        fetchWishlist,
        toggleWishlist,
        removeFromWishlist,
        isWishlisted,
        loading,
        fetchCart,
        addToCart,
        updateQuantity,
        removeFromCart,
        reOrder,
        toastMessage,
        showToast,
      }}
    >
      {children}
      {toastMessage && (
        <div
          role="alert"
          aria-live="polite"
          className={`fixed bottom-6 right-6 z-50 px-5 py-3.5 rounded-2xl shadow-2xl flex items-center gap-3 text-sm font-semibold transition-all transform animate-bounce duration-300 ${
            toastMessage.type === 'error'
              ? 'bg-rose-600 text-white shadow-rose-600/30'
              : 'bg-slate-900 text-white border border-slate-700 shadow-slate-950/40'
          }`}
        >
          <span className={`w-2.5 h-2.5 rounded-full ${toastMessage.type === 'error' ? 'bg-rose-200' : 'bg-emerald-400'}`}></span>
          <span>{toastMessage.text}</span>
        </div>
      )}
    </CartContext.Provider>
  );
};

export const useCart = () => useContext(CartContext);
