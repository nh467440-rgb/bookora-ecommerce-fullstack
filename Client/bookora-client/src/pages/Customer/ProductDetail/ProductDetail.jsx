import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate, useLocation, Link } from 'react-router-dom';
import { toSlug, getProductPath } from '../../../utils/slugUtils.js';
import {
  Star,
  ShoppingCart,
  Zap,
  Truck,
  Store,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Heart,
  Share2,
  AlertTriangle,
  MessageCircle,
  Flag,
  Send,
  BookOpen,
  Plus,
  Minus,
  Sparkles,
  Info,
  MapPin
} from 'lucide-react';
import { customerApi } from '../../../services/customerApi.js';
import api from '../../../services/api.js';
import { useCart } from '../../../contexts/CartContext.jsx';
import { useAuth } from '../../../contexts/AuthContext.jsx';
import { useSystemConfig } from '../../../contexts/SystemConfigContext.jsx';
import { useShopChat } from '../../../contexts/ShopChatContext.jsx';
import ProductCard from '../components/ProductCard.jsx';
import { ProductDetailSkeleton } from '../components/CustomerSkeleton.jsx';

export default function ProductDetail({ productId, onBack, onSelectProduct, onBuyNow, onViewShop }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  const stateProductId = location.state?.productId;
  const currentParam = id || productId;

  const [product, setProduct] = useState(null);
  const [resolvedProductId, setResolvedProductId] = useState(
    stateProductId || (/^\d+$/.test(String(currentParam || '').trim()) ? Number(currentParam) : null)
  );

  const currentProductId = resolvedProductId || product?.SanPhamId || currentParam;

  const { openChatWithShop } = useShopChat();
  const [selectedImage, setSelectedImage] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(true);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportReason, setReportReason] = useState('Nội dung không phù hợp');
  const [isDescExpanded, setIsDescExpanded] = useState(false);

  // Đánh giá sản phẩm (chỉ dành cho khách đã hoàn tất mua hàng)
  const [reviewEligibility, setReviewEligibility] = useState({ canReview: false, hasPurchased: false, reason: '' });
  const [reviewFormOpen, setReviewFormOpen] = useState(false);
  const [newReviewStar, setNewReviewStar] = useState(5);
  const [newReviewContent, setNewReviewContent] = useState('');
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);

  // Báo cáo vi phạm đánh giá
  const [reportingReview, setReportingReview] = useState(null);
  const [reportReviewReason, setReportReviewReason] = useState('Nội dung vi phạm tiêu chuẩn cộng đồng');
  const [isSubmittingReport, setIsSubmittingReport] = useState(false);

  // Phân loại hàng (Shopee/Tiki Model 2 tầng)
  const [selectedGiaTri1, setSelectedGiaTri1] = useState(null);
  const [selectedGiaTri2, setSelectedGiaTri2] = useState(null);

  // Bộ lọc đánh giá theo số sao
  const [starFilter, setStarFilter] = useState(0); // 0: Tất cả, 1..5: Sao tương ứng

  const { addToCart, showToast, isWishlisted, toggleWishlist } = useCart();
  const { user } = useAuth();
  const { freeshipMin } = useSystemConfig();

  const handleBack = () => {
    if (onBack) {
      onBack();
    } else if (window.history.length > 2) {
      navigate(-1);
    } else {
      navigate('/');
    }
  };


  const handleSendReport = async () => {
    try {
      if (product?.SanPhamId) {
        await customerApi.reportProduct(product.SanPhamId, {
          userId: user?.NguoiDungId || 1,
          reason: reportReason,
          lyDo: reportReason
        });
      }
      setReportModalOpen(false);
      showToast('Đã gửi báo cáo vi phạm đến Quản trị viên để hậu kiểm và xử lý!', 'success');
    } catch (err) {
      showToast(err.message || 'Lỗi gửi báo cáo', 'error');
    }
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText(window.location.href);
    showToast('Đã sao chép liên kết sản phẩm vào bộ nhớ tạm!', 'success');
  };

  const isFavorited = isWishlisted(currentProductId);

  useEffect(() => {
    let isMounted = true;
    async function loadDetail() {
      if (!currentParam) return;
      setLoading(true);
      try {
        let finalId = stateProductId;

        // Nếu tham số là ID dạng số thuần
        if (!finalId && /^\d+$/.test(String(currentParam).trim())) {
          finalId = Number(currentParam);
        }

        // Nếu tham số là tên sản phẩm / slug dạng chữ
        if (!finalId) {
          const rawSlug = String(currentParam).trim();
          const targetSlug = toSlug(decodeURIComponent(rawSlug));
          const searchKeyword = decodeURIComponent(rawSlug).replace(/-/g, ' ');

          // Thử 1: Gọi endpoint by-slug trực tiếp từ server
          try {
            const directData = await customerApi.getProductDetail(rawSlug);
            const pData = directData?.data || directData?.Data || directData;
            if (pData && (pData.SanPhamId || pData.id)) {
              if (!isMounted) return;
              const actualData = pData.SanPhamId ? pData : (pData.data || pData);
              setProduct(actualData);
              const foundId = actualData.SanPhamId || actualData.id;
              setResolvedProductId(foundId);
              initProductDetail(actualData, foundId);
              return;
            }
          } catch (e) {
            // Fallback sang tìm kiếm
          }

          // Thử 2: Tìm kiếm sản phẩm theo từ khóa
          try {
            const searchRes = await customerApi.getProducts({ keyword: searchKeyword, limit: 30 });
            const list = Array.isArray(searchRes) ? searchRes : (searchRes?.data || searchRes?.Data || searchRes?.items || []);
            
            const matched = list.find(p => toSlug(p.TenSanPham) === targetSlug) ||
                            list.find(p => toSlug(p.TenSanPham).includes(targetSlug) || targetSlug.includes(toSlug(p.TenSanPham))) ||
                            list[0];

            if (matched) {
              finalId = matched.SanPhamId || matched.id;
            }
          } catch (e) {
            console.warn('[ProductDetail] Lỗi tìm kiếm slug:', e);
          }
        }

        if (!finalId) {
          if (!isMounted) return;
          setProduct(null);
          setLoading(false);
          return;
        }

        setResolvedProductId(finalId);
        const data = await customerApi.getProductDetail(finalId);
        if (!isMounted) return;
        setProduct(data);
        initProductDetail(data, finalId);
      } catch (err) {
        console.error('Lỗi tải chi tiết truyện:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    function initProductDetail(data, activeId) {
      if (data.HinhAnh && data.HinhAnh.length > 0) {
        setSelectedImage(data.HinhAnh[0].DuongDanAnh);
      } else {
        setSelectedImage(data.HinhAnhChinh);
      }
      setQuantity(1);
      setSelectedGiaTri1(null);
      setSelectedGiaTri2(null);
      setStarFilter(0);
      setIsDescExpanded(false);

      const pId = activeId || data?.SanPhamId;
      if (pId) {
        api.get(`/reviews/eligibility/${pId}`, { userId: user?.NguoiDungId || 1 })
          .then(res => {
            if (!isMounted) return;
            const el = res?.data || res || {};
            setReviewEligibility(el);
          })
          .catch(() => {});
      }
    }

    loadDetail();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return () => { isMounted = false; };
  }, [currentParam, stateProductId, user]);

  const handleToggleWishlist = async () => {
    if (toggleWishlist && product) {
      await toggleWishlist(currentProductId, product);
    }
  };

  // Mở Chat trực tiếp 1-1 với Shop (Kèm thẻ sản phẩm đang xem)
  const handleOpenShopChat = () => {
    openChatWithShop(shop, product);
  };

  // Gửi Đánh Giá Sản Phẩm (Dành riêng cho khách đã nhận hàng)
  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (!newReviewContent.trim()) {
      showToast('Vui lòng nhập nội dung đánh giá của bạn', 'warning');
      return;
    }
    setIsSubmittingReview(true);
    try {
      const payload = {
        SanPhamId: Number(currentProductId),
        UserId: user?.NguoiDungId || 1,
        ChiTietDonHangId: reviewEligibility?.chiTietDonHangId,
        SoSao: newReviewStar,
        NoiDung: newReviewContent.trim()
      };
      const res = await api.post('/reviews', payload);
      showToast('Cảm ơn bạn đã gửi đánh giá sản phẩm thành công!', 'success');
      setReviewFormOpen(false);
      setNewReviewContent('');
      setProduct(prev => ({
        ...prev,
        DanhGia: [{
          DanhGiaId: res?.data?.DanhGiaId || res?.DanhGiaId || Date.now(),
          TenNguoiDung: user?.HoTen || 'Bạn đọc Bookora',
          AnhDaiDien: user?.AnhDaiDien,
          SoSao: newReviewStar,
          NoiDung: newReviewContent.trim(),
          NgayTao: new Date().toISOString()
        }, ...(prev?.DanhGia || [])]
      }));
      setReviewEligibility(prev => ({
        ...prev,
        canReview: false,
        reason: 'Bạn đã hoàn tất đánh giá sản phẩm này.'
      }));
    } catch (err) {
      showToast(err.message || 'Không thể gửi đánh giá', 'error');
    } finally {
      setIsSubmittingReview(false);
    }
  };

  // Gửi Báo Cáo Vi Phạm Đánh Giá
  const handleSendReviewReport = async () => {
    if (!reportingReview) return;
    setIsSubmittingReport(true);
    try {
      await api.post(`/reviews/${reportingReview.DanhGiaId}/report`, {
        LyDo: reportReviewReason
      });
      showToast('Báo cáo đánh giá đã được gửi thành công tới Quản trị viên để kiểm duyệt!', 'success');
      setReportingReview(null);
      setReportReviewReason('Nội dung vi phạm tiêu chuẩn cộng đồng');
    } catch (err) {
      showToast(err.message || 'Lỗi gửi báo cáo vi phạm', 'error');
    } finally {
      setIsSubmittingReport(false);
    }
  };

  // Biến thể / Phân loại hàng (Shopee/Tiki Model 2 tầng)
  const variants = useMemo(() => {
    const raw = product?.BienTheSanPhams || product?.bienTheSanPhams || [];
    return raw.filter(v => v.TrangThai !== 'KhongBan' && v.trangThai !== 'KhongBan');
  }, [product]);
  const hasVariants = variants.length > 0;

  const group1Name = product?.TenNhomPhanLoai1 || product?.tenNhomPhanLoai1 || 'Tình trạng';
  const group1Options = useMemo(() => [...new Set(variants.map(v => v.GiaTri1 || v.giaTri1).filter(Boolean))], [variants]);

  const group2Name = product?.TenNhomPhanLoai2 || product?.tenNhomPhanLoai2 || 'Tập truyện';
  const group2Options = useMemo(() => [...new Set(variants.map(v => v.GiaTri2 || v.giaTri2).filter(Boolean))], [variants]);

  // Biến thể khớp với lựa chọn hiện tại
  const selectedVariant = useMemo(() => {
    if (!hasVariants) return null;
    if (!selectedGiaTri1) return null;
    if (group2Options.length > 0 && !selectedGiaTri2) return null;

    return variants.find(v => {
      const match1 = (v.GiaTri1 || v.giaTri1) === selectedGiaTri1;
      const match2 = group2Options.length === 0 || (v.GiaTri2 || v.giaTri2 || null) === (selectedGiaTri2 || null);
      return match1 && match2;
    }) || null;
  }, [hasVariants, variants, selectedGiaTri1, selectedGiaTri2, group2Options]);

  // Ghi chú tình trạng sách cũ (lấy từ biến thể đang chọn hoặc từ tình trạng khối đã chọn)
  const currentConditionNote = useMemo(() => {
    if (selectedVariant?.GhiChuTinhTrang) return selectedVariant.GhiChuTinhTrang;
    if (selectedGiaTri1) {
      const match = variants.find(v => (v.GiaTri1 || v.giaTri1) === selectedGiaTri1 && (v.GhiChuTinhTrang || v.ghiChuTinhTrang));
      if (match?.GhiChuTinhTrang || match?.ghiChuTinhTrang) {
        return match.GhiChuTinhTrang || match.ghiChuTinhTrang;
      }
      if (selectedGiaTri1.toLowerCase().includes('cũ') && product?.GhiChuTinhTrang) {
        return product.GhiChuTinhTrang;
      }
    }
    return null;
  }, [selectedVariant, selectedGiaTri1, variants, product]);

  // Đồng bộ ảnh bìa khi chọn biến thể có ảnh riêng
  useEffect(() => {
    if (selectedVariant?.HinhAnh) {
      setSelectedImage(selectedVariant.HinhAnh);
    }
  }, [selectedVariant]);

  // Tính giá & tồn kho
  let currentPrice = product?.GiaKhuyenMai || product?.Gia || 0;
  let originalPrice = product?.Gia || currentPrice;
  let hasDiscount = product?.GiaKhuyenMai && product?.GiaKhuyenMai < product?.Gia;
  let availableStock = product?.SoLuongTon || 0;
  let isOutOfStock = availableStock <= 0;
  let priceRangeText = null;

  if (hasVariants) {
    const validPrices = variants.map(v => v.GiaKhuyenMai || v.Gia || 0).filter(p => p > 0);
    const minP = validPrices.length > 0 ? Math.min(...validPrices) : 0;
    const maxP = validPrices.length > 0 ? Math.max(...validPrices) : 0;
    priceRangeText = minP === maxP ? `${minP.toLocaleString('vi-VN')}₫` : `${minP.toLocaleString('vi-VN')}₫ - ${maxP.toLocaleString('vi-VN')}₫`;

    if (selectedVariant) {
      currentPrice = selectedVariant.GiaKhuyenMai || selectedVariant.Gia || 0;
      originalPrice = selectedVariant.Gia || currentPrice;
      hasDiscount = selectedVariant.GiaKhuyenMai && selectedVariant.GiaKhuyenMai < selectedVariant.Gia;
      availableStock = selectedVariant.SoLuongTon ?? 0;
      isOutOfStock = availableStock <= 0;
    } else {
      availableStock = variants.reduce((sum, v) => sum + (v.SoLuongTon ?? 0), 0);
      isOutOfStock = availableStock <= 0;
    }
  }

  const discountPercent = hasDiscount && originalPrice > 0
    ? Math.round(((originalPrice - currentPrice) / originalPrice) * 100)
    : 0;

  // Xử lý giỏ hàng & mua ngay
  const handleAddToCart = () => {
    if (!product || isOutOfStock) return;
    if (hasVariants && !selectedVariant) {
      showToast(`Vui lòng chọn phân loại hàng (${group1Name}${group2Options.length > 0 ? ' & ' + group2Name : ''})!`, 'info');
      return;
    }
    addToCart(
      product.SanPhamId, 
      quantity, 
      product, 
      selectedVariant?.BienTheId || null, 
      selectedVariant ? {
        BienTheId: selectedVariant.BienTheId,
        Gia: selectedVariant.Gia,
        GiaKhuyenMai: selectedVariant.GiaKhuyenMai,
        HinhAnh: selectedVariant.HinhAnh,
        TenBienThe: `${group1Name}: ${selectedVariant.GiaTri1 || selectedVariant.giaTri1}${selectedVariant.GiaTri2 ? ' - ' + selectedVariant.GiaTri2 : ''}`
      } : null
    );
  };

  const handleBuyNowClick = () => {
    if (!product || isOutOfStock) return;
    if (hasVariants && !selectedVariant) {
      showToast(`Vui lòng chọn phân loại hàng (${group1Name}${group2Options.length > 0 ? ' & ' + group2Name : ''})!`, 'info');
      return;
    }
    if (onBuyNow) {
      const augmentedProduct = {
        ...product,
        BienTheId: selectedVariant?.BienTheId || null,
        Gia: selectedVariant?.Gia || product.Gia,
        GiaKhuyenMai: selectedVariant?.GiaKhuyenMai || product.GiaKhuyenMai,
        TenBienThe: selectedVariant ? `${group1Name}: ${selectedVariant.GiaTri1 || selectedVariant.giaTri1}${selectedVariant.GiaTri2 ? ' - ' + selectedVariant.GiaTri2 : ''}` : null,
        SelectedVariant: selectedVariant
      };
      onBuyNow(augmentedProduct, quantity, selectedVariant);
    }
  };

  // Tính toán chỉ số đánh giá THẬT từ CSDL
  const reviews = useMemo(() => product?.DanhGia || [], [product]);
  const totalReviews = reviews.length;
  const avgRating = useMemo(() => {
    if (totalReviews === 0) return 0;
    const sum = reviews.reduce((acc, r) => acc + (r.SoSao || 5), 0);
    return Math.round((sum / totalReviews) * 10) / 10;
  }, [reviews, totalReviews]);

  const count5 = useMemo(() => reviews.filter(r => r.SoSao === 5).length, [reviews]);
  const count4 = useMemo(() => reviews.filter(r => r.SoSao === 4).length, [reviews]);
  const count3 = useMemo(() => reviews.filter(r => r.SoSao === 3).length, [reviews]);
  const count2 = useMemo(() => reviews.filter(r => r.SoSao === 2).length, [reviews]);
  const count1 = useMemo(() => reviews.filter(r => r.SoSao === 1).length, [reviews]);

  const filteredReviews = useMemo(() => {
    if (starFilter === 0) return reviews;
    return reviews.filter(r => r.SoSao === starFilter);
  }, [reviews, starFilter]);

  // Thông tin Gian Hàng
  const shop = useMemo(() => {
    const sId = product?.CuaHang?.CuaHangId || product?.CuaHangId;
    return product?.CuaHang || {
      CuaHangId: sId,
      TenCuaHang: product?.TenCuaHang || (sId ? `Gian Hàng #${sId}` : 'Gian Hàng Bookora'),
      Logo: null,
      TinhThanh: product?.TinhThanh || 'Việt Nam',
      DiaChi: 'Việt Nam',
      TongSanPham: 1,
      TongDanhGia: 0,
      DiemDanhGia: 0.0
    };
  }, [product]);

  // Danh sách Top sản phẩm nổi bật / liên quan
  const topProductsList = useMemo(() => {
    if (product?.TopSanPhamShop && product.TopSanPhamShop.length > 0) {
      return product.TopSanPhamShop;
    }
    return product?.TruyenLienQuan || [];
  }, [product]);

  if (loading) {
    return (
      <div className="-mt-3 sm:-mt-4 space-y-3 pb-16 max-w-7xl mx-auto px-2 sm:px-4">
        <ProductDetailSkeleton />
      </div>
    );
  }

  if (!product) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center max-w-lg mx-auto my-12 space-y-4 shadow-sm">
        <BookOpen className="w-12 h-12 text-slate-300 mx-auto" />
        <h3 className="text-base font-bold text-slate-800">Không tìm thấy thông tin tác phẩm</h3>
        <p className="text-xs text-slate-500">Sản phẩm có thể đã ngừng kinh doanh hoặc đường dẫn không chính xác.</p>
        <button
          onClick={handleBack}
          className="px-5 py-2.5 bg-[#ee4d2d] hover:bg-[#d73211] text-white rounded-xl text-xs font-bold transition-all shadow-md cursor-pointer"
        >
          Quay lại kho sách
        </button>
      </div>
    );
  }

  const isLongDesc = (product.MoTa || '').length > 350;

  return (
    <div className="-mt-3 sm:-mt-4 pb-16 max-w-7xl mx-auto px-2 sm:px-4">
      {/* Breadcrumb Navigation Bar */}
      <div className="flex items-center text-xs text-slate-500 flex-wrap gap-1.5 mb-3">
        <Link to="/" className="hover:text-orange-600 transition-colors">Bookora</Link>
        <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
        <span className="text-slate-700 font-medium">{product.TenDanhMuc || 'Manga'}</span>
        {product.BoTruyen?.TenBo && (
          <>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-slate-700 font-medium">{product.BoTruyen.TenBo}</span>
          </>
        )}
        <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
        <span className="text-slate-900 font-bold line-clamp-1 max-w-xs">{product.TenSanPham}</span>
      </div>

      <div className="space-y-6">
        {/* ============================================================== */}
        {/* BỐ CỤC 3 CỘT CHUẨN TIKI (ẢNH - NỘI DUNG CHÍNH - BUY BOX & SHOP) */}
        {/* ============================================================== */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
        {/* ------------------------------------------------------------ */}
        {/* CỘT 1 (TRÁI): KHUNG ẢNH & TÓM TẮT ĐIỂM NỔI BẬT */}
        {/* ------------------------------------------------------------ */}
        <div className="md:col-span-5 lg:col-span-4 xl:col-span-3 bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs space-y-3.5 lg:sticky lg:top-20">
          {/* Khung ảnh chính lớn */}
          <div className="relative aspect-[3/4] sm:aspect-square rounded-xl overflow-hidden bg-slate-50 border border-slate-200 flex items-center justify-center">
            {hasDiscount && (
              <span className="absolute top-2.5 left-2.5 z-10 px-2 py-0.5 rounded bg-[#ee4d2d] text-white text-xs font-black uppercase tracking-wider shadow-sm">
                -{discountPercent}%
              </span>
            )}
            {isOutOfStock && (
              <span className="absolute top-2.5 right-2.5 z-10 px-2.5 py-1 rounded bg-slate-900/90 backdrop-blur-2xs text-white text-xs font-bold shadow-md">
                Tạm hết hàng
              </span>
            )}
            <img
              src={selectedImage || product.HinhAnhChinh || 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=500&auto=format&fit=crop&q=80'}
              alt={product.TenSanPham}
              className="w-full h-full object-contain p-2 transition-all duration-300"
            />
          </div>

          {/* Dải Thumbnails nhỏ bên dưới */}
          {product.HinhAnh && product.HinhAnh.length > 1 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
              {product.HinhAnh.map((img) => (
                <button
                  key={img.HinhAnhId}
                  type="button"
                  onClick={() => setSelectedImage(img.DuongDanAnh)}
                  onMouseEnter={() => setSelectedImage(img.DuongDanAnh)}
                  className={`w-13 h-13 rounded-lg overflow-hidden border-2 flex-shrink-0 transition-all cursor-pointer bg-slate-50 ${
                    selectedImage === img.DuongDanAnh
                      ? 'border-[#ee4d2d] scale-105 shadow-sm ring-1 ring-orange-300'
                      : 'border-slate-200 opacity-70 hover:opacity-100 hover:border-slate-400'
                  }`}
                >
                  <img src={img.DuongDanAnh} alt="" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}

          {/* Hàng nút icon phụ: Chia sẻ, Yêu thích, Báo cáo */}
          <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs text-slate-500">
            <button
              type="button"
              onClick={handleCopyLink}
              className="flex items-center gap-1.5 hover:text-[#ee4d2d] transition-colors cursor-pointer"
            >
              <Share2 className="w-4 h-4 text-slate-400" />
              <span>Chia sẻ</span>
            </button>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleToggleWishlist}
                className={`flex items-center gap-1.5 transition-colors cursor-pointer ${
                  isFavorited ? 'text-rose-600 font-bold' : 'hover:text-rose-500'
                }`}
              >
                <Heart className={`w-4 h-4 ${isFavorited ? 'fill-rose-500 text-rose-500' : 'text-slate-400'}`} />
                <span>{isFavorited ? 'Đã thích' : 'Yêu thích'}</span>
              </button>

              <button
                type="button"
                onClick={() => setReportModalOpen(true)}
                className="flex items-center gap-1 hover:text-rose-600 transition-colors cursor-pointer text-slate-400"
                title="Báo cáo vi phạm"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span className="text-[11px]">Báo cáo</span>
              </button>
            </div>
          </div>

          {/* Khối tóm tắt điểm nổi bật có sẵn (Tác giả, NXB, Tình trạng, Phiên bản) */}
          <div className="bg-slate-50/90 rounded-xl p-3 border border-slate-200/70 text-xs space-y-1.5">
            <span className="text-[11px] font-bold text-slate-700 block uppercase tracking-wider">
              Đặc Điểm Nổi Bật
            </span>
            {product.TacGia && (
              <div className="flex items-center justify-between text-slate-600">
                <span className="text-slate-400">Tác giả:</span>
                <strong className="text-slate-800 font-medium">{product.TacGia}</strong>
              </div>
            )}
            {product.NhaXuatBan && (
              <div className="flex items-center justify-between text-slate-600">
                <span className="text-slate-400">Nhà xuất bản:</span>
                <strong className="text-slate-800 font-medium">{product.NhaXuatBan}</strong>
              </div>
            )}
            {product.HinhThuc && (
              <div className="flex items-center justify-between text-slate-600">
                <span className="text-slate-400">Hình thức:</span>
                <strong className="text-slate-800 font-medium">{product.HinhThuc}</strong>
              </div>
            )}
            {product.TinhTrang && (
              <div className="flex items-center justify-between text-slate-600">
                <span className="text-slate-400">Tình trạng:</span>
                <strong className="text-slate-800 font-medium">{product.TinhTrang}</strong>
              </div>
            )}
          </div>
        </div>

        {/* ------------------------------------------------------------ */}
        {/* CỘT 2 (GIỮA): TOÀN BỘ NỘI DUNG SẢN PHẨM, CHI TIẾT & MÔ TẢ & ĐÁNH GIÁ */}
        {/* ------------------------------------------------------------ */}
        <div className="md:col-span-7 lg:col-span-5 xl:col-span-6 space-y-5">
          {/* 2.1 THÔNG TIN CỐT LÕI, GIÁ, VẬN CHUYỂN & BIẾN THỂ */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-2xs space-y-4">
            <div>
              {/* Tag Danh mục & Hình thức */}
              <div className="flex items-center gap-2 mb-2 flex-wrap">
                <span className="text-xs font-bold text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded">
                  {product.TenDanhMuc || 'Manga'}
                </span>
                {product.HinhThuc && (
                  <span className="text-xs font-semibold text-sky-700 bg-sky-50 px-2 py-0.5 rounded">
                    {product.HinhThuc}
                  </span>
                )}
              </div>

              {/* Tên sản phẩm */}
              <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 leading-snug">
                {product.TenSanPham}
              </h1>

              {/* Hàng chỉ số thật: Sao đánh giá & Lượt bán */}
              <div className="mt-2.5 flex items-center gap-4 text-xs text-slate-500 flex-wrap divide-x divide-slate-200">
                <div className="flex items-center gap-1.5">
                  <span className={`font-extrabold underline text-sm ${totalReviews > 0 ? 'text-orange-600' : 'text-slate-400'}`}>
                    {totalReviews > 0 ? avgRating.toFixed(1) : '0.0'}
                  </span>
                  <div className="flex items-center">
                    {[...Array(5)].map((_, i) => (
                      <Star
                        key={i}
                        className={`w-3.5 h-3.5 ${totalReviews > 0 && i < Math.round(avgRating) ? 'fill-amber-400 text-amber-400' : 'text-slate-200 fill-slate-200'}`}
                      />
                    ))}
                  </div>
                  {totalReviews === 0 && (
                    <span className="text-slate-400 italic text-xs ml-1">(Chưa có đánh giá)</span>
                  )}
                </div>

                <div className="pl-4">
                  <span className="font-bold text-slate-800 text-sm mr-1">{totalReviews}</span>
                  <span className="text-slate-500">Đánh Giá</span>
                </div>

                <div className="pl-4">
                  <span className="font-bold text-slate-800 text-sm mr-1">{product.SoLuongDaBan || 0}</span>
                  <span className="text-slate-500">Đã Bán</span>
                </div>
              </div>
            </div>

            {/* KHỐI GIÁ */}
            <div className="p-4 rounded-xl bg-slate-50/90 border border-slate-200/80 flex items-baseline gap-3 flex-wrap">
              {hasDiscount && (
                <span className="text-sm text-slate-400 line-through">
                  {originalPrice.toLocaleString('vi-VN')}₫
                </span>
              )}
              <span className="text-2xl sm:text-3xl font-black text-[#ee4d2d]">
                {hasVariants && !selectedVariant && priceRangeText
                  ? priceRangeText
                  : `${currentPrice.toLocaleString('vi-VN')}₫`}
              </span>
              {hasDiscount && (
                <span className="px-2 py-0.5 rounded bg-[#ee4d2d] text-white text-xs font-black uppercase tracking-wider">
                  -{discountPercent}% GIẢM
                </span>
              )}
              {hasVariants && !selectedVariant && (
                <span className="text-xs text-orange-800 bg-orange-100 px-2 py-0.5 rounded font-medium">
                  Khoảng giá phân loại
                </span>
              )}
            </div>

            {/* DÒNG VẬN CHUYỂN & GỬI TỪ */}
            <div className="space-y-2 py-2.5 border-y border-slate-100 text-xs">
              <div className="flex items-start gap-3">
                <span className="w-20 text-slate-500 shrink-0 font-medium">Vận chuyển:</span>
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 font-medium text-slate-800">
                    <Truck className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Miễn phí vận chuyển cho đơn từ {freeshipMin.toLocaleString('vi-VN')}₫</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-slate-500">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>Gửi từ: <strong className="text-slate-700">{shop.TinhThanh || product.TinhThanh || 'Kho hàng Bookora'}</strong></span>
                  </div>
                </div>
              </div>
            </div>

            {/* KHỐI CHỌN BIẾN THỂ / PHIÊN BẢN VÀ TÌNH TRẠNG SÁCH */}
            {hasVariants ? (
              <div className="space-y-3 pt-1">
                {/* Nhóm 1 */}
                <div className="flex items-start gap-3">
                  <span className="w-20 text-slate-500 shrink-0 pt-1 text-xs font-medium">{group1Name}:</span>
                  <div className="flex flex-wrap gap-2 flex-1">
                    {group1Options.map((opt) => {
                      const isSelected = selectedGiaTri1 === opt;
                      let isOptOutOfStock = false;
                      let isOptUnavailable = false;

                      if (selectedGiaTri2) {
                        const targetV = variants.find(v => (v.GiaTri1 || v.giaTri1) === opt && (v.GiaTri2 || v.giaTri2) === selectedGiaTri2);
                        if (!targetV) {
                          isOptUnavailable = true;
                        } else if ((targetV.SoLuongTon ?? 0) <= 0) {
                          isOptOutOfStock = true;
                        }
                      } else {
                        const related = variants.filter(v => (v.GiaTri1 || v.giaTri1) === opt);
                        if (related.length === 0) {
                          isOptUnavailable = true;
                        } else if (related.every(v => (v.SoLuongTon ?? 0) <= 0)) {
                          isOptOutOfStock = true;
                        }
                      }

                      const isDisabled = isOptUnavailable || isOptOutOfStock;

                      return (
                        <button
                          key={opt}
                          type="button"
                          disabled={isDisabled}
                          onClick={() => setSelectedGiaTri1(isSelected ? null : opt)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
                            isSelected
                              ? 'bg-orange-50 text-[#ee4d2d] border-[#ee4d2d] ring-1 ring-[#ee4d2d] shadow-2xs'
                              : isDisabled
                              ? 'bg-slate-100 text-slate-400 border-slate-200 opacity-60 cursor-not-allowed line-through'
                              : 'bg-white hover:border-orange-400 text-slate-700 border-slate-200'
                          }`}
                        >
                          {opt}
                          {isOptUnavailable && <span className="ml-1 text-[10px] text-slate-400 no-underline font-normal">(Không có)</span>}
                          {!isOptUnavailable && isOptOutOfStock && <span className="ml-1 text-[10px] text-rose-500 no-underline font-normal">(Hết)</span>}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Nhóm 2 (nếu có) */}
                {group2Options.length > 0 && (
                  <div className="flex items-start gap-3">
                    <span className="w-20 text-slate-500 shrink-0 pt-1 text-xs font-medium">{group2Name}:</span>
                    <div className="flex flex-wrap gap-2 flex-1">
                      {group2Options.map((opt) => {
                        const isSelected = selectedGiaTri2 === opt;
                        let isOptOutOfStock = false;
                        let isOptUnavailable = false;

                        if (selectedGiaTri1) {
                          const targetV = variants.find(v => (v.GiaTri1 || v.giaTri1) === selectedGiaTri1 && (v.GiaTri2 || v.giaTri2) === opt);
                          if (!targetV) {
                            isOptUnavailable = true;
                          } else if ((targetV.SoLuongTon ?? 0) <= 0) {
                            isOptOutOfStock = true;
                          }
                        } else {
                          const related = variants.filter(v => (v.GiaTri2 || v.giaTri2) === opt);
                          if (related.length === 0) {
                            isOptUnavailable = true;
                          } else if (related.every(v => (v.SoLuongTon ?? 0) <= 0)) {
                            isOptOutOfStock = true;
                          }
                        }

                        const isDisabled = isOptUnavailable || isOptOutOfStock;

                        return (
                          <button
                            key={opt}
                            type="button"
                            disabled={isDisabled}
                            onClick={() => setSelectedGiaTri2(isSelected ? null : opt)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
                              isSelected
                                ? 'bg-orange-50 text-[#ee4d2d] border-[#ee4d2d] ring-1 ring-[#ee4d2d] shadow-2xs'
                                : isDisabled
                                ? 'bg-slate-100 text-slate-400 border-slate-200 opacity-60 cursor-not-allowed line-through'
                                : 'bg-white hover:border-orange-400 text-slate-700 border-slate-200'
                            }`}
                          >
                            {opt}
                            {isOptUnavailable && <span className="ml-1 text-[10px] text-slate-400 no-underline font-normal">(Không có)</span>}
                            {!isOptUnavailable && isOptOutOfStock && <span className="ml-1 text-[10px] text-rose-500 no-underline font-normal">(Hết)</span>}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Ghi chú tình trạng cuốn này (nếu có) */}
                {currentConditionNote && (
                  <div className="p-2.5 rounded-xl bg-amber-50/90 border border-amber-200 text-amber-900 flex items-start gap-2 mt-2 animate-in fade-in">
                    <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold text-amber-800">Ghi chú tình trạng sách cũ: </span>
                      <span>{currentConditionNote}</span>
                    </div>
                  </div>
                )}

                {/* Thông tin chi tiết biến thể đang chọn */}
                {selectedVariant && (
                  <div className="pt-2 text-xs border-t border-dashed border-slate-200 mt-2 flex items-center gap-4 text-slate-500 text-[11px] flex-wrap">
                    {selectedVariant.SKU && (
                      <span>Mã SKU: <strong className="text-slate-700 font-mono">{selectedVariant.SKU}</strong></span>
                    )}
                    {selectedVariant.ISBN && (
                      <span>Mã ISBN: <strong className="text-slate-700 font-mono">{selectedVariant.ISBN}</strong></span>
                    )}
                    <span>Tồn kho hiện có: <strong className="text-slate-800">{selectedVariant.SoLuongTon ?? 0} cuốn</strong></span>
                  </div>
                )}
              </div>
            ) : (
              /* Sản phẩm đơn */
              <div className="flex items-center gap-3 text-xs">
                <span className="w-20 text-slate-500 shrink-0 font-medium">Phiên bản:</span>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2.5 py-1 bg-slate-100 border border-slate-200 rounded-md text-slate-800 font-semibold">
                    {product.PhienBan || 'Bản thường'}
                  </span>
                  <span className="text-slate-500">
                    Tình trạng: <strong className="text-slate-700">{product.TinhTrang || 'Mới 100%'}</strong>
                  </span>
                  {product.GhiChuTinhTrang && (
                    <span className="text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                      {product.GhiChuTinhTrang}
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* 1. THÔNG TIN XUẤT BẢN & BỘ TRUYỆN (SERIES) */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-2xs space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900 flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#ee4d2d]" />
                <span>1. Thông Tin Xuất Bản & Bộ Truyện (Series)</span>
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Thông tin xuất bản chi tiết hiển thị trực quan cho Người Mua trên sàn Bookora
              </p>
            </div>

            <div className="divide-y divide-slate-100 text-xs sm:text-sm">
              {/* 1. Tên tựa truyện đầy đủ */}
              <div className="py-2.5 flex items-start">
                <span className="w-44 sm:w-56 text-slate-500 shrink-0 font-medium">Tên tựa truyện đầy đủ *</span>
                <span className="text-slate-900 font-bold">{product.TenSanPham || 'Đang cập nhật'}</span>
              </div>

              {/* 2. Thể loại truyện (Danh mục sàn) */}
              <div className="py-2.5 flex items-start">
                <span className="w-44 sm:w-56 text-slate-500 shrink-0 font-medium">Thể loại truyện (Danh mục sàn) *</span>
                <span className="text-[#ee4d2d] font-semibold bg-orange-50 px-2.5 py-0.5 rounded border border-orange-200/80">
                  {product.TenDanhMuc || 'Manga Shonen'}
                </span>
              </div>

              {/* 3. Tác giả / Họa sĩ sáng tác */}
              <div className="py-2.5 flex items-start">
                <span className="w-44 sm:w-56 text-slate-500 shrink-0 font-medium">Tác giả / Họa sĩ sáng tác</span>
                <span className="text-slate-800 font-medium">{product.TacGia || 'Đang cập nhật'}</span>
              </div>

              {/* 4. Nhà xuất bản */}
              <div className="py-2.5 flex items-start">
                <span className="w-44 sm:w-56 text-slate-500 shrink-0 font-medium">Nhà xuất bản</span>
                <span className="text-slate-800 font-medium">{product.NhaXuatBan || 'Đang cập nhật'}</span>
              </div>

              {/* 5. Hình thức bìa sách */}
              <div className="py-2.5 flex items-start">
                <span className="w-44 sm:w-56 text-slate-500 shrink-0 font-medium">Hình thức bìa sách</span>
                <span className="text-slate-800 font-medium">{product.HinhThuc || 'Bìa mềm (Phổ thông)'}</span>
              </div>

              {/* 6. Số trang */}
              <div className="py-2.5 flex items-start">
                <span className="w-44 sm:w-56 text-slate-500 shrink-0 font-medium">Số trang</span>
                <span className="text-slate-800 font-medium">{product.SoTrang ? `${product.SoTrang} trang` : 'Đang cập nhật'}</span>
              </div>

              {/* 7. Năm XB */}
              <div className="py-2.5 flex items-start">
                <span className="w-44 sm:w-56 text-slate-500 shrink-0 font-medium">Năm XB</span>
                <span className="text-slate-800 font-medium">{product.NamXuatBan || 'Đang cập nhật'}</span>
              </div>

              {/* 8. Ngôn ngữ tác phẩm */}
              <div className="py-2.5 flex items-start">
                <span className="w-44 sm:w-56 text-slate-500 shrink-0 font-medium">Ngôn ngữ tác phẩm</span>
                <span className="text-slate-800 font-medium">{product.NgonNgu || 'Tiếng Việt (Bản dịch chính thức)'}</span>
              </div>

              {/* 9. Mã ISBN */}
              <div className="py-2.5 flex items-start">
                <span className="w-44 sm:w-56 text-slate-500 shrink-0 font-medium">Mã ISBN</span>
                <span className="text-slate-800 font-mono font-medium">{product.ISBN || 'Đang cập nhật'}</span>
              </div>

              {/* 10. Độ tuổi */}
              <div className="py-2.5 flex items-start">
                <span className="w-44 sm:w-56 text-slate-500 shrink-0 font-medium">Độ tuổi</span>
                <span className="inline-flex items-center px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                  {product.DoTuoi || '13+ (Thiếu niên)'}
                </span>
              </div>

              {/* Kho hàng */}
              <div className="py-2.5 flex items-start">
                <span className="w-44 sm:w-56 text-slate-500 shrink-0 font-medium">Kho hàng</span>
                <span className="text-slate-800 font-semibold">{availableStock} cuốn</span>
              </div>

              {/* Gửi từ */}
              <div className="py-2.5 flex items-start">
                <span className="w-44 sm:w-56 text-slate-500 shrink-0 font-medium">Gửi từ</span>
                <span className="text-slate-800 font-medium">{shop.TinhThanh || product.TinhThanh || 'Kho hàng Bookora'}</span>
              </div>
            </div>
          </div>

          {/* 2.3 MÔ TẢ SẢN PHẨM (CÓ NÚT XEM THÊM / THU GỌN CHUẨN TIKI) */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-2xs space-y-4">
            <div className="bg-slate-50 p-3 rounded-xl text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#ee4d2d]" />
              <span>Mô Tả Sản Phẩm</span>
            </div>

            <div className="relative">
              <div
                className={`text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-line px-1 transition-all ${
                  isLongDesc && !isDescExpanded ? 'max-h-48 overflow-hidden' : ''
                }`}
              >
                {product.MoTa || 'Tác phẩm đang được cập nhật thông tin mô tả chi tiết.'}
              </div>

              {/* Gradient che mờ khi chưa mở rộng */}
              {isLongDesc && !isDescExpanded && (
                <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-white to-transparent pointer-events-none" />
              )}
            </div>

            {/* Nút Xem thêm / Thu gọn */}
            {isLongDesc && (
              <div className="text-center pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsDescExpanded(!isDescExpanded)}
                  className="px-4 py-1.5 text-xs font-bold text-[#ee4d2d] hover:text-[#d73211] bg-orange-50 hover:bg-orange-100 rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1"
                >
                  {isDescExpanded ? (
                    <>
                      <span>Thu gọn nội dung</span>
                      <ChevronUp className="w-3.5 h-3.5" />
                    </>
                  ) : (
                    <>
                      <span>Xem thêm nội dung</span>
                      <ChevronDown className="w-3.5 h-3.5" />
                    </>
                  )}
                </button>
              </div>
            )}
          </div>

          {/* 2.4 ĐÁNH GIÁ SẢN PHẨM & HỎI ĐÁP */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-2xs space-y-5">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Star className="w-5 h-5 text-amber-500 fill-amber-500" />
              <span>ĐÁNH GIÁ SẢN PHẨM</span>
            </h3>

            {/* Banner tổng quan điểm sao & bộ lọc sao */}
            <div className="p-4 sm:p-5 rounded-xl bg-[#fffbf8] border border-[#f9ede5] flex flex-col md:flex-row items-center gap-6">
              {/* Điểm trung bình */}
              <div className="text-center md:text-left shrink-0 md:pr-6 md:border-r border-[#f9ede5]">
                <div className="flex items-baseline justify-center md:justify-start gap-1">
                  <span className={`text-3xl sm:text-4xl font-black ${totalReviews > 0 ? 'text-[#ee4d2d]' : 'text-slate-400'}`}>
                    {totalReviews > 0 ? avgRating.toFixed(1) : '0.0'}
                  </span>
                  <span className="text-sm font-semibold text-slate-400">/ 5</span>
                </div>
                <div className="flex items-center justify-center md:justify-start mt-1">
                  {[...Array(5)].map((_, i) => (
                    <Star
                      key={i}
                      className={`w-3.5 h-3.5 ${totalReviews > 0 && i < Math.round(avgRating) ? 'fill-amber-400 text-amber-400' : 'text-slate-200 fill-slate-200'}`}
                    />
                  ))}
                </div>
                <span className="text-xs text-slate-500 block mt-1">
                  {totalReviews} đánh giá thực tế
                </span>
              </div>

              {/* Các nút lọc theo số sao */}
              <div className="flex flex-wrap items-center gap-2 flex-1">
                {[
                  { label: `Tất Cả (${totalReviews})`, val: 0 },
                  { label: `5 Sao (${count5})`, val: 5 },
                  { label: `4 Sao (${count4})`, val: 4 },
                  { label: `3 Sao (${count3})`, val: 3 },
                  { label: `2 Sao (${count2})`, val: 2 },
                  { label: `1 Sao (${count1})`, val: 1 }
                ].map((f) => (
                  <button
                    key={f.val}
                    type="button"
                    onClick={() => setStarFilter(f.val)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
                      starFilter === f.val
                        ? 'bg-white text-[#ee4d2d] border-[#ee4d2d] shadow-2xs'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Danh sách đánh giá thực tế */}
            <div className="space-y-4 divide-y divide-slate-100">
              {filteredReviews.length === 0 ? (
                <div className="py-8 text-center text-slate-400 text-xs">
                  {totalReviews === 0
                    ? 'Chưa có đánh giá nào cho sản phẩm này.'
                    : `Không có đánh giá nào cho mức ${starFilter} sao.`}
                </div>
              ) : (
                filteredReviews.map((rev) => (
                  <div key={rev.DanhGiaId} className="pt-4 first:pt-0 space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <img
                          src={rev.AnhDaiDien || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80'}
                          alt=""
                          className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
                        />
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-bold text-slate-800">{rev.TenNguoiDung}</span>
                            <span className="text-[10px] text-emerald-700 bg-emerald-50 font-semibold px-2 py-0.5 rounded-full border border-emerald-200 flex items-center gap-1">
                              ✓ Đã mua hàng tại Bookora
                            </span>
                          </div>
                          <div className="flex items-center text-amber-400 my-0.5">
                            {[...Array(5)].map((_, i) => (
                              <Star
                                key={i}
                                className={`w-3 h-3 ${i < rev.SoSao ? 'fill-amber-400' : 'text-slate-200'}`}
                              />
                            ))}
                          </div>
                          <span className="text-[11px] text-slate-400">
                            {new Date(rev.NgayTao).toLocaleDateString('vi-VN', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                      </div>

                      {/* Nút Báo cáo vi phạm đánh giá */}
                      <button
                        type="button"
                        onClick={() => setReportingReview(rev)}
                        className="text-slate-400 hover:text-rose-600 text-xs flex items-center gap-1 transition-colors cursor-pointer py-1 px-2 rounded-lg hover:bg-rose-50 shrink-0"
                        title="Báo cáo đánh giá vi phạm"
                      >
                        <Flag className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Báo cáo</span>
                      </button>
                    </div>

                    {/* Nội dung nhận xét */}
                    <p className="text-xs sm:text-sm text-slate-700 leading-relaxed pl-11">
                      {rev.NoiDung}
                    </p>

                    {/* Phản hồi của người bán */}
                    {rev.PhanHoiNguoiBan && (
                      <div className="ml-11 mt-2 p-3 bg-slate-50 border border-slate-200/70 rounded-xl space-y-1 text-xs">
                        <span className="font-bold text-slate-800 block text-[11px]">
                          Phản Hồi Của Người Bán:
                        </span>
                        <p className="text-slate-600 leading-relaxed">
                          {rev.PhanHoiNguoiBan}
                        </p>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Khu vực Gửi Đánh Giá (khách đã nhận hàng) hoặc Chat Shop */}
            <div className="pt-4 border-t border-slate-100">
              {reviewEligibility?.canReview ? (
                <div className="bg-orange-50/60 border border-orange-200 rounded-2xl p-4 sm:p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                        <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
                        Đánh Giá Ấn Phẩm Của Bạn
                      </h4>
                      <p className="text-xs text-slate-600">
                        Bạn đã mua và nhận hàng thành công ấn phẩm này. Hãy chia sẻ cảm nhận của bạn!
                      </p>
                    </div>
                    {!reviewFormOpen && (
                      <button
                        type="button"
                        onClick={() => setReviewFormOpen(true)}
                        className="px-4 py-2 bg-[#ee4d2d] hover:bg-[#d73211] text-white rounded-xl text-xs font-bold transition-all shadow-2xs cursor-pointer"
                      >
                        Viết Đánh Giá
                      </button>
                    )}
                  </div>

                  {reviewFormOpen && (
                    <form onSubmit={handleSubmitReview} noValidate className="space-y-3 pt-2">
                      <div>
                        <label className="text-xs font-bold text-slate-700 block mb-1">Mức độ hài lòng của bạn:</label>
                        <div className="flex items-center gap-2">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <button
                              key={star}
                              type="button"
                              onClick={() => setNewReviewStar(star)}
                              className="p-1 cursor-pointer transition-transform hover:scale-110"
                            >
                              <Star
                                className={`w-6 h-6 ${
                                  star <= newReviewStar ? 'fill-amber-400 text-amber-400' : 'text-slate-300'
                                }`}
                              />
                            </button>
                          ))}
                          <span className="text-xs font-semibold text-slate-600 ml-2">
                            {newReviewStar === 5 ? 'Tuyệt vời' : newReviewStar === 4 ? 'Hài lòng' : newReviewStar === 3 ? 'Bình thường' : newReviewStar === 2 ? 'Không hài lòng' : 'Rất tệ'}
                          </span>
                        </div>
                      </div>

                      <div>
                        <label className="text-xs font-bold text-slate-700 block mb-1">Nhận xét chi tiết:</label>
                        <textarea
                          rows={3}
                          value={newReviewContent}
                          onChange={(e) => setNewReviewContent(e.target.value)}
                          placeholder="Chia sẻ về chất lượng in ấn, tình trạng seal màng co, quà tặng kèm hoặc tốc độ đóng gói giao hàng..."
                          className="w-full px-3.5 py-2.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#ee4d2d] placeholder:text-slate-400"
                        />
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setReviewFormOpen(false)}
                          className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                        >
                          Hủy
                        </button>
                        <button
                          type="submit"
                          disabled={isSubmittingReview || !newReviewContent.trim()}
                          className="px-5 py-2 bg-[#ee4d2d] hover:bg-[#d73211] disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" /> Gửi Đánh Giá
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              ) : (
                /* Thông báo: Hỏi đáp trước khi mua -> Đi vào Chat Shop trực tiếp */
                <div className="bg-slate-50 border border-slate-200/90 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-full bg-orange-100 text-[#ee4d2d] flex items-center justify-center shrink-0 mt-0.5">
                      <Info className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-xs sm:text-sm font-bold text-slate-900">
                        Hỏi đáp trước khi mua &amp; Đánh giá ấn phẩm
                      </h4>
                      <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                        Đánh giá công khai chỉ dành cho bạn đọc đã mua và nhận hàng thành công tại Bookora. 
                        Nếu bạn có câu hỏi về tình trạng sách, quà tặng kèm hoặc thời gian giao hàng, vui lòng nhắn trực tiếp cho Shop!
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleOpenShopChat}
                    className="px-5 py-2.5 bg-[#ee4d2d] hover:bg-[#d73211] text-white rounded-xl text-xs font-bold shadow-md shadow-orange-500/20 flex items-center justify-center gap-2 shrink-0 transition-all cursor-pointer active:scale-95"
                  >
                    <MessageCircle className="w-4 h-4" /> Chat Trực Tiếp Với Shop
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ------------------------------------------------------------ */}
        {/* CỘT 3 (PHẢI): CARD SHOP GỌN, KHUNG MUA HÀNG TIKI & TOP SẢN PHẨM */}
        {/* ------------------------------------------------------------ */}
        <div className="md:col-span-12 lg:col-span-3 xl:col-span-3 space-y-4 lg:sticky lg:top-20">
          {/* Card Shop thu gọn chuẩn Tiki */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs space-y-3">
            <div className="flex items-center gap-3">
              <img
                src={shop.Logo || 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=120&auto=format&fit=crop&q=80'}
                alt={shop.TenCuaHang}
                className="w-12 h-12 rounded-full object-cover border border-slate-200 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <h3 className="font-bold text-slate-900 text-xs sm:text-sm truncate" title={shop.TenCuaHang}>
                  {shop.TenCuaHang}
                </h3>
                <p className="text-[11px] text-slate-500 truncate flex items-center gap-1 mt-0.5">
                  <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                  <span className="truncate">{shop.TinhThanh || 'Toàn quốc'}</span>
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-center text-xs py-2 border-y border-slate-100 bg-slate-50/60 rounded-xl">
              <div>
                <span className="text-slate-400 block text-[10px]">Đánh Giá</span>
                <strong className="text-orange-600 font-bold text-xs">{shop.TongDanhGia > 0 ? `${Number(shop.DiemDanhGia || 0).toFixed(1)} ⭐` : '0.0 ⭐'}</strong>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">Sản Phẩm</span>
                <strong className="text-slate-800 font-bold text-xs">{shop.TongSanPham || 1}</strong>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => {
                  const sId = shop.CuaHangId;
                  if (onViewShop && sId) {
                    onViewShop(sId);
                  } else {
                    showToast(`Gian hàng: ${shop.TenCuaHang}`);
                  }
                }}
                className="w-full py-1.5 px-2 rounded-lg border border-slate-200 hover:border-orange-500 text-slate-700 hover:text-orange-600 text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-1"
              >
                <Store className="w-3.5 h-3.5" /> Xem Shop
              </button>

              <button
                type="button"
                onClick={handleOpenShopChat}
                className="w-full py-1.5 px-2 rounded-lg bg-orange-50 hover:bg-orange-100 border border-orange-200 text-[#ee4d2d] text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1 shadow-2xs"
                title="Chat trực tiếp 1-1 với Shop"
              >
                <MessageCircle className="w-3.5 h-3.5" /> Chat Ngay
              </button>
            </div>
          </div>

          {/* Khung Mua Hàng Tiki (Buy Box) */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs space-y-4">
            {/* Bộ chọn số lượng */}
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="font-semibold text-slate-700">Số lượng:</span>
                <span className="text-slate-400 text-[11px]">
                  {!isOutOfStock ? `${availableStock} có sẵn` : <span className="text-rose-600 font-bold">Hết hàng</span>}
                </span>
              </div>
              <div className="flex items-center border border-slate-200 rounded-lg bg-white overflow-hidden shadow-2xs w-fit">
                <button
                  type="button"
                  disabled={isOutOfStock || quantity <= 1}
                  onClick={() => setQuantity(Math.max(1, quantity - 1))}
                  className="p-1.5 px-2.5 hover:bg-slate-100 text-slate-600 transition-colors disabled:opacity-40 cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <input
                  type="number"
                  min="1"
                  max={availableStock || 99}
                  disabled={isOutOfStock}
                  value={quantity}
                  onChange={(e) => {
                    const val = parseInt(e.target.value) || 1;
                    setQuantity(Math.min(availableStock || 99, Math.max(1, val)));
                  }}
                  className="w-12 text-center text-xs font-bold border-x border-slate-200 focus:outline-none py-1"
                />
                <button
                  type="button"
                  disabled={isOutOfStock || quantity >= availableStock}
                  onClick={() => setQuantity(Math.min(availableStock || 99, quantity + 1))}
                  className="p-1.5 px-2.5 hover:bg-slate-100 text-slate-600 transition-colors disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Dòng tạm tính động */}
            <div className="pt-2 border-t border-slate-100 flex items-baseline justify-between">
              <span className="text-xs text-slate-500">Tạm tính:</span>
              <span className="text-lg font-black text-[#ee4d2d]">
                {(currentPrice * quantity).toLocaleString('vi-VN')}₫
              </span>
            </div>

            {/* 2 nút hành động chính */}
            <div className="space-y-2 pt-1">
              <button
                type="button"
                disabled={isOutOfStock}
                onClick={handleBuyNowClick}
                className={`w-full py-2.5 px-4 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 text-white transition-all cursor-pointer shadow-sm ${
                  isOutOfStock
                    ? 'bg-slate-300 cursor-not-allowed'
                    : 'bg-[#ee4d2d] hover:bg-[#d73211] active:scale-98 shadow-orange-500/20'
                }`}
              >
                <Zap className="w-4 h-4" /> Mua Ngay
              </button>

              <button
                type="button"
                disabled={isOutOfStock}
                onClick={handleAddToCart}
                className={`w-full py-2.5 px-4 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  isOutOfStock
                    ? 'bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200'
                    : 'bg-orange-50 hover:bg-orange-100 text-[#ee4d2d] border border-[#ee4d2d]/60 active:scale-98'
                }`}
              >
                <ShoppingCart className="w-4 h-4" /> Thêm Vào Giỏ Hàng
              </button>
            </div>
          </div>

          {/* Top Sản Phẩm Cùng Shop / Nổi Bật dạng Sidebar dọc */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-4 space-y-3 shadow-2xs">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#ee4d2d]" />
                Top Sản Phẩm Cùng Shop
              </h3>
              <span className="text-[10px] text-slate-400">Nổi Bật</span>
            </div>

            <div className="divide-y divide-slate-100">
              {topProductsList.slice(0, 6).map((item) => {
                const itemPrice = item.GiaKhuyenMai || item.Gia || 0;
                const hasItemDiscount = item.GiaKhuyenMai && item.GiaKhuyenMai < item.Gia;

                return (
                  <Link
                    key={item.SanPhamId}
                    to={getProductPath(item)}
                    state={{ productId: item.SanPhamId, product: item }}
                    className="py-2.5 flex items-start gap-2.5 group no-underline text-inherit hover:bg-slate-50/70 p-1.5 rounded-xl transition-colors"
                  >
                    <img
                      src={item.HinhAnhChinh || 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=100&auto=format&fit=crop&q=80'}
                      alt={item.TenSanPham}
                      className="w-14 h-18 object-cover rounded-lg border border-slate-200 shrink-0 group-hover:scale-102 transition-transform shadow-2xs"
                    />
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <h4 className="text-xs font-semibold text-slate-800 line-clamp-2 group-hover:text-[#ee4d2d] transition-colors leading-snug">
                        {item.TenSanPham}
                      </h4>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-[#ee4d2d] text-xs">
                          {itemPrice.toLocaleString('vi-VN')}₫
                        </span>
                        {hasItemDiscount && (
                          <span className="text-[10px] text-slate-400 line-through">
                            {item.Gia.toLocaleString('vi-VN')}₫
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-slate-400 block">
                        Đã bán {item.SoLuongDaBan || 0}
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* ============================================================== */}
      {/* 3. PHÍA DƯỚI CÙNG (FULL WIDTH): CÁC TẬP KHÁC & TRUYỆN CÙNG THỂ LOẠI */}
      {/* ============================================================== */}

      {/* TRUYỆN CÙNG THỂ LOẠI (NẾU CÓ) */}
      {product.TruyenLienQuan && product.TruyenLienQuan.length > 0 && (
        <div className="space-y-3 pt-4 border-t border-slate-200">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#ee4d2d]" />
              Truyện Cùng Thể Loại Có Thể Bạn Sẽ Thích
            </h3>
            <span className="text-xs text-slate-400">Gợi ý từ Bookora</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5 sm:gap-3">
            {product.TruyenLienQuan.map((p) => (
              <ProductCard
                key={p.SanPhamId}
                product={p}
                aspectRatio="aspect-[3/4]"
                onSelectProduct={onSelectProduct}
                onBuyNow={onBuyNow}
              />
            ))}
          </div>
        </div>
      )}
      </div>

      {/* Modal Báo Cáo Vi Phạm Sản Phẩm (U050) */}
      {reportModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-2xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900">Báo cáo nội dung vi phạm</h3>
            <p className="text-xs text-slate-500">
              Hãy chọn lý do bạn muốn báo cáo truyện &quot;{product.TenSanPham}&quot; để Quản trị viên xử lý.
            </p>
            <div className="space-y-2 text-xs">
              {['Nội dung không phù hợp độ tuổi', 'Vi phạm bản quyền', 'Thông tin sai lệch / Lừa đảo', 'Khác'].map((r) => (
                <label key={r} className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-50 cursor-pointer hover:bg-slate-100">
                  <input
                    type="radio"
                    name="reason"
                    checked={reportReason === r}
                    onChange={() => setReportReason(r)}
                    className="accent-[#ee4d2d]"
                  />
                  <span className="text-slate-700">{r}</span>
                </label>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setReportModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleSendReport}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 shadow-md shadow-rose-600/20 cursor-pointer"
              >
                Gửi báo cáo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Báo Cáo Vi Phạm Đánh Giá */}
      {reportingReview && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-2xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl animate-in fade-in zoom-in-95">
            <div className="flex items-center gap-2 text-rose-600">
              <Flag className="w-5 h-5" />
              <h3 className="text-base font-bold text-slate-900">Báo cáo đánh giá vi phạm</h3>
            </div>
            <p className="text-xs text-slate-500">
              Bạn đang báo cáo nhận xét của độc giả <strong className="text-slate-800">{reportingReview.TenNguoiDung}</strong>. Ban Quản Trị Bookora sẽ tiến hành rà soát và xử lý nội dung này.
            </p>
            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 italic">
              &quot;{reportingReview.NoiDung}&quot;
            </div>
            <div className="space-y-2 text-xs">
              <label className="text-xs font-bold text-slate-700 block">Lý do báo cáo vi phạm:</label>
              {[
                'Spam / Quảng cáo không liên quan',
                'Ngôn từ xúc phạm, thô tục, vi phạm thuần phong mỹ tục',
                'Đánh giá sai lệch sự thật, vu khống thông tin sản phẩm',
                'Chứa thông tin cá nhân hoặc liên kết độc hại',
                'Khác'
              ].map((r) => (
                <label key={r} className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-50 cursor-pointer hover:bg-slate-100">
                  <input
                    type="radio"
                    name="reviewReportReason"
                    checked={reportReviewReason === r}
                    onChange={() => setReportReviewReason(r)}
                    className="accent-rose-600"
                  />
                  <span className="text-slate-700">{r}</span>
                </label>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setReportingReview(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={isSubmittingReport}
                onClick={handleSendReviewReport}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 shadow-md shadow-rose-600/20 cursor-pointer"
              >
                {isSubmittingReport ? 'Đang gửi...' : 'Gửi Báo Cáo'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
