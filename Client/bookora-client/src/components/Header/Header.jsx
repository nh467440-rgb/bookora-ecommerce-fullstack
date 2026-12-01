import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getProductPath } from '../../utils/slugUtils.js';
import {
  BookOpen,
  Search,
  ShoppingCart,
  User,
  Store,
  ShieldCheck,
  Menu,
  X,
  Sparkles,
  ChevronDown,
  ChevronRight,
  Lock,
  CheckCircle2,
  LogOut,
  LogIn,
  UserPlus,
  LayoutGrid,
  TicketPercent,
  Clock,
  Trash2,
  SlidersHorizontal,
  Filter,
  RotateCcw,
  Layers,
  ArrowRight,
  Headphones
} from 'lucide-react';
import Bell from '../Notification/Bell.jsx';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { useCart } from '../../contexts/CartContext.jsx';
import { useSystemConfig } from '../../contexts/SystemConfigContext.jsx';
import { customerApi } from '../../services/customerApi.js';
import api from '../../services/api.js';
import styles from './Header.module.css';

export const BOOKORA_LOGO = '/src/logo.png';

import { getCategoryImageUrl } from '../../utils/imageUtils.js';

export default function Header({
  currentTab,
  setCurrentTab,
  setSearchQuery,
  setSelectedCategoryId,
  onSelectProduct,
  onViewShop,
  onApplyAdvancedFilters,
  onViewSeries
}) {
  const navigate = useNavigate();
  const { user, userRole, logout, isAuthenticated } = useAuth();
  const { cartCount, showToast } = useCart();
  const { tenSan, slogan, hotline, email, freeshipMin } = useSystemConfig();
  const [searchInput, setSearchInput] = useState('');
  const [categories, setCategories] = useState([]);
  const [activeVoucherCount, setActiveVoucherCount] = useState(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [categoryDropdownOpen, setCategoryDropdownOpen] = useState(false);
  const [accountDropdownOpen, setAccountDropdownOpen] = useState(false);

  // Smart Search & Autocomplete State
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [isLoadingSuggestions, setIsLoadingSuggestions] = useState(false);
  const [suggestions, setSuggestions] = useState({ series: [], shops: [], products: [] });
  const [recentSearches, setRecentSearches] = useState([]);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);

  // Advanced Filter values in Header
  const [advCat, setAdvCat] = useState('');
  const [advCondition, setAdvCondition] = useState('');
  const [advAge, setAdvAge] = useState('');
  const [advFormat, setAdvFormat] = useState('');
  const [advSort, setAdvSort] = useState('newest');
  const [advMinPrice, setAdvMinPrice] = useState('');
  const [advMaxPrice, setAdvMaxPrice] = useState('');
  const [advPriceChip, setAdvPriceChip] = useState('');

  // Refs for click outside
  const categoryRef = useRef(null);
  const accountRef = useRef(null);
  const searchContainerRef = useRef(null);

  // Global Change Password Modal for logged in users
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwdLoading, setPwdLoading] = useState(false);

  // Load danh mục chuẩn từ CSDL BookoraDB
  useEffect(() => {
    let isMounted = true;
    customerApi.getCategories()
      .then((res) => {
        if (!isMounted) return;
        const list = Array.isArray(res) ? res : (res?.data || res?.items || []);
        setCategories(list);
      })
      .catch((err) => {
        if (!isMounted) return;
        console.error('Lỗi tải danh mục header từ CSDL:', err);
        setCategories([]);
      });
    return () => { isMounted = false; };
  }, []);

  // Kiểm tra số lượng mã giảm giá thực tế để hiển thị nút HOT
  useEffect(() => {
    let isMounted = true;
    customerApi.getVouchers()
      .then((res) => {
        if (!isMounted) return;
        const list = Array.isArray(res) ? res : (res?.data || []);
        setActiveVoucherCount(list.length);
      })
      .catch(() => {
        if (isMounted) setActiveVoucherCount(0);
      });
    return () => { isMounted = false; };
  }, []);

  // Load lịch sử tìm kiếm gần đây từ localStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem('bookora_recent_searches');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) setRecentSearches(parsed);
      }
    } catch {
      // Ignore JSON parse errors
    }
  }, []);

  const addRecentSearch = (kw) => {
    const clean = (kw || '').trim();
    if (!clean) return;
    try {
      const filtered = recentSearches.filter((item) => item.toLowerCase() !== clean.toLowerCase());
      const updated = [clean, ...filtered].slice(0, 6);
      setRecentSearches(updated);
      localStorage.setItem('bookora_recent_searches', JSON.stringify(updated));
    } catch {
      // Ignore storage errors
    }
  };

  const clearRecentSearches = () => {
    setRecentSearches([]);
    try {
      localStorage.removeItem('bookora_recent_searches');
    } catch {}
  };

  // Debounce 300ms tìm kiếm tức thì đa nhóm (Series, Shop, Truyện nhanh)
  useEffect(() => {
    const raw = searchInput.trim();
    if (!raw) {
      setSuggestions({ series: [], shops: [], products: [] });
      setIsLoadingSuggestions(false);
      return;
    }

    setIsLoadingSuggestions(true);
    const timer = setTimeout(() => {
      customerApi.searchSuggest(raw)
        .then((res) => {
          setSuggestions({
            suggestedKeyword: res?.suggestedKeyword || null,
            series: res?.series || [],
            shops: res?.shops || [],
            products: res?.products || []
          });
        })
        .catch((err) => {
          console.error('Lỗi gợi ý tìm kiếm:', err);
          setSuggestions({ series: [], shops: [], products: [] });
        })
        .finally(() => {
          setIsLoadingSuggestions(false);
        });
    }, 300);

    return () => clearTimeout(timer);
  }, [searchInput]);

  // Handle outside click to close dropdowns
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (categoryRef.current && !categoryRef.current.contains(e.target)) {
        setCategoryDropdownOpen(false);
      }
      if (accountRef.current && !accountRef.current.contains(e.target)) {
        setAccountDropdownOpen(false);
      }
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target)) {
        setIsSearchFocused(false);
        setShowAdvancedFilters(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleGlobalPasswordChange = async (e) => {
    e.preventDefault();
    if (!oldPassword || !newPassword) {
      showToast('Vui lòng nhập đầy đủ mật khẩu cũ và mới', 'error');
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast('Xác nhận mật khẩu mới không khớp', 'error');
      return;
    }
    if (newPassword.length < 6) {
      showToast('Mật khẩu mới phải có ít nhất 6 ký tự', 'error');
      return;
    }

    setPwdLoading(true);
    try {
      await api.post('/auth/change-password', {
        userId: user?.NguoiDungId || 1,
        oldPassword,
        newPassword,
      });
      showToast('Đổi mật khẩu tài khoản thành công!');
      setShowPasswordModal(false);
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      showToast(err.message || 'Đổi mật khẩu thất bại', 'error');
    } finally {
      setPwdLoading(false);
    }
  };

  const handleSearchSubmit = (e) => {
    if (e) e.preventDefault();
    const clean = searchInput.trim();
    if (clean) addRecentSearch(clean);
    if (setSearchQuery) setSearchQuery(clean);
    setIsSearchFocused(false);
    setShowAdvancedFilters(false);
    if (clean) {
      navigate(`/products?q=${encodeURIComponent(clean)}`);
    } else {
      navigate('/products');
    }
  };

  const handleRecentClick = (kw) => {
    setSearchInput(kw);
    addRecentSearch(kw);
    if (setSearchQuery) setSearchQuery(kw);
    setIsSearchFocused(false);
    setShowAdvancedFilters(false);
    if (kw) {
      navigate(`/products?q=${encodeURIComponent(kw)}`);
    } else {
      navigate('/products');
    }
  };

  const handleSelectSeries = (seriesItem) => {
    const title = seriesItem?.TenBo || seriesItem?.tenBo || '';
    if (title) addRecentSearch(title);
    setIsSearchFocused(false);
    setShowAdvancedFilters(false);
    setSearchInput(title);
    if (setSearchQuery) setSearchQuery(title);
    if (title) {
      navigate(`/products?q=${encodeURIComponent(title)}`);
    } else {
      navigate('/products');
    }
  };

  const handleSelectShop = (shopItem) => {
    setIsSearchFocused(false);
    setShowAdvancedFilters(false);
    const shopId = shopItem?.CuaHangId || shopItem?.cuaHangId;
    if (onViewShop && shopId) {
      onViewShop(shopId);
    } else {
      setCurrentTab('shopProfile');
    }
  };

  const handleSelectProductItem = (prodItem) => {
    setIsSearchFocused(false);
    setShowAdvancedFilters(false);
    const prodId = prodItem?.SanPhamId || prodItem?.sanPhamId;
    if (onSelectProduct && prodId) {
      onSelectProduct(prodId, prodItem);
    }
    if (setCurrentTab) setCurrentTab('productDetail');
    if (prodItem) {
      navigate(getProductPath(prodItem), { state: { productId: prodId, product: prodItem } });
    }
  };

  const handleApplyFilters = () => {
    const filterObj = {
      search: searchInput.trim() || undefined,
      categoryId: advCat || undefined,
      tinhTrang: advCondition || undefined,
      age: advAge || undefined,
      hinhThucBia: advFormat || undefined,
      sortBy: advSort || 'newest',
      minPrice: advMinPrice ? Number(advMinPrice) : undefined,
      maxPrice: advMaxPrice ? Number(advMaxPrice) : undefined,
    };

    if (onApplyAdvancedFilters) {
      onApplyAdvancedFilters(filterObj);
    } else {
      if (setSearchQuery) setSearchQuery(searchInput.trim());
      if (setSelectedCategoryId) setSelectedCategoryId(advCat);
      const q = new URLSearchParams();
      if (searchInput.trim()) q.set('q', searchInput.trim());
      if (advCat) q.set('category', advCat);
      navigate(`/products${q.toString() ? '?' + q.toString() : ''}`);
    }

    setShowAdvancedFilters(false);
    setIsSearchFocused(false);
  };

  const handleResetFilters = () => {
    setAdvCat('');
    setAdvCondition('');
    setAdvAge('');
    setAdvFormat('');
    setAdvSort('newest');
    setAdvMinPrice('');
    setAdvMaxPrice('');
    setAdvPriceChip('');
  };

  const hasActiveFilter = Boolean(advCat || advCondition || advAge || advFormat || advMinPrice || advMaxPrice || (advSort && advSort !== 'newest'));

  const handleSelectCategory = (catId, catName) => {
    setCategoryDropdownOpen(false);
    const validCatId = catId === 'All' ? '' : catId;
    if (setSelectedCategoryId) {
      setSelectedCategoryId(validCatId);
    }
    if (setSearchQuery) {
      setSearchQuery('');
    }
    if (validCatId) {
      navigate(`/products?category=${encodeURIComponent(validCatId)}`);
    } else {
      navigate('/products');
    }
  };

  // Điều hướng đến trang Săn Mã Giảm Giá chuyên biệt
  const handleVoucherScroll = () => {
    setCurrentTab('vouchers');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/80 shadow-xs">
      {/* 1. TOP MICRO-BAR: Hotline, Bookora Hub & Kênh Người Bán / Mở Shop */}
      <div className="bg-slate-900 text-slate-200 text-xs py-1.5 px-4 sm:px-8 border-b border-slate-800">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-amber-400 font-semibold flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5" /> {tenSan || 'Bookora'} Hub
            </span>
            <span className="hidden md:inline text-slate-600">|</span>
            <span className="hidden md:inline text-slate-300 font-medium" title={slogan}>
              {slogan || 'Nền tảng mua bán & giao lưu truyện tranh bản quyền số 1 Việt Nam'}
            </span>
          </div>

          <div className="flex items-center gap-4 text-[11px]">
            {/* Liên kết Kênh Người Bán / Mở Shop */}
            {userRole === 'Seller' ? (
              <button
                onClick={() => {
                  if (currentTab.startsWith('seller')) {
                    setCurrentTab('home');
                  } else {
                    setCurrentTab('sellerDashboard');
                  }
                }}
                className="flex items-center gap-1.5 font-bold text-sky-400 hover:text-sky-300 transition-colors cursor-pointer"
              >
                <Store className="w-3.5 h-3.5" />
                {currentTab.startsWith('seller') ? 'Xem Sàn Mua Sắm' : 'Kênh Người Bán'}
              </button>
            ) : userRole === 'Admin' ? (
              <button
                onClick={() => {
                  if (currentTab.startsWith('admin')) {
                    setCurrentTab('home');
                  } else {
                    setCurrentTab('adminDashboard');
                  }
                }}
                className="flex items-center gap-1.5 font-bold text-indigo-400 hover:text-indigo-300 transition-colors cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                {currentTab.startsWith('admin') ? 'Xem Sàn Mua Sắm' : 'Bảng Quản Trị Hệ Thống'}
              </button>
            ) : (
              <button
                onClick={() => {
                  if (isAuthenticated) {
                    setCurrentTab('sellerRegisterShop');
                  } else {
                    setCurrentTab('login');
                  }
                }}
                className="flex items-center gap-1 text-slate-300 hover:text-amber-400 transition-colors font-medium cursor-pointer"
              >
                <Store className="w-3.5 h-3.5" />
                <span>Kênh Người Bán / Mở Shop</span>
              </button>
            )}

            {email && (
              <>
                <span className="hidden xl:inline text-slate-600">|</span>
                <span className="hidden xl:inline text-slate-400">
                  Email: <strong className="text-slate-200">{email}</strong>
                </span>
              </>
            )}

            <span className="hidden lg:inline text-slate-600">|</span>
            <span className="hidden lg:inline text-slate-400">
              Hotline: <strong className="text-slate-200">{hotline || '0123456789'}</strong>
            </span>
          </div>
        </div>
      </div>

      {/* 2. MAIN HEADER NAVBAR (Duy nhất 1 thanh tinh gọn, không có sub-bar thừa) */}
      <div className="max-w-7xl mx-auto px-4 sm:px-8 py-3">
        <div className="flex items-center justify-between gap-3 sm:gap-6">
          
          {/* TRÁI: Logo Bookora + Nút Danh Mục (icon 4 ô vuông load chuẩn từ CSDL) */}
          <div className="flex items-center gap-3 sm:gap-4 flex-shrink-0">
            {/* Logo Bookora */}
            <Link
              to="/"
              onClick={() => setCurrentTab && setCurrentTab('home')}
              className="flex items-center gap-2.5 cursor-pointer group flex-shrink-0 no-underline text-inherit"
            >
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#f97316] to-amber-500 flex items-center justify-center text-white shadow-md group-hover:scale-105 transition-transform">
                <BookOpen className="w-6 h-6" />
              </div>
              <div className="hidden sm:block">
                <span className="text-xl font-extrabold tracking-tight text-slate-900 font-display flex items-center">
                  Book<span className="text-[#f97316]">ora</span>
                </span>
                <span className="text-[10px] font-semibold text-slate-400 block -mt-1 tracking-wider uppercase">
                  Manga &amp; Comic Store
                </span>
              </div>
            </Link>

            {/* Nút Danh Mục với icon 4 ô vuông (LayoutGrid) + Dropdown load thực tế từ SQL Server */}
            <div className="relative" ref={categoryRef}>
              <button
                onClick={() => setCategoryDropdownOpen(!categoryDropdownOpen)}
                className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all border cursor-pointer ${
                  categoryDropdownOpen
                    ? 'bg-orange-50 text-[#f97316] border-orange-300 ring-2 ring-orange-200'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-orange-50 hover:text-[#f97316] hover:border-orange-200'
                }`}
                title="Danh mục truyện từ CSDL"
              >
                <LayoutGrid className="w-4 h-4 sm:w-4.5 sm:h-4.5 text-[#f97316]" />
                <span className="hidden md:inline">Danh mục</span>
                <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform ${categoryDropdownOpen ? 'rotate-180 text-[#f97316]' : ''}`} />
              </button>

              {/* Dropdown Menu Danh Mục: Load 100% từ CSDL BookoraDB */}
              {categoryDropdownOpen && (
                <div className="absolute left-0 mt-2 w-64 rounded-2xl bg-white p-2 shadow-2xl ring-1 ring-slate-200/90 z-50 animate-in fade-in slide-in-from-top-2 duration-150">
                  <div className="px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100 flex items-center justify-between">
                    <span>Danh Mục Truyện ({categories.length})</span>
                    <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  </div>
                  <div className="py-1 space-y-0.5 text-xs font-semibold text-slate-700 max-h-72 overflow-y-auto no-scrollbar">
                    <button
                      onClick={() => handleSelectCategory('All', 'All')}
                      className="w-full text-left px-3 py-2 rounded-xl hover:bg-orange-50 hover:text-[#f97316] flex items-center gap-2.5 transition-colors cursor-pointer"
                    >
                      <BookOpen className="w-4 h-4 text-orange-500" />
                      <span>Tất Cả Truyện Tranh</span>
                    </button>
                    
                    {categories.length > 0 ? (
                      categories.map((cat) => (
                        <button
                          key={cat.DanhMucId}
                          onClick={() => handleSelectCategory(cat.DanhMucId, cat.TenDanhMuc)}
                          className="w-full text-left px-3 py-2 rounded-xl hover:bg-orange-50 hover:text-[#f97316] flex items-center gap-2.5 transition-colors cursor-pointer"
                        >
                          {cat.AnhDanhMuc ? (
                            <img
                              src={getCategoryImageUrl(cat.AnhDanhMuc, cat.TenDanhMuc)}
                              alt=""
                              className="w-5 h-5 rounded-md object-cover border border-orange-200 shrink-0"
                              onError={(e) => {
                                e.target.onerror = null;
                                e.target.style.display = 'none';
                              }}
                            />
                          ) : (
                            <span className="w-2 h-2 rounded-full bg-orange-400 shrink-0"></span>
                          )}
                          <span className="truncate">{cat.TenDanhMuc}</span>
                        </button>
                      ))
                    ) : (
                      <div className="px-3 py-3 text-center text-[11px] text-slate-400 italic">
                        Chưa có danh mục nào trong CSDL
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* GIỮA: Khung tìm kiếm thông minh + Lọc nâng cao + Mã Giảm Giá + Tin Tức + Liên Hệ */}
          <div ref={searchContainerRef} className="flex-1 max-w-3xl xl:max-w-4xl mx-1 sm:mx-4 relative">
            <div className="flex items-center gap-2 sm:gap-3">
              {/* Khung tìm kiếm bo góc nhẹ 8px */}
              <form
                noValidate
                onSubmit={handleSearchSubmit}
                className="flex-1 flex items-center relative"
              >
                <div
                  style={{ borderRadius: '8px' }}
                  className="w-full flex items-center bg-slate-50/80 hover:bg-white focus-within:bg-white border border-slate-200/90 focus-within:border-[#f97316] focus-within:ring-2 focus-within:ring-orange-500/20 transition-all overflow-hidden"
                >
                  <input
                    type="text"
                    value={searchInput}
                    onFocus={() => setIsSearchFocused(true)}
                    onChange={(e) => {
                      setSearchInput(e.target.value);
                      setIsSearchFocused(true);
                      setShowAdvancedFilters(false);
                    }}
                    placeholder="Tìm kiếm tác phẩm, bộ truyện tranh, manga, tác giả, ISBN..."
                    className="w-full px-3.5 py-2 sm:py-2.5 text-xs sm:text-sm text-slate-800 placeholder-slate-400 bg-transparent focus:outline-none"
                  />

                  {searchInput && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchInput('');
                        setSuggestions({ series: [], shops: [], products: [] });
                      }}
                      className="p-1.5 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                      title="Xóa chữ"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {/* Nút Lọc nâng cao */}
                  <button
                    type="button"
                    onClick={() => {
                      setShowAdvancedFilters((prev) => !prev);
                      setIsSearchFocused(false);
                    }}
                    className={`px-2.5 py-2 sm:py-2.5 border-l border-slate-200 transition-colors flex items-center gap-1 cursor-pointer text-xs font-bold ${
                      showAdvancedFilters || hasActiveFilter
                        ? 'text-[#f97316] bg-orange-50/90'
                        : 'text-slate-500 hover:text-[#f97316] hover:bg-orange-50/40'
                    }`}
                    title="Mở bộ lọc tìm kiếm nâng cao"
                  >
                    <SlidersHorizontal className="w-4 h-4" />
                    <span className="hidden lg:inline text-[11px]">Lọc</span>
                    {hasActiveFilter && (
                      <span className="w-1.5 h-1.5 rounded-full bg-[#f97316]" />
                    )}
                  </button>

                  {/* Nút Kính lúp Tìm kiếm */}
                  <button
                    type="submit"
                    className="px-3.5 py-2 sm:py-2.5 text-[#f97316] hover:text-orange-600 hover:bg-orange-50/80 transition-colors flex items-center justify-center shrink-0 cursor-pointer"
                    title="Tìm kiếm"
                  >
                    <Search className="w-4.5 h-4.5 sm:w-5 sm:h-5 text-[#f97316] stroke-[2.5]" />
                  </button>
                </div>
              </form>

              {/* Nút Mã Giảm Giá trên thanh Header nhảy đến trang VoucherHub */}
              <button
                type="button"
                onClick={handleVoucherScroll}
                className={`inline-flex items-center gap-1.5 px-3 py-2 sm:py-2.5 rounded-[8px] font-bold text-xs transition-all shadow-2xs hover:scale-102 active:scale-98 shrink-0 cursor-pointer border ${
                  currentTab === 'vouchers'
                    ? 'bg-orange-50 text-[#f97316] border-orange-300 ring-2 ring-orange-200 shadow-xs'
                    : 'bg-gradient-to-r from-orange-50 to-amber-50 hover:from-orange-100 hover:to-amber-100 border border-orange-200 text-[#f97316]'
                }`}
                title="Đến trang Săn Mã Giảm Giá Bookora"
              >
                <TicketPercent className="w-4 h-4 text-[#f97316]" />
                <span className="hidden lg:inline whitespace-nowrap">Mã Giảm Giá</span>
                <span className="px-1.5 py-0.2 text-[9px] bg-red-500 text-white rounded font-extrabold uppercase animate-pulse">
                  HOT
                </span>
              </button>

              {/* Nút Liên Hệ nằm kế bên Mã Giảm Giá */}
              <button
                type="button"
                onClick={() => {
                  setCurrentTab('contact');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-2 sm:py-2.5 rounded-[8px] border font-bold text-xs transition-all shadow-2xs hover:scale-102 active:scale-98 shrink-0 cursor-pointer ${
                  currentTab === 'contact'
                    ? 'bg-orange-50 text-[#f97316] border-orange-300 ring-2 ring-orange-200 shadow-xs'
                    : 'bg-slate-50/80 hover:bg-orange-50 text-slate-700 hover:text-[#f97316] border-slate-200/90 hover:border-orange-200'
                }`}
                title="Liên hệ & Hỗ trợ Bookora"
              >
                <Headphones className={`w-4 h-4 ${currentTab === 'contact' ? 'text-[#f97316]' : 'text-orange-500'}`} />
                <span className="hidden lg:inline whitespace-nowrap">Liên Hệ</span>
              </button>
            </div>

            {/* SMART SEARCH AUTOCOMPLETE DROPDOWN */}
            {isSearchFocused && (
              <div className="absolute left-0 right-0 top-full mt-2 bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden z-50 animate-in fade-in slide-in-from-top-1 duration-150">
                {searchInput.trim() === '' ? (
                  /* 1. LỊCH SỬ TÌM KIẾM GẦN ĐÂY */
                  <div className="p-4">
                    <div className="flex items-center justify-between pb-2.5 border-b border-slate-100 mb-3">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                        <Clock className="w-4 h-4 text-[#f97316]" />
                        <span>Tìm kiếm gần đây</span>
                      </div>
                      {recentSearches.length > 0 && (
                        <button
                          type="button"
                          onClick={clearRecentSearches}
                          className="text-[11px] text-slate-400 hover:text-rose-500 font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <Trash2 className="w-3 h-3" /> Xóa lịch sử
                        </button>
                      )}
                    </div>
                    {recentSearches.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {recentSearches.map((item, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => handleRecentClick(item)}
                            className="px-3 py-1.5 bg-slate-100 hover:bg-orange-50 hover:text-[#f97316] hover:border-orange-200 border border-transparent rounded-full text-xs text-slate-700 font-medium transition-all flex items-center gap-1.5 cursor-pointer"
                          >
                            <Search className="w-3 h-3 text-slate-400" />
                            <span>{item}</span>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="text-center py-4 text-xs text-slate-400 italic">
                        Chưa có lịch sử tìm kiếm. Hãy gõ tên bộ truyện, tác giả, nhà xuất bản hoặc mã ISBN...
                      </div>
                    )}
                  </div>
                ) : (
                  /* 2. GỢI Ý TÌM KIẾM ĐA NHÓM (Series, Shop, Truyện nhanh) */
                  <div className="max-h-[460px] overflow-y-auto">
                    {/* Gợi ý sửa lỗi chính tả Shopee */}
                    {Boolean(suggestions.suggestedKeyword && suggestions.suggestedKeyword.toLowerCase() !== searchInput.trim().toLowerCase()) && (
                      <div className="p-3 bg-amber-50/90 border-b border-amber-200/80 flex items-center justify-between gap-2 text-xs text-amber-950">
                        <div className="flex items-center gap-2 min-w-0">
                          <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
                          <span className="truncate">
                            Có phải bạn muốn tìm:{' '}
                            <strong className="text-orange-600 font-bold underline">
                              {suggestions.suggestedKeyword}
                            </strong>
                            ?
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const corrected = suggestions.suggestedKeyword;
                            setSearchInput(corrected);
                            addRecentSearch(corrected);
                            if (setSearchQuery) setSearchQuery(corrected);
                            setIsSearchFocused(false);
                            navigate('/products');
                          }}
                          className="shrink-0 px-2.5 py-1 rounded-lg bg-orange-500 hover:bg-orange-600 text-white font-bold text-[11px] shadow-2xs transition-colors cursor-pointer"
                        >
                          Tìm ngay
                        </button>
                      </div>
                    )}

                    {isLoadingSuggestions ? (
                      <div className="p-6 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                        <div className="w-4 h-4 border-2 border-orange-500 border-t-transparent rounded-full animate-spin" />
                        <span>Đang tìm kiếm gợi ý...</span>
                      </div>
                    ) : (suggestions.series?.length > 0 || suggestions.shops?.length > 0 || suggestions.products?.length > 0) ? (
                      <div className="divide-y divide-slate-100">
                        {/* A. TỰA TRUYỆN GỢI Ý */}
                        {suggestions.series?.length > 0 && (
                          <div className="p-3">
                            <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-sky-600 mb-2">
                              <Layers className="w-3.5 h-3.5" />
                              <span>Tựa Truyện Gợi Ý ({suggestions.series.length})</span>
                            </div>
                            <div className="space-y-1">
                              {suggestions.series.map((item) => {
                                const sId = item.BoTruyenId ?? item.boTruyenId;
                                const sTitle = item.TenBo ?? item.tenBo;
                                const sAuthor = item.TacGia ?? item.tacGia;
                                const sTotal = item.TongSoTap ?? item.tongSoTap;
                                return (
                                  <button
                                    key={sId}
                                    type="button"
                                    onClick={() => handleSelectSeries(item)}
                                    className="w-full text-left p-2 rounded-xl hover:bg-sky-50/70 transition-colors flex items-center justify-between group cursor-pointer"
                                  >
                                    <div>
                                      <div className="text-xs font-bold text-slate-800 group-hover:text-sky-600 transition-colors">
                                        {sTitle}
                                      </div>
                                      <div className="text-[11px] text-slate-500">
                                        Tác giả: {sAuthor || 'Đang cập nhật'} {sTotal ? `• ${sTotal} tập` : ''}
                                      </div>
                                    </div>
                                    <span className="text-[11px] font-bold text-sky-500 group-hover:translate-x-0.5 transition-transform flex items-center gap-0.5">
                                      Tìm kiếm <ChevronRight className="w-3 h-3" />
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* B. SHOP / GIAN HÀNG */}
                        {suggestions.shops?.length > 0 && (
                          <div className="p-3 bg-slate-50/50">
                            <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-emerald-600 mb-2">
                              <Store className="w-3.5 h-3.5" />
                              <span>Gian Hàng / Shop Khớp Từ Khóa ({suggestions.shops.length})</span>
                            </div>
                            <div className="space-y-1">
                              {suggestions.shops.map((item) => {
                                const sId = item.CuaHangId ?? item.cuaHangId;
                                const sName = item.TenCuaHang ?? item.tenCuaHang;
                                const sLogo = item.Logo ?? item.logo;
                                const sAddress = item.DiaChi ?? item.diaChi;
                                return (
                                  <button
                                    key={sId}
                                    type="button"
                                    onClick={() => handleSelectShop(item)}
                                    className="w-full text-left p-2 rounded-xl hover:bg-emerald-50/80 transition-colors flex items-center gap-3 group cursor-pointer"
                                  >
                                    <div className="w-9 h-9 rounded-full bg-emerald-100 border border-emerald-200 overflow-hidden flex items-center justify-center shrink-0">
                                      {sLogo ? (
                                        <img src={sLogo} alt={sName} className="w-full h-full object-cover" />
                                      ) : (
                                        <Store className="w-4 h-4 text-emerald-600" />
                                      )}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                      <div className="text-xs font-bold text-slate-800 group-hover:text-emerald-700 truncate">
                                        {sName}
                                      </div>
                                      <div className="text-[11px] text-slate-500 truncate">
                                        {sAddress || 'Cửa hàng sách chính hãng Bookora'}
                                      </div>
                                    </div>
                                    <span className="text-[11px] font-bold text-emerald-600 group-hover:translate-x-0.5 transition-transform flex items-center gap-0.5 shrink-0">
                                      Ghé Shop <ChevronRight className="w-3 h-3" />
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* C. TRUYỆN GỢI Ý NHANH (Tối đa 5 cuốn) */}
                        {suggestions.products?.length > 0 && (
                          <div className="p-3">
                            <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#f97316] mb-2">
                              <Sparkles className="w-3.5 h-3.5" />
                              <span>Truyện Gợi Ý Nhanh ({suggestions.products.length})</span>
                            </div>
                            <div className="space-y-1.5">
                              {suggestions.products.map((item) => {
                                const pId = item.SanPhamId ?? item.sanPhamId;
                                const pName = item.TenSanPham ?? item.tenSanPham;
                                const pImg = item.HinhAnhChinh ?? item.hinhAnhChinh ?? 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=500';
                                const pCondition = item.TinhTrang ?? item.tinhTrang ?? 'Mới 100%';
                                const pShop = item.TenCuaHang ?? item.tenCuaHang ?? 'Bookora';
                                const pPrice = item.GiaKhuyenMai ?? item.giaKhuyenMai ?? item.Gia ?? item.gia ?? item.GiaHienThi ?? item.giaHienThi;

                                return (
                                  <Link
                                    key={pId}
                                    to={getProductPath(item)}
                                    state={{ productId: pId, product: item }}
                                    onClick={() => handleSelectProductItem(item)}
                                    className="w-full text-left p-2 rounded-xl hover:bg-orange-50/70 transition-colors flex items-center gap-3 group cursor-pointer block no-underline text-inherit"
                                  >
                                    <img
                                      src={pImg}
                                      alt={pName}
                                      className="w-10 h-14 object-cover rounded-lg border border-slate-200 shrink-0 shadow-2xs"
                                    />
                                    <div className="flex-1 min-w-0">
                                      <div className="text-xs font-bold text-slate-800 group-hover:text-[#f97316] truncate">
                                        {pName}
                                      </div>
                                      <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                                        <span className="text-[10px] px-1.5 py-0.2 rounded font-bold bg-slate-100 text-slate-600">
                                          {pCondition}
                                        </span>
                                        <span className="text-[11px] text-slate-400">•</span>
                                        <span className="text-[11px] text-slate-500 truncate">
                                          {pShop}
                                        </span>
                                      </div>
                                      <div className="text-xs font-extrabold text-[#f97316] mt-0.5">
                                        {pPrice ? `${Number(pPrice).toLocaleString('vi-VN')} đ` : 'Liên hệ'}
                                      </div>
                                    </div>
                                  </Link>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* D. FOOTER: XEM TẤT CẢ */}
                        <button
                          type="button"
                          onClick={handleSearchSubmit}
                          className="w-full p-3 bg-slate-50 hover:bg-orange-50 text-slate-700 hover:text-[#f97316] text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <span>Xem tất cả kết quả cho &quot;{searchInput}&quot;</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <div className="p-8 text-center space-y-2">
                        <div className="w-10 h-10 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                          <Search className="w-5 h-5" />
                        </div>
                        <p className="text-xs text-slate-600 font-medium">
                          Không tìm thấy bộ truyện, gian hàng hoặc truyện tranh phù hợp với &quot;{searchInput}&quot;.
                        </p>
                        <button
                          type="button"
                          onClick={handleSearchSubmit}
                          className="text-xs text-[#f97316] font-bold hover:underline cursor-pointer"
                        >
                          Tìm kiếm nâng cao trong tất cả sản phẩm
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* BỘ LỌC TÌM KIẾM NÂNG CAO (ADVANCED FILTER PANEL) */}
            {showAdvancedFilters && (
              <div className="absolute left-0 right-0 top-full mt-2 bg-white rounded-3xl shadow-2xl border border-orange-200/80 p-5 sm:p-6 z-50 space-y-5 animate-in fade-in slide-in-from-top-1 duration-150">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <div className="p-1.5 bg-orange-100 text-[#f97316] rounded-xl">
                      <SlidersHorizontal className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900">Bộ Lọc Tìm Kiếm Nâng Cao</h3>
                      <p className="text-[11px] text-slate-500">Kết hợp nhiều điều kiện để tìm chính xác truyện bạn muốn</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAdvancedFilters(false)}
                    className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 text-xs">
                  {/* 1. Thể loại (DanhMuc) */}
                  <div>
                    <label className="font-bold text-slate-700 block mb-1.5">Thể loại truyện</label>
                    <select
                      value={advCat}
                      onChange={(e) => setAdvCat(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-700 focus:outline-none focus:border-[#f97316]"
                    >
                      <option value="">Tất cả thể loại sàn</option>
                      {categories.map((c) => (
                        <option key={c.DanhMucId} value={c.DanhMucId}>
                          {c.TenDanhMuc}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* 2. Tình trạng sách */}
                  <div>
                    <label className="font-bold text-slate-700 block mb-1.5">Tình trạng sách</label>
                    <select
                      value={advCondition}
                      onChange={(e) => setAdvCondition(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-700 focus:outline-none focus:border-[#f97316]"
                    >
                      <option value="">Tất cả tình trạng</option>
                      <option value="Mới 100% nguyên seal">Mới 100% nguyên seal</option>
                      <option value="Sách cũ sưu tầm 95%">Sách cũ sưu tầm 95%</option>
                      <option value="Sách cũ 90%">Sách cũ 90%</option>
                    </select>
                  </div>

                  {/* 3. Độ tuổi */}
                  <div>
                    <label className="font-bold text-slate-700 block mb-1.5">Độ tuổi phù hợp</label>
                    <select
                      value={advAge}
                      onChange={(e) => setAdvAge(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-700 focus:outline-none focus:border-[#f97316]"
                    >
                      <option value="">Tất cả độ tuổi</option>
                      <option value="Mọi lứa tuổi">Mọi lứa tuổi</option>
                      <option value="12+">12+</option>
                      <option value="13+">13+</option>
                      <option value="15+">15+</option>
                      <option value="16+">16+</option>
                      <option value="18+">18+</option>
                    </select>
                  </div>

                  {/* 4. Hình thức bìa */}
                  <div>
                    <label className="font-bold text-slate-700 block mb-1.5">Hình thức / Phiên bản</label>
                    <select
                      value={advFormat}
                      onChange={(e) => setAdvFormat(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-700 focus:outline-none focus:border-[#f97316]"
                    >
                      <option value="">Tất cả hình thức</option>
                      <option value="Bìa mềm">Bìa mềm</option>
                      <option value="Bìa cứng">Bìa cứng</option>
                      <option value="Bản đặc biệt">Bản đặc biệt</option>
                      <option value="Kèm quà tặng">Kèm quà tặng</option>
                    </select>
                  </div>

                  {/* 5. Sắp xếp kết quả */}
                  <div>
                    <label className="font-bold text-slate-700 block mb-1.5">Sắp xếp kết quả</label>
                    <select
                      value={advSort}
                      onChange={(e) => setAdvSort(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-700 focus:outline-none focus:border-[#f97316]"
                    >
                      <option value="newest">Mới xuất bản / Mới nhất</option>
                      <option value="bestseller">Bán chạy nhất (Best Sellers)</option>
                      <option value="price_asc">Giá từ thấp đến cao</option>
                      <option value="price_desc">Giá từ cao đến thấp</option>
                    </select>
                  </div>

                  {/* 6. Khoảng giá (Từ - Đến) */}
                  <div>
                    <label className="font-bold text-slate-700 block mb-1.5">Khoảng giá (VNĐ)</label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        placeholder="Từ"
                        value={advMinPrice}
                        onChange={(e) => {
                          setAdvMinPrice(e.target.value);
                          setAdvPriceChip('');
                        }}
                        className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium focus:outline-none focus:border-[#f97316] text-xs"
                      />
                      <span className="text-slate-400">-</span>
                      <input
                        type="number"
                        placeholder="Đến"
                        value={advMaxPrice}
                        onChange={(e) => {
                          setAdvMaxPrice(e.target.value);
                          setAdvPriceChip('');
                        }}
                        className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium focus:outline-none focus:border-[#f97316] text-xs"
                      />
                    </div>
                  </div>
                </div>

                {/* Nút chọn nhanh khoảng giá */}
                <div>
                  <label className="text-[11px] font-bold text-slate-500 block mb-1.5">Chọn nhanh mức giá:</label>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { id: 'under50', label: 'Dưới 50.000đ', min: '', max: '50000' },
                      { id: '50to100', label: '50.000đ - 100.000đ', min: '50000', max: '100000' },
                      { id: '100to200', label: '100.000đ - 200.000đ', min: '100000', max: '200000' },
                      { id: 'above200', label: 'Trên 200.000đ', min: '200000', max: '' },
                    ].map((chip) => (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={() => {
                          if (advPriceChip === chip.id) {
                            setAdvPriceChip('');
                            setAdvMinPrice('');
                            setAdvMaxPrice('');
                          } else {
                            setAdvPriceChip(chip.id);
                            setAdvMinPrice(chip.min);
                            setAdvMaxPrice(chip.max);
                          }
                        }}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all border cursor-pointer ${
                          advPriceChip === chip.id
                            ? 'bg-orange-500 text-white border-orange-500 shadow-xs'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-orange-300 hover:bg-orange-50/50'
                        }`}
                      >
                        {chip.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Đặt lại mặc định
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAdvancedFilters(false)}
                      className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
                    >
                      Đóng
                    </button>
                    <button
                      type="button"
                      onClick={handleApplyFilters}
                      className="px-5 py-2 text-xs font-extrabold bg-[#f97316] hover:bg-orange-600 text-white rounded-xl shadow-md shadow-orange-500/20 flex items-center gap-1.5 transition-all cursor-pointer"
                    >
                      <Filter className="w-3.5 h-3.5" /> Áp dụng bộ lọc
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* PHẢI: 3 cụm đồng bộ icon trên - chữ dưới (Thông báo, Giỏ hàng, Tài khoản) */}
          <div className="flex items-center gap-1 sm:gap-2 flex-shrink-0">
            {/* 1. 🔔 Thông báo */}
            <Bell vertical={true} onSelectProduct={onSelectProduct} setCurrentTab={setCurrentTab} />

            {/* 2. 🛒 Giỏ hàng (kèm badge số lượng góc trên) */}
            <button
              onClick={() => setCurrentTab('cart')}
              className="flex flex-col items-center justify-center py-1 px-2 sm:px-3 text-slate-600 hover:text-[#f97316] hover:bg-orange-50/80 rounded-xl transition-all group cursor-pointer"
              title="Giỏ hàng"
            >
              <div className="relative">
                <ShoppingCart className="w-5 h-5 group-hover:scale-105 transition-transform" />
                {cartCount > 0 && (
                  <span className="absolute -top-1.5 -right-2 flex h-4 w-4 items-center justify-center rounded-full bg-[#f97316] text-[10px] font-bold text-white shadow-xs ring-2 ring-white animate-pulse">
                    {cartCount}
                  </span>
                )}
              </div>
              <span className="text-[11px] font-medium mt-1 text-slate-600 group-hover:text-[#f97316] transition-colors whitespace-nowrap">
                Giỏ hàng
              </span>
            </button>

            {/* 3. 👤 Tài khoản (khi chưa đăng nhập, hover/click hiện dropdown nút Đăng nhập & Đăng ký) */}
            <div className="relative" ref={accountRef}>
              {!isAuthenticated || !user ? (
                <>
                  <button
                    onClick={() => setAccountDropdownOpen(!accountDropdownOpen)}
                    className={`flex flex-col items-center justify-center py-1 px-2 sm:px-3 rounded-xl transition-all group cursor-pointer ${
                      accountDropdownOpen
                        ? 'bg-orange-50 text-[#f97316]'
                        : 'text-slate-600 hover:text-[#f97316] hover:bg-orange-50/80'
                    }`}
                    title="Tài khoản khách hàng"
                  >
                    <User className="w-5 h-5 group-hover:scale-105 transition-transform" />
                    <span className="text-[11px] font-medium mt-1 text-slate-600 group-hover:text-[#f97316] transition-colors whitespace-nowrap">
                      Tài khoản
                    </span>
                  </button>

                  {/* Dropdown Đăng nhập & Đăng ký nổi phong cách Bookora */}
                  {accountDropdownOpen && (
                    <div className="absolute right-0 mt-2 w-72 rounded-2xl bg-white p-4 shadow-2xl ring-1 ring-slate-200/90 z-50 animate-in fade-in slide-in-from-top-2 duration-150">
                      <div className="text-center pb-3.5 border-b border-slate-100">
                        <div className="w-11 h-11 rounded-full bg-orange-50 text-[#f97316] flex items-center justify-center mx-auto mb-2">
                          <User className="w-6 h-6" />
                        </div>
                        <p className="text-xs font-bold text-slate-800">Chào mừng bạn đến với Bookora</p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Đăng nhập để nhận mã giảm giá và quản lý đơn hàng
                        </p>
                        <div className="mt-3.5 flex flex-col gap-2">
                          <button
                            onClick={() => {
                              setAccountDropdownOpen(false);
                              setCurrentTab('login');
                            }}
                            className="w-full py-2 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white font-bold rounded-xl text-xs shadow-sm flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                          >
                            <LogIn className="w-3.5 h-3.5" /> Đăng Nhập
                          </button>
                          <button
                            onClick={() => {
                              setAccountDropdownOpen(false);
                              setCurrentTab('register');
                            }}
                            className="w-full py-2 border border-[#f97316] text-[#f97316] hover:bg-orange-50 font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                          >
                            <UserPlus className="w-3.5 h-3.5" /> Đăng Ký Tài Khoản Mới
                          </button>
                        </div>
                      </div>

                      <div className="pt-2.5 space-y-1">
                        <button
                          onClick={() => {
                            setAccountDropdownOpen(false);
                            handleVoucherScroll();
                          }}
                          className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-slate-600 hover:bg-orange-50 hover:text-orange-600 flex items-center gap-2 cursor-pointer transition-colors"
                        >
                          <TicketPercent className="w-3.5 h-3.5 text-[#f97316]" /> Mã giảm giá &amp; Voucher sàn
                        </button>
                        <button
                          onClick={() => {
                            setAccountDropdownOpen(false);
                            setCurrentTab('orderHistory');
                          }}
                          className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-slate-600 hover:bg-orange-50 hover:text-orange-600 flex items-center gap-2 cursor-pointer transition-colors"
                        >
                          <ShoppingCart className="w-3.5 h-3.5 text-slate-400" /> Tra cứu đơn hàng
                        </button>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <>
                  <button
                    onClick={() => setAccountDropdownOpen(!accountDropdownOpen)}
                    className={`flex flex-col items-center justify-center py-1 px-2 sm:px-3 rounded-xl transition-all group cursor-pointer ${
                      accountDropdownOpen
                        ? 'bg-orange-50 text-[#f97316]'
                        : 'text-slate-600 hover:text-[#f97316] hover:bg-orange-50/80'
                    }`}
                    title={user?.HoTen || 'Tài khoản'}
                  >
                    {user?.AnhDaiDien ? (
                      <img
                        src={user.AnhDaiDien}
                        alt={user.HoTen}
                        className="w-5 h-5 rounded-full object-cover ring-1 ring-slate-300"
                      />
                    ) : (
                      <User className="w-5 h-5 group-hover:scale-105 transition-transform" />
                    )}
                    <span className="text-[11px] font-medium mt-1 text-slate-700 group-hover:text-[#f97316] transition-colors max-w-[70px] truncate leading-tight">
                      {user?.HoTen?.split(' ')?.pop() || 'Tài khoản'}
                    </span>
                  </button>

                  {/* Dropdown người dùng đã đăng nhập */}
                  {accountDropdownOpen && (
                    <div className="absolute right-0 mt-2 w-64 rounded-2xl bg-white p-2.5 shadow-2xl ring-1 ring-slate-200/90 z-50 animate-in fade-in slide-in-from-top-2 duration-150">
                      <div className="px-3 py-2 border-b border-slate-100">
                        <p className="text-xs font-bold text-slate-900 truncate">{user?.HoTen}</p>
                        <p className="text-[11px] text-slate-500 truncate">{user?.Email}</p>
                        <span
                          className={`inline-block mt-1 text-[10px] uppercase font-bold px-2 py-0.5 rounded-md ${
                            userRole === 'Admin'
                              ? 'bg-indigo-100 text-indigo-700'
                              : userRole === 'Seller'
                              ? 'bg-sky-100 text-sky-700'
                              : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          Vai trò: {userRole === 'Admin' ? 'Quản Trị Viên' : userRole === 'Seller' ? 'Người Bán Sách' : 'Khách Mua Hàng'}
                        </span>
                      </div>

                      <div className="py-1">
                        <button
                          onClick={() => {
                            setCurrentTab('profile');
                            setAccountDropdownOpen(false);
                          }}
                          className="w-full text-left px-3 py-2 text-xs text-slate-700 hover:bg-orange-50 hover:text-orange-600 rounded-lg flex items-center gap-2 cursor-pointer transition-colors"
                        >
                          <User className="w-3.5 h-3.5 text-slate-400" /> Hồ sơ cá nhân
                        </button>
                        <button
                          onClick={() => {
                            setCurrentTab('orderHistory');
                            setAccountDropdownOpen(false);
                          }}
                          className="w-full text-left px-3 py-2 text-xs text-slate-700 hover:bg-orange-50 hover:text-orange-600 rounded-lg flex items-center gap-2 cursor-pointer transition-colors"
                        >
                          <ShoppingCart className="w-3.5 h-3.5 text-slate-400" /> Đơn hàng của tôi
                        </button>

                        {userRole === 'Seller' && (
                          <button
                            onClick={() => {
                              setCurrentTab('sellerDashboard');
                              setAccountDropdownOpen(false);
                            }}
                            className="w-full text-left px-3 py-2 text-xs font-bold text-sky-600 hover:bg-sky-50 rounded-lg flex items-center gap-2 cursor-pointer transition-colors"
                          >
                            <Store className="w-3.5 h-3.5" /> Kênh Quản Lý Người Bán
                          </button>
                        )}
                        {userRole === 'Admin' && (
                          <button
                            onClick={() => {
                              setCurrentTab('adminDashboard');
                              setAccountDropdownOpen(false);
                            }}
                            className="w-full text-left px-3 py-2 text-xs font-bold text-indigo-600 hover:bg-indigo-50 rounded-lg flex items-center gap-2 cursor-pointer transition-colors"
                          >
                            <ShieldCheck className="w-3.5 h-3.5" /> Bảng Quản Trị Hệ Thống
                          </button>
                        )}
                        {userRole === 'Customer' && (
                          <button
                            onClick={() => {
                              setCurrentTab('sellerRegisterShop');
                              setAccountDropdownOpen(false);
                            }}
                            className="w-full text-left px-3 py-2 text-xs text-sky-600 hover:bg-sky-50 rounded-lg flex items-center gap-2 font-semibold cursor-pointer transition-colors"
                          >
                            <Store className="w-3.5 h-3.5" /> Đăng ký mở shop bán sách
                          </button>
                        )}
                      </div>

                      <div className="border-t border-slate-100 pt-1">
                        <button
                          onClick={() => {
                            logout();
                            showToast('Đã đăng xuất tài khoản thành công');
                            setAccountDropdownOpen(false);
                            setCurrentTab('home');
                          }}
                          className="w-full text-left px-3 py-2 text-xs text-rose-600 hover:bg-rose-50 rounded-lg flex items-center gap-2 font-bold cursor-pointer transition-colors"
                        >
                          <LogOut className="w-3.5 h-3.5" /> Đăng xuất
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Mobile menu trigger */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden p-2 text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>

        {/* 3. MOBILE MENU COLLAPSIBLE (Gọn gàng khi xem trên màn hình nhỏ) */}
        {mobileMenuOpen && (
          <div className="md:hidden mt-3 pt-3 border-t border-slate-200 space-y-3 pb-2 animate-in fade-in">
            <form noValidate onSubmit={handleSearchSubmit} className="relative">
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Tìm truyện tranh..."
                className="w-full pl-9 pr-4 py-2 bg-slate-100 rounded-xl text-xs"
              />
              <Search className="w-4 h-4 text-[#f97316] absolute left-3 top-2.5" />
            </form>
            <div className="grid grid-cols-2 gap-2 text-xs font-semibold text-slate-700">
              <button
                onClick={() => {
                  setCurrentTab('home');
                  setMobileMenuOpen(false);
                }}
                className="p-2 bg-slate-100 rounded-lg text-left cursor-pointer"
              >
                Trang Chủ
              </button>
              <button
                onClick={() => {
                  setCurrentTab('productList');
                  setMobileMenuOpen(false);
                }}
                className="p-2 bg-slate-100 rounded-lg text-left cursor-pointer"
              >
                Danh Sách Truyện
              </button>
              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  handleVoucherScroll();
                }}
                className="p-2 bg-orange-100 text-[#f97316] font-bold rounded-lg text-left col-span-2 flex items-center justify-between cursor-pointer"
              >
                <span className="flex items-center gap-1.5">
                  <TicketPercent className="w-4 h-4" /> Săn Mã Giảm Giá Sàn
                </span>
                <span className="text-[9px] bg-red-500 text-white px-1.5 py-0.2 rounded font-extrabold uppercase">
                  HOT
                </span>
              </button>
              <button
                onClick={() => {
                  setCurrentTab('orderHistory');
                  setMobileMenuOpen(false);
                }}
                className="p-2 bg-slate-100 rounded-lg text-left cursor-pointer"
              >
                Đơn Hàng Của Tôi
              </button>
              <button
                onClick={() => {
                  setCurrentTab('profile');
                  setMobileMenuOpen(false);
                }}
                className="p-2 bg-slate-100 rounded-lg text-left cursor-pointer"
              >
                Hồ Sơ Cá Nhân
              </button>
              <button
                onClick={() => {
                  setCurrentTab('contact');
                  setMobileMenuOpen(false);
                }}
                className="p-2 bg-slate-100 rounded-lg text-left cursor-pointer flex items-center gap-1.5"
              >
                <Headphones className="w-3.5 h-3.5 text-orange-500" />
                <span>Liên Hệ</span>
              </button>
              {userRole === 'Seller' && (
                <button
                  onClick={() => {
                    setCurrentTab('sellerDashboard');
                    setMobileMenuOpen(false);
                  }}
                  className="p-2 bg-sky-100 text-sky-800 rounded-lg text-left col-span-2 font-bold cursor-pointer"
                >
                  Kênh Người Bán Sách
                </button>
              )}
              {userRole === 'Admin' && (
                <button
                  onClick={() => {
                    setCurrentTab('adminDashboard');
                    setMobileMenuOpen(false);
                  }}
                  className="p-2 bg-indigo-100 text-indigo-800 rounded-lg text-left col-span-2 font-bold cursor-pointer"
                >
                  Bảng Quản Trị Admin
                </button>
              )}
              {!isAuthenticated ? (
                <>
                  <button
                    onClick={() => {
                      setCurrentTab('login');
                      setMobileMenuOpen(false);
                    }}
                    className="p-2 bg-orange-100 text-orange-700 rounded-lg text-center font-bold cursor-pointer"
                  >
                    Đăng Nhập
                  </button>
                  <button
                    onClick={() => {
                      setCurrentTab('register');
                      setMobileMenuOpen(false);
                    }}
                    className="p-2 bg-[#f97316] text-white rounded-lg text-center font-bold cursor-pointer"
                  >
                    Đăng Ký
                  </button>
                </>
              ) : (
                <button
                  onClick={() => {
                    logout();
                    showToast('Đã đăng xuất');
                    setMobileMenuOpen(false);
                    setCurrentTab('home');
                  }}
                  className="p-2 bg-rose-50 text-rose-600 rounded-lg text-left col-span-2 font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" /> Đăng Xuất
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 4. GLOBAL CHANGE PASSWORD MODAL */}
      {showPasswordModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl border border-slate-100 relative">
            <button
              onClick={() => setShowPasswordModal(false)}
              className="absolute top-5 right-5 p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-full transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 mb-5">
              <div className="w-10 h-10 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Đổi Mật Khẩu ({userRole === 'Admin' ? 'Quản Trị Viên' : userRole === 'Seller' ? 'Người Bán' : 'Khách Hàng'})
                </h3>
                <p className="text-xs text-slate-500">Tài khoản: {user?.Email || 'Đang đăng nhập'}</p>
              </div>
            </div>

            <form onSubmit={handleGlobalPasswordChange} noValidate className="space-y-4 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Mật khẩu hiện tại</label>
                <input
                  type="password"
                  value={oldPassword}
                  onChange={(e) => setOldPassword(e.target.value)}
                  placeholder="Nhập mật khẩu hiện tại"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
                  required
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Mật khẩu mới</label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Tối thiểu 6 ký tự"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
                  required
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Xác nhận mật khẩu mới</label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Nhập lại mật khẩu mới"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
                  required
                />
              </div>

              <div className="pt-2 flex gap-3">
                <button
                  type="button"
                  onClick={() => setShowPasswordModal(false)}
                  className="flex-1 py-2.5 border border-slate-200 text-slate-700 font-bold rounded-xl hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={pwdLoading}
                  className="flex-1 py-2.5 bg-[#f97316] hover:bg-orange-600 text-white font-bold rounded-xl shadow-md flex items-center justify-center gap-1.5 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {pwdLoading ? 'Đang lưu...' : 'Lưu Mật Khẩu'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </header>
  );
}