import React, { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Trash2,
  Plus,
  Minus,
  ArrowRight,
  ShoppingBag,
  CheckSquare,
  Square,
  Store,
  BookOpen,
  MapPin,
  AlertCircle,
  Lock,
  LogIn,
  UserPlus,
  X
} from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext.jsx';
import { useCart } from '../../../contexts/CartContext.jsx';
import { useConfirm } from '../../../contexts/ModalContext.jsx';
import { useSystemConfig } from '../../../contexts/SystemConfigContext.jsx';
import { getProductPath } from '../../../utils/slugUtils.js';

export default function Cart({ onProceedToCheckout, setCurrentTab }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { cart, updateQuantity, removeFromCart, showToast } = useCart();
  const { confirm } = useConfirm();
  const { freeshipMin } = useSystemConfig();
  const items = useMemo(() => cart?.Items || [], [cart?.Items]);

  // Danh sách ID chi tiết giỏ hàng được chọn mua
  const [selectedItemIds, setSelectedItemIds] = useState([]);
  const [showAuthRequiredModal, setShowAuthRequiredModal] = useState(false);

  // Hàm kiểm tra xem 1 item có hợp lệ để mua hay không (còn hàng và đang mở bán)
  const isItemValid = (item) => {
    const p = item.SanPham;
    if (!p) return false;
    const stock = item.BienThe?.SoLuongTon ?? p.SoLuongTon ?? 0;
    const isOutOfStock = stock <= 0;
    const isInactive =
      p.TrangThaiHoatDong === false ||
      (p.TrangThai &&
        p.TrangThai !== 'Approved' &&
        p.TrangThai !== 'DaDuyet' &&
        p.TrangThai !== 'DangBan');
    return !isOutOfStock && !isInactive;
  };

  // Danh sách các item hợp lệ còn hàng
  const validItems = useMemo(() => items.filter(isItemValid), [items]);

  // Khởi tạo: mặc định chọn tất cả các sản phẩm còn hàng
  useEffect(() => {
    if (items.length > 0) {
      setSelectedItemIds((prev) => {
        const currentValidIds = items.filter(isItemValid).map((i) => i.ChiTietGioHangId);
        // Nếu trước đó đã có lựa chọn thì giữ lại những cái còn tồn tại và hợp lệ
        const retained = prev.filter((id) => currentValidIds.includes(id));
        return retained.length > 0 ? retained : currentValidIds;
      });
    } else {
      setSelectedItemIds([]);
    }
  }, [items.length]);

  // Gom nhóm các sản phẩm theo từng Gian Hàng (CuaHang) thực tế từ API/CSDL Bookora
  const shopGroups = useMemo(() => {
    const map = {};
    items.forEach((item) => {
      const p = item.SanPham;
      const shopId = p?.CuaHangId || p?.CuaHang?.CuaHangId || 0;
      const shopName = p?.TenCuaHang || p?.CuaHang?.TenCuaHang || (shopId > 0 ? `Gian Hàng #${shopId}` : 'Gian Hàng Bookora');
      const shopProvince = p?.TinhThanh || p?.TinhThanhCuaHang || p?.CuaHang?.TinhThanh || '';

      if (!map[shopId]) {
        map[shopId] = {
          shopId,
          shopName,
          shopProvince,
          items: [],
        };
      }
      map[shopId].items.push(item);
    });
    return Object.values(map);
  }, [items]);

  // Chọn / Bỏ chọn 1 item cụ thể
  const toggleSelectItem = (id, isValid) => {
    if (!isValid) return;
    if (selectedItemIds.includes(id)) {
      setSelectedItemIds(selectedItemIds.filter((itemId) => itemId !== id));
    } else {
      setSelectedItemIds([...selectedItemIds, id]);
    }
  };

  // Chọn / Bỏ chọn toàn bộ sản phẩm của 1 Shop
  const toggleSelectShop = (group) => {
    const validShopItemIds = group.items.filter(isItemValid).map((i) => i.ChiTietGioHangId);
    if (validShopItemIds.length === 0) return;

    const isAllShopSelected = validShopItemIds.every((id) => selectedItemIds.includes(id));
    if (isAllShopSelected) {
      // Bỏ chọn tất cả sản phẩm của shop này
      setSelectedItemIds(selectedItemIds.filter((id) => !validShopItemIds.includes(id)));
    } else {
      // Chọn tất cả sản phẩm hợp lệ của shop này
      const newSelected = Array.from(new Set([...selectedItemIds, ...validShopItemIds]));
      setSelectedItemIds(newSelected);
    }
  };

  // Chọn / Bỏ chọn tất cả sản phẩm trên toàn bộ giỏ hàng
  const isAllSelected = validItems.length > 0 && validItems.every((i) => selectedItemIds.includes(i.ChiTietGioHangId));

  const toggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedItemIds([]);
    } else {
      setSelectedItemIds(validItems.map((i) => i.ChiTietGioHangId));
    }
  };

  // Tăng số lượng (giới hạn theo tồn kho thật của biến thể hoặc sản phẩm cha)
  const handleIncreaseQty = (item) => {
    const maxStock = item.BienThe?.SoLuongTon ?? item.SanPham?.SoLuongTon;
    if (maxStock !== undefined && item.SoLuong >= maxStock) {
      showToast(`Tác phẩm này hiện chỉ còn ${maxStock} cuốn trong kho`, 'info');
      return;
    }
    updateQuantity(item.ChiTietGioHangId, item.SoLuong + 1);
  };

  // Giảm số lượng
  const handleDecreaseQty = async (item) => {
    if (item.SoLuong <= 1) {
      const isOk = await confirm({
        title: 'Xóa tác phẩm khỏi giỏ hàng',
        message: 'Bạn có muốn xóa tác phẩm này khỏi giỏ hàng?',
        type: 'danger',
        confirmText: 'Xóa tác phẩm',
        cancelText: 'Giữ lại',
      });
      if (isOk) {
        removeFromCart(item.ChiTietGioHangId);
      }
      return;
    }
    updateQuantity(item.ChiTietGioHangId, item.SoLuong - 1);
  };

  // Nhập trực tiếp số lượng
  const handleQtyChange = (item, val) => {
    const maxStock = item.BienThe?.SoLuongTon ?? item.SanPham?.SoLuongTon ?? 99;
    const parsed = parseInt(val, 10);
    if (isNaN(parsed) || parsed < 1) {
      updateQuantity(item.ChiTietGioHangId, 1);
      return;
    }
    if (parsed > maxStock) {
      showToast(`Số lượng vượt quá tồn kho (${maxStock} cuốn)`, 'info');
      updateQuantity(item.ChiTietGioHangId, maxStock);
      return;
    }
    updateQuantity(item.ChiTietGioHangId, parsed);
  };

  // Xóa các mục đã được chọn
  const handleDeleteSelected = async () => {
    if (selectedItemIds.length === 0) return;
    const isOk = await confirm({
      title: 'Xóa các mục đã chọn',
      message: `Bạn có chắc muốn xóa ${selectedItemIds.length} tác phẩm đã chọn khỏi giỏ hàng?`,
      type: 'danger',
      confirmText: 'Xóa tất cả',
    });
    if (isOk) {
      for (const id of selectedItemIds) {
        await removeFromCart(id);
      }
      setSelectedItemIds([]);
      showToast('Đã xóa các tác phẩm đã chọn');
    }
  };

  const handleRemoveSingleItem = async (item) => {
    const isOk = await confirm({
      title: 'Xóa khỏi giỏ hàng',
      message: `Bạn có chắc muốn xóa tác phẩm "${item.SanPham?.TenSanPham || 'này'}" khỏi giỏ hàng?`,
      type: 'danger',
      confirmText: 'Xóa tác phẩm',
      cancelText: 'Hủy',
    });
    if (isOk) {
      removeFromCart(item.ChiTietGioHangId);
    }
  };

  // Tính toán tổng tiền và tổng sản phẩm được tick chọn
  const selectedItems = items.filter((i) => selectedItemIds.includes(i.ChiTietGioHangId));
  const subtotal = selectedItems.reduce((acc, curr) => {
    const p = curr.SanPham;
    const price = curr.BienThe ? (curr.BienThe.GiaKhuyenMai || curr.BienThe.Gia || 0) : (p ? (p.GiaKhuyenMai || p.Gia || 0) : 0);
    return acc + price * curr.SoLuong;
  }, 0);

  // Xử lý chuyển sang trang Đặt Hàng (Checkout)
  const handleProceed = () => {
    if (selectedItemIds.length === 0) {
      showToast('Vui lòng chọn ít nhất một tác phẩm để mua hàng!', 'info');
      return;
    }
    const validSelectedIds = selectedItemIds.filter((id) => {
      const it = items.find((i) => i.ChiTietGioHangId === id);
      return it && isItemValid(it);
    });
    if (validSelectedIds.length === 0) {
      showToast('Các tác phẩm bạn chọn hiện đã hết hàng hoặc ngừng mở bán!', 'error');
      return;
    }
    if (validSelectedIds.length < selectedItemIds.length) {
      showToast('Đã tự động loại bỏ các tác phẩm hết hàng / ngừng bán khỏi lượt thanh toán.', 'info');
    }

    // BẮT BUỘC ĐĂNG NHẬP: Khách vãng lai muốn đặt hàng phải đăng nhập hoặc đăng ký tài khoản
    if (!user) {
      try {
        sessionStorage.setItem('bookora_checkout_item_ids', JSON.stringify(validSelectedIds));
        sessionStorage.removeItem('bookora_buy_now_item');
      } catch (e) {}
      setShowAuthRequiredModal(true);
      return;
    }

    if (onProceedToCheckout) {
      onProceedToCheckout(validSelectedIds);
    } else {
      navigate('/checkout');
    }
  };

  // ==============================================================
  // 1. EMPTY STATE (Giao diện giỏ hàng trống hoàn chỉnh)
  // ==============================================================
  if (items.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-10 sm:p-16 text-center max-w-xl mx-auto my-12 space-y-6 shadow-sm">
        <div className="w-20 h-20 bg-orange-50 text-orange-500 rounded-3xl flex items-center justify-center mx-auto shadow-inner ring-8 ring-orange-50/50">
          <ShoppingBag className="w-10 h-10" />
        </div>
        <div className="space-y-2">
          <h2 className="text-xl sm:text-2xl font-bold text-slate-800">
            Giỏ hàng của bạn đang trống!
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 max-w-sm mx-auto leading-relaxed">
            Bạn chưa thêm tập truyện tranh nào vào giỏ. Hãy dạo quanh kho truyện Bookora để khám phá các siêu phẩm manga và nhận ưu đãi freeship nhé!
          </p>
        </div>
        <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => {
              if (setCurrentTab) setCurrentTab('productList');
              else navigate('/');
            }}
            className="w-full sm:w-auto px-6 py-3 bg-[#ef7a34] hover:bg-[#d96520] text-white rounded-xl text-xs sm:text-sm font-bold shadow-md shadow-orange-500/20 transition-all inline-flex items-center justify-center gap-2 cursor-pointer active:scale-95"
          >
            <BookOpen className="w-4 h-4" /> Khám Phá Kho Truyện Ngay
          </button>
          <button
            type="button"
            onClick={() => {
              if (setCurrentTab) setCurrentTab('home');
              else navigate('/');
            }}
            className="w-full sm:w-auto px-6 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs sm:text-sm font-semibold transition-all inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            Về Trang Chủ
          </button>
        </div>
      </div>
    );
  }

  // ==============================================================
  // 2. GIỎ HÀNG CHUẨN SHOPEE (BẢNG 5 CỘT PHÂN THEO GIAN HÀNG)
  // ==============================================================
  return (
    <div className="space-y-4 pb-28 max-w-7xl mx-auto px-2 sm:px-4">
      {/* Tiêu đề & Thông báo Freeship */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 flex items-center gap-2">
            <ShoppingBag className="w-6 h-6 text-[#ef7a34]" />
            Giỏ Hàng
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Miễn phí vận chuyển cho đơn hàng từ <strong className="text-orange-600 font-bold">{freeshipMin.toLocaleString()}đ</strong>
          </p>
        </div>
        <Link
          to="/"
          className="text-xs font-semibold text-[#ef7a34] hover:underline flex items-center gap-1 self-start sm:self-auto"
        >
          Tiếp tục chọn thêm truyện <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* 2.1 HEADER BẢNG 5 CỘT (DESKTOP) */}
      <div className="hidden md:flex items-center bg-white rounded-xl border border-slate-200 py-3.5 px-5 text-xs font-bold text-slate-600 shadow-2xs">
        {/* Cột 1: Checkbox chọn tất cả + Sản phẩm */}
        <div className="w-[46%] flex items-center gap-3">
          <button
            type="button"
            onClick={toggleSelectAll}
            className="text-slate-400 hover:text-orange-600 transition-colors cursor-pointer shrink-0"
            title="Chọn tất cả sản phẩm hợp lệ"
          >
            {isAllSelected ? (
              <CheckSquare className="w-5 h-5 text-orange-500 fill-orange-50" />
            ) : (
              <Square className="w-5 h-5 text-slate-300" />
            )}
          </button>
          <span>Sản Phẩm ({items.length} tác phẩm)</span>
        </div>

        {/* Cột 2: Đơn Giá */}
        <div className="w-[15%] text-center">Đơn Giá</div>

        {/* Cột 3: Số Lượng */}
        <div className="w-[15%] text-center">Số Lượng</div>

        {/* Cột 4: Số Tiền */}
        <div className="w-[14%] text-center">Số Tiền</div>

        {/* Cột 5: Thao Tác */}
        <div className="w-[10%] text-center">Thao Tác</div>
      </div>

      {/* 2.2 DANH SÁCH SẢN PHẨM PHÂN THEO GIAN HÀNG (CÁC KHỐI SHOP RIÊNG BIỆT) */}
      <div className="space-y-4">
        {shopGroups.map((group) => {
          const validShopItemIds = group.items.filter(isItemValid).map((i) => i.ChiTietGioHangId);
          const isShopSelected = validShopItemIds.length > 0 && validShopItemIds.every((id) => selectedItemIds.includes(id));

          return (
            <div
              key={group.shopId}
              className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs"
            >
              {/* Header của từng Shop: Checkbox chọn cả shop + Tên gian hàng + Kho hàng */}
              <div className="bg-slate-50/80 px-4 sm:px-5 py-3 border-b border-slate-200/80 flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    disabled={validShopItemIds.length === 0}
                    onClick={() => toggleSelectShop(group)}
                    className="text-slate-400 hover:text-orange-600 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
                    title="Chọn tất cả sản phẩm của Shop này"
                  >
                    {isShopSelected ? (
                      <CheckSquare className="w-5 h-5 text-orange-500 fill-orange-50" />
                    ) : (
                      <Square className="w-5 h-5 text-slate-300" />
                    )}
                  </button>

                  <div className="flex items-center gap-2 min-w-0">
                    <Store className="w-4 h-4 text-[#ef7a34] shrink-0" />
                    <span className="font-bold text-slate-800 text-xs sm:text-sm truncate">
                      {group.shopName}
                    </span>
                    <span className="text-[10px] bg-orange-100 text-orange-800 font-bold px-1.5 py-0.2 rounded shrink-0">
                      Shop
                    </span>
                  </div>
                </div>

                {group.shopProvince && (
                  <div className="flex items-center gap-1 text-[11px] text-slate-500">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>Kho: {group.shopProvince}</span>
                  </div>
                )}
              </div>

              {/* Danh sách các dòng sản phẩm của Shop đó */}
              <div className="divide-y divide-slate-100">
                {group.items.map((item) => {
                  const p = item.SanPham;
                  if (!p) return null;

                  const price = item.BienThe ? (item.BienThe.GiaKhuyenMai || item.BienThe.Gia || 0) : (p.GiaKhuyenMai || p.Gia || 0);
                  const originalPrice = item.BienThe ? (item.BienThe.Gia || 0) : (p.Gia || 0);
                  const hasDiscount = item.BienThe
                    ? (item.BienThe.GiaKhuyenMai && item.BienThe.GiaKhuyenMai < item.BienThe.Gia)
                    : (p.GiaKhuyenMai && p.GiaKhuyenMai < p.Gia);

                  const stock = item.BienThe?.SoLuongTon ?? p.SoLuongTon ?? 0;
                  const isOutOfStock = stock <= 0;
                  const isInactive =
                    p.TrangThaiHoatDong === false ||
                    (p.TrangThai &&
                      p.TrangThai !== 'Approved' &&
                      p.TrangThai !== 'DaDuyet' &&
                      p.TrangThai !== 'DangBan');
                  const isValid = !isOutOfStock && !isInactive;
                  const isChecked = selectedItemIds.includes(item.ChiTietGioHangId);

                  const imgUrl = item.BienThe?.HinhAnh || p.HinhAnhChinh || 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=120&auto=format&fit=crop&q=80';
                  const variantText = item.BienThe?.TenBienThe || [item.BienThe?.GiaTri1, item.BienThe?.GiaTri2].filter(Boolean).join(' - ');

                  return (
                    <div
                      key={item.ChiTietGioHangId}
                      className={`p-4 sm:px-5 flex flex-col md:flex-row md:items-center justify-between gap-4 transition-colors ${
                        !isValid ? 'bg-slate-50/70 opacity-75' : 'hover:bg-slate-50/40'
                      }`}
                    >
                      {/* Cột 1: Checkbox + Ảnh + Tên sản phẩm + Phân loại */}
                      <div className="md:w-[46%] flex items-start sm:items-center gap-3 min-w-0">
                        <button
                          type="button"
                          disabled={!isValid}
                          onClick={() => toggleSelectItem(item.ChiTietGioHangId, isValid)}
                          className="text-slate-400 hover:text-orange-500 transition-colors shrink-0 disabled:opacity-40 disabled:cursor-not-allowed mt-1 sm:mt-0 cursor-pointer"
                          title={!isValid ? 'Tác phẩm tạm thời không thể đặt mua' : 'Chọn tác phẩm này'}
                        >
                          {isChecked ? (
                            <CheckSquare className="w-5 h-5 text-orange-500 fill-orange-50" />
                          ) : (
                            <Square className="w-5 h-5 text-slate-300" />
                          )}
                        </button>

                        <Link
                          to={getProductPath(p || { SanPhamId: item.SanPhamId, TenSanPham: item.TenSanPham })}
                          state={{ productId: item.SanPhamId, product: p }}
                          className="shrink-0 relative aspect-square w-16 sm:w-20 rounded-lg overflow-hidden border border-slate-200 bg-white"
                        >
                          <img
                            src={imgUrl}
                            alt={p.TenSanPham}
                            className="w-full h-full object-contain p-1"
                          />
                          {!isValid && (
                            <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-2xs flex items-center justify-center text-white text-[10px] font-bold text-center px-1">
                              {isOutOfStock ? 'HẾT HÀNG' : 'NGỪNG BÁN'}
                            </div>
                          )}
                        </Link>

                        <div className="min-w-0 space-y-1 flex-1">
                          <Link
                            to={getProductPath(p || { SanPhamId: item.SanPhamId, TenSanPham: item.TenSanPham })}
                            state={{ productId: item.SanPhamId, product: p }}
                            className="text-xs sm:text-sm font-semibold text-slate-800 hover:text-orange-600 line-clamp-2 transition-colors no-underline block"
                          >
                            {p.TenSanPham}
                          </Link>

                          {/* Thông tin phân loại / phiên bản / tập có thật */}
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {variantText ? (
                              <span className="text-[11px] text-slate-600 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded font-medium">
                                Phân loại: <strong className="text-slate-800">{variantText}</strong>
                              </span>
                            ) : (
                              <>
                                {p.PhienBan && (
                                  <span className="text-[10px] text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded font-medium">
                                    {p.PhienBan}
                                  </span>
                                )}
                                {p.SoTap && (
                                  <span className="text-[10px] text-orange-700 bg-orange-50 px-1.5 py-0.5 rounded font-bold">
                                    Tập {p.SoTap}
                                  </span>
                                )}
                              </>
                            )}

                            {!isValid && (
                              <span className="inline-flex items-center gap-1 text-[10px] text-rose-600 bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded font-bold">
                                <AlertCircle className="w-3 h-3" />
                                {isOutOfStock ? 'Kho hết hàng' : 'Ngừng kinh doanh'}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Cột 2: Đơn Giá */}
                      <div className="md:w-[15%] text-left md:text-center text-xs flex md:flex-col items-baseline md:items-center justify-start md:justify-center gap-2 md:gap-0.5">
                        <span className="md:hidden text-slate-400">Đơn giá:</span>
                        <span className="font-bold text-slate-800">
                          {price.toLocaleString()}đ
                        </span>
                        {hasDiscount && (
                          <span className="text-slate-400 line-through text-[11px]">
                            {originalPrice.toLocaleString()}đ
                          </span>
                        )}
                      </div>

                      {/* Cột 3: Số Lượng */}
                      <div className="md:w-[15%] flex items-center justify-start md:justify-center">
                        <div className="flex items-center border border-slate-200 rounded-lg bg-white overflow-hidden shadow-2xs">
                          <button
                            type="button"
                            disabled={!isValid || item.SoLuong <= 1}
                            onClick={() => handleDecreaseQty(item)}
                            className="px-2 py-1 text-slate-600 hover:bg-slate-100 font-bold text-xs transition-colors disabled:opacity-40 cursor-pointer"
                            title="Giảm số lượng"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <input
                            type="number"
                            min="1"
                            max={stock || 99}
                            disabled={!isValid}
                            value={item.SoLuong}
                            onChange={(e) => handleQtyChange(item, e.target.value)}
                            className="w-11 text-center text-xs font-bold border-x border-slate-200 focus:outline-none py-1 disabled:opacity-50"
                          />
                          <button
                            type="button"
                            disabled={!isValid || item.SoLuong >= stock}
                            onClick={() => handleIncreaseQty(item)}
                            className="px-2 py-1 text-slate-600 hover:bg-slate-100 font-bold text-xs transition-colors disabled:opacity-40 cursor-pointer"
                            title="Tăng số lượng"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Cột 4: Số Tiền */}
                      <div className="md:w-[14%] text-left md:text-center flex md:flex-col items-baseline md:items-center justify-between md:justify-center">
                        <span className="md:hidden text-slate-400 text-xs">Số tiền:</span>
                        <span className="text-xs sm:text-sm font-black text-orange-600">
                          {(price * item.SoLuong).toLocaleString()}đ
                        </span>
                      </div>

                      {/* Cột 5: Thao Tác (Nút Xóa) */}
                      <div className="md:w-[10%] text-right md:text-center">
                        <button
                          type="button"
                          onClick={() => handleRemoveSingleItem(item)}
                          className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-rose-600 hover:underline transition-colors p-1 cursor-pointer"
                          title="Xóa tác phẩm này khỏi giỏ hàng"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span className="md:inline">Xóa</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* ============================================================== */}
      {/* 2.3 THANH TỔNG KẾT & MUA HÀNG CỐ ĐỊNH PHÍA DƯỚI (STICKY BAR) */}
      {/* ============================================================== */}
      <div className="fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-2xl py-3 px-4 sm:px-8">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          {/* Cụm trái: Checkbox chọn tất cả & Xóa các mục đã chọn */}
          <div className="flex items-center justify-between w-full sm:w-auto gap-4 text-xs font-semibold text-slate-700">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleSelectAll}
                className="text-slate-400 hover:text-orange-600 transition-colors cursor-pointer shrink-0"
              >
                {isAllSelected ? (
                  <CheckSquare className="w-5 h-5 text-orange-500 fill-orange-50" />
                ) : (
                  <Square className="w-5 h-5 text-slate-300" />
                )}
              </button>
              <button
                type="button"
                onClick={toggleSelectAll}
                className="hover:text-orange-600 cursor-pointer"
              >
                Chọn Tất Cả ({validItems.length})
              </button>
            </div>

            {selectedItems.length > 0 && (
              <button
                type="button"
                onClick={handleDeleteSelected}
                className="text-slate-400 hover:text-rose-600 transition-colors cursor-pointer text-xs"
              >
                Xóa mục đã chọn ({selectedItems.length})
              </button>
            )}
          </div>

          {/* Cụm phải: Tổng tiền & Nút Mua Hàng */}
          <div className="flex items-center justify-between sm:justify-end w-full sm:w-auto gap-4 sm:gap-6">
            <div className="text-right">
              <div className="flex items-baseline gap-1.5 justify-end">
                <span className="text-xs text-slate-600">Tổng thanh toán ({selectedItems.length} tác phẩm):</span>
                <span className="text-base sm:text-xl font-black text-orange-600">
                  {subtotal.toLocaleString()}đ
                </span>
              </div>
              <div className="text-[11px] text-slate-400">
                {subtotal >= freeshipMin ? (
                  <span className="text-emerald-600 font-semibold">Đủ điều kiện Miễn phí vận chuyển</span>
                ) : (
                  <span>Mua thêm {(freeshipMin - subtotal).toLocaleString()}đ để được Freeship</span>
                )}
              </div>
            </div>

            <button
              type="button"
              disabled={selectedItems.length === 0}
              onClick={handleProceed}
              className="px-6 sm:px-8 py-3 bg-[#ef7a34] hover:bg-[#d96520] disabled:bg-slate-300 text-white font-bold text-xs sm:text-sm rounded-xl shadow-md shadow-orange-500/25 transition-all cursor-pointer disabled:cursor-not-allowed active:scale-95 shrink-0"
            >
              Mua Hàng ({selectedItems.length})
            </button>
          </div>
        </div>
      </div>

      {/* Modal Yêu Cầu Đăng Nhập / Đăng Ký Đặt Hàng Cho Khách Vãng Lai */}
      {showAuthRequiredModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-2xs">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 space-y-6 shadow-2xl relative border border-slate-100 text-center animate-in fade-in zoom-in-95 duration-200">
            <button
              type="button"
              onClick={() => setShowAuthRequiredModal(false)}
              className="absolute top-4 right-4 p-2 text-slate-400 hover:text-slate-600 rounded-full hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="w-16 h-16 bg-orange-50 text-[#ef7a34] rounded-2xl flex items-center justify-center mx-auto shadow-inner ring-6 ring-orange-50/50">
              <Lock className="w-8 h-8" />
            </div>

            <div className="space-y-2">
              <h3 className="text-lg sm:text-xl font-black text-slate-900">
                Đăng nhập để đặt hàng
              </h3>
              <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                Khách vãng lai vui lòng đăng nhập hoặc tạo tài khoản Bookora để đặt hàng. Toàn bộ giỏ hàng và các ấn phẩm bạn đã chọn sẽ được tự động bảo lưu và chuyển sang trang thanh toán!
              </p>
            </div>

            <div className="space-y-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  setShowAuthRequiredModal(false);
                  if (setCurrentTab) setCurrentTab('login');
                  navigate('/login?redirect=/checkout');
                }}
                className="w-full py-3 px-4 bg-[#ef7a34] hover:bg-[#d96520] text-white rounded-xl text-xs sm:text-sm font-bold shadow-md shadow-orange-500/20 transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-95"
              >
                <LogIn className="w-4 h-4" />
                <span>Đăng Nhập Ngay</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowAuthRequiredModal(false);
                  if (setCurrentTab) setCurrentTab('register');
                  navigate('/register?redirect=/checkout');
                }}
                className="w-full py-3 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-95"
              >
                <UserPlus className="w-4 h-4" />
                <span>Tạo Tài Khoản Mới</span>
              </button>
              <button
                type="button"
                onClick={() => setShowAuthRequiredModal(false)}
                className="w-full py-2 text-slate-400 hover:text-slate-600 text-xs font-semibold cursor-pointer"
              >
                Tiếp tục xem giỏ hàng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
