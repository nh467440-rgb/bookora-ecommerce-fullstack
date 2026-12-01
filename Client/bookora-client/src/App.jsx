import React, { useState, useEffect } from 'react';
import { Routes, Route, useNavigate, useLocation, Navigate } from 'react-router-dom';
import Header from './components/Header/Header.jsx';
import Footer from './components/Footer/Footer.jsx';
import Chatbot from './components/AiAssistant/Chatbot.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import { useAuth } from './contexts/AuthContext.jsx';
import { ShieldAlert, Store, LogIn, ArrowRight } from 'lucide-react';

// Customer Pages
import Home from './pages/Customer/Home/Home.jsx';
import ProductList from './pages/Customer/ProductList/ProductList.jsx';
import ProductDetail from './pages/Customer/ProductDetail/ProductDetail.jsx';
import Cart from './pages/Customer/Cart/Cart.jsx';
import Checkout from './pages/Customer/Checkout/Checkout.jsx';
import OrderHistory from './pages/Customer/OrderHistory/OrderHistory.jsx';
import ShopProfile from './pages/Customer/Shop/ShopProfile.jsx';
import Profile from './pages/Customer/Profile/Profile.jsx';
import VoucherHub from './pages/Customer/Vouchers/VoucherHub.jsx';
import Contact from './pages/Customer/Contact/Contact.jsx';

// Seller Pages
import SellerDashboard from './pages/Seller/Dashboard/Dashboard.jsx';
import SellerProductList from './pages/Seller/ManageProducts/ProductList.jsx';
import AddProduct from './pages/Seller/ManageProducts/AddProduct.jsx';
import SellerOrderList from './pages/Seller/ManageOrders/OrderList.jsx';
import VoucherList from './pages/Seller/ManageVouchers/VoucherList.jsx';
import ShopSettings from './pages/Seller/ShopSettings/Settings.jsx';
import RegisterShop from './pages/Seller/RegisterShop/RegisterShop.jsx';
import DiscountManager from './pages/Seller/ManageDiscounts/DiscountManager.jsx';
import SellerWallet from './pages/Seller/Wallet/SellerWallet.jsx';

// Layout & Portals
import { PortalLayout, TAB_TO_ADMIN_ROUTE, TAB_TO_SELLER_ROUTE } from './components/Layout/PortalLayout.jsx';

// Admin Pages
import AdminDashboard from './pages/Admin/Dashboard/Dashboard.jsx';
import UserList from './pages/Admin/ManageUsers/UserList.jsx';
import ShopApprove from './pages/Admin/ManageShops/ShopApprove.jsx';
import Complaints from './pages/Admin/ManageComplaints/Complaints.jsx';
import ReviewsModeration from './pages/Admin/ManageReviews/ReviewsModeration.jsx';
import ContactManagement from './pages/Admin/ManageContacts/ContactManagement.jsx';
import CategoryManagement from './pages/Admin/ManageCategories/CategoryManagement.jsx';
import VoucherManagement from './pages/Admin/ManageVouchers/VoucherManagement.jsx';
import BannerManagement from './pages/Admin/ManageBanners/BannerManagement.jsx';
import CommissionSettings from './pages/Admin/Commission/CommissionSettings.jsx';
import AuditLogs from './pages/Admin/AuditLogs/AuditLogs.jsx';
import AdminPayouts from './pages/Admin/Payouts/AdminPayouts.jsx';
import SystemSettings from './pages/Admin/SystemSettings/SystemSettings.jsx';
import Login from './pages/Admin/Auth/Login.jsx';
import Register from './pages/Admin/Auth/Register.jsx';
import { Chatbot as AdminChatbot } from './components/AiAssistant/AdminChatbot.jsx';
import ShopChatWidget from './components/ShopChat/ShopChatWidget.jsx';

import { getProductPath } from './utils/slugUtils.js';

export function getAdminTabFromPath(pathname) {
  if (!pathname) return 'adminDashboard';
  if (pathname === '/admin' || pathname === '/admin/dashboard') return 'adminDashboard';
  if (pathname.startsWith('/admin/users')) return 'adminUsers';
  if (pathname.startsWith('/admin/products') || pathname.startsWith('/admin/approve') || pathname.startsWith('/admin/shops')) return 'adminProducts';
  if (pathname.startsWith('/admin/orders')) return 'adminOrders';
  if (pathname.startsWith('/admin/payouts')) return 'adminPayouts';
  if (pathname.startsWith('/admin/contacts') || pathname.startsWith('/admin/complaints')) return 'adminContacts';
  if (pathname.startsWith('/admin/categories')) return 'adminCategories';
  if (pathname.startsWith('/admin/vouchers')) return 'adminVouchers';
  if (pathname.startsWith('/admin/banners')) return 'adminBanners';
  if (pathname.startsWith('/admin/reviews')) return 'adminReviews';
  if (pathname.startsWith('/admin/broadcast')) return 'adminBroadcast';
  if (pathname.startsWith('/admin/commission')) return 'adminCommission';
  if (pathname.startsWith('/admin/audit-logs')) return 'adminAuditLogs';
  if (pathname.startsWith('/admin/settings')) return 'adminSettings';
  return 'adminDashboard';
}

export function getSellerTabFromPath(pathname) {
  if (!pathname) return 'sellerDashboard';
  if (pathname === '/seller/products/add' || /^\/seller\/products\/[^/]+\/edit/.test(pathname)) return 'sellerAddProduct';
  if (pathname.startsWith('/seller/products')) return 'sellerProducts';
  if (pathname.startsWith('/seller/orders')) return 'sellerOrders';
  if (pathname.startsWith('/seller/wallet')) return 'sellerWallet';
  if (pathname.startsWith('/seller/discounts')) return 'sellerDiscounts';
  if (pathname.startsWith('/seller/vouchers')) return 'sellerVouchers';
  if (pathname.startsWith('/seller/settings')) return 'sellerSettings';
  if (pathname === '/seller/register') return 'sellerRegisterShop';
  if (pathname === '/seller' || pathname === '/seller/dashboard') return 'sellerDashboard';
  return 'sellerDashboard';
}

export function getInitialTab(pathname) {
  if (!pathname || pathname === '/') return 'home';
  if (pathname.startsWith('/admin')) return getAdminTabFromPath(pathname);
  if (pathname === '/seller/register') return 'sellerRegisterShop';
  if (pathname.startsWith('/seller')) return getSellerTabFromPath(pathname);
  if (pathname.startsWith('/product/') || pathname.startsWith('/products/')) return 'productDetail';
  if (pathname === '/products') return 'productList';
  if (pathname === '/cart') return 'cart';
  if (pathname === '/checkout') return 'checkout';
  if (pathname === '/orders' || pathname === '/order-history') return 'orderHistory';
  if (pathname === '/profile') return 'profile';
  if (pathname === '/vouchers') return 'vouchers';
  if (pathname.startsWith('/shop/')) return 'shopProfile';
  if (pathname === '/contact') return 'contact';
  if (pathname === '/login') return 'login';
  if (pathname === '/register') return 'register';
  return 'home';
}

export default function App() {
  const { user, userRole, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  // Navigation State
  const [currentTab, setCurrentTab] = useState(() => getInitialTab(window.location.pathname));
  const [selectedProductId, setSelectedProductId] = useState(() => {
    const p = window.location.pathname;
    if (p.startsWith('/product/')) return p.split('/product/')[1] || null;
    if (p.startsWith('/products/')) return p.split('/products/')[1] || null;
    return null;
  });
  const [editingProductId, setEditingProductId] = useState(() => {
    const m = window.location.pathname.match(/^\/seller\/products\/([^/]+)\/edit/);
    return m ? m[1] : null;
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState('');
  const [selectedShopId, setSelectedShopId] = useState(() => {
    const p = window.location.pathname;
    if (p.startsWith('/shop/')) return p.split('/shop/')[1] || null;
    return null;
  });

  // Resilient Checkout State (sessionStorage)
  const [checkoutItemIds, setCheckoutItemIds] = useState(() => {
    try {
      const saved = sessionStorage.getItem('bookora_checkout_item_ids');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [buyNowItem, setBuyNowItem] = useState(() => {
    try {
      const saved = sessionStorage.getItem('bookora_buy_now_item');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [editingProduct, setEditingProduct] = useState(null);
  const [advancedFilters, setAdvancedFilters] = useState({});

  // Sync checkout state to sessionStorage
  useEffect(() => {
    try {
      if (checkoutItemIds && checkoutItemIds.length > 0) {
        sessionStorage.setItem('bookora_checkout_item_ids', JSON.stringify(checkoutItemIds));
      } else if (!buyNowItem) {
        sessionStorage.removeItem('bookora_checkout_item_ids');
      }
    } catch (e) {
      console.warn('Lỗi lưu checkoutItemIds vào sessionStorage:', e);
    }
  }, [checkoutItemIds, buyNowItem]);

  useEffect(() => {
    try {
      if (buyNowItem) {
        sessionStorage.setItem('bookora_buy_now_item', JSON.stringify(buyNowItem));
      } else {
        sessionStorage.removeItem('bookora_buy_now_item');
      }
    } catch (e) {
      console.warn('Lỗi lưu buyNowItem vào sessionStorage:', e);
    }
  }, [buyNowItem]);

  // Synchronized Tab & Route Navigation Handler
  const handleTabChange = (tab) => {
    setCurrentTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });

    if (tab.startsWith('admin')) {
      const route = TAB_TO_ADMIN_ROUTE[tab] || '/admin/dashboard';
      navigate(route);
      return;
    }

    if (tab.startsWith('seller') && tab !== 'sellerRegisterShop') {
      const route = TAB_TO_SELLER_ROUTE[tab] || '/seller/dashboard';
      navigate(route);
      return;
    }

    switch (tab) {
      case 'home':
        navigate('/');
        break;
      case 'productList':
        navigate('/products');
        break;
      case 'productDetail':
        if (selectedProductId) {
          navigate(`/product/${selectedProductId}`);
        } else {
          navigate('/products');
        }
        break;
      case 'shopProfile':
        if (selectedShopId) {
          navigate(`/shop/${selectedShopId}`);
        }
        break;
      case 'vouchers':
        navigate('/vouchers');
        break;
      case 'cart':
        navigate('/cart');
        break;
      case 'checkout':
        navigate('/checkout');
        break;
      case 'orderHistory':
        navigate('/orders');
        break;
      case 'profile':
        navigate('/profile');
        break;
      case 'contact':
        navigate('/contact');
        break;
      case 'sellerRegisterShop':
        navigate('/seller/register');
        break;
      case 'login': {
        const query = window.location.search || '';
        navigate(`/login${query}`);
        break;
      }
      case 'register': {
        const query = window.location.search || '';
        navigate(`/register${query}`);
        break;
      }
      default:
        break;
    }
  };

  // Sync route URL changes (e.g. browser back/forward, direct URL enter) with currentTab & state
  useEffect(() => {
    const p = location.pathname;

    // 1. Seller Product Edit
    const editMatch = p.match(/^\/seller\/products\/(\d+)\/edit/);
    if (editMatch) {
      const editId = Number(editMatch[1]);
      setEditingProductId(editId);
      setCurrentTab('sellerAddProduct');
      return;
    }

    // 2. Admin routes
    if (p.startsWith('/admin')) {
      const tab = getAdminTabFromPath(p);
      setCurrentTab(tab);
      return;
    }

    // 3. Seller Add Product
    if (p === '/seller/products/add') {
      setEditingProductId(null);
      setEditingProduct(null);
      setCurrentTab('sellerAddProduct');
      return;
    }

    // 4. Seller routes
    if (p.startsWith('/seller') && p !== '/seller/register') {
      const tab = getSellerTabFromPath(p);
      setCurrentTab(tab);
      return;
    }

    // 5. Customer routes
    if (p === '/') {
      setCurrentTab('home');
    } else if (p.startsWith('/product/')) {
      setCurrentTab('productDetail');
      const id = p.split('/product/')[1];
      if (id) setSelectedProductId(id);
    } else if (p.startsWith('/products/')) {
      setCurrentTab('productDetail');
      const id = p.split('/products/')[1];
      if (id) setSelectedProductId(id);
    } else if (p === '/products') {
      setCurrentTab('productList');
    } else if (p === '/cart') {
      setCurrentTab('cart');
    } else if (p === '/checkout') {
      setCurrentTab('checkout');
    } else if (p === '/orders' || p === '/order-history') {
      setCurrentTab('orderHistory');
    } else if (p === '/profile') {
      setCurrentTab('profile');
    } else if (p === '/vouchers') {
      setCurrentTab('vouchers');
    } else if (p.startsWith('/shop/')) {
      setCurrentTab('shopProfile');
      const shId = p.split('/shop/')[1];
      if (shId) setSelectedShopId(shId);
    } else if (p === '/contact') {
      setCurrentTab('contact');
    } else if (p === '/seller/register') {
      setCurrentTab('sellerRegisterShop');
    } else if (p === '/login') {
      setCurrentTab('login');
    } else if (p === '/register') {
      setCurrentTab('register');
    }
  }, [location.pathname]);

  // Navigate to shop profile
  const handleViewShop = (shopId) => {
    setSelectedShopId(shopId || null);
    setCurrentTab('shopProfile');
    if (shopId) {
      navigate(`/shop/${shopId}`);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Navigate to product detail
  const handleSelectProduct = (productId, product = null) => {
    setSelectedProductId(productId);
    setCurrentTab('productDetail');
    if (product) {
      navigate(getProductPath(product), { state: { productId, product } });
    } else if (productId) {
      navigate(`/product/${productId}`);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Immediate Buy Now
  const handleBuyNow = (product, quantity = 1, selectedVariant = null) => {
    const item = {
      product,
      quantity,
      bienTheId: selectedVariant?.BienTheId || product?.BienTheId || null,
      variantDetails: selectedVariant || product?.SelectedVariant || null
    };
    setBuyNowItem(item);
    setCheckoutItemIds([]);
    try {
      sessionStorage.setItem('bookora_buy_now_item', JSON.stringify(item));
      sessionStorage.removeItem('bookora_checkout_item_ids');
    } catch (e) {}

    // BẮT BUỘC ĐĂNG NHẬP: Khách vãng lai muốn mua ngay phải đăng nhập hoặc đăng ký
    if (!user) {
      setCurrentTab('login');
      navigate('/login?redirect=/checkout');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setCurrentTab('checkout');
    navigate('/checkout');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Proceed from Cart to Checkout
  const handleProceedToCheckout = (itemIds) => {
    setBuyNowItem(null);
    setCheckoutItemIds(itemIds || []);
    try {
      sessionStorage.removeItem('bookora_buy_now_item');
      if (itemIds && itemIds.length > 0) {
        sessionStorage.setItem('bookora_checkout_item_ids', JSON.stringify(itemIds));
      } else {
        sessionStorage.removeItem('bookora_checkout_item_ids');
      }
    } catch (e) {}

    // BẮT BUỘC ĐĂNG NHẬP: Khách vãng lai muốn đặt hàng phải đăng nhập hoặc đăng ký
    if (!user) {
      setCurrentTab('login');
      navigate('/login?redirect=/checkout');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setCurrentTab('checkout');
    navigate('/checkout');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Success order placing
  const handleOrderSuccess = (orderId) => {
    setBuyNowItem(null);
    setCheckoutItemIds([]);
    try {
      sessionStorage.removeItem('bookora_buy_now_item');
      sessionStorage.removeItem('bookora_checkout_item_ids');
    } catch (e) {}
    setCurrentTab('orderHistory');
    navigate('/orders');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Handle successful login
  const handleLoginSuccess = (role) => {
    const params = new URLSearchParams(window.location.search);
    const rawRedirect = params.get('redirect');
    const redirectUrl = rawRedirect ? decodeURIComponent(rawRedirect) : null;

    if (role === 'Admin') {
      setCurrentTab('adminDashboard');
      navigate('/admin/dashboard');
    } else if (role === 'Seller') {
      setCurrentTab('sellerDashboard');
      navigate('/seller/dashboard');
    } else {
      if (redirectUrl && redirectUrl.startsWith('/') && !redirectUrl.startsWith('//')) {
        navigate(redirectUrl);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      // Nếu có sản phẩm đang chờ thanh toán (từ Mua ngay hoặc Giỏ hàng)
      const hasBuyNow = sessionStorage.getItem('bookora_buy_now_item');
      const hasCheckoutItems = sessionStorage.getItem('bookora_checkout_item_ids');
      if (hasBuyNow || hasCheckoutItems) {
        setCurrentTab('checkout');
        navigate('/checkout');
      } else {
        setCurrentTab('home');
        navigate('/');
      }
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Handle successful registration
  const handleRegisterSuccess = (role) => {
    const params = new URLSearchParams(window.location.search);
    const rawRedirect = params.get('redirect');
    const redirectUrl = rawRedirect ? decodeURIComponent(rawRedirect) : null;

    if (role === 'Seller') {
      setCurrentTab('sellerRegisterShop');
      navigate('/seller/register');
    } else {
      if (redirectUrl && redirectUrl.startsWith('/') && !redirectUrl.startsWith('//')) {
        navigate(redirectUrl);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      // Nếu có sản phẩm đang chờ thanh toán (từ Mua ngay hoặc Giỏ hàng)
      const hasBuyNow = sessionStorage.getItem('bookora_buy_now_item');
      const hasCheckoutItems = sessionStorage.getItem('bookora_checkout_item_ids');
      if (hasBuyNow || hasCheckoutItems) {
        setCurrentTab('checkout');
        navigate('/checkout');
      } else {
        setCurrentTab('home');
        navigate('/');
      }
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // RBAC Permission checks
  const isSellerArea = currentTab.startsWith('seller') && currentTab !== 'sellerRegisterShop';
  const isAdminArea = currentTab.startsWith('admin');
  const hasSellerAccess = userRole === 'Seller' || userRole === 'Admin';
  const hasAdminAccess = userRole === 'Admin';

  // Tách biệt Portal Admin: Sử dụng PortalLayout chung với theme tím than #18182b và màu nhấn cam #f97316
  if (isAdminArea && hasAdminAccess) {
    return (
      <>
        <PortalLayout role="admin" currentTab={currentTab} setCurrentTab={handleTabChange}>
          {currentTab === 'adminDashboard' && (
            <AdminDashboard viewMode="overview" onNavigate={handleTabChange} />
          )}

          {currentTab === 'adminUsers' && <UserList />}

          {(currentTab === 'adminApprove' || currentTab === 'adminProducts' || currentTab === 'adminShops') && (
            <ShopApprove initialTab="books" />
          )}

          {currentTab === 'adminOrders' && (
            <AdminDashboard viewMode="orders" onNavigate={handleTabChange} />
          )}

          {currentTab === 'adminPayouts' && <AdminPayouts />}

          {currentTab === 'adminContacts' && <ContactManagement />}

          {currentTab === 'adminCategories' && <CategoryManagement />}

          {currentTab === 'adminVouchers' && <VoucherManagement />}

          {currentTab === 'adminBanners' && <BannerManagement />}

          {currentTab === 'adminComplaints' && <ContactManagement />}

          {currentTab === 'adminReviews' && <ReviewsModeration />}

          {currentTab === 'adminBroadcast' && <SystemSettings initialSubTab="notifications" />}

          {currentTab === 'adminCommission' && <CommissionSettings />}

          {currentTab === 'adminAuditLogs' && <AuditLogs />}

          {currentTab === 'adminSettings' && (
            <SystemSettings
              initialSubTab="general"
              onNavigate={handleTabChange}
            />
          )}
        </PortalLayout>

        {/* AI Assistant riêng cho Admin */}
        <AdminChatbot />
      </>
    );
  }

  // Tách biệt Portal Seller (Kênh Người Bán): Sử dụng cùng PortalLayout nhưng với theme xanh biển #0f2942 và màu nhấn xanh dương #0284c7
  if (isSellerArea && hasSellerAccess) {
    return (
      <>
        <PortalLayout role="seller" currentTab={currentTab} setCurrentTab={handleTabChange}>
          {currentTab === 'sellerDashboard' && (
            <SellerDashboard
              onNavigateToAddProduct={() => {
                setEditingProduct(null);
                setEditingProductId(null);
                setCurrentTab('sellerAddProduct');
                navigate('/seller/products/add');
              }}
              onNavigateToOrders={(filter) => {
                if (filter) {
                  try { localStorage.setItem('sellerOrderFilter', filter); } catch (e) {}
                }
                setCurrentTab('sellerOrders');
                navigate('/seller/orders');
              }}
              onNavigateToProducts={(filter) => {
                if (filter) {
                  try { localStorage.setItem('sellerProductFilter', filter); } catch (e) {}
                }
                setCurrentTab('sellerProducts');
                navigate('/seller/products');
              }}
              onViewShop={handleViewShop}
            />
          )}

          {currentTab === 'sellerProducts' && (
            <SellerProductList
              onNavigateToAddProduct={() => {
                setEditingProduct(null);
                setEditingProductId(null);
                setCurrentTab('sellerAddProduct');
                navigate('/seller/products/add');
              }}
              onEditProduct={(p) => {
                setEditingProduct(p);
                const pId = p?.SanPhamId || p?.sanPhamId || p?.id;
                setEditingProductId(pId);
                setCurrentTab('sellerAddProduct');
                if (pId) {
                  navigate(`/seller/products/${pId}/edit`);
                } else {
                  navigate('/seller/products/add');
                }
              }}
              onViewShop={handleViewShop}
            />
          )}

          {currentTab === 'sellerAddProduct' && (
            <AddProduct
              initialProduct={editingProduct}
              productId={editingProductId}
              onBack={() => {
                setEditingProduct(null);
                setEditingProductId(null);
                setCurrentTab('sellerProducts');
                navigate('/seller/products');
              }}
              onSuccess={() => {
                setEditingProduct(null);
                setEditingProductId(null);
                setCurrentTab('sellerProducts');
                navigate('/seller/products');
              }}
            />
          )}

          {currentTab === 'sellerOrders' && <SellerOrderList />}

          {currentTab === 'sellerWallet' && <SellerWallet />}

          {currentTab === 'sellerDiscounts' && (
            <DiscountManager onBack={() => {
              setCurrentTab('sellerProducts');
              navigate('/seller/products');
            }} />
          )}

          {currentTab === 'sellerVouchers' && <VoucherList />}

          {currentTab === 'sellerSettings' && <ShopSettings onViewShop={handleViewShop} />}
        </PortalLayout>

        {/* Widget Chat 1-1 nổi chuẩn Shopee hỗ trợ Seller chat với Người Mua (Tự động ẩn ở màn hình tạo/sửa sản phẩm để tránh che khuất thao tác) */}
        {currentTab !== 'sellerAddProduct' && <ShopChatWidget />}
      </>
    );
  }

  const isAuthPage = currentTab === 'login' || currentTab === 'register' || location.pathname === '/login' || location.pathname === '/register';

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F5FA] text-slate-800 overflow-x-clip">
      {/* Universal Header with Navigation and Profile Menu */}
      <Header
        currentTab={currentTab}
        setCurrentTab={handleTabChange}
        setSearchQuery={setSearchQuery}
        setSelectedCategoryId={setSelectedCategoryId}
        onSelectProduct={handleSelectProduct}
        onViewShop={handleViewShop}
        onApplyAdvancedFilters={(filters) => {
          setAdvancedFilters(filters || {});
          if (filters?.search !== undefined) setSearchQuery(filters.search || '');
          if (filters?.categoryId !== undefined) setSelectedCategoryId(filters.categoryId || '');
          const queryParams = new URLSearchParams();
          if (filters?.search) queryParams.set('q', filters.search);
          if (filters?.categoryId) queryParams.set('category', filters.categoryId);
          if (filters?.minPrice) queryParams.set('minPrice', filters.minPrice);
          if (filters?.maxPrice) queryParams.set('maxPrice', filters.maxPrice);
          if (filters?.tinhTrang) queryParams.set('condition', filters.tinhTrang);
          if (filters?.hinhThucBia) queryParams.set('format', filters.hinhThucBia);
          if (filters?.age) queryParams.set('age', filters.age);
          if (filters?.sortBy && filters.sortBy !== 'newest') queryParams.set('sort', filters.sortBy);
          if (filters?.isPromo) queryParams.set('promo', 'true');
          const queryString = queryParams.toString();
          navigate(`/products${queryString ? '?' + queryString : ''}`);
        }}
      />

      {/* Main Content Area */}
      <main className={`flex-1 w-full ${isAuthPage ? 'p-0' : 'max-w-7xl mx-auto px-4 sm:px-8 py-6 sm:py-8'}`}>
        {/* Seller Area Access Guard */}
        {isSellerArea && !hasSellerAccess ? (
          <div className="max-w-md mx-auto py-16 text-center space-y-4">
            <div className="w-16 h-16 rounded-2xl bg-sky-100 text-sky-600 flex items-center justify-center mx-auto shadow-sm">
              <Store className="w-8 h-8" />
            </div>
            <h2 className="text-xl font-bold text-slate-800">Kênh Dành Cho Người Bán</h2>
            <p className="text-xs text-slate-500 leading-relaxed">
              Bạn chưa đăng nhập hoặc tài khoản hiện tại không có quyền Người Bán Sách trên Bookora. Vui lòng đăng ký mở shop hoặc đăng nhập tài khoản người bán.
            </p>
            <div className="pt-2 flex justify-center gap-3">
              <button
                onClick={() => handleTabChange('sellerRegisterShop')}
                className="px-5 py-2.5 bg-sky-600 hover:bg-sky-700 text-white rounded-xl text-xs font-bold shadow-md shadow-sky-600/20 transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <Store className="w-4 h-4" /> Đăng Ký Mở Gian Hàng
              </button>
              <button
                onClick={() => handleTabChange('login')}
                className="px-4 py-2.5 border border-slate-200 hover:bg-slate-50 rounded-xl text-xs font-bold text-slate-700 transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <LogIn className="w-4 h-4" /> Đăng Nhập
              </button>
            </div>
          </div>
        ) : isAdminArea && !hasAdminAccess ? (
          /* Admin Area Access Guard */
          <div className="max-w-md mx-auto py-16 text-center space-y-4">
            <div className="w-16 h-16 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto shadow-sm">
              <ShieldAlert className="w-8 h-8" />
            </div>
            <h2 className="text-xl font-bold text-slate-800">Truy Cập Bị Giới Hạn</h2>
            <p className="text-xs text-slate-500 leading-relaxed">
              Khu vực Quản trị Bookora chỉ dành riêng cho tài khoản Quản Trị Viên (Admin). Vui lòng đăng nhập với tài khoản Admin để tiếp tục.
            </p>
            <div className="pt-2 flex justify-center gap-3">
              <button
                onClick={() => handleTabChange('home')}
                className="px-4 py-2.5 border border-slate-200 hover:bg-slate-50 rounded-xl text-xs font-bold text-slate-700 transition-all cursor-pointer"
              >
                Về Trang Mua Sắm
              </button>
              <button
                onClick={() => handleTabChange('login')}
                className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-md shadow-indigo-600/20 transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <LogIn className="w-4 h-4" /> Đăng Nhập Admin
              </button>
            </div>
          </div>
        ) : (
          <Routes>
            {/* Customer Routes */}
            <Route
              path="/"
              element={
                <Home
                  onSelectProduct={handleSelectProduct}
                  setCurrentTab={handleTabChange}
                  setSearchQuery={setSearchQuery}
                  setSelectedCategoryId={setSelectedCategoryId}
                  onBuyNow={handleBuyNow}
                  setAdvancedFilters={setAdvancedFilters}
                />
              }
            />

            <Route
              path="/product/:id"
              element={
                <ProductDetail
                  productId={selectedProductId || 1}
                  onBack={() => handleTabChange('productList')}
                  onSelectProduct={handleSelectProduct}
                  onBuyNow={handleBuyNow}
                  onViewShop={handleViewShop}
                />
              }
            />

            <Route
              path="/products/:id"
              element={
                <ProductDetail
                  productId={selectedProductId || 1}
                  onBack={() => handleTabChange('productList')}
                  onSelectProduct={handleSelectProduct}
                  onBuyNow={handleBuyNow}
                  onViewShop={handleViewShop}
                />
              }
            />

            <Route
              path="/products"
              element={
                <ProductList
                  initialSearch={searchQuery}
                  initialCategory={selectedCategoryId}
                  initialFilters={advancedFilters}
                  onSelectProduct={handleSelectProduct}
                  onBuyNow={handleBuyNow}
                  onViewShop={handleViewShop}
                />
              }
            />

            <Route
              path="/series/:seriesId"
              element={<Navigate to="/products" replace />}
            />

            <Route
              path="/shop/:shopId"
              element={
                <ShopProfile
                  shopId={selectedShopId}
                  onSelectProduct={handleSelectProduct}
                  onBack={() => handleTabChange('productList')}
                  onBuyNow={handleBuyNow}
                />
              }
            />

            <Route
              path="/vouchers"
              element={
                <VoucherHub
                  onNavigateToShop={handleViewShop}
                  onNavigateToProducts={() => handleTabChange('productList')}
                  onNavigateToCheckout={() => handleTabChange('checkout')}
                />
              }
            />

            <Route
              path="/cart"
              element={
                <Cart
                  onProceedToCheckout={handleProceedToCheckout}
                  setCurrentTab={handleTabChange}
                />
              }
            />

            <Route
              path="/checkout"
              element={
                <ProtectedRoute>
                  <Checkout
                    selectedItemIds={checkoutItemIds}
                    buyNowItem={buyNowItem}
                    onBack={() => {
                      setBuyNowItem(null);
                      setCheckoutItemIds([]);
                      try {
                        sessionStorage.removeItem('bookora_buy_now_item');
                        sessionStorage.removeItem('bookora_checkout_item_ids');
                      } catch (e) {}
                      handleTabChange('cart');
                    }}
                    onOrderSuccess={handleOrderSuccess}
                  />
                </ProtectedRoute>
              }
            />

            <Route
              path="/orders"
              element={
                <ProtectedRoute>
                  <OrderHistory setCurrentTab={handleTabChange} />
                </ProtectedRoute>
              }
            />
            <Route
              path="/order-history"
              element={
                <ProtectedRoute>
                  <OrderHistory setCurrentTab={handleTabChange} />
                </ProtectedRoute>
              }
            />

            <Route
              path="/profile"
              element={
                <ProtectedRoute>
                  <Profile onSelectProduct={handleSelectProduct} />
                </ProtectedRoute>
              }
            />

            <Route
              path="/contact"
              element={<Contact setCurrentTab={handleTabChange} />}
            />

            <Route
              path="/seller/register"
              element={
                <RegisterShop
                  setCurrentTab={handleTabChange}
                  onRegisteredSuccess={() => handleTabChange('sellerDashboard')}
                />
              }
            />

            <Route
              path="/login"
              element={
                <Login
                  onNavigateToRegister={() => handleTabChange('register')}
                  onLoginSuccess={handleLoginSuccess}
                />
              }
            />

            <Route
              path="/register"
              element={
                <Register
                  onNavigateToLogin={() => handleTabChange('login')}
                  onRegisterSuccess={handleRegisterSuccess}
                />
              }
            />

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        )}
      </main>

      {/* Floating Bookora AI Assistant (U059 - U064) & Admin Deep Analytics */}
      {isAdminArea && hasAdminAccess ? <AdminChatbot /> : <Chatbot />}

      {/* Shopee-style 1-1 Shop Chat Widget */}
      {!isAdminArea && currentTab !== 'sellerAddProduct' && <ShopChatWidget />}

      {/* Universal Footer */}
      <Footer setCurrentTab={handleTabChange} />
    </div>
  );
}
