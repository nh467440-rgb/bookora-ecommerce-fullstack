import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { customerApi } from '../../../services/customerApi.js';
import {
  Zap,
  ChevronRight,
  Clock,
  BookOpen,
  ShoppingCart,
  Check
} from 'lucide-react';
import { useCart } from '../../../contexts/CartContext.jsx';
import { getProductPath } from '../../../utils/slugUtils.js';
import ProductVariantModal from './ProductVariantModal.jsx';

export default function FlashSale({
  products = [],
  onSelectProduct,
  onBuyNow,
  onViewAll
}) {
  // Dự phòng nạp danh sách truyện tranh khuyến mãi thật từ CSDL BookoraDB nếu props products chưa có
  const { addToCart } = useCart();
  const [internalProducts, setInternalProducts] = useState([]);
  const [fetching, setFetching] = useState(false);
  const [addedItemIds, setAddedItemIds] = useState(new Set());
  const [variantModalProduct, setVariantModalProduct] = useState(null);
  const [showVariantModal, setShowVariantModal] = useState(false);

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

  const handleFlashAddToCart = async (p, e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!addToCart) return;

    let targetProduct = p.rawProduct || {
      SanPhamId: p.id,
      TenSanPham: p.title,
      Gia: p.originalPrice,
      GiaKhuyenMai: p.promoPrice,
      HinhAnhChinh: p.image
    };

    const rawVars = targetProduct.BienTheSanPhams || targetProduct.bienTheSanPhams;
    if (!Array.isArray(rawVars)) {
      try {
        const detailRes = await customerApi.getProductDetail(p.id);
        const detailData = detailRes?.data || detailRes?.Data || detailRes;
        if (detailData && (detailData.SanPhamId || detailData.id)) {
          targetProduct = detailData;
        }
      } catch (err) {}
    }

    if (checkHasMultipleAttributes(targetProduct)) {
      setVariantModalProduct(targetProduct);
      setShowVariantModal(true);
      return;
    }

    const validVars = (targetProduct.BienTheSanPhams || targetProduct.bienTheSanPhams || []).filter(
      (v) => v.TrangThai !== false && v.trangThai !== false && v.TrangThai !== 'KhongBan' && v.trangThai !== 'KhongBan'
    );
    if (validVars.length === 1) {
      const singleVar = validVars[0];
      const success = await addToCart(p.id, 1, targetProduct, singleVar.BienTheId, {
        BienTheId: singleVar.BienTheId,
        Gia: singleVar.Gia,
        GiaKhuyenMai: singleVar.GiaKhuyenMai,
        HinhAnh: singleVar.HinhAnh || targetProduct.HinhAnhChinh,
        TenBienThe: singleVar.GiaTri1 || singleVar.giaTri1
      });
      if (success !== false) {
        setAddedItemIds((prev) => new Set(prev).add(p.id));
        setTimeout(() => {
          setAddedItemIds((prev) => {
            const next = new Set(prev);
            next.delete(p.id);
            return next;
          });
        }, 1600);
      }
      return;
    }

    const success = await addToCart(p.id, 1, targetProduct);
    if (success !== false) {
      setAddedItemIds((prev) => new Set(prev).add(p.id));
      setTimeout(() => {
        setAddedItemIds((prev) => {
          const next = new Set(prev);
          next.delete(p.id);
          return next;
        });
      }, 1600);
    }
  };

  useEffect(() => {
    if (!products || products.length === 0) {
      let isMounted = true;
      setFetching(true);
      customerApi
        .getProducts({ isPromo: 'true', sort: 'bestseller', limit: 20 })
        .then((res) => {
          if (isMounted) {
            const list = Array.isArray(res) ? res : (res?.data || res?.Data || res?.items || []);
            setInternalProducts(list);
          }
        })
        .catch((err) => {
          console.warn('[FlashSale] Lỗi nạp danh sách truyện khuyến mãi thật:', err);
        })
        .finally(() => {
          if (isMounted) setFetching(false);
        });

      return () => {
        isMounted = false;
      };
    }
  }, [products]);

  // Gom toàn bộ danh sách truyện tranh THẬT từ CSDL BookoraDB (loại bỏ trùng lặp)
  const realProducts = useMemo(() => {
    const source = (products && products.length > 0) ? products : internalProducts;
    if (!source || !Array.isArray(source)) return [];

    const map = new Map();
    source.forEach((p) => {
      const id = p?.SanPhamId ?? p?.sanPhamId ?? p?.id;
      if (id && !map.has(id)) {
        map.set(id, p);
      }
    });
    return Array.from(map.values());
  }, [products, internalProducts]);

  // Tạo danh sách các mốc giờ Flash Sale liền mạch theo giờ thực tế trong ngày & ngày mai
  const timeSlots = useMemo(() => {
    const now = new Date();
    const currentHour = now.getHours();

    const standardHours = [9, 12, 15, 18, 21];
    let activeHour = 9;
    if (currentHour < 12) activeHour = 9;
    else if (currentHour < 15) activeHour = 12;
    else if (currentHour < 18) activeHour = 15;
    else if (currentHour < 21) activeHour = 18;
    else activeHour = 21;

    const pad = (n) => String(n).padStart(2, '0');
    const slots = [];

    // Tab 1: Khung giờ đang diễn ra
    slots.push({
      id: 'slot-1',
      time: `${pad(activeHour)}:00`,
      label: 'Đang diễn ra',
      isCurrent: true,
      isTomorrow: false
    });

    // Các khung giờ tiếp theo trong ngày
    let sIdx = 2;
    for (const h of standardHours) {
      if (h > activeHour) {
        slots.push({
          id: `slot-${sIdx++}`,
          time: `${pad(h)}:00`,
          label: 'Sắp diễn ra',
          isCurrent: false,
          isTomorrow: false
        });
      }
    }

    // Khung giờ Ngày mai (viết gọn trên cùng một hàng để không lệch chiều cao)
    slots.push({
      id: `slot-${sIdx++}`,
      time: '09:00 Ngày mai',
      label: 'Ngày mai',
      isCurrent: false,
      isTomorrow: true
    });

    return slots;
  }, []);

  const [activeSlotId, setActiveSlotId] = useState('slot-1');
  const activeSlot = timeSlots.find((s) => s.id === activeSlotId) || timeSlots[0];

  // Đồng hồ đếm ngược nhỏ gọn
  const [timeLeft, setTimeLeft] = useState({
    hours: 2,
    minutes: 43,
    seconds: 27
  });

  useEffect(() => {
    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev.seconds > 0) {
          return { ...prev, seconds: prev.seconds - 1 };
        } else if (prev.minutes > 0) {
          return { ...prev, minutes: prev.minutes - 1, seconds: 59 };
        } else if (prev.hours > 0) {
          return { hours: prev.hours - 1, minutes: 59, seconds: 59 };
        } else {
          return { hours: 2, minutes: 59, seconds: 59 };
        }
      });
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  // Danh sách sản phẩm tương ứng với từng khung giờ: 6 cột hiển thị (tối đa 6 cuốn)
  // DỮ LIỆU THẬT 100% TỪ CƠ SỞ DỮ LIỆU BOOKORADB (Không bịa giá, không dùng discountRate ảo)
  const displayProducts = useMemo(() => {
    if (!realProducts || realProducts.length === 0) return [];

    const slotIndex = timeSlots.findIndex((s) => s.id === activeSlotId);
    const idx = slotIndex >= 0 ? slotIndex : 0;
    const isLive = timeSlots[idx]?.isCurrent;

    // Hiển thị đúng 6 sản phẩm tương ứng với 6 cột
    const count = Math.min(6, realProducts.length);
    const selected = [];

    for (let i = 0; i < count; i++) {
      // Phân bổ danh sách truyện tranh thật xoay vòng theo từng khung giờ
      const itemIndex = (idx * 2 + i) % realProducts.length;
      const p = realProducts[itemIndex];
      if (!p) continue;

      const pId = p.SanPhamId ?? p.sanPhamId ?? p.id;
      const originalPrice = Number(p.Gia ?? p.gia ?? 0);
      const promoPrice = Number(p.GiaKhuyenMai ?? p.giaKhuyenMai ?? originalPrice);
      const discountPercent = originalPrice > promoPrice
        ? Math.round(((originalPrice - promoPrice) / originalPrice) * 100)
        : 0;

      const soldCount = Number(p.SoLuongDaBan ?? p.soLuongDaBan ?? 0);
      const stockCount = Number(p.SoLuongTon ?? p.soLuongTon ?? 0);

      selected.push({
        id: pId,
        rawProduct: p,
        title: p.TenSanPham ?? p.tenSanPham ?? 'Tập truyện tranh',
        image: p.HinhAnhChinh ?? p.hinhAnhChinh ?? p.HinhAnh ?? p.hinhAnh ?? 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=600&auto=format&fit=crop&q=80',
        originalPrice,
        promoPrice,
        discountPercent,
        soldCount,
        stockCount,
        isUpcoming: !isLive
      });
    }

    return selected;
  }, [realProducts, activeSlotId, timeSlots]);

  const padZero = (n) => String(n).padStart(2, '0');

  return (
    // 1. KHU VỰC FLASH SALE: Khung bo góc màu trắng nằm gọn giữa trang max-w-[1200px], rounded-xl, bg-white, shadow-sm
    <section id="flash-sale-section" className="w-full max-w-[1200px] mx-auto rounded-xl bg-white shadow-sm border border-slate-200/80 overflow-hidden select-none scroll-mt-20">
      
      {/* 2. GỘP HEADER + TABS KHUNG GIỜ THÀNH 1 KHỐI THỐNG NHẤT */}
      {/* HÀNG 1 (HEADER): Nền gradient cam-đỏ nhẹ, logo ⚡ FLASH SALE + đồng hồ đếm ngược, bên phải link Xem tất cả > */}
      <div className="bg-gradient-to-r from-orange-50/70 via-red-50/40 to-white px-4 sm:px-6 py-2.5 sm:py-3 flex items-center justify-between border-b border-slate-100">
        <div className="flex items-center gap-3 sm:gap-4 flex-wrap">
          <div className="flex items-center gap-1.5">
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-gradient-to-r from-red-600 to-orange-500 flex items-center justify-center text-white shadow-xs">
              <Zap className="w-4 h-4 fill-yellow-300 text-yellow-300" />
            </div>
            <h2 className="text-lg sm:text-xl font-black italic tracking-tight text-red-600 font-display uppercase">
              FLASH SALE
            </h2>
          </div>

          {/* Đồng hồ đếm ngược nhỏ gọn (02 : 43 : 27) */}
          <div className="flex items-center gap-1.5 text-xs">
            <span className="font-semibold text-slate-500 hidden sm:inline">
              {activeSlot.isCurrent ? 'Kết thúc trong:' : 'Bắt đầu sau:'}
            </span>
            <div className="flex items-center gap-1 font-mono font-bold">
              <span className="bg-slate-900 text-white px-1.5 py-0.5 rounded text-[11px]">
                {padZero(timeLeft.hours)}
              </span>
              <span className="text-slate-700 font-bold">:</span>
              <span className="bg-slate-900 text-white px-1.5 py-0.5 rounded text-[11px]">
                {padZero(timeLeft.minutes)}
              </span>
              <span className="text-slate-700 font-bold">:</span>
              <span className="bg-red-600 text-white px-1.5 py-0.5 rounded text-[11px] animate-pulse">
                {padZero(timeLeft.seconds)}
              </span>
            </div>
          </div>
        </div>

        {/* Nút Xem tất cả > */}
        <button
          type="button"
          onClick={onViewAll}
          className="text-xs sm:text-sm font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-0.5 transition-colors cursor-pointer group"
        >
          <span>Xem tất cả</span>
          <ChevronRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
        </button>
      </div>

      {/* HÀNG 2 (TABS KHUNG GIỜ): Đặt ngay sát dưới Header dạng tab ngang liền mạch (h-[44px] - h-[48px]) */}
      <div className="flex items-stretch border-b border-slate-200 h-[46px] overflow-x-auto no-scrollbar bg-slate-50/50">
        {timeSlots.map((slot) => {
          const isSelected = activeSlotId === slot.id;

          return (
            <button
              key={slot.id}
              type="button"
              onClick={() => setActiveSlotId(slot.id)}
              className={`flex-1 min-w-[120px] sm:min-w-0 h-full flex items-center justify-center gap-1.5 px-2.5 transition-colors cursor-pointer relative select-none ${
                isSelected
                  ? 'text-red-600 font-extrabold border-b-2 border-red-600 bg-white'
                  : 'text-slate-500 hover:text-slate-800 font-medium hover:bg-white/60'
              }`}
            >
              <span className="text-xs sm:text-sm font-black tracking-tight">{slot.time}</span>
              <span className={`text-[10px] sm:text-[11px] font-semibold ${isSelected ? 'text-red-600' : 'text-slate-400'}`}>
                {slot.isTomorrow ? '' : slot.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* 3. LƯỚI CARD TRUYỆN: 6 CỘT (grid-cols-2 sm:grid-cols-3 md:grid-cols-6) VỚI GAP-3 */}
      {fetching && displayProducts.length === 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3 p-3 sm:p-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="bg-slate-50 rounded-lg p-2.5 animate-pulse space-y-2">
              <div className="aspect-[3/4] bg-slate-200 rounded-md" />
              <div className="h-3.5 bg-slate-200 rounded w-3/4" />
              <div className="h-3.5 bg-slate-200 rounded w-1/2" />
            </div>
          ))}
        </div>
      ) : displayProducts.length === 0 ? (
        <div className="p-8 text-center text-slate-500 space-y-2">
          <BookOpen className="w-8 h-8 mx-auto text-slate-300" />
          <p className="font-bold text-sm text-slate-700">Chưa có truyện tranh mở bán trong khung giờ này</p>
          <p className="text-xs text-slate-400">Các tựa sách Flash Sale sẽ được cập nhật sớm nhất!</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3 p-3 sm:p-4">
          {displayProducts.map((p) => {
            const total = (p.soldCount || 0) + (p.stockCount || 10);
            const percent = total > 0 && p.soldCount > 0 ? Math.min(100, Math.round((p.soldCount / total) * 100)) : 0;

            const handleCardClick = () => {
              if (onSelectProduct && p.id) {
                onSelectProduct(p.id, p.rawProduct);
              }
            };

            return (
              <Link
                key={p.id}
                to={getProductPath(p.rawProduct || p, p.title)}
                state={{ productId: p.id, product: p.rawProduct }}
                onClick={handleCardClick}
                className="bg-white rounded-lg overflow-hidden border border-slate-100 hover:border-red-400 hover:shadow-md transition-all duration-200 flex flex-col justify-between cursor-pointer group no-underline text-inherit"
              >
                {/* Khung ảnh cố định tỷ lệ aspect-[3/4] với object-contain trên nền xám cực nhạt (#FAFAFA) kèm p-2 */}
                <div className="relative aspect-[3/4] w-full overflow-hidden bg-[#FAFAFA] p-2 flex items-center justify-center">
                  <img
                    src={p.image}
                    alt={p.title}
                    className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-300"
                    loading="lazy"
                  />
                  {p.discountPercent > 0 && (
                    <div className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded text-[10px] font-black bg-gradient-to-r from-red-600 to-orange-500 text-white shadow-2xs leading-none">
                      -{p.discountPercent}%
                    </div>
                  )}
                </div>

                {/* Tinh gọn thông tin bên dưới ảnh */}
                <div className="p-2 sm:p-2.5 flex-1 flex flex-col justify-between space-y-1.5">
                  {/* Tên truyện: Giới hạn đúng 2 dòng (line-clamp-2), cỡ chữ 13px (text-[13px] leading-snug), đặt chiều cao cố định h-[36px] */}
                  <h3
                    className="text-[13px] font-semibold text-slate-800 group-hover:text-red-600 transition-colors line-clamp-2 h-[36px] leading-snug overflow-hidden"
                    title={p.title}
                  >
                    {p.title}
                  </h3>

                  {/* Giá bán: Giá giảm (15px bold màu đỏ) và giá gốc gạch ngang (12px màu xám) nằm trên cùng 1 hàng */}
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-[15px] font-black text-red-600 leading-none">
                      {p.promoPrice.toLocaleString('vi-VN')}đ
                    </span>
                    {p.originalPrice > p.promoPrice && (
                      <span className="text-[12px] text-slate-400 line-through leading-none">
                        {p.originalPrice.toLocaleString('vi-VN')}đ
                      </span>
                    )}
                  </div>

                  {/* Thanh tiến độ đã bán + Nút Thêm Giỏ Hàng */}
                  <div className="pt-1 flex items-center gap-1.5">
                    <div className="flex-1 min-w-0">
                      {activeSlot.isCurrent ? (
                        <div className="relative h-4 w-full bg-red-100 rounded-full overflow-hidden flex items-center">
                          <div
                            className="h-full bg-gradient-to-r from-red-600 via-rose-500 to-orange-500 rounded-full transition-all duration-500"
                            style={{ width: `${Math.max(12, percent)}%` }}
                          />
                          <span className="absolute inset-0 flex items-center justify-center text-[9.5px] font-bold text-white select-none pointer-events-none drop-shadow-2xs truncate px-1">
                            {p.soldCount > 0 ? `Đã bán ${p.soldCount}` : 'Vừa mở bán'}
                          </span>
                        </div>
                      ) : (
                        <div className="h-4 w-full bg-orange-50 border border-orange-200 rounded-full flex items-center justify-center text-[9.5px] font-semibold text-orange-600 truncate px-1">
                          <span>Mở bán {activeSlot.time}</span>
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={(e) => handleFlashAddToCart(p, e)}
                      title="Thêm vào giỏ hàng"
                      className={`h-6 w-7 rounded-md flex items-center justify-center transition-all shrink-0 cursor-pointer shadow-2xs ${
                        addedItemIds.has(p.id)
                          ? 'bg-emerald-600 text-white'
                          : 'bg-red-50 hover:bg-red-600 text-red-600 hover:text-white border border-red-200 hover:border-red-600 active:scale-95'
                      }`}
                    >
                      {addedItemIds.has(p.id) ? (
                        <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                      ) : (
                        <ShoppingCart className="w-3 h-3" />
                      )}
                    </button>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
      {/* POPUP CHỌN PHÂN LOẠI CHO TRUYỆN FLASH SALE CÓ TRÊN 1 THUỘC TÍNH */}
      <ProductVariantModal
        isOpen={showVariantModal}
        onClose={() => setShowVariantModal(false)}
        product={variantModalProduct}
        onAddToCartSuccess={(pId) => {
          if (pId) {
            setAddedItemIds((prev) => new Set(prev).add(pId));
            setTimeout(() => {
              setAddedItemIds((prev) => {
                const next = new Set(prev);
                next.delete(pId);
                return next;
              });
            }, 1600);
          }
        }}
        onBuyNow={onBuyNow}
      />
    </section>
  );
}
