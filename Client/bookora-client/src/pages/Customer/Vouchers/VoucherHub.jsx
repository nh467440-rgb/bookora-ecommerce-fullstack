import React, { useState, useEffect, useMemo } from 'react';
import {
  TicketPercent,
  Tag,
  Truck,
  Clock,
  Sparkles,
  Check,
  Copy,
  Bookmark,
  BookmarkCheck,
  ShoppingBag,
  Store,
  ShieldCheck,
  Search,
  RefreshCw,
  AlertCircle,
  ExternalLink,
  ArrowRight,
} from 'lucide-react';
import { customerApi } from '../../../services/customerApi.js';
import { useAuth } from '../../../contexts/AuthContext.jsx';
import { useCart } from '../../../contexts/CartContext.jsx';

export default function VoucherHub({ onNavigateToShop, onNavigateToProducts, onNavigateToCheckout }) {
  const { user } = useAuth();
  const { showToast } = useCart();

  const [vouchers, setVouchers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [activeTab, setActiveTab] = useState('ALL'); // 'ALL' | 'PLATFORM' | 'SHOP' | 'FREESHIP' | 'EXPIRING'
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedCode, setCopiedCode] = useState(null);

  // Lưu trữ voucher theo tài khoản người dùng
  const storageKey = `saved_vouchers_${user?.NguoiDungId || 'guest'}`;
  const [savedCodes, setSavedCodes] = useState(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  // Tải danh sách mã giảm giá thực tế từ Backend ASP.NET Core
  const loadVouchers = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await customerApi.getVouchers(user?.NguoiDungId);
      const list = Array.isArray(res) ? res : (res?.data || res?.Data || []);
      // TUYỆT ĐỐI không gán mock data, giữ nguyên dữ liệu thực tế từ Database
      setVouchers(Array.isArray(list) ? list : []);
    } catch (err) {
      console.error('Lỗi tải danh sách voucher:', err);
      setErrorMsg(err.message || 'Không thể kết nối máy chủ để tải mã giảm giá');
      setVouchers([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadVouchers();
  }, [user]);

  // Đồng bộ lưu/gỡ mã voucher vào localStorage
  const handleToggleSave = (voucher) => {
    if (voucher.DaSuDung || voucher.daSuDung) {
      showToast('Mã này bạn đã sử dụng', 'error');
      return;
    }
    const code = voucher.MaCode || voucher.code;
    if (!code) return;

    let updated = [];
    if (savedCodes.includes(code)) {
      updated = savedCodes.filter((c) => c !== code);
      showToast(`Đã gỡ mã [${code}] khỏi danh sách mã đã lưu.`, 'info');
    } else {
      updated = [...savedCodes, code];
      showToast(`Đã lưu mã [${code}] vào ví voucher của bạn!`, 'success');
    }
    setSavedCodes(updated);
    try {
      localStorage.setItem(storageKey, JSON.stringify(updated));
    } catch (e) {
      console.warn('Lỗi ghi localStorage:', e);
    }
  };

  // Sao chép mã vào bộ nhớ tạm
  const handleCopyCode = (code) => {
    if (!code) return;
    try {
      navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 2500);
      showToast(`Đã sao chép mã [${code}] vào bộ nhớ tạm!`, 'success');
    } catch {
      showToast(`Mã giảm giá: ${code}`);
    }
  };

  // Phân loại và lọc voucher theo Tab
  const filteredVouchers = useMemo(() => {
    const now = new Date();

    return vouchers.filter((v) => {
      const code = (v.MaCode || v.code || '').toLowerCase();
      const desc = (v.MoTa || v.desc || '').toLowerCase();
      const shopName = (v.TenCuaHang || '').toLowerCase();
      const loai = (v.LoaiGiamGia || '').toLowerCase();

      // Lọc theo tìm kiếm từ khóa
      if (searchQuery.trim()) {
        const query = searchQuery.trim().toLowerCase();
        const matchesQuery =
          code.includes(query) || desc.includes(query) || shopName.includes(query);
        if (!matchesQuery) return false;
      }

      const isShop = Boolean(
        (v.CuaHangId && Number(v.CuaHangId) > 0) ||
        v.IsShopVoucher === true ||
        v.IsShopVoucher === 1 ||
        (v.MoTa && (v.MoTa.toLowerCase().includes('gian hàng') || v.MoTa.toLowerCase().includes('shop'))) ||
        (v.MaCode && v.MaCode.toUpperCase() === 'SHOP')
      );
      const isToanSan = !isShop;
      const isFreeship =
        loai === 'freeship' ||
        loai === 'vanchuyen' ||
        desc.includes('vận chuyển') ||
        desc.includes('freeship');

      // Tính hạn sử dụng
      const expiry = v.NgayKetThuc ? new Date(v.NgayKetThuc) : null;
      const daysLeft = expiry ? Math.ceil((expiry - now) / (1000 * 60 * 60 * 24)) : 999;
      const isExpiring = daysLeft >= 0 && daysLeft <= 3;

      if (activeTab === 'PLATFORM') return isToanSan;
      if (activeTab === 'SHOP') return isShop;
      if (activeTab === 'FREESHIP') return isFreeship;
      if (activeTab === 'EXPIRING') return isExpiring;
      return true; // 'ALL'
    });
  }, [vouchers, activeTab, searchQuery]);

  return (
    <div className="min-h-screen bg-[#fcf9f6] py-4 sm:py-6">
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        {/* Thanh Tab Danh Mục Ưu Đãi (Tất cả | Mã Toàn Sàn | Mã Của Shop | Miễn Phí Vận Chuyển | Sắp Hết Hạn) */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6 bg-white p-2 sm:p-2.5 rounded-2xl border border-orange-200/80 shadow-2xs">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {[
              { id: 'ALL', label: 'Tất cả', icon: TicketPercent },
              { id: 'PLATFORM', label: 'Mã Toàn Sàn', icon: ShieldCheck },
              { id: 'SHOP', label: 'Mã Của Shop', icon: Store },
              { id: 'FREESHIP', label: 'Miễn Phí Vận Chuyển', icon: Truck },
              { id: 'EXPIRING', label: 'Sắp Hết Hạn', icon: Clock },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    isActive
                      ? 'bg-[#ef7a34] text-white shadow-xs'
                      : 'text-slate-600 hover:text-[#ef7a34] hover:bg-orange-50/70'
                  }`}
                >
                  <Icon size={14} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={loadVouchers}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition cursor-pointer shrink-0"
            title="Làm mới danh sách voucher từ máy chủ"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin text-[#ef7a34]' : ''} />
            <span className="hidden sm:inline">Làm mới</span>
          </button>
        </div>

        {/* Trạng thái lỗi tải */}
        {errorMsg && (
          <div className="mb-6 p-4 bg-rose-50 border border-rose-200 rounded-2xl flex items-center gap-3 text-xs text-rose-700 font-semibold">
            <AlertCircle size={18} className="shrink-0 text-rose-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Trạng thái đang tải */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3.5">
            {[1, 2, 3, 4, 5].map((i) => (
              <div
                key={i}
                className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-2.5 animate-pulse shadow-2xs"
              >
                <div className="flex items-center justify-between">
                  <div className="h-4 w-16 bg-slate-200 rounded-md" />
                  <div className="h-5 w-16 bg-slate-200 rounded-lg" />
                </div>
                <div className="h-8 bg-slate-100 rounded-lg" />
                <div className="h-3.5 w-3/4 bg-slate-200 rounded" />
                <div className="pt-1 flex justify-between gap-1">
                  <div className="h-6 flex-1 bg-slate-200 rounded-lg" />
                  <div className="h-6 flex-1 bg-slate-200 rounded-lg" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredVouchers.length === 0 ? (
          // =========================================================================
          // EMPTY STATE GỌN GÀNG (TUYỆT ĐỐI KHÔNG BỊA MÃ MẪU)
          // =========================================================================
          <div className="bg-white rounded-3xl border border-orange-200/80 p-10 sm:p-14 text-center max-w-lg mx-auto shadow-xs space-y-4 my-8">
            <div className="w-16 h-16 rounded-2xl bg-orange-50 text-[#ef7a34] flex items-center justify-center mx-auto border border-orange-200">
              <TicketPercent size={32} />
            </div>
            <div>
              <h3 className="text-lg font-black text-[#133146]">
                Hiện chưa có mã giảm giá nào khả dụng
              </h3>
              <p className="text-xs text-slate-500 mt-2 leading-relaxed">
                {searchQuery
                  ? `Không tìm thấy mã giảm giá nào khớp với từ khóa "${searchQuery}". Hãy thử tìm với tên khác hoặc xem tất cả danh mục.`
                  : activeTab !== 'ALL'
                  ? 'Hiện chưa có voucher nào trong danh mục ưu đãi này. Bạn có thể chọn tab "Tất cả" để khám phá thêm.'
                  : 'Hệ thống hiện chưa có mã giảm giá nào được phát hành trong cơ sở dữ liệu. Hãy quay lại sau hoặc theo dõi các sự kiện ưu đãi từ Bookora để không bỏ lỡ các mã giảm giá hấp dẫn!'}
              </p>
            </div>
            <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition cursor-pointer"
                >
                  Xóa bộ lọc tìm kiếm
                </button>
              )}
              {onNavigateToProducts && (
                <button
                  type="button"
                  onClick={onNavigateToProducts}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#ef7a34] hover:bg-[#d86621] text-white text-xs font-bold rounded-xl shadow-md transition cursor-pointer"
                >
                  <ShoppingBag size={14} />
                  <span>Khám Phá Truyện Tranh Ngay</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          /* =========================================================================
             DANH SÁCH VOUCHER THỰC TẾ TỪ CSDL
             ========================================================================= */
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-3.5">
            {filteredVouchers.map((v) => {
              const code = v.MaCode || v.code;
              const isSaved = savedCodes.includes(code);
              const isShop = Boolean(
                (v.CuaHangId && Number(v.CuaHangId) > 0) ||
                v.IsShopVoucher === true ||
                v.IsShopVoucher === 1
              );
              const isToanSan = !isShop;
              const shopId = (v.CuaHangId && Number(v.CuaHangId) > 0) ? Number(v.CuaHangId) : null;
              const shopName = isShop
                ? (v.TenCuaHang && v.TenCuaHang !== 'Bookora Toàn Sàn' ? v.TenCuaHang : (shopId ? `Gian Hàng #${shopId}` : 'Gian Hàng Đối Tác'))
                : 'Toàn Sàn Bookora';
              const minOrder = Number(v.DonHangToiThieu ?? v.min ?? 0);
              const maxDiscount = v.GiamToiDa ? Number(v.GiamToiDa) : null;
              const discountValue = Number(v.GiaTriGiam ?? v.GiamGia ?? 0);
              const loai = (v.LoaiGiamGia || '').toLowerCase();
              const isFreeship =
                loai === 'freeship' ||
                loai === 'vanchuyen' ||
                (v.MoTa || '').toLowerCase().includes('vận chuyển') ||
                (v.MoTa || '').toLowerCase().includes('freeship');

              // Format mức giảm trực quan
              const discountDisplay = isFreeship
                ? 'Freeship'
                : loai === 'phantram'
                ? `Giảm ${discountValue}%`
                : `Giảm ${discountValue.toLocaleString()}đ`;

              // Hạn dùng
              let expiryStr = 'HSD vô thời hạn';
              let isExpiringSoon = false;
              if (v.NgayKetThuc) {
                const expDate = new Date(v.NgayKetThuc);
                if (!isNaN(expDate.getTime())) {
                  expiryStr = `HSD: ${expDate.toLocaleDateString('vi-VN')}`;
                  const diffDays = Math.ceil((expDate - new Date()) / (1000 * 60 * 60 * 24));
                  if (diffDays >= 0 && diffDays <= 3) {
                    isExpiringSoon = true;
                    expiryStr = `Còn ${diffDays} ngày`;
                  }
                }
              }

              return (
                <div
                  key={v.MaGiamGiaId || code}
                  className="bg-white rounded-xl border border-orange-200/90 shadow-2xs hover:shadow-md transition-all flex flex-col justify-between overflow-hidden group hover:border-[#ef7a34]"
                >
                  {/* Phần đỉnh: Nhãn Toàn Sàn / Shop & Mức giảm */}
                  <div className="p-2.5 sm:p-3 space-y-2 flex-1 flex flex-col justify-between">
                    {/* Dòng 1: Phân loại mã & Mức giảm */}
                    <div className="flex items-center justify-between gap-1.5">
                      {isToanSan ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-orange-100 text-[#d96521]">
                          <ShieldCheck size={11} className="shrink-0" />
                          <span>Toàn Sàn Bookora</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-sky-100 text-sky-800">
                          <Store size={11} className="shrink-0" />
                          <span>Mã Gian Hàng</span>
                        </span>
                      )}

                      {v.DaSuDung || v.daSuDung ? (
                        <span className="px-2 py-0.5 rounded-lg text-[11px] font-black bg-rose-100 text-rose-700 border border-rose-300 shadow-2xs shrink-0">
                          Đã sử dụng
                        </span>
                      ) : (
                        <span
                          className={`px-2 py-0.5 rounded-lg text-[11px] font-black shadow-2xs shrink-0 ${
                            isFreeship
                              ? 'bg-emerald-500 text-white'
                              : 'bg-[#ef7a34] text-white'
                          }`}
                        >
                          {discountDisplay}
                        </span>
                      )}
                    </div>

                    {/* Dòng 2: Tách tên shop xuống một dòng riêng (Khuyên dùng – dễ đọc nhất) */}
                    <div className="pt-0.5 pb-0.5">
                      {isShop ? (
                        <button
                          type="button"
                          onClick={() => onNavigateToShop && onNavigateToShop(shopId)}
                          className="w-full text-left inline-flex items-center gap-1.5 text-xs font-bold text-sky-800 hover:text-sky-950 hover:underline transition cursor-pointer truncate"
                          title={`Xem gian hàng: ${shopName}`}
                        >
                          <Store size={12} className="shrink-0 text-sky-600" />
                          <span className="truncate">{shopName}</span>
                        </button>
                      ) : (
                        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 truncate">
                          <ShieldCheck size={12} className="shrink-0 text-orange-500" />
                          <span className="truncate">Áp dụng cho mọi đơn hàng</span>
                        </div>
                      )}
                    </div>

                    {/* Hộp hiển thị mã Code */}
                    <div className="p-2 bg-gradient-to-r from-orange-50/80 to-[#fffaf5] border border-dashed border-orange-300 rounded-lg flex items-center justify-between gap-1.5">
                      <div className="min-w-0">
                        <div className="text-[9px] uppercase font-bold text-slate-400 tracking-wider">Mã Voucher</div>
                        <div className="text-xs sm:text-sm font-black font-mono tracking-wider text-[#133146] truncate">
                          {code}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleCopyCode(code)}
                        className={`px-2 py-1 rounded-md text-[10px] font-bold flex items-center gap-1 transition-all shrink-0 cursor-pointer ${
                          copiedCode === code
                            ? 'bg-emerald-600 text-white'
                            : 'bg-white border border-orange-200 text-[#ef7a34] hover:bg-orange-50 shadow-2xs'
                        }`}
                        title="Sao chép mã vào clipboard"
                      >
                        {copiedCode === code ? (
                          <>
                            <Check size={11} />
                            <span>Đã chép</span>
                          </>
                        ) : (
                          <>
                            <Copy size={11} />
                            <span>Chép</span>
                          </>
                        )}
                      </button>
                    </div>

                    {/* Điều kiện & HSD */}
                    <div className="space-y-0.5 text-[10.5px] text-slate-500 font-medium">
                      <div className="truncate">
                        Đơn tối thiểu: <strong className="text-slate-800">{minOrder > 0 ? `${minOrder.toLocaleString()}đ` : '0đ'}</strong>
                      </div>
                      <div className={`truncate flex items-center gap-1 ${isExpiringSoon ? 'text-rose-600 font-bold' : 'text-slate-400'}`}>
                        <Clock size={11} className="shrink-0" />
                        <span className="truncate">{expiryStr}</span>
                      </div>
                    </div>
                  </div>

                  {/* Phần đáy card: Hành động Lưu / Dùng mã */}
                  <div className="p-2 sm:p-2.5 border-t border-slate-100 bg-slate-50/60 flex items-center gap-1.5">
                    {/* Nút Lưu Mã */}
                    <button
                      type="button"
                      disabled={v.DaSuDung || v.daSuDung}
                      onClick={() => handleToggleSave(v)}
                      className={`flex-1 py-1.5 px-2 rounded-lg text-[10.5px] font-bold flex items-center justify-center gap-1 transition-all cursor-pointer ${
                        v.DaSuDung || v.daSuDung
                          ? 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
                          : isSaved
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-300'
                          : 'bg-white border border-slate-200 text-slate-700 hover:border-orange-300 hover:bg-orange-50/50 shadow-2xs'
                      }`}
                      title={v.DaSuDung || v.daSuDung ? 'Mã này bạn đã sử dụng' : isSaved ? 'Nhấn để gỡ khỏi danh sách lưu' : 'Lưu vào ví'}
                    >
                      {v.DaSuDung || v.daSuDung ? (
                        <span>Đã dùng</span>
                      ) : isSaved ? (
                        <>
                          <BookmarkCheck size={12} className="text-emerald-600" />
                          <span>Đã lưu</span>
                        </>
                      ) : (
                        <>
                          <Bookmark size={12} className="text-slate-500" />
                          <span>Lưu</span>
                        </>
                      )}
                    </button>

                    {/* Nút Mua Sắm / Dùng Mã Ngay */}
                    {(onNavigateToProducts || onNavigateToShop) && (
                      <button
                        type="button"
                        disabled={v.DaSuDung || v.daSuDung}
                        onClick={() => {
                          if (v.DaSuDung || v.daSuDung) {
                            showToast('Mã này bạn đã sử dụng', 'error');
                            return;
                          }
                          if (!isSaved) handleToggleSave(v);
                          if (isShop && onNavigateToShop) {
                            onNavigateToShop(shopId);
                          } else if (onNavigateToProducts) {
                            onNavigateToProducts();
                          }
                        }}
                        className={`py-1.5 px-2.5 text-[10.5px] font-bold rounded-lg shadow-2xs transition flex items-center gap-1 shrink-0 ${
                          v.DaSuDung || v.daSuDung
                            ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                            : 'bg-[#ef7a34] hover:bg-[#d86621] text-white cursor-pointer'
                        }`}
                        title={v.DaSuDung || v.daSuDung ? 'Mã này bạn đã sử dụng' : isShop ? `Xem truyện của ${shopName} để dùng mã` : "Đến kho truyện để mua sách và dùng mã"}
                      >
                        <span>{v.DaSuDung || v.daSuDung ? 'Đã sử dụng' : 'Dùng'}</span>
                        <ArrowRight size={11} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}