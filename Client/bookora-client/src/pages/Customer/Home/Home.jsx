import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  Flame,
  ArrowRight,
  TrendingUp,
  Tag,
  Star,
  ChevronLeft,
  ChevronRight,
  BookOpen,
  Zap,
  TicketPercent,
  Copy,
  Check,
  Truck
} from 'lucide-react';
import { customerApi } from '../../../services/customerApi.js';
import { useCart } from '../../../contexts/CartContext.jsx';
import { useAuth } from '../../../contexts/AuthContext.jsx';
import { useSystemConfig } from '../../../contexts/SystemConfigContext.jsx';
import ProductCard from '../components/ProductCard.jsx';
import BestSellers from '../components/BestSellers.jsx';
import FlashSale from '../components/FlashSale.jsx';
import { ProductGridSkeleton } from '../components/CustomerSkeleton.jsx';
import { getCategoryImageUrl } from '../../../utils/imageUtils.js';
import styles from './Home.module.css';

// Re-export ProductCard để giữ tương thích ngược
export { ProductCard };

export default function Home({ onSelectProduct, setCurrentTab, setSearchQuery, setSelectedCategoryId, onBuyNow, setAdvancedFilters }) {
  const { isAuthenticated } = useAuth();
  const { showToast } = useCart();
  const { tenSan, slogan } = useSystemConfig();
  const [banners, setBanners] = useState([]);
  const [currentBannerIdx, setCurrentBannerIdx] = useState(0);
  const [categories, setCategories] = useState([]);
  const [vouchers, setVouchers] = useState([]);
  const [copiedCode, setCopiedCode] = useState(null);
  const [newArrivals, setNewArrivals] = useState([]);
  const [bestSellers, setBestSellers] = useState([]);
  const [promoProducts, setPromoProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadData() {
      try {
        setLoading(true);
        const [bannersData, catsData, vouchersData, newProds, topProds, promoProds] = await Promise.all([
          customerApi.getBanners().catch(() => []),
          customerApi.getCategories().catch(() => []),
          customerApi.getVouchers().catch(() => []),
          customerApi.getProducts({ sort: 'newest', limit: 20 }).catch(() => []),
          customerApi.getProducts({ sort: 'bestSeller', limit: 20 }).catch(() => []),
          customerApi.getProducts({ isPromo: 'true', sort: 'bestseller', limit: 20 }).catch(() => []),
        ]);

        setBanners(bannersData || []);
        setCategories(catsData || []);

        const rawVouchers = Array.isArray(vouchersData)
          ? vouchersData
          : (vouchersData?.items || vouchersData?.data || []);

        // Đồng bộ chuẩn 100% từ CSDL BookoraDB (không dùng dữ liệu tĩnh mock)
        setVouchers(rawVouchers || []);
        setNewArrivals(newProds || []);
        setBestSellers(topProds || []);
        setPromoProducts(promoProds || []);
      } catch (err) {
        console.error('Lỗi tải dữ liệu trang chủ:', err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  // Danh sách truyện tranh khuyến mãi thực tế từ CSDL BookoraDB cho Flash Sale
  const flashSaleProducts = React.useMemo(() => {
    if (promoProducts && promoProducts.length > 0) {
      return promoProducts;
    }
    return [];
  }, [promoProducts]);

  // Sao chép hoặc nhận mã voucher vào clipboard/tài khoản
  const handleCopyCode = (code) => {
    if (!isAuthenticated) {
      if (showToast) {
        showToast('Vui lòng đăng nhập để lưu và sử dụng mã giảm giá này!', 'error');
      }
      setCurrentTab('login');
      return;
    }

    try {
      navigator.clipboard?.writeText(code);
    } catch {
      // Bỏ qua lỗi clipboard nếu trình duyệt chặn
    }
    setCopiedCode(code);
    if (showToast) {
      showToast(`Đã lưu mã [${code}] vào bộ nhớ tạm! Sẵn sàng dùng khi thanh toán.`);
    }
    setTimeout(() => setCopiedCode(null), 2500);
  };

  // Banner auto slide
  useEffect(() => {
    if (banners.length <= 1) return;
    const timer = setInterval(() => {
      setCurrentBannerIdx((prev) => (prev + 1) % banners.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [banners]);

  // Xử lý điều hướng thông minh khi nhấn vào Banner hoặc nút "Khám phá ngay"
  const handleBannerClick = (rawLink) => {
    const link = (rawLink || '').trim();
    if (!link) {
      setCurrentTab('productList');
      return;
    }

    const cleanLink = link.toLowerCase();

    // 1. Link ngoại bộ (https:// hoặc http://)
    if (cleanLink.startsWith('http://') || cleanLink.startsWith('https://')) {
      window.open(link, '_blank', 'noopener,noreferrer');
      return;
    }

    // 2. Link Kênh người bán / Đăng ký Shop
    if (cleanLink.includes('seller')) {
      setCurrentTab('sellerRegisterShop');
      return;
    }

    // 3. Link Mã giảm giá / Voucher Hub hoặc cuộn tới khu vực voucher trên trang chủ
    if (cleanLink.includes('voucher') || cleanLink.includes('ma-giam-gia')) {
      if (cleanLink.includes('#voucher') || cleanLink === '#voucher-section') {
        const el = document.getElementById('voucher-section');
        if (el) {
          el.scrollIntoView({ behavior: 'smooth' });
          return;
        }
      }
      setCurrentTab('vouchers');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    // 4. Link Sản phẩm đang sale (Flash Sale)
    if (cleanLink.includes('flash-sale') || cleanLink.includes('flashsale')) {
      const el = document.getElementById('flash-sale-section');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth' });
      } else {
        if (setAdvancedFilters) setAdvancedFilters({ isPromo: true });
        if (setSelectedCategoryId) setSelectedCategoryId('');
        if (setSearchQuery) setSearchQuery('');
        setCurrentTab('productList');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return;
    }

    // 5. Link Sản phẩm giảm giá / Khuyến mãi (Deals, Giảm giá)
    if (
      cleanLink.includes('khuyen-mai') ||
      cleanLink.includes('giam-gia') ||
      cleanLink.includes('deals') ||
      cleanLink.includes('sale') ||
      cleanLink.includes('promo')
    ) {
      if (setAdvancedFilters) setAdvancedFilters({ isPromo: true });
      if (setSelectedCategoryId) setSelectedCategoryId('');
      if (setSearchQuery) setSearchQuery('');
      setCurrentTab('productList');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    // 6. Link Giỏ hàng
    if (cleanLink.includes('cart') || cleanLink.includes('gio-hang')) {
      setCurrentTab('cart');
      return;
    }

    // Mặc định: Xem tất cả truyện tranh
    if (setSelectedCategoryId) setSelectedCategoryId('');
    if (setSearchQuery) setSearchQuery('');
    setCurrentTab('productList');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="space-y-12 pb-16">
      {/* 1. SLIDER BANNER (U006) */}
      <section className="relative overflow-hidden rounded-3xl bg-slate-900 text-white shadow-xl">
        {banners.length > 0 ? (
          <div className="relative h-[240px] sm:h-[340px] md:h-[420px] w-full">
            <img
              src={banners[currentBannerIdx]?.HinhAnh}
              alt={banners[currentBannerIdx]?.TieuDe}
              onClick={() => handleBannerClick(banners[currentBannerIdx]?.DuongDanLienKet)}
              className="w-full h-full object-cover opacity-75 cursor-pointer hover:opacity-85 transition-opacity"
              title="Nhấn để khám phá ưu đãi"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-slate-950 via-slate-900/60 to-transparent flex items-center pointer-events-none">
              <div className="max-w-2xl px-6 sm:px-12 space-y-4 pointer-events-auto">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-orange-500/90 text-white text-xs font-bold tracking-wide uppercase shadow-sm">
                  <Sparkles className="w-3.5 h-3.5" /> Khuyến Mãi Đặc Biệt
                </span>
                <h1 className="text-2xl sm:text-4xl md:text-5xl font-extrabold text-white leading-tight font-display">
                  {banners[currentBannerIdx]?.TieuDe}
                </h1>
                <p className="text-xs sm:text-sm text-slate-300 max-w-lg line-clamp-2">
                  {slogan || 'Trải nghiệm hàng ngàn tập truyện tranh manga, manhwa có bản quyền, ưu đãi phí giao hàng và quà tặng postcard hấp dẫn.'}
                </p>
                <div className="pt-2 flex items-center gap-3">
                  <button
                    onClick={() => handleBannerClick(banners[currentBannerIdx]?.DuongDanLienKet)}
                    className="px-6 py-2.5 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs sm:text-sm font-bold shadow-lg shadow-orange-500/30 flex items-center gap-2 transition-all hover:scale-105 active:scale-95 cursor-pointer"
                  >
                    Khám phá ngay <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Banner controls */}
            {banners.length > 1 && (
              <>
                <button
                  onClick={() => setCurrentBannerIdx((prev) => (prev - 1 + banners.length) % banners.length)}
                  className="absolute left-4 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/40 hover:bg-black/70 backdrop-blur-md text-white flex items-center justify-center transition-all"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  onClick={() => setCurrentBannerIdx((prev) => (prev + 1) % banners.length)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/40 hover:bg-black/70 backdrop-blur-md text-white flex items-center justify-center transition-all"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </>
            )}

            {/* Dots */}
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-1.5 z-10">
              {banners.map((_, idx) => (
                <button
                  key={idx}
                  onClick={() => setCurrentBannerIdx(idx)}
                  className={`h-2 rounded-full transition-all ${
                    currentBannerIdx === idx ? 'w-6 bg-orange-500' : 'w-2 bg-white/50 hover:bg-white/80'
                  }`}
                />
              ))}
            </div>
          </div>
        ) : (
          <div className="h-[240px] flex items-center justify-center bg-slate-800 text-slate-400 text-sm">
            Kho truyện trực tuyến Bookora
          </div>
        )}
      </section>

      {/* 2. MÃ GIẢM GIÁ & ƯU ĐÃI TOÀN SÀN (VOUCHER HUB) - CHỈ HIỆN KHI CSDL CÓ MÃ HOẠT ĐỘNG */}
      {vouchers.length > 0 && (
        <section id="voucher-section" className="space-y-4 scroll-mt-28">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 font-display flex items-center gap-2">
                <span className="p-1.5 bg-orange-100 text-orange-600 rounded-xl">
                  <TicketPercent className="w-5 h-5" />
                </span>
                Mã Giảm Giá &amp; Ưu Đãi Bookora
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Thu thập mã ưu đãi để được giảm giá sách và miễn phí giao hàng khi thanh toán
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCurrentTab('cart')}
              className="text-xs font-bold text-orange-600 hover:text-orange-700 flex items-center gap-1 self-start sm:self-auto cursor-pointer"
            >
              Đến giỏ hàng áp dụng <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="overflow-x-auto no-scrollbar -mx-2 px-2 sm:mx-0 sm:px-0">
            <div className="grid grid-cols-5 gap-2.5 sm:gap-3 min-w-[720px] lg:min-w-0">
              {vouchers.slice(0, 5).map((v) => {
              const isPercent =
                v.LoaiGiamGia === 'PhanTram' ||
                String(v.LoaiGiamGia).toLowerCase().includes('phan');
              const isFreeship =
                v.MaCode?.toUpperCase().includes('SHIP') ||
                v.MoTa?.toLowerCase().includes('vận chuyển');
              const isCopied = copiedCode === v.MaCode;

              return (
                <div
                  key={v.MaGiamGiaId || v.MaCode}
                  className="relative bg-white rounded-xl border border-orange-200/90 shadow-2xs hover:shadow-md hover:border-orange-400 transition-all duration-200 overflow-hidden flex flex-col justify-between group"
                >
                  {/* Dải màu trang trí phía trên voucher */}
                  <div
                    className={`h-1 w-full ${
                      isFreeship
                        ? 'bg-gradient-to-r from-emerald-500 to-teal-400'
                        : isPercent
                        ? 'bg-gradient-to-r from-purple-500 to-indigo-500'
                        : 'bg-gradient-to-r from-orange-500 to-amber-400'
                    }`}
                  />

                  <div className="p-2.5 sm:p-3 flex-1 flex flex-col justify-between space-y-1.5">
                    {/* Hàng 1: Icon + Mức giảm + Badge phân loại */}
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <div
                          className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 shadow-2xs ${
                            isFreeship
                              ? 'bg-emerald-50 text-emerald-600 border border-emerald-100'
                              : isPercent
                              ? 'bg-purple-50 text-purple-600 border border-purple-100'
                              : 'bg-orange-50 text-orange-600 border border-orange-100'
                          }`}
                        >
                          {isFreeship ? (
                            <Truck className="w-3.5 h-3.5" />
                          ) : (
                            <TicketPercent className="w-3.5 h-3.5" />
                          )}
                        </div>
                        <span className="text-xs sm:text-sm font-black text-slate-900 tracking-tight truncate">
                          {isPercent
                            ? `Giảm ${v.GiaTriGiam}%`
                            : `Giảm ${Number(v.GiaTriGiam || 0).toLocaleString('vi-VN')}đ`}
                        </span>
                      </div>
                      <span
                        className={`inline-block text-[9px] font-bold px-1.5 py-0.5 rounded-full shrink-0 ${
                          isFreeship
                            ? 'bg-emerald-50 text-emerald-700'
                            : isPercent
                            ? 'bg-purple-50 text-purple-700'
                            : 'bg-orange-50 text-orange-700'
                        }`}
                      >
                        {isFreeship ? 'Freeship' : isPercent ? 'Chiết khấu' : 'Giảm sốc'}
                      </span>
                    </div>

                    {/* Hàng 2: Điều kiện đơn tối thiểu */}
                    <div className="text-[10.5px] text-slate-500 truncate leading-tight">
                      Đơn từ <strong className="text-slate-800 font-bold">{Number(v.DonHangToiThieu || 0).toLocaleString('vi-VN')}đ</strong>
                    </div>

                    {/* Hàng 3: Mã code + Nút Lưu / Sao chép */}
                    <div className="pt-1.5 border-t border-dashed border-slate-200 flex items-center justify-between gap-1">
                      <span
                        className="text-[11px] font-mono font-extrabold text-orange-600 truncate"
                        title={v.MaCode}
                      >
                        {v.MaCode}
                      </span>

                      <button
                        type="button"
                        onClick={() => handleCopyCode(v.MaCode)}
                        className={`px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-lg font-bold text-[10px] sm:text-[11px] transition-all flex items-center gap-1 shrink-0 cursor-pointer shadow-2xs ${
                          isCopied
                            ? 'bg-emerald-600 text-white'
                            : !isAuthenticated
                            ? 'bg-orange-500 hover:bg-orange-600 text-white active:scale-95'
                            : 'bg-orange-500 hover:bg-orange-600 text-white active:scale-95'
                        }`}
                        title={!isAuthenticated ? 'Đăng nhập để nhận mã' : `Sao chép mã ${v.MaCode}`}
                      >
                        {isCopied ? (
                          <>
                            <Check className="w-3 h-3" />
                            <span>Đã lưu</span>
                          </>
                        ) : !isAuthenticated ? (
                          <>
                            <TicketPercent className="w-3 h-3" />
                            <span>Nhận</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Lưu</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
            </div>
          </div>
        </section>
      )}

      {/* 3. LƯỚI DANH MỤC TRUYỆN (U011) */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 font-display flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-orange-500" />
              Danh Mục Truyện & Sách
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">Khám phá thể loại truyện tranh bạn yêu thích</p>
          </div>
          <button
            onClick={() => setCurrentTab('productList')}
            className="text-xs font-bold text-orange-600 hover:text-orange-700 flex items-center gap-1"
          >
            Xem tất cả <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3.5">
          {categories.map((cat) => (
            <div
              key={cat.DanhMucId}
              onClick={() => {
                if (setSelectedCategoryId) setSelectedCategoryId(String(cat.DanhMucId));
                if (setSearchQuery) setSearchQuery('');
                setCurrentTab('productList');
              }}
              className="group cursor-pointer bg-white p-3 rounded-2xl border border-slate-200/80 hover:border-orange-300 hover:shadow-lg transition-all text-center flex flex-col items-center"
            >
              <div className="w-14 h-14 rounded-xl overflow-hidden mb-2.5 bg-slate-100 ring-2 ring-slate-100 group-hover:scale-105 transition-transform">
                <img
                  src={getCategoryImageUrl(cat.AnhDanhMuc, cat.TenDanhMuc)}
                  alt={cat.TenDanhMuc}
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    e.target.onerror = null;
                    e.target.src = 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=100&auto=format&fit=crop&q=80';
                  }}
                />
              </div>
              <h3 className="text-xs font-bold text-slate-800 group-hover:text-orange-600 transition-colors line-clamp-1">
                {cat.TenDanhMuc}
              </h3>
            </div>
          ))}
        </div>
      </section>

      {/* 3. FLASH SALE ĐẶC BIỆT */}
      <FlashSale
        products={flashSaleProducts}
        onSelectProduct={onSelectProduct}
        onBuyNow={onBuyNow}
        onViewAll={() => {
          if (setAdvancedFilters) setAdvancedFilters({ isPromo: true });
          if (setSelectedCategoryId) setSelectedCategoryId('');
          if (setSearchQuery) setSearchQuery('');
          setCurrentTab('productList');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      {/* 4. TRUYỆN BÁN CHẠY NHẤT (BEST SELLERS) - BỐ CỤC MASTER-DETAIL (NẠP THỂ LOẠI TỪ SERVER) */}
      <BestSellers
        products={bestSellers}
        categories={categories}
        onSelectProduct={onSelectProduct}
        onBuyNow={onBuyNow}
        onViewAll={() => {
          if (setSelectedCategoryId) setSelectedCategoryId('');
          setCurrentTab('productList');
        }}
      />

      {/* 5. TẬP TRUYỆN MỚI CẬP NHẬT (U013) - 5 TRUYỆN / HÀNG x 2 HÀNG */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-sky-500 text-white rounded-xl shadow-xs">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 font-display">
                Truyện Mới Xuất Bản (New Arrivals)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">Những tập truyện tranh vừa cập bến kho sách Bookora tuần này</p>
            </div>
          </div>
          <button
            onClick={() => setCurrentTab('productList')}
            className="text-xs font-bold text-orange-600 hover:text-orange-700 flex items-center gap-1 cursor-pointer"
          >
            Xem tất cả <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {loading ? (
          <ProductGridSkeleton count={12} className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2.5 sm:gap-3" />
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2.5 sm:gap-3">
            {newArrivals.slice(0, 12).map((p) => (
              <ProductCard
                key={p.SanPhamId}
                product={p}
                onSelectProduct={onSelectProduct}
                onBuyNow={onBuyNow}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
