import React, { useState, useMemo, useEffect } from 'react';
import { X, ShoppingCart, Zap, Check, AlertCircle, Info, Plus, Minus } from 'lucide-react';
import { useCart } from '../contexts/CartContext.jsx';

export default function ProductVariantModal({
  isOpen,
  onClose,
  product,
  onAddToCartSuccess,
  onBuyNow
}) {
  const { addToCart, showToast } = useCart();

  const [selectedGiaTri1, setSelectedGiaTri1] = useState(null);
  const [selectedGiaTri2, setSelectedGiaTri2] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // Lấy danh sách biến thể khả dụng từ sản phẩm
  const variants = useMemo(() => {
    if (!product) return [];
    const raw = product.BienTheSanPhams || product.bienTheSanPhams || [];
    return raw.filter(
      (v) => v.TrangThai !== false && v.trangThai !== false && v.TrangThai !== 'KhongBan' && v.trangThai !== 'KhongBan'
    );
  }, [product]);

  // Tên nhóm phân loại 1 & 2
  const group1Name =
    product?.TenNhomPhanLoai1 ||
    product?.tenNhomPhanLoai1 ||
    variants[0]?.TenNhom1 ||
    variants[0]?.tenNhom1 ||
    'Phân loại';

  const group1Options = useMemo(() => {
    return [...new Set(variants.map((v) => v.GiaTri1 || v.giaTri1).filter(Boolean))];
  }, [variants]);

  const group2Name =
    product?.TenNhomPhanLoai2 ||
    product?.tenNhomPhanLoai2 ||
    variants[0]?.TenNhom2 ||
    variants[0]?.tenNhom2 ||
    (variants.some((v) => v.GiaTri2 || v.giaTri2) ? 'Phiên bản' : '');

  const group2Options = useMemo(() => {
    return [...new Set(variants.map((v) => v.GiaTri2 || v.giaTri2).filter(Boolean))];
  }, [variants]);

  // Reset state mỗi khi modal mở hoặc product thay đổi
  useEffect(() => {
    if (isOpen) {
      setSelectedGiaTri1(null);
      setSelectedGiaTri2(null);
      setQuantity(1);
      setErrorMessage('');
      setIsSubmitting(false);

      // Nếu nhóm 1 chỉ có 1 tùy chọn duy nhất, tự động chọn
      if (group1Options.length === 1) {
        setSelectedGiaTri1(group1Options[0]);
      }
      // Nếu nhóm 2 chỉ có 1 tùy chọn duy nhất, tự động chọn
      if (group2Options.length === 1) {
        setSelectedGiaTri2(group2Options[0]);
      }
    }
  }, [isOpen, product, group1Options, group2Options]);

  // Biến thể khớp với lựa chọn hiện tại
  const selectedVariant = useMemo(() => {
    if (variants.length === 0) return null;
    if (group1Options.length > 0 && !selectedGiaTri1) return null;
    if (group2Options.length > 0 && !selectedGiaTri2) return null;

    return (
      variants.find((v) => {
        const match1 = group1Options.length === 0 || (v.GiaTri1 || v.giaTri1) === selectedGiaTri1;
        const match2 = group2Options.length === 0 || (v.GiaTri2 || v.giaTri2 || null) === (selectedGiaTri2 || null);
        return match1 && match2;
      }) || null
    );
  }, [variants, selectedGiaTri1, selectedGiaTri2, group1Options, group2Options]);

  // Ghi chú tình trạng sách cũ (nếu có)
  const conditionNote = useMemo(() => {
    if (selectedVariant?.GhiChuTinhTrang) return selectedVariant.GhiChuTinhTrang;
    if (selectedGiaTri1) {
      const match = variants.find(
        (v) => (v.GiaTri1 || v.giaTri1) === selectedGiaTri1 && (v.GhiChuTinhTrang || v.ghiChuTinhTrang)
      );
      if (match?.GhiChuTinhTrang || match?.ghiChuTinhTrang) {
        return match.GhiChuTinhTrang || match.ghiChuTinhTrang;
      }
    }
    return product?.GhiChuTinhTrang || null;
  }, [selectedVariant, selectedGiaTri1, variants, product]);

  // Giá, tồn kho và ảnh hiển thị
  const validPrices = useMemo(() => {
    if (variants.length === 0) return [];
    return variants.map((v) => v.GiaKhuyenMai || v.Gia || 0).filter((p) => p > 0);
  }, [variants]);

  const minPrice = validPrices.length > 0 ? Math.min(...validPrices) : product?.GiaKhuyenMai || product?.Gia || 0;
  const maxPrice = validPrices.length > 0 ? Math.max(...validPrices) : product?.Gia || minPrice;

  let displayPrice = minPrice;
  let originalPrice = maxPrice;
  let hasDiscount = false;
  let availableStock = product?.SoLuongTon || 0;

  if (selectedVariant) {
    displayPrice = selectedVariant.GiaKhuyenMai || selectedVariant.Gia || 0;
    originalPrice = selectedVariant.Gia || displayPrice;
    hasDiscount = Boolean(selectedVariant.GiaKhuyenMai && selectedVariant.GiaKhuyenMai < selectedVariant.Gia);
    availableStock = selectedVariant.SoLuongTon ?? 0;
  } else if (variants.length > 0) {
    availableStock = variants.reduce((sum, v) => sum + (v.SoLuongTon ?? 0), 0);
    hasDiscount = product?.GiaKhuyenMai && product?.GiaKhuyenMai < product?.Gia;
  }

  const isOutOfStock = availableStock <= 0;
  const displayImage = selectedVariant?.HinhAnh || product?.HinhAnhChinh || 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=500';

  if (!isOpen || !product) return null;

  // Xử lý xác nhận Thêm vào giỏ hàng
  const handleConfirmAddToCart = async () => {
    setErrorMessage('');

    if (group1Options.length > 0 && !selectedGiaTri1) {
      setErrorMessage(`Vui lòng chọn ${group1Name}`);
      return;
    }

    if (group2Options.length > 0 && !selectedGiaTri2) {
      setErrorMessage(`Vui lòng chọn ${group2Name}`);
      return;
    }

    if (isOutOfStock) {
      setErrorMessage('Phân loại truyện đã chọn tạm thời hết hàng!');
      return;
    }

    const prodId = product.SanPhamId || product.id;
    setIsSubmitting(true);

    try {
      const variantDetails = selectedVariant
        ? {
            BienTheId: selectedVariant.BienTheId,
            Gia: selectedVariant.Gia,
            GiaKhuyenMai: selectedVariant.GiaKhuyenMai,
            HinhAnh: selectedVariant.HinhAnh || product.HinhAnhChinh,
            TenBienThe: `${group1Name ? group1Name + ': ' : ''}${selectedVariant.GiaTri1 || selectedVariant.giaTri1}${
              selectedVariant.GiaTri2 ? ' - ' + (group2Name ? group2Name + ': ' : '') + selectedVariant.GiaTri2 : ''
            }`
          }
        : null;

      const res = await addToCart(
        prodId,
        quantity,
        product,
        selectedVariant?.BienTheId || null,
        variantDetails
      );

      if (res !== false) {
        onClose();
        if (onAddToCartSuccess) {
          onAddToCartSuccess(prodId, quantity, selectedVariant);
        }
      }
    } catch (err) {
      console.error('Lỗi khi thêm vào giỏ:', err);
      setErrorMessage(err.message || 'Có lỗi xảy ra, vui lòng thử lại');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Xử lý Mua ngay (nếu có prop onBuyNow)
  const handleConfirmBuyNow = () => {
    setErrorMessage('');

    if (group1Options.length > 0 && !selectedGiaTri1) {
      setErrorMessage(`Vui lòng chọn ${group1Name}`);
      return;
    }

    if (group2Options.length > 0 && !selectedGiaTri2) {
      setErrorMessage(`Vui lòng chọn ${group2Name}`);
      return;
    }

    if (isOutOfStock) {
      setErrorMessage('Phân loại truyện đã chọn tạm thời hết hàng!');
      return;
    }

    const prodId = product.SanPhamId || product.id;
    const augmentedProduct = {
      ...product,
      BienTheId: selectedVariant?.BienTheId || null,
      Gia: selectedVariant?.Gia || product.Gia,
      GiaKhuyenMai: selectedVariant?.GiaKhuyenMai || product.GiaKhuyenMai,
      TenBienThe: selectedVariant
        ? `${group1Name ? group1Name + ': ' : ''}${selectedVariant.GiaTri1 || selectedVariant.giaTri1}${
            selectedVariant.GiaTri2 ? ' - ' + (group2Name ? group2Name + ': ' : '') + selectedVariant.GiaTri2 : ''
          }`
        : null,
      SelectedVariant: selectedVariant
    };

    onClose();
    if (onBuyNow) {
      onBuyNow(augmentedProduct, quantity, selectedVariant);
    } else {
      addToCart(prodId, quantity, product, selectedVariant?.BienTheId || null);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-200"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-100 w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200"
      >
        {/* Header thông tin tóm tắt sản phẩm & giá */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex items-start gap-3 sm:gap-4 relative bg-slate-50/50">
          {/* Nút đóng */}
          <button
            type="button"
            onClick={onClose}
            className="absolute top-3 right-3 p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/80 rounded-full transition-colors cursor-pointer z-10"
            title="Đóng"
          >
            <X className="w-5 h-5" />
          </button>

          {/* Ảnh bìa (tự đổi khi chọn biến thể có ảnh) */}
          <div className="w-20 h-24 sm:w-24 sm:h-28 rounded-xl overflow-hidden border border-slate-200 bg-white shrink-0 p-1 flex items-center justify-center shadow-2xs">
            <img
              src={displayImage}
              alt={product.TenSanPham}
              className="w-full h-full object-contain transition-all duration-200"
            />
          </div>

          {/* Thông tin Giá + Tồn kho + Tên */}
          <div className="flex-1 pr-6 flex flex-col justify-between self-stretch">
            <div>
              <h3 className="text-xs sm:text-sm font-bold text-slate-800 line-clamp-2 leading-snug" title={product.TenSanPham}>
                {product.TenSanPham}
              </h3>

              {/* Hiển thị Giá */}
              <div className="mt-1.5 flex items-baseline gap-2 flex-wrap">
                <span className="text-base sm:text-lg font-black text-[#ee4d2d]">
                  {selectedVariant
                    ? `${displayPrice.toLocaleString('vi-VN')}₫`
                    : minPrice === maxPrice
                    ? `${minPrice.toLocaleString('vi-VN')}₫`
                    : `${minPrice.toLocaleString('vi-VN')}₫ - ${maxPrice.toLocaleString('vi-VN')}₫`}
                </span>
                {hasDiscount && (
                  <span className="text-xs text-slate-400 line-through">
                    {originalPrice.toLocaleString('vi-VN')}₫
                  </span>
                )}
              </div>
            </div>

            {/* Tồn kho */}
            <div className="text-[11px] sm:text-xs text-slate-500 mt-1">
              <span>Kho: </span>
              <strong className={isOutOfStock ? 'text-rose-600 font-bold' : 'text-slate-700'}>
                {isOutOfStock ? 'Hết hàng' : `${availableStock} sản phẩm`}
              </strong>
            </div>
          </div>
        </div>

        {/* Thân Modal: Các nhóm phân loại */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 no-scrollbar flex-1">
          {/* Nhóm phân loại 1 */}
          {group1Options.length > 0 && (
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <span>{group1Name}:</span>
                {selectedGiaTri1 && (
                  <span className="text-[#ee4d2d] font-semibold">({selectedGiaTri1})</span>
                )}
              </label>

              <div className="flex flex-wrap gap-2">
                {group1Options.map((opt) => {
                  const isSelected = selectedGiaTri1 === opt;

                  // Kiểm tra tồn kho & tính khả dụng
                  let isOptOutOfStock = false;
                  let isOptUnavailable = false;

                  if (selectedGiaTri2) {
                    const targetV = variants.find(
                      (v) => (v.GiaTri1 || v.giaTri1) === opt && (v.GiaTri2 || v.giaTri2) === selectedGiaTri2
                    );
                    if (!targetV) {
                      isOptUnavailable = true;
                    } else if ((targetV.SoLuongTon ?? 0) <= 0) {
                      isOptOutOfStock = true;
                    }
                  } else {
                    const related = variants.filter((v) => (v.GiaTri1 || v.giaTri1) === opt);
                    if (related.length === 0) {
                      isOptUnavailable = true;
                    } else if (related.every((v) => (v.SoLuongTon ?? 0) <= 0)) {
                      isOptOutOfStock = true;
                    }
                  }

                  const isDisabled = isOptUnavailable || isOptOutOfStock;

                  return (
                    <button
                      key={opt}
                      type="button"
                      disabled={isDisabled}
                      onClick={() => {
                        setSelectedGiaTri1(isSelected ? null : opt);
                        setErrorMessage('');
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer flex items-center gap-1.5 ${
                        isSelected
                          ? 'bg-orange-50 text-[#ee4d2d] border-[#ee4d2d] ring-1 ring-[#ee4d2d] shadow-2xs'
                          : isDisabled
                          ? 'bg-slate-100 text-slate-400 border-slate-200 opacity-60 cursor-not-allowed line-through'
                          : 'bg-white hover:border-orange-400 text-slate-700 border-slate-200'
                      }`}
                    >
                      {isSelected && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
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

          {/* Nhóm phân loại 2 (nếu có) */}
          {group2Options.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <span>{group2Name}:</span>
                {selectedGiaTri2 && (
                  <span className="text-[#ee4d2d] font-semibold">({selectedGiaTri2})</span>
                )}
              </label>

              <div className="flex flex-wrap gap-2">
                {group2Options.map((opt) => {
                  const isSelected = selectedGiaTri2 === opt;

                  // Kiểm tra tồn kho & tính khả dụng
                  let isOptOutOfStock = false;
                  let isOptUnavailable = false;

                  if (selectedGiaTri1) {
                    const targetV = variants.find(
                      (v) => (v.GiaTri1 || v.giaTri1) === selectedGiaTri1 && (v.GiaTri2 || v.giaTri2) === opt
                    );
                    if (!targetV) {
                      isOptUnavailable = true;
                    } else if ((targetV.SoLuongTon ?? 0) <= 0) {
                      isOptOutOfStock = true;
                    }
                  } else {
                    const related = variants.filter((v) => (v.GiaTri2 || v.giaTri2) === opt);
                    if (related.length === 0) {
                      isOptUnavailable = true;
                    } else if (related.every((v) => (v.SoLuongTon ?? 0) <= 0)) {
                      isOptOutOfStock = true;
                    }
                  }

                  const isDisabled = isOptUnavailable || isOptOutOfStock;

                  return (
                    <button
                      key={opt}
                      type="button"
                      disabled={isDisabled}
                      onClick={() => {
                        setSelectedGiaTri2(isSelected ? null : opt);
                        setErrorMessage('');
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer flex items-center gap-1.5 ${
                        isSelected
                          ? 'bg-orange-50 text-[#ee4d2d] border-[#ee4d2d] ring-1 ring-[#ee4d2d] shadow-2xs'
                          : isDisabled
                          ? 'bg-slate-100 text-slate-400 border-slate-200 opacity-60 cursor-not-allowed line-through'
                          : 'bg-white hover:border-orange-400 text-slate-700 border-slate-200'
                      }`}
                    >
                      {isSelected && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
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

          {/* Ghi chú tình trạng sách cũ (nếu có) */}
          {conditionNote && (
            <div className="p-2.5 rounded-xl bg-amber-50/90 border border-amber-200 text-amber-900 flex items-start gap-2 text-xs">
              <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold text-amber-800">Tình trạng: </span>
                <span>{conditionNote}</span>
              </div>
            </div>
          )}

          {/* Chọn số lượng */}
          {!isOutOfStock && (
            <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700">Số lượng:</span>
              <div className="flex items-center border border-slate-200 rounded-xl overflow-hidden bg-slate-50">
                <button
                  type="button"
                  disabled={quantity <= 1}
                  onClick={() => setQuantity((prev) => Math.max(1, prev - 1))}
                  className="p-1.5 hover:bg-slate-200 text-slate-600 transition-colors disabled:opacity-40 cursor-pointer"
                  title="Giảm số lượng"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <input
                  type="number"
                  min="1"
                  max={availableStock}
                  value={quantity}
                  onChange={(e) => {
                    const val = parseInt(e.target.value) || 1;
                    setQuantity(Math.min(availableStock, Math.max(1, val)));
                  }}
                  className="w-12 text-center text-xs font-bold bg-transparent border-none focus:outline-none"
                />
                <button
                  type="button"
                  disabled={quantity >= availableStock}
                  onClick={() => setQuantity((prev) => Math.min(availableStock, prev + 1))}
                  className="p-1.5 hover:bg-slate-200 text-slate-600 transition-colors disabled:opacity-40 cursor-pointer"
                  title="Tăng số lượng"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Cảnh báo lỗi (nếu chưa chọn đủ phân loại) */}
          {errorMessage && (
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}
        </div>

        {/* Footer: Nút Thêm vào giỏ hàng & Mua ngay */}
        <div className="p-3 sm:p-4 bg-slate-50/80 border-t border-slate-100 flex items-center gap-2">
          <button
            type="button"
            disabled={isOutOfStock || isSubmitting}
            onClick={handleConfirmAddToCart}
            className={`flex-1 py-2.5 sm:py-3 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm ${
              isOutOfStock
                ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                : 'bg-gradient-to-r from-orange-500 to-[#ee4d2d] hover:from-orange-600 hover:to-[#d73211] text-white active:scale-98 shadow-orange-500/25'
            }`}
          >
            {isSubmitting ? (
              <span>Đang thêm...</span>
            ) : (
              <>
                <ShoppingCart className="w-4 h-4" />
                <span>Thêm vào giỏ hàng</span>
              </>
            )}
          </button>

          {onBuyNow && (
            <button
              type="button"
              disabled={isOutOfStock || isSubmitting}
              onClick={handleConfirmBuyNow}
              className={`py-2.5 sm:py-3 px-4 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                isOutOfStock
                  ? 'bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200'
                  : 'bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-300 active:scale-98'
              }`}
            >
              <Zap className="w-4 h-4" />
              <span className="hidden sm:inline">Mua ngay</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
