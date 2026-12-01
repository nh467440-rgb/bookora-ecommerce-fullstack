import React, { useState, useMemo, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  ShoppingCart,
  Eye,
  Heart,
  Star,
  Zap,
  X,
  BookOpen,
  Check,
  Package,
  Plus,
  Minus,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  Info
} from 'lucide-react';
import { useCart } from '../../../contexts/CartContext.jsx';
import { getProductPath } from '../../../utils/slugUtils.js';
import { customerApi } from '../../../services/customerApi.js';
import ProductVariantModal from './ProductVariantModal.jsx';

export default function ProductCard({ 
  product, 
  onSelectProduct, 
  onBuyNow,
  aspectRatio = 'aspect-square'
}) {
  const [showQuickView, setShowQuickView] = useState(false);
  const [showVariantModal, setShowVariantModal] = useState(false);
  const [fullProductDetail, setFullProductDetail] = useState(null);
  const [quickQty, setQuickQty] = useState(1);
  const [isAdded, setIsAdded] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const [quickImages, setQuickImages] = useState([]);
  const [activeImgIndex, setActiveImgIndex] = useState(0);
  const [quickSelectedGiaTri1, setQuickSelectedGiaTri1] = useState(null);
  const [quickSelectedGiaTri2, setQuickSelectedGiaTri2] = useState(null);
  const [quickVariantError, setQuickVariantError] = useState('');
  const [isQuickAdded, setIsQuickAdded] = useState(false);
  const [isQuickAdding, setIsQuickAdding] = useState(false);
  const { addToCart, toggleWishlist, isWishlisted } = useCart();

  if (!product) return null;

  const prodId = product.SanPhamId || product.id;
  const currentPrice = product.GiaKhuyenMai || product.Gia || 0;
  const originalPrice = product.Gia || currentPrice;
  const hasDiscount = product.GiaKhuyenMai && product.GiaKhuyenMai < product.Gia;
  const discountPercent = hasDiscount
    ? Math.round(((product.Gia - product.GiaKhuyenMai) / product.Gia) * 100)
    : 0;

  const isFavorited = isWishlisted(prodId);
  const isOutOfStock = product.SoLuongTon !== undefined && product.SoLuongTon <= 0;

  const checkHasMultipleAttributes = (prodData) => {
    if (!prodData) return false;
    const rawVars = prodData.BienTheSanPhams || prodData.bienTheSanPhams || [];
    const validVars = rawVars.filter(
      (v) => v.TrangThai !== false && v.trangThai !== false && v.TrangThai !== 'KhongBan' && v.trangThai !== 'KhongBan'
    );
    const g1Opts = [...new Set(validVars.map((v) => v.GiaTri1 || v.giaTri1).filter(Boolean))];
    const g2Opts = [...new Set(validVars.map((v) => v.GiaTri2 || v.giaTri2).filter(Boolean))];

    return validVars.length > 1 || g1Opts.length > 1 || g2Opts.length > 0;
  };

  const handleCardClick = () => {
    if (onSelectProduct) {
      onSelectProduct(prodId, product);
    }
  };

  const handleAddToCart = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (isOutOfStock || isAdding) return;

    try {
      setIsAdding(true);

      // 1. Kiểm tra xem product hiện tại đã có danh sách BienTheSanPhams chưa
      let targetProduct = fullProductDetail || product;
      const rawVars = targetProduct?.BienTheSanPhams || targetProduct?.bienTheSanPhams;

      // Nếu chưa có thông tin biến thể, fetch chi tiết sản phẩm từ server
      if (!Array.isArray(rawVars)) {
        try {
          const detailRes = await customerApi.getProductDetail(prodId);
          const detailData = detailRes?.data || detailRes?.Data || detailRes;
          if (detailData && (detailData.SanPhamId || detailData.id)) {
            targetProduct = detailData;
            setFullProductDetail(detailData);
          }
        } catch (fetchErr) {
          console.warn('[ProductCard] Không thể nạp chi tiết biến thể:', fetchErr);
        }
      }

      // 2. Đối với sản phẩm có trên 1 thuộc tính: Hiện popup cho người dùng chọn phân loại
      const hasMultipleAttrs = checkHasMultipleAttributes(targetProduct);
      if (hasMultipleAttrs) {
        setFullProductDetail(targetProduct);
        setShowVariantModal(true);
        return;
      }

      // 3. Nếu chỉ có đúng 1 biến thể duy nhất (không có trên 1 thuộc tính để chọn)
      const validVars = (targetProduct?.BienTheSanPhams || targetProduct?.bienTheSanPhams || []).filter(
        (v) => v.TrangThai !== false && v.trangThai !== false && v.TrangThai !== 'KhongBan' && v.trangThai !== 'KhongBan'
      );
      if (validVars.length === 1) {
        const singleVar = validVars[0];
        const res = await addToCart(
          prodId,
          1,
          targetProduct,
          singleVar.BienTheId,
          {
            BienTheId: singleVar.BienTheId,
            Gia: singleVar.Gia,
            GiaKhuyenMai: singleVar.GiaKhuyenMai,
            HinhAnh: singleVar.HinhAnh || targetProduct.HinhAnhChinh,
            TenBienThe: singleVar.GiaTri1 || singleVar.giaTri1
          }
        );
        if (res !== false) {
          setIsAdded(true);
          setTimeout(() => setIsAdded(false), 1600);
        }
        return;
      }

      // 4. Sản phẩm thông thường (không có biến thể phân loại)
      const res = await addToCart(prodId, 1, targetProduct);
      if (res !== false) {
        setIsAdded(true);
        setTimeout(() => setIsAdded(false), 1600);
      }
    } catch (err) {
      console.error('Lỗi khi thêm vào giỏ hàng:', err);
    } finally {
      setIsAdding(false);
    }
  };

  const handleToggleFav = (e) => {
    e.preventDefault();
    e.stopPropagation();
    toggleWishlist(prodId, product);
  };

  const handleDirectBuyNow = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (isOutOfStock) return;

    let targetProduct = fullProductDetail || product;
    const rawVars = targetProduct?.BienTheSanPhams || targetProduct?.bienTheSanPhams;
    if (!Array.isArray(rawVars)) {
      try {
        const detailRes = await customerApi.getProductDetail(prodId);
        const detailData = detailRes?.data || detailRes?.Data || detailRes;
        if (detailData && (detailData.SanPhamId || detailData.id)) {
          targetProduct = detailData;
          setFullProductDetail(detailData);
        }
      } catch (err) {}
    }

    if (checkHasMultipleAttributes(targetProduct)) {
      setFullProductDetail(targetProduct);
      setShowVariantModal(true);
      return;
    }

    if (onBuyNow) {
      onBuyNow(targetProduct, 1);
    } else {
      addToCart(prodId, 1, targetProduct);
    }
  };

  const currentTargetProduct = fullProductDetail || product;

  // Danh sách biến thể khả dụng cho Quick View
  const quickVariants = useMemo(() => {
    if (!currentTargetProduct) return [];
    const raw = currentTargetProduct.BienTheSanPhams || currentTargetProduct.bienTheSanPhams || [];
    return raw.filter(
      (v) => v.TrangThai !== false && v.trangThai !== false && v.TrangThai !== 'KhongBan' && v.trangThai !== 'KhongBan'
    );
  }, [currentTargetProduct]);

  const quickGroup1Name =
    currentTargetProduct?.TenNhomPhanLoai1 ||
    currentTargetProduct?.tenNhomPhanLoai1 ||
    quickVariants[0]?.TenNhom1 ||
    quickVariants[0]?.tenNhom1 ||
    'Phân loại';

  const quickGroup1Options = useMemo(() => {
    return [...new Set(quickVariants.map((v) => v.GiaTri1 || v.giaTri1).filter(Boolean))];
  }, [quickVariants]);

  const quickGroup2Name =
    currentTargetProduct?.TenNhomPhanLoai2 ||
    currentTargetProduct?.tenNhomPhanLoai2 ||
    quickVariants[0]?.TenNhom2 ||
    quickVariants[0]?.tenNhom2 ||
    (quickVariants.some((v) => v.GiaTri2 || v.giaTri2) ? 'Phiên bản' : '');

  const quickGroup2Options = useMemo(() => {
    return [...new Set(quickVariants.map((v) => v.GiaTri2 || v.giaTri2).filter(Boolean))];
  }, [quickVariants]);

  // Tự động chọn phân loại nếu nhóm chỉ có 1 tùy chọn duy nhất
  useEffect(() => {
    if (showQuickView) {
      if (quickGroup1Options.length === 1 && !quickSelectedGiaTri1) {
        setQuickSelectedGiaTri1(quickGroup1Options[0]);
      }
      if (quickGroup2Options.length === 1 && !quickSelectedGiaTri2) {
        setQuickSelectedGiaTri2(quickGroup2Options[0]);
      }
    }
  }, [showQuickView, quickGroup1Options, quickGroup2Options, quickSelectedGiaTri1, quickSelectedGiaTri2]);

  // Biến thể khớp với lựa chọn hiện tại trong Quick View
  const quickSelectedVariant = useMemo(() => {
    if (quickVariants.length === 0) return null;
    if (quickGroup1Options.length > 0 && !quickSelectedGiaTri1) return null;
    if (quickGroup2Options.length > 0 && !quickSelectedGiaTri2) return null;

    return (
      quickVariants.find((v) => {
        const match1 = quickGroup1Options.length === 0 || (v.GiaTri1 || v.giaTri1) === quickSelectedGiaTri1;
        const match2 = quickGroup2Options.length === 0 || (v.GiaTri2 || v.giaTri2 || null) === (quickSelectedGiaTri2 || null);
        return match1 && match2;
      }) || null
    );
  }, [quickVariants, quickSelectedGiaTri1, quickSelectedGiaTri2, quickGroup1Options, quickGroup2Options]);

  // Đổi ảnh hiển thị nếu biến thể được chọn có ảnh riêng
  useEffect(() => {
    if (quickSelectedVariant?.HinhAnh) {
      const imgUrl = quickSelectedVariant.HinhAnh;
      setQuickImages((prev) => {
        const idx = prev.indexOf(imgUrl);
        if (idx !== -1) {
          setActiveImgIndex(idx);
          return prev;
        }
        setActiveImgIndex(0);
        return [imgUrl, ...prev];
      });
    } else if (quickSelectedGiaTri1) {
      const match = quickVariants.find(
        (v) => (v.GiaTri1 || v.giaTri1) === quickSelectedGiaTri1 && (v.HinhAnh || v.hinhAnh)
      );
      const imgUrl = match?.HinhAnh || match?.hinhAnh;
      if (imgUrl) {
        setQuickImages((prev) => {
          const idx = prev.indexOf(imgUrl);
          if (idx !== -1) {
            setActiveImgIndex(idx);
            return prev;
          }
          setActiveImgIndex(0);
          return [imgUrl, ...prev];
        });
      }
    }
  }, [quickSelectedVariant, quickSelectedGiaTri1, quickVariants]);

  // Ghi chú tình trạng sách cũ (nếu có)
  const quickConditionNote = useMemo(() => {
    if (quickSelectedVariant?.GhiChuTinhTrang) return quickSelectedVariant.GhiChuTinhTrang;
    if (quickSelectedGiaTri1) {
      const match = quickVariants.find(
        (v) => (v.GiaTri1 || v.giaTri1) === quickSelectedGiaTri1 && (v.GhiChuTinhTrang || v.ghiChuTinhTrang)
      );
      if (match?.GhiChuTinhTrang || match?.ghiChuTinhTrang) {
        return match.GhiChuTinhTrang || match.ghiChuTinhTrang;
      }
    }
    return currentTargetProduct?.GhiChuTinhTrang || null;
  }, [quickSelectedVariant, quickSelectedGiaTri1, quickVariants, currentTargetProduct]);

  // Giá và tồn kho hiển thị động theo biến thể được chọn trong Quick View
  const quickValidPrices = useMemo(() => {
    if (quickVariants.length === 0) return [];
    return quickVariants.map((v) => v.GiaKhuyenMai || v.Gia || 0).filter((p) => p > 0);
  }, [quickVariants]);

  const quickMinPrice = quickValidPrices.length > 0 ? Math.min(...quickValidPrices) : currentTargetProduct?.GiaKhuyenMai || currentTargetProduct?.Gia || 0;
  const quickMaxPrice = quickValidPrices.length > 0 ? Math.max(...quickValidPrices) : currentTargetProduct?.Gia || quickMinPrice;

  let quickDisplayPrice = quickMinPrice;
  let quickOriginalPrice = quickMaxPrice;
  let quickHasDiscount = false;
  let quickAvailableStock = currentTargetProduct?.SoLuongTon !== undefined ? currentTargetProduct.SoLuongTon : 0;

  if (quickSelectedVariant) {
    quickDisplayPrice = quickSelectedVariant.GiaKhuyenMai || quickSelectedVariant.Gia || 0;
    quickOriginalPrice = quickSelectedVariant.Gia || quickDisplayPrice;
    quickHasDiscount = Boolean(quickSelectedVariant.GiaKhuyenMai && quickSelectedVariant.GiaKhuyenMai < quickSelectedVariant.Gia);
    quickAvailableStock = quickSelectedVariant.SoLuongTon ?? 0;
  } else if (quickVariants.length > 0) {
    quickAvailableStock = quickVariants.reduce((sum, v) => sum + (v.SoLuongTon ?? 0), 0);
    quickHasDiscount = Boolean(currentTargetProduct?.GiaKhuyenMai && currentTargetProduct?.GiaKhuyenMai < currentTargetProduct?.Gia);
  } else {
    quickDisplayPrice = currentTargetProduct?.GiaKhuyenMai || currentTargetProduct?.Gia || 0;
    quickOriginalPrice = currentTargetProduct?.Gia || quickDisplayPrice;
    quickHasDiscount = Boolean(currentTargetProduct?.GiaKhuyenMai && currentTargetProduct?.GiaKhuyenMai < currentTargetProduct?.Gia);
    quickAvailableStock = currentTargetProduct?.SoLuongTon ?? 0;
  }

  const quickIsOutOfStock = quickAvailableStock <= 0;
  const quickDiscountPercent = quickHasDiscount && quickOriginalPrice > 0
    ? Math.round(((quickOriginalPrice - quickDisplayPrice) / quickOriginalPrice) * 100)
    : 0;

  useEffect(() => {
    if (quickAvailableStock > 0 && quickQty > quickAvailableStock) {
      setQuickQty(quickAvailableStock);
    }
  }, [quickAvailableStock, quickQty]);

  const handleQuickViewOpen = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    setQuickQty(1);
    setActiveImgIndex(0);
    setQuickSelectedGiaTri1(null);
    setQuickSelectedGiaTri2(null);
    setQuickVariantError('');
    setIsQuickAdded(false);

    // Thu thập danh sách ảnh ban đầu từ product hiện có
    const initialImgs = [];
    if (product.HinhAnhChinh) initialImgs.push(product.HinhAnhChinh);
    if (Array.isArray(product.HinhAnh)) {
      product.HinhAnh.forEach((img) => {
        const url = typeof img === 'string' ? img : img?.DuongDanAnh;
        if (url && !initialImgs.includes(url)) initialImgs.push(url);
      });
    }
    setQuickImages(
      initialImgs.length > 0
        ? initialImgs
        : [product.HinhAnhChinh || 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=500&auto=format&fit=crop&q=80']
    );

    // Tự chọn phân loại nếu product đã có dữ liệu và chỉ có 1 tùy chọn
    const initialVars = (product.BienTheSanPhams || product.bienTheSanPhams || []).filter(
      (v) => v.TrangThai !== false && v.trangThai !== false && v.TrangThai !== 'KhongBan' && v.trangThai !== 'KhongBan'
    );
    const initG1 = [...new Set(initialVars.map((v) => v.GiaTri1 || v.giaTri1).filter(Boolean))];
    const initG2 = [...new Set(initialVars.map((v) => v.GiaTri2 || v.giaTri2).filter(Boolean))];
    if (initG1.length === 1) setQuickSelectedGiaTri1(initG1[0]);
    if (initG2.length === 1) setQuickSelectedGiaTri2(initG2[0]);

    setShowQuickView(true);

    // Gọi API chi tiết để lấy toàn bộ danh sách HinhAnh và Biến thể từ DB nếu có
    if (prodId) {
      try {
        const detail = await customerApi.getProductDetail(prodId);
        const detailData = detail?.data || detail?.Data || detail;
        if (detailData) {
          setFullProductDetail(detailData);
          const rawV = detailData?.BienTheSanPhams || detailData?.bienTheSanPhams || [];
          const validV = rawV.filter(
            (v) => v.TrangThai !== false && v.trangThai !== false && v.TrangThai !== 'KhongBan' && v.trangThai !== 'KhongBan'
          );
          const g1 = [...new Set(validV.map((v) => v.GiaTri1 || v.giaTri1).filter(Boolean))];
          const g2 = [...new Set(validV.map((v) => v.GiaTri2 || v.giaTri2).filter(Boolean))];
          if (g1.length === 1) setQuickSelectedGiaTri1(g1[0]);
          if (g2.length === 1) setQuickSelectedGiaTri2(g2[0]);
        }
        if (detailData?.HinhAnh && Array.isArray(detailData.HinhAnh) && detailData.HinhAnh.length > 0) {
          const fullImgs = [];
          const main = detailData.HinhAnhChinh || detailData.HinhAnh.find((h) => h.LaAnhChinh)?.DuongDanAnh;
          if (main) fullImgs.push(main);
          detailData.HinhAnh.forEach((h) => {
            const u = typeof h === 'string' ? h : h?.DuongDanAnh;
            if (u && !fullImgs.includes(u)) fullImgs.push(u);
          });
          if (fullImgs.length > 0) {
            setQuickImages(fullImgs);
          }
        }
      } catch (err) {
        console.warn('[QuickView] Lỗi nạp thêm ảnh:', err);
      }
    }
  };

  const handleQuickBuyNow = () => {
    setQuickVariantError('');
    const targetProduct = fullProductDetail || product;

    if (quickGroup1Options.length > 0 && !quickSelectedGiaTri1) {
      setQuickVariantError(`Vui lòng chọn ${quickGroup1Name}`);
      return;
    }
    if (quickGroup2Options.length > 0 && !quickSelectedGiaTri2) {
      setQuickVariantError(`Vui lòng chọn ${quickGroup2Name}`);
      return;
    }

    if (quickIsOutOfStock) {
      setQuickVariantError('Sản phẩm / phiên bản đã chọn tạm thời hết hàng!');
      return;
    }

    const augmentedProduct = {
      ...targetProduct,
      BienTheId: quickSelectedVariant?.BienTheId || null,
      Gia: quickSelectedVariant?.Gia || targetProduct.Gia,
      GiaKhuyenMai: quickSelectedVariant?.GiaKhuyenMai || targetProduct.GiaKhuyenMai,
      TenBienThe: quickSelectedVariant
        ? `${quickGroup1Name ? quickGroup1Name + ': ' : ''}${quickSelectedVariant.GiaTri1 || quickSelectedVariant.giaTri1}${
            quickSelectedVariant.GiaTri2 ? ' - ' + (quickGroup2Name ? quickGroup2Name + ': ' : '') + quickSelectedVariant.GiaTri2 : ''
          }`
        : null,
      SelectedVariant: quickSelectedVariant
    };

    setShowQuickView(false);
    if (onBuyNow) {
      onBuyNow(augmentedProduct, quickQty, quickSelectedVariant);
    } else {
      addToCart(prodId, quickQty, targetProduct, quickSelectedVariant?.BienTheId || null);
    }
  };

  const handleQuickAddToCart = async () => {
    setQuickVariantError('');
    const targetProduct = fullProductDetail || product;

    if (quickGroup1Options.length > 0 && !quickSelectedGiaTri1) {
      setQuickVariantError(`Vui lòng chọn ${quickGroup1Name}`);
      return;
    }
    if (quickGroup2Options.length > 0 && !quickSelectedGiaTri2) {
      setQuickVariantError(`Vui lòng chọn ${quickGroup2Name}`);
      return;
    }

    if (quickIsOutOfStock) {
      setQuickVariantError('Sản phẩm / phiên bản đã chọn tạm thời hết hàng!');
      return;
    }

    try {
      setIsQuickAdding(true);
      let variantDetails = null;
      let bienTheId = null;

      if (quickSelectedVariant) {
        bienTheId = quickSelectedVariant.BienTheId;
        variantDetails = {
          BienTheId: quickSelectedVariant.BienTheId,
          Gia: quickSelectedVariant.Gia,
          GiaKhuyenMai: quickSelectedVariant.GiaKhuyenMai,
          HinhAnh: quickSelectedVariant.HinhAnh || targetProduct.HinhAnhChinh,
          TenBienThe: `${quickGroup1Name ? quickGroup1Name + ': ' : ''}${quickSelectedVariant.GiaTri1 || quickSelectedVariant.giaTri1}${
            quickSelectedVariant.GiaTri2 ? ' - ' + (quickGroup2Name ? quickGroup2Name + ': ' : '') + quickSelectedVariant.GiaTri2 : ''
          }`
        };
      } else if (quickVariants.length === 1) {
        const singleVar = quickVariants[0];
        bienTheId = singleVar.BienTheId;
        variantDetails = {
          BienTheId: singleVar.BienTheId,
          Gia: singleVar.Gia,
          GiaKhuyenMai: singleVar.GiaKhuyenMai,
          HinhAnh: singleVar.HinhAnh || targetProduct.HinhAnhChinh,
          TenBienThe: singleVar.GiaTri1 || singleVar.giaTri1
        };
      }

      const res = await addToCart(prodId, quickQty, targetProduct, bienTheId, variantDetails);
      if (res !== false) {
        setIsQuickAdded(true);
        setTimeout(() => {
          setIsQuickAdded(false);
          setShowQuickView(false);
        }, 900);
      }
    } catch (err) {
      console.error('Lỗi khi thêm vào giỏ từ Quick View:', err);
      setQuickVariantError(err.message || 'Có lỗi xảy ra, vui lòng thử lại');
    } finally {
      setIsQuickAdding(false);
    }
  };

  // Thông tin phụ (Rating, Đã bán, Địa điểm) chuẩn từ dữ liệu thật
  const totalReviews = Number(product.TongDanhGia ?? product.totalReviews ?? product.DanhGia?.length ?? 0);
  const ratingValue = product.DiemDanhGia ?? product.Rating ?? product.DanhGiaSao ?? product.SoSao;
  const hasRating = (totalReviews > 0 || (ratingValue !== undefined && ratingValue !== null && Number(ratingValue) > 0));
  const rating = hasRating ? Number(ratingValue || 0).toFixed(1) : '0.0';
  const rawSold = Number(product.SoLuongDaBan ?? product.DaBan ?? product.soldCount ?? 0);
  const soldFormatted = rawSold >= 1000 ? `${(rawSold / 1000).toFixed(1)}k` : rawSold;
  const location = product.TinhThanhCuaHang || product.TinhThanh || product.CuaHang?.TinhThanh || product.DiaChi || 'TP. Hồ Chí Minh';

  return (
    <>
      <Link
        to={getProductPath(product)}
        state={{ productId: prodId, product }}
        onClick={handleCardClick}
        className="group relative bg-white rounded-md border border-slate-200/90 hover:border-orange-500 hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between cursor-pointer overflow-hidden block no-underline text-inherit h-full"
      >
        {/* Out of stock badge */}
        {isOutOfStock && (
          <div className="absolute top-2 left-2 z-10 pointer-events-none">
            <span className="px-1.5 py-0.5 rounded bg-slate-900/85 text-white text-[9px] font-bold shadow-sm">
              Hết hàng
            </span>
          </div>
        )}

        {/* Shopee Tag Giảm Giá Góc Phải Trên */}
        {hasDiscount && (
          <div className="absolute top-0 right-0 z-10 bg-yellow-400 text-red-600 text-[10px] font-black px-1.5 py-0.5 rounded-bl-sm shadow-2xs flex flex-col items-center leading-tight">
            <span>-{discountPercent}%</span>
            <span className="text-[7.5px] text-white font-extrabold uppercase tracking-tight bg-red-600 px-0.5 rounded-2xs">GIẢM</span>
          </div>
        )}

        {/* Khung ảnh bìa, nền sáng nhẹ */}
        <div className={`relative ${aspectRatio} w-full overflow-hidden bg-slate-50 flex items-center justify-center border-b border-slate-100/80`}>
          <img
            src={product.HinhAnhChinh || 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=500&auto=format&fit=crop&q=80'}
            alt={product.TenSanPham}
            className="w-full h-full object-contain p-1.5 group-hover:scale-105 transition-transform duration-300"
            loading="lazy"
          />

          {/* Nút Xem Nhanh hiện khi hover (Desktop) */}
          <div className="absolute inset-x-0 bottom-0 p-1.5 bg-gradient-to-t from-slate-900/60 to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center z-10">
            <button
              type="button"
              onClick={handleQuickViewOpen}
              className="px-2.5 py-1 bg-white/95 hover:bg-white text-slate-800 text-[11px] font-bold rounded shadow-xs flex items-center gap-1.5 transition-all hover:scale-105 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5 text-orange-500" /> Xem nhanh
            </button>
          </div>
        </div>

        {/* Nội dung thông tin thẻ */}
        <div className="p-2 sm:p-2.5 flex-1 flex flex-col justify-between space-y-1.5">
          {/* Tên sản phẩm tối đa 2 dòng (đã bỏ chữ Mall và Rẻ Vô Địch) */}
          <div>
            <h3
              className="text-xs sm:text-[13px] text-slate-800 line-clamp-2 leading-snug min-h-[2.25rem] sm:min-h-[2.5rem] group-hover:text-[#ee4d2d] transition-colors"
              title={product.TenSanPham}
            >
              {product.TenSanPham}
            </h3>

            {/* Tag phụ phân loại (nếu có thông tin độ tuổi) */}
            {product.DoTuoi && (
              <div className="flex items-center gap-1 mt-1 flex-wrap">
                <span className="text-[9px] text-slate-500 bg-slate-100 px-1 py-0.2 rounded-2xs font-medium leading-none">
                  {product.DoTuoi}
                </span>
              </div>
            )}
          </div>

          {/* Cụm Giá + Rating + Đã Bán + Tỉnh/Thành Phố */}
          <div className="pt-1 flex flex-col justify-end">
            {/* Giá hiện tại và Giá gốc gạch ngang */}
            <div className="flex items-baseline gap-1.5 flex-wrap">
              <span className="text-xs sm:text-sm font-black text-[#ee4d2d]">
                {currentPrice.toLocaleString('vi-VN')}₫
              </span>
              {hasDiscount && (
                <span className="text-[10px] sm:text-[11px] text-slate-400 line-through">
                  {originalPrice.toLocaleString('vi-VN')}₫
                </span>
              )}
            </div>

            {/* Dòng Đánh Giá & Số Lượng Đã Bán */}
            <div className="flex items-center gap-1 text-[10px] sm:text-[11px] text-slate-500 mt-1">
              <div className="flex items-center font-bold">
                <Star className={`w-2.5 h-2.5 sm:w-3 sm:h-3 mr-0.5 ${hasRating ? 'fill-amber-400 text-amber-400' : 'fill-slate-200 text-slate-300'}`} />
                <span className={hasRating ? 'text-amber-500' : 'text-slate-400'}>{rating}</span>
              </div>
              <span className="text-slate-300">•</span>
              <span className="truncate">Đã bán {soldFormatted}</span>
            </div>

            {/* Tỉnh / Thành Phố gian hàng */}
            <div className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5 truncate">
              {location}
            </div>

            {/* Nút Thêm vào giỏ hàng */}
            <div className="pt-2 mt-auto">
              <button
                type="button"
                onClick={handleAddToCart}
                disabled={isOutOfStock || isAdding}
                className={`w-full py-1.5 px-2 rounded-md text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1.5 transition-all duration-200 cursor-pointer ${
                  isOutOfStock
                    ? 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
                    : isAdded
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'bg-orange-50 hover:bg-[#ee4d2d] text-[#ee4d2d] hover:text-white border border-orange-200 hover:border-[#ee4d2d] active:scale-95 shadow-2xs'
                }`}
                title={isOutOfStock ? 'Sản phẩm tạm hết hàng' : 'Thêm sản phẩm này vào giỏ hàng'}
              >
                {isAdded ? (
                  <>
                    <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                    <span>Đã thêm vào giỏ!</span>
                  </>
                ) : (
                  <>
                    <ShoppingCart className="w-3.5 h-3.5" />
                    <span>{isOutOfStock ? 'Hết hàng' : 'Thêm vào giỏ'}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </Link>

      {/* QUICK VIEW MODAL (U019) */}
      {showQuickView && (
        <div
          onClick={(e) => {
            e.stopPropagation();
            setShowQuickView(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-200"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl p-5 sm:p-6 max-w-2xl sm:max-w-3xl w-full shadow-2xl border border-slate-100 relative max-h-[90vh] overflow-y-auto no-scrollbar grid grid-cols-1 sm:grid-cols-2 gap-5 sm:gap-6"
          >
            {/* Close button */}
            <button
              onClick={() => setShowQuickView(false)}
              className="absolute top-4 right-4 p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-full transition-colors z-10"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Left Cover Image & Gallery */}
            <div className="flex flex-col space-y-2.5">
              <div className="aspect-[3/4] rounded-2xl overflow-hidden bg-slate-50 border border-slate-200 relative group flex items-center justify-center select-none">
                <img
                  src={
                    quickImages[activeImgIndex] ||
                    quickSelectedVariant?.HinhAnh ||
                    product.HinhAnhChinh ||
                    'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=500&auto=format&fit=crop&q=80'
                  }
                  alt={product.TenSanPham}
                  className="w-full h-full object-contain p-2 transition-all duration-300"
                />

                {/* Nút chuyển ảnh Next / Prev */}
                {quickImages.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveImgIndex((prev) => (prev > 0 ? prev - 1 : quickImages.length - 1));
                      }}
                      className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 hover:bg-white text-slate-700 shadow-md flex items-center justify-center opacity-80 group-hover:opacity-100 transition-all hover:scale-110 cursor-pointer z-10"
                      title="Ảnh trước"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveImgIndex((prev) => (prev < quickImages.length - 1 ? prev + 1 : 0));
                      }}
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 hover:bg-white text-slate-700 shadow-md flex items-center justify-center opacity-80 group-hover:opacity-100 transition-all hover:scale-110 cursor-pointer z-10"
                      title="Ảnh tiếp theo"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>

                    {/* Chỉ báo số lượng ảnh */}
                    <div className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded-full bg-slate-900/75 text-white text-[10px] font-bold shadow-xs pointer-events-none z-10">
                      {activeImgIndex + 1} / {quickImages.length}
                    </div>
                  </>
                )}

                {/* Nút Yêu thích */}
                <button
                  type="button"
                  onClick={handleToggleFav}
                  className={`absolute top-3 right-3 p-2.5 rounded-full shadow-md transition-all z-10 cursor-pointer ${
                    isFavorited
                      ? 'bg-rose-50 text-rose-500'
                      : 'bg-white/90 text-slate-400 hover:text-rose-500'
                  }`}
                  title={isFavorited ? 'Bỏ yêu thích' : 'Yêu thích truyện'}
                >
                  <Heart className={`w-4 h-4 ${isFavorited ? 'fill-rose-500' : ''}`} />
                </button>
              </div>

              {/* Dải ảnh Thumbnail thu nhỏ */}
              {quickImages.length > 1 && (
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1">
                  {quickImages.map((imgUrl, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveImgIndex(idx);
                      }}
                      onMouseEnter={() => setActiveImgIndex(idx)}
                      className={`w-12 h-14 rounded-lg overflow-hidden border-2 shrink-0 transition-all cursor-pointer bg-white p-0.5 ${
                        activeImgIndex === idx
                          ? 'border-[#ee4d2d] scale-105 shadow-xs ring-1 ring-orange-300'
                          : 'border-slate-200 opacity-60 hover:opacity-100 hover:border-slate-400'
                      }`}
                      title={`Xem ảnh ${idx + 1}`}
                    >
                      <img src={imgUrl} alt="" className="w-full h-full object-contain" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Right Details */}
            <div className="flex flex-col justify-between space-y-3.5">
              <div>
                <div className="flex items-center gap-2 flex-wrap mb-1">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-orange-600 bg-orange-50 px-2.5 py-0.5 rounded-full">
                    {product.TenCuaHang || 'Gian hàng Bookora'}
                  </span>
                  {product.HinhThuc && (
                    <span className="text-[10px] font-bold text-sky-700 bg-sky-50 px-2 py-0.5 rounded-full">
                      {product.HinhThuc}
                    </span>
                  )}
                  {product.DoTuoi && (
                    <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full">
                      Độ tuổi: {product.DoTuoi}
                    </span>
                  )}
                </div>

                <h2 className="text-base sm:text-lg font-black text-slate-900 leading-snug">
                  {product.TenSanPham}
                </h2>

                <div className="mt-1 space-y-0.5 text-xs text-slate-500">
                  <p>Tác giả: <strong className="text-slate-800">{product.TacGia || 'Đang cập nhật'}</strong></p>
                  {product.NhaXuatBan && (
                    <p>Nhà xuất bản: <strong className="text-slate-800">{product.NhaXuatBan}</strong></p>
                  )}
                </div>

                {/* Price Display */}
                <div className="mt-2.5 p-2.5 sm:p-3 bg-orange-50/60 rounded-2xl border border-orange-100 flex items-baseline gap-2.5 flex-wrap">
                  <span className="text-xl sm:text-2xl font-black text-[#ee4d2d]">
                    {quickSelectedVariant
                      ? `${quickDisplayPrice.toLocaleString('vi-VN')}₫`
                      : quickMinPrice === quickMaxPrice
                      ? `${quickMinPrice.toLocaleString('vi-VN')}₫`
                      : `${quickMinPrice.toLocaleString('vi-VN')}₫ - ${quickMaxPrice.toLocaleString('vi-VN')}₫`}
                  </span>
                  {quickHasDiscount && (
                    <span className="text-xs text-slate-400 line-through">
                      {quickOriginalPrice.toLocaleString('vi-VN')}₫
                    </span>
                  )}
                  {quickHasDiscount && (
                    <span className="text-xs font-bold text-rose-600 bg-rose-100 px-2 py-0.5 rounded-full">
                      Tiết kiệm {quickDiscountPercent}%
                    </span>
                  )}
                </div>

                {/* Short description */}
                <div className="mt-2.5 text-xs text-slate-600 line-clamp-2 bg-slate-50 p-2.5 rounded-xl border border-slate-100 leading-relaxed">
                  {product.MoTa || 'Tác phẩm truyện tranh chính hãng phân phối trên nền tảng Bookora với chất lượng in chuẩn nét.'}
                </div>

                {/* Phân loại thuộc tính 1 (Tập / Tình trạng / Phân loại) */}
                {quickGroup1Options.length > 0 && (
                  <div className="mt-3 space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                      <span>{quickGroup1Name}:</span>
                      {quickSelectedGiaTri1 && (
                        <span className="text-[#ee4d2d] font-semibold">({quickSelectedGiaTri1})</span>
                      )}
                    </label>
                    <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto no-scrollbar py-0.5">
                      {quickGroup1Options.map((opt) => {
                        const isSelected = quickSelectedGiaTri1 === opt;
                        let isOptOutOfStock = false;
                        let isOptUnavailable = false;

                        if (quickSelectedGiaTri2) {
                          const targetV = quickVariants.find(
                            (v) => (v.GiaTri1 || v.giaTri1) === opt && (v.GiaTri2 || v.giaTri2) === quickSelectedGiaTri2
                          );
                          if (!targetV) isOptUnavailable = true;
                          else if ((targetV.SoLuongTon ?? 0) <= 0) isOptOutOfStock = true;
                        } else {
                          const related = quickVariants.filter((v) => (v.GiaTri1 || v.giaTri1) === opt);
                          if (related.length === 0) isOptUnavailable = true;
                          else if (related.every((v) => (v.SoLuongTon ?? 0) <= 0)) isOptOutOfStock = true;
                        }

                        const isDisabled = isOptUnavailable || isOptOutOfStock;

                        return (
                          <button
                            key={opt}
                            type="button"
                            disabled={isDisabled}
                            onClick={() => {
                              setQuickSelectedGiaTri1(isSelected ? null : opt);
                              setQuickVariantError('');
                            }}
                            className={`px-2.5 py-1 rounded-xl text-xs font-semibold border transition-all cursor-pointer flex items-center gap-1 ${
                              isSelected
                                ? 'bg-orange-50 text-[#ee4d2d] border-[#ee4d2d] ring-1 ring-[#ee4d2d] shadow-2xs font-bold'
                                : isDisabled
                                ? 'bg-slate-100 text-slate-400 border-slate-200 opacity-60 cursor-not-allowed line-through'
                                : 'bg-white hover:border-orange-400 text-slate-700 border-slate-200'
                            }`}
                          >
                            {isSelected && <Check className="w-3 h-3 stroke-[2.5]" />}
                            <span>{opt}</span>
                            {isOptUnavailable && (
                              <span className="text-[10px] text-slate-400 no-underline font-normal">(Không có)</span>
                            )}
                            {!isOptUnavailable && isOptOutOfStock && (
                              <span className="text-[10px] text-rose-500 no-underline font-normal">(Hết)</span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Phân loại thuộc tính 2 (Phiên bản / Bìa / Quà tặng) */}
                {quickGroup2Options.length > 0 && (
                  <div className="mt-2.5 space-y-1.5 pt-2 border-t border-slate-100">
                    <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                      <span>{quickGroup2Name}:</span>
                      {quickSelectedGiaTri2 && (
                        <span className="text-[#ee4d2d] font-semibold">({quickSelectedGiaTri2})</span>
                      )}
                    </label>
                    <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto no-scrollbar py-0.5">
                      {quickGroup2Options.map((opt) => {
                        const isSelected = quickSelectedGiaTri2 === opt;
                        let isOptOutOfStock = false;
                        let isOptUnavailable = false;

                        if (quickSelectedGiaTri1) {
                          const targetV = quickVariants.find(
                            (v) => (v.GiaTri1 || v.giaTri1) === quickSelectedGiaTri1 && (v.GiaTri2 || v.giaTri2) === opt
                          );
                          if (!targetV) isOptUnavailable = true;
                          else if ((targetV.SoLuongTon ?? 0) <= 0) isOptOutOfStock = true;
                        } else {
                          const related = quickVariants.filter((v) => (v.GiaTri2 || v.giaTri2) === opt);
                          if (related.length === 0) isOptUnavailable = true;
                          else if (related.every((v) => (v.SoLuongTon ?? 0) <= 0)) isOptOutOfStock = true;
                        }

                        const isDisabled = isOptUnavailable || isOptOutOfStock;

                        return (
                          <button
                            key={opt}
                            type="button"
                            disabled={isDisabled}
                            onClick={() => {
                              setQuickSelectedGiaTri2(isSelected ? null : opt);
                              setQuickVariantError('');
                            }}
                            className={`px-2.5 py-1 rounded-xl text-xs font-semibold border transition-all cursor-pointer flex items-center gap-1 ${
                              isSelected
                                ? 'bg-orange-50 text-[#ee4d2d] border-[#ee4d2d] ring-1 ring-[#ee4d2d] shadow-2xs font-bold'
                                : isDisabled
                                ? 'bg-slate-100 text-slate-400 border-slate-200 opacity-60 cursor-not-allowed line-through'
                                : 'bg-white hover:border-orange-400 text-slate-700 border-slate-200'
                            }`}
                          >
                            {isSelected && <Check className="w-3 h-3 stroke-[2.5]" />}
                            <span>{opt}</span>
                            {isOptUnavailable && (
                              <span className="text-[10px] text-slate-400 no-underline font-normal">(Không có)</span>
                            )}
                            {!isOptUnavailable && isOptOutOfStock && (
                              <span className="text-[10px] text-rose-500 no-underline font-normal">(Hết)</span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Ghi chú tình trạng nếu có */}
                {quickConditionNote && (
                  <div className="mt-2.5 p-2 rounded-xl bg-amber-50/90 border border-amber-200 text-amber-900 flex items-start gap-1.5 text-xs">
                    <Info className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold text-amber-800">Tình trạng: </span>
                      <span>{quickConditionNote}</span>
                    </div>
                  </div>
                )}

                {/* Stock info */}
                <div className="mt-2.5 flex items-center justify-between text-xs text-slate-500">
                  <span>
                    Tồn kho: <strong className={quickIsOutOfStock ? 'text-rose-600 font-bold' : 'text-slate-800'}>
                      {quickIsOutOfStock ? 'Hết hàng' : `${quickAvailableStock} cuốn`}
                    </strong>
                  </span>
                  <span>Đã bán: <strong className="text-slate-800">{product.SoLuongDaBan || 0}</strong></span>
                </div>

                {/* Quantity selector */}
                {!quickIsOutOfStock && (
                  <div className="mt-2.5 flex items-center gap-3">
                    <span className="text-xs font-bold text-slate-700">Số lượng:</span>
                    <div className="flex items-center border border-slate-200 rounded-xl overflow-hidden bg-slate-50">
                      <button
                        type="button"
                        disabled={quickQty <= 1}
                        onClick={() => setQuickQty((prev) => Math.max(1, prev - 1))}
                        className="p-1.5 hover:bg-slate-200 text-slate-600 transition-colors disabled:opacity-40"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <input
                        type="number"
                        min="1"
                        max={quickAvailableStock || 99}
                        value={quickQty}
                        onChange={(e) => {
                          const val = parseInt(e.target.value) || 1;
                          setQuickQty(Math.min(quickAvailableStock || 99, Math.max(1, val)));
                        }}
                        className="w-12 text-center text-xs font-bold bg-transparent border-none focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={quickQty >= quickAvailableStock}
                        onClick={() => setQuickQty((prev) => Math.min(quickAvailableStock || 99, prev + 1))}
                        className="p-1.5 hover:bg-slate-200 text-slate-600 transition-colors disabled:opacity-40"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Lỗi nếu chưa chọn thuộc tính */}
                {quickVariantError && (
                  <div className="mt-2.5 p-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 text-xs flex items-center gap-1.5 animate-in fade-in duration-200">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{quickVariantError}</span>
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={quickIsOutOfStock || isQuickAdding}
                    onClick={handleQuickAddToCart}
                    className={`py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      quickIsOutOfStock
                        ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                        : isQuickAdded
                        ? 'bg-emerald-600 text-white shadow-emerald-500/25'
                        : 'bg-orange-50 hover:bg-orange-100 text-orange-600 border border-orange-200 active:scale-95'
                    }`}
                  >
                    {isQuickAdding ? (
                      <span>Đang thêm...</span>
                    ) : isQuickAdded ? (
                      <>
                        <Check className="w-3.5 h-3.5 stroke-[2.5]" /> Đã thêm giỏ hàng
                      </>
                    ) : (
                      <>
                        <ShoppingCart className="w-3.5 h-3.5" /> Thêm vào giỏ
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={quickIsOutOfStock || isQuickAdding}
                    onClick={handleQuickBuyNow}
                    className={`py-2.5 rounded-xl text-xs font-bold text-white shadow-md flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      quickIsOutOfStock
                        ? 'bg-slate-300 cursor-not-allowed'
                        : 'bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 shadow-orange-500/25 active:scale-95'
                    }`}
                  >
                    <Zap className="w-3.5 h-3.5" /> Mua ngay
                  </button>
                </div>

                <Link
                  to={getProductPath(product)}
                  state={{ productId: prodId, product }}
                  onClick={() => {
                    setShowQuickView(false);
                    if (onSelectProduct) onSelectProduct(prodId, product);
                  }}
                  className="w-full py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition-colors flex items-center justify-center gap-1 no-underline"
                >
                  <BookOpen className="w-3.5 h-3.5" /> Xem toàn bộ chi tiết truyện →
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* POPUP CHỌN PHÂN LOẠI CHO SẢN PHẨM CÓ TRÊN 1 THUỘC TÍNH */}
      <ProductVariantModal
        isOpen={showVariantModal}
        onClose={() => setShowVariantModal(false)}
        product={fullProductDetail || product}
        onAddToCartSuccess={() => {
          setIsAdded(true);
          setTimeout(() => setIsAdded(false), 1600);
        }}
        onBuyNow={onBuyNow}
      />
    </>
  );
}
