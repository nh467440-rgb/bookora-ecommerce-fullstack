import React, { useState, useEffect } from 'react';
import { adminApi } from '../../../services/adminApi.js';
import { useToast } from '../../../contexts/ToastContext.jsx';
import { useConfirm } from '../../../contexts/ModalContext.jsx';
import AdminVoucherFundCard from './AdminVoucherFundCard.jsx';
import {
  Plus,
  Trash2,
  Edit3,
  CheckCircle,
  CheckCircle2,
  X,
  RotateCcw,
  Search,
  TicketPercent,
  Calendar,
  AlertCircle,
  Loader2,
  Building2,
  Sparkles,
  Truck,
  Save
} from 'lucide-react';

export const VoucherManagement = () => {
  const [vouchers, setVouchers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [scopeFilter, setScopeFilter] = useState('all'); // 'all' | 'admin' | 'shop' | 'pending'
  const [typeFilter, setTypeFilter] = useState('all'); // 'all' | 'percent' | 'fixed'

  // Cấu hình chính sách Freeship tự động toàn sàn
  const [freeshipMin, setFreeshipMin] = useState(250000);
  const [freeshipDraft, setFreeshipDraft] = useState('250000');
  const [savingFreeship, setSavingFreeship] = useState(false);
  const { showToast } = useToast();
  const { confirm } = useConfirm();

  // Modal State
  const [voucherModal, setVoucherModal] = useState(false);
  const [actionLoading, setActionLoading] = useState(null);
  const [voucherForm, setVoucherForm] = useState({
    MaGiamGiaId: null,
    MaCode: '',
    LoaiGiamGia: 'PhanTram',
    GiaTriGiam: 10,
    GiamToiDa: 30000,
    DonHangToiThieu: 100000,
    SoLuotSuDung: 50,
    NgayKetThuc: '2026-12-31',
    MoTa: 'Mã ưu đãi toàn sàn Bookora',
    CuaHangId: null,
  });

  // Tải định mức Freeship từ bảng Cấu hình hệ thống
  const loadFreeshipConfig = async () => {
    try {
      const res = await adminApi.getSystemConfigs();
      const list = res?.data || res?.Data || res || [];
      if (Array.isArray(list)) {
        const item = list.find((c) => c.TenCauHinh === 'FREESHIP_MIN_TOTAL' || c.MaCauHinh === 'FREESHIP_MIN_TOTAL');
        if (item && item.GiaTri) {
          const val = Number(item.GiaTri) || 250000;
          setFreeshipMin(val);
          setFreeshipDraft(String(val));
        }
      }
    } catch (e) {
      console.warn('Lỗi nạp cấu hình Freeship:', e);
    }
  };

  // Cập nhật định mức Freeship tự động
  const handleSaveFreeship = async (customVal) => {
    const rawVal = customVal !== undefined ? customVal : freeshipDraft;
    const num = Number(String(rawVal).replace(/\D/g, ''));
    if (!num || num < 0) {
      showToast('Vui lòng nhập định mức Freeship hợp lệ (lớn hơn 0đ)', 'error');
      return;
    }
    setSavingFreeship(true);
    try {
      await adminApi.saveSystemConfig({
        TenCauHinh: 'FREESHIP_MIN_TOTAL',
        GiaTri: String(num),
        MoTa: 'Giá trị đơn tối thiểu để hưởng ưu đãi hỗ trợ phí vận chuyển (VNĐ)'
      });
      setFreeshipMin(num);
      setFreeshipDraft(String(num));
      showToast(`Đã lưu chính sách Freeship: Tự động miễn ship đơn từ ${num.toLocaleString('vi-VN')} đ!`);
    } catch (err) {
      showToast(err.message || 'Lỗi cập nhật cấu hình Freeship', 'error');
    } finally {
      setSavingFreeship(false);
    }
  };

  // Tải danh sách vouchers
  const loadVouchers = async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    try {
      const res = await adminApi.getVouchers();
      if (res.success && res.data) {
        setVouchers(res.data);
      }
    } catch (err) {
      console.error('Lỗi tải voucher:', err);
      showToast(err.message || 'Không thể tải danh sách voucher', 'error');
    } finally {
      if (showSpinner) setLoading(false);
    }
  };

  useEffect(() => {
    loadVouchers(true);
    loadFreeshipConfig();
  }, []);

  // Mở modal tạo mới
  const handleOpenAddModal = () => {
    setVoucherForm({
      MaGiamGiaId: null,
      MaCode: '',
      LoaiGiamGia: 'PhanTram',
      GiaTriGiam: 10,
      GiamToiDa: 30000,
      DonHangToiThieu: 100000,
      SoLuotSuDung: 50,
      NgayKetThuc: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      MoTa: 'Mã ưu đãi toàn sàn Bookora',
      CuaHangId: null,
    });
    setVoucherModal(true);
  };

  // Mở modal chỉnh sửa
  const handleOpenEditModal = (v) => {
    // Sửa lỗi logic nếu giá trị giảm lớn hơn 100 mà loại giảm lại lưu là PhanTram
    const rawVal = Number(v.GiaTriGiam ?? v.PhanTramGiam ?? 10);
    let resolvedType = v.LoaiGiamGia || 'PhanTram';
    if (rawVal > 100 && resolvedType === 'PhanTram') {
      resolvedType = 'SoTien';
    }

    setVoucherForm({
      MaGiamGiaId: v.MaGiamGiaId,
      CuaHangId: v.CuaHangId ?? null,
      MaCode: v.MaCode || '',
      LoaiGiamGia: resolvedType,
      GiaTriGiam: rawVal,
      GiamToiDa: v.GiamToiDa ?? 30000,
      DonHangToiThieu: v.DonHangToiThieu ?? v.DonToiThieu ?? 100000,
      SoLuotSuDung: v.SoLuotSuDung ?? v.SoLuong ?? 50,
      NgayKetThuc: String(v.NgayKetThuc || v.HanSuDung || '2026-12-31').substring(0, 10),
      MoTa: v.MoTa || 'Mã ưu đãi toàn sàn Bookora',
    });
    setVoucherModal(true);
  };

  // Lưu tạo mới / cập nhật voucher
  const handleSaveVoucher = async (e) => {
    e.preventDefault();
    if (!voucherForm.MaCode?.trim()) {
      showToast('Vui lòng nhập mã code voucher', 'error');
      return;
    }

    // Đảm bảo logic: nếu chọn phần trăm nhưng nhập > 100
    if (voucherForm.LoaiGiamGia === 'PhanTram' && Number(voucherForm.GiaTriGiam) > 100) {
      showToast('Mức giảm theo phần trăm không được vượt quá 100%', 'error');
      return;
    }

    try {
      await adminApi.saveVoucher({
        ...voucherForm,
        MaCode: voucherForm.MaCode.trim().toUpperCase(),
        CuaHangId: voucherForm.CuaHangId ? Number(voucherForm.CuaHangId) : null,
        TrangThai: 1, // Kích hoạt ngay
        GiaTriGiam: Number(voucherForm.GiaTriGiam),
        GiamToiDa: Number(voucherForm.GiamToiDa),
        DonHangToiThieu: Number(voucherForm.DonHangToiThieu),
        SoLuotSuDung: Number(voucherForm.SoLuotSuDung),
      });

      showToast(
        voucherForm.MaGiamGiaId
          ? `Đã cập nhật mã giảm giá ${voucherForm.MaCode}!`
          : `Đã phát hành mã giảm giá ${voucherForm.MaCode} thành công!`
      );
      setVoucherModal(false);
      loadVouchers();
    } catch (err) {
      showToast(err.message || 'Lỗi khi lưu mã giảm giá', 'error');
    }
  };

  // Duyệt voucher của Shop
  const handleApproveVoucher = async (id, code) => {
    setActionLoading(id);
    try {
      await adminApi.approveVoucher(id);
      showToast(`Đã phê duyệt và kích hoạt voucher ${code || ''} cho Shop!`);
      loadVouchers();
    } catch (err) {
      showToast(err.message || 'Lỗi phê duyệt voucher', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  // Xóa voucher
  const handleDeleteVoucher = async (id, code) => {
    const isOk = await confirm({
      title: 'Xóa mã giảm giá',
      message: `Bạn có chắc chắn muốn xóa mã giảm giá "${code}" khỏi sàn?`,
      type: 'danger',
      confirmText: 'Xóa mã',
    });
    if (!isOk) return;

    setActionLoading(id);
    try {
      await adminApi.deleteVoucher(id);
      showToast(`Đã xóa mã giảm giá ${code || ''}!`, 'success');
      loadVouchers();
    } catch (err) {
      showToast(err.message || 'Lỗi khi xóa voucher', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  // Hàm tính toán hiển thị mức giảm chuẩn xác, khắc phục triệt để lỗi 6000%
  const renderDiscountBadge = (v) => {
    const rawVal = Number(v.GiaTriGiam ?? v.PhanTramGiam ?? 0);
    // Nếu giá trị > 100, đó chắc chắn là tiền mặt dù type có bị lưu nhầm là PhanTram
    const isPercent = (v.LoaiGiamGia === 'PhanTram' || v.LoaiGiamGia === 'Percent') && rawVal <= 100;

    if (isPercent) {
      return (
        <div>
          <div className="font-bold text-slate-800 text-xs">
            Giảm <span className="text-orange-600">{rawVal}%</span>
          </div>
          {v.GiamToiDa && Number(v.GiamToiDa) > 0 && (
            <div className="text-[11px] text-slate-400">
              Tối đa {Number(v.GiamToiDa).toLocaleString('vi-VN')} đ
            </div>
          )}
        </div>
      );
    }

    return (
      <div>
        <div className="font-bold text-slate-800 text-xs">
          Giảm <span className="text-emerald-700">{rawVal.toLocaleString('vi-VN')} đ</span>
        </div>
      </div>
    );
  };

  // Lọc dữ liệu
  const filteredVouchers = vouchers.filter((v) => {
    const isShop = Boolean(
      (v.CuaHangId && Number(v.CuaHangId) > 0) ||
      v.IsShopVoucher === true ||
      v.IsShopVoucher === 1
    );
    const isApproved = v.TrangThai === true || v.TrangThai === 1 || v.TrangThai === 'true';

    // Scope filter
    if (scopeFilter === 'admin' && isShop) return false;
    if (scopeFilter === 'shop' && !isShop) return false;
    if (scopeFilter === 'pending' && isApproved) return false;

    // Type filter
    const rawVal = Number(v.GiaTriGiam ?? v.PhanTramGiam ?? 0);
    const isPercent = (v.LoaiGiamGia === 'PhanTram' || v.LoaiGiamGia === 'Percent') && rawVal <= 100;
    if (typeFilter === 'percent' && !isPercent) return false;
    if (typeFilter === 'fixed' && isPercent) return false;

    // Search filter
    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase();
      const codeMatch = v.MaCode?.toLowerCase().includes(term);
      const descMatch = v.MoTa?.toLowerCase().includes(term);
      const shopMatch = v.TenCuaHang?.toLowerCase().includes(term);
      return codeMatch || descMatch || shopMatch;
    }

    return true;
  });

  const totalCount = vouchers.length;
  const adminCount = vouchers.filter((v) => !v.CuaHangId && !v.IsShopVoucher).length;
  const shopCount = vouchers.filter((v) => v.CuaHangId || v.IsShopVoucher).length;
  const pendingCount = vouchers.filter(
    (v) => (v.CuaHangId || v.IsShopVoucher) && !(v.TrangThai === true || v.TrangThai === 1 || v.TrangThai === 'true')
  ).length;

  return (
    <div className="space-y-4 max-w-[1600px] mx-auto text-slate-800">
      {/* HEADER TRANG QUẢN LÝ VOUCHER TOÀN SÀN */}
      <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-orange-50 text-orange-600 border border-orange-200/60 flex items-center justify-center font-bold">
              <TicketPercent size={20} />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">
                Quản Lý Voucher & Mã Giảm Giá
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Phát hành mã ưu đãi toàn sàn Bookora và kiểm soát, phê duyệt voucher do đối tác người bán đăng ký
              </p>
            </div>
          </div>
        </div>

        {/* Nút hành động chính */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => loadVouchers(true)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
            title="Tải lại danh sách"
          >
            <RotateCcw size={14} className={loading ? 'animate-spin' : ''} />
            <span>Làm mới</span>
          </button>

          <button
            type="button"
            onClick={handleOpenAddModal}
            className="px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-1.5 transition cursor-pointer"
          >
            <Plus size={15} />
            <span>Phát Hành Voucher Mới</span>
          </button>
        </div>
      </div>

      {/* QUỸ KHUYẾN MÃI & TRỢ GIÁ TOÀN SÀN BOOKORA */}
      <AdminVoucherFundCard onFundUpdated={() => {}} />

      {/* CARD CẤU HÌNH: CHÍNH SÁCH FREESHIP TỰ ĐỘNG TOÀN SÀN */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-[#133146] text-white rounded-2xl p-5 sm:p-6 shadow-md border border-slate-700/60 relative overflow-hidden">
        <div className="absolute top-0 right-0 -mr-10 -mt-10 w-44 h-44 rounded-full bg-orange-500/10 blur-2xl pointer-events-none" />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-orange-500/20 border border-orange-400/30 text-orange-300 text-[11px] font-bold">
                <Truck size={12} className="text-orange-400" />
                <span>Trợ Giá Vận Chuyển Sàn</span>
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-[11px] font-semibold">
                <CheckCircle2 size={12} className="text-emerald-400" />
                <span>Áp dụng tự động • Không cần mã</span>
              </span>
            </div>
            <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
              <span>Chính Sách Miễn Phí Vận Chuyển Toàn Sàn (Freeship Toàn Quốc)</span>
            </h2>
            <p className="text-xs text-slate-300 leading-relaxed">
              Mọi đơn hàng đạt giá trị tối thiểu từ{' '}
              <strong className="text-orange-400 text-sm font-extrabold underline decoration-orange-400/60 decoration-2 underline-offset-2">
                {Number(freeshipMin).toLocaleString('vi-VN')} đ
              </strong>{' '}
              sẽ được hệ thống tự động miễn cước vận chuyển về <strong className="text-emerald-400">0 VNĐ</strong> (18.000đ nội tỉnh / 32.000đ liên tỉnh do Sàn Bookora tài trợ, không khấu trừ vào tiền của Shop).
            </p>

            {/* Quick chips chọn nhanh */}
            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-slate-300">
              <span className="text-[11px] text-slate-400 font-medium">Mức phổ biến:</span>
              {[150000, 200000, 250000, 300000, 500000].map((preset) => {
                const isActive = Number(freeshipMin) === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handleSaveFreeship(preset)}
                    disabled={savingFreeship}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer border ${
                      isActive
                        ? 'bg-orange-500 text-white border-orange-400 shadow-xs'
                        : 'bg-slate-800/80 text-slate-300 border-slate-700 hover:bg-slate-700/80 hover:text-white'
                    }`}
                  >
                    {preset.toLocaleString('vi-VN')} đ
                  </button>
                );
              })}
            </div>
          </div>

          {/* Khung nhập số tiền tùy chỉnh */}
          <div className="bg-slate-900/80 p-4 rounded-xl border border-slate-700/80 backdrop-blur-xs min-w-[280px] sm:min-w-[320px] space-y-3 shrink-0">
            <div className="text-xs font-bold text-slate-200 flex items-center justify-between">
              <span>Định Mức Đơn Tối Thiểu:</span>
              <span className="text-orange-400 font-mono text-[11px]">FREESHIP_MIN_TOTAL</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <input
                  type="text"
                  value={freeshipDraft}
                  onChange={(e) => setFreeshipDraft(e.target.value)}
                  placeholder="250000"
                  className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-600 text-white text-xs font-bold font-mono outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 transition pr-8"
                />
                <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs font-bold">đ</span>
              </div>
              <button
                type="button"
                onClick={() => handleSaveFreeship()}
                disabled={savingFreeship}
                className="px-4 py-2 bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs shrink-0"
              >
                {savingFreeship ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
                <span>Lưu Mức Này</span>
              </button>
            </div>
            <p className="text-[11px] text-slate-400 leading-tight">
              Thay đổi có hiệu lực tức thời cho Giỏ hàng, Thanh toán và CSDL toàn sàn.
            </p>
          </div>
        </div>
      </div>

      {/* UNIFIED CARD: Bộ lọc và Bảng dữ liệu */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
        {/* Thanh công cụ: Pill Filter Tabs + Tìm kiếm */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-1 border-b border-slate-100">
          {/* Pill Tabs phân loại nguồn */}
          <div className="flex flex-wrap items-center gap-1.5 bg-slate-100/80 p-1.5 rounded-xl border border-slate-200/80 select-none">
            <button
              type="button"
              onClick={() => setScopeFilter('all')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                scopeFilter === 'all'
                  ? 'bg-orange-500 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/80 font-medium'
              }`}
            >
              <span>Tất cả ({totalCount})</span>
            </button>

            <button
              type="button"
              onClick={() => setScopeFilter('admin')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                scopeFilter === 'admin'
                  ? 'bg-orange-500 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/80 font-medium'
              }`}
            >
              <span>Toàn Sàn Bookora ({adminCount})</span>
            </button>

            <button
              type="button"
              onClick={() => setScopeFilter('shop')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                scopeFilter === 'shop'
                  ? 'bg-orange-500 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/80 font-medium'
              }`}
            >
              <span>Shop đối tác ({shopCount})</span>
            </button>

            <button
              type="button"
              onClick={() => setScopeFilter('pending')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                scopeFilter === 'pending'
                  ? 'bg-orange-500 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/80 font-medium'
              }`}
            >
              <span>Chờ duyệt ({pendingCount})</span>
            </button>
          </div>

          {/* Ô tìm kiếm & Lọc hình thức */}
          <div className="flex items-center gap-2.5">
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="px-3 py-2 text-xs bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 transition cursor-pointer font-medium text-slate-700"
            >
              <option value="all">Tất cả mức giảm</option>
              <option value="percent">Giảm theo %</option>
              <option value="fixed">Giảm tiền mặt (VNĐ)</option>
            </select>

            <div className="relative w-full sm:w-64">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Tìm mã code, tên shop..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-8 py-2 text-xs bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 transition"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded cursor-pointer"
                >
                  <X size={12} />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* BẢNG DANH SÁCH VOUCHER */}
        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50/90 border-b border-slate-200 text-slate-700 font-bold">
                <th className="py-3 px-4 min-w-[150px]">Mã Code</th>
                <th className="py-3 px-4 min-w-[180px]">Phạm Vi / Nguồn</th>
                <th className="py-3 px-4 min-w-[140px]">Mức Giảm</th>
                <th className="py-3 px-4 min-w-[130px]">Đơn Tối Thiểu</th>
                <th className="py-3 px-4 min-w-[110px] text-center">Lượt Dùng</th>
                <th className="py-3 px-4 min-w-[120px]">Hạn Sử Dụng</th>
                <th className="py-3 px-4 min-w-[120px] text-center">Trạng Thái</th>
                <th className="py-3 px-4 text-right min-w-[140px]">Thao Tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <Loader2 size={24} className="animate-spin text-orange-500" />
                      <span>Đang tải danh sách voucher...</span>
                    </div>
                  </td>
                </tr>
              ) : filteredVouchers.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <TicketPercent size={32} className="text-slate-300" />
                      <p className="font-semibold text-slate-600">Không tìm thấy mã giảm giá nào</p>
                      <p className="text-[11px] text-slate-400">
                        {searchTerm ? 'Thử tìm kiếm với từ khóa khác' : 'Nhấn "+ Phát Hành Voucher Mới" để tạo mã đầu tiên'}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredVouchers.map((v) => {
                  const isShop = Boolean(
                    (v.CuaHangId && Number(v.CuaHangId) > 0) ||
                    v.IsShopVoucher === true ||
                    v.IsShopVoucher === 1
                  );
                  const isApproved = v.TrangThai === true || v.TrangThai === 1 || v.TrangThai === 'true';
                  const shopDisplay =
                    v.TenCuaHang && v.TenCuaHang !== 'Bookora Toàn Sàn'
                      ? v.TenCuaHang
                      : isShop
                      ? v.CuaHangId
                        ? `Shop #${v.CuaHangId}`
                        : 'Gian Hàng Đối Tác'
                      : 'Toàn Sàn Bookora';

                  return (
                    <tr key={v.MaGiamGiaId} className="hover:bg-slate-50/80 transition">
                      {/* Cột Mã Code */}
                      <td className="py-3 px-4 font-mono font-bold text-blue-600 text-xs">
                        <span className="px-2 py-1 bg-blue-50 border border-blue-200/80 rounded-md">
                          {v.MaCode}
                        </span>
                      </td>

                      {/* Cột Phạm Vi / Nguồn - Style rõ ràng theo yêu cầu */}
                      <td className="py-3 px-4">
                        {isShop ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                            <Building2 size={12} className="shrink-0" />
                            <span className="truncate max-w-[150px]" title={shopDisplay}>
                              Shop: {shopDisplay}
                            </span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-orange-50 text-orange-700 border border-orange-200">
                            <Sparkles size={12} className="shrink-0 text-orange-500" />
                            <span>Toàn Sàn (Admin)</span>
                          </span>
                        )}
                      </td>

                      {/* Cột Mức Giảm - Khắc phục triệt để lỗi 6000% */}
                      <td className="py-3 px-4">
                        {renderDiscountBadge(v)}
                      </td>

                      {/* Cột Đơn Tối Thiểu */}
                      <td className="py-3 px-4 text-slate-700 font-medium">
                        {Number(v.DonHangToiThieu ?? v.DonToiThieu ?? 0).toLocaleString('vi-VN')} đ
                      </td>

                      {/* Cột Số Lượt Dùng */}
                      <td className="py-3 px-4 text-center">
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-semibold">
                          {v.SoLuotDaDung ?? 0} / {v.SoLuotSuDung || '∞'}
                        </span>
                      </td>

                      {/* Cột Hạn Sử Dụng */}
                      <td className="py-3 px-4 text-slate-600 text-xs">
                        {v.NgayKetThuc ? (
                          <div className="flex items-center gap-1">
                            <Calendar size={12} className="text-slate-400" />
                            <span>{new Date(v.NgayKetThuc).toLocaleDateString('vi-VN')}</span>
                          </div>
                        ) : (
                          <span className="text-slate-400">{v.HanSuDung || 'Vô thời hạn'}</span>
                        )}
                      </td>

                      {/* Cột Trạng Thái */}
                      <td className="py-3 px-4 text-center">
                        {isApproved ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                            Hoạt động
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 animate-pulse">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                            Chờ duyệt
                          </span>
                        )}
                      </td>

                      {/* Cột Thao Tác */}
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {!isApproved && (
                            <button
                              type="button"
                              onClick={() => handleApproveVoucher(v.MaGiamGiaId, v.MaCode)}
                              disabled={actionLoading === v.MaGiamGiaId}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold inline-flex items-center justify-center gap-1 cursor-pointer shadow-2xs text-xs transition disabled:opacity-50"
                              title="Phê duyệt mã giảm giá của Shop để kích hoạt trên sàn"
                            >
                              <CheckCircle2 size={12} />
                              <span>Duyệt</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleOpenEditModal(v)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold inline-flex items-center justify-center gap-1 text-xs cursor-pointer transition shadow-2xs"
                            title="Chỉnh sửa thông tin voucher"
                          >
                            <Edit3 size={12} />
                            <span>Sửa</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteVoucher(v.MaGiamGiaId, v.MaCode)}
                            disabled={actionLoading === v.MaGiamGiaId}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer disabled:opacity-50"
                            title="Xóa voucher"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL PHÁT HÀNH / CẬP NHẬT VOUCHER */}
      {voucherModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex justify-between items-center mb-4 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-orange-50 text-orange-600 border border-orange-200/60 flex items-center justify-center font-bold">
                  <TicketPercent size={18} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    {voucherForm.MaGiamGiaId ? `Cập Nhật Voucher ${voucherForm.MaCode}` : 'Phát Hành Voucher Mới'}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Thiết lập thông số mức giảm, giá trị đơn tối thiểu và thời hạn áp dụng
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setVoucherModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer transition"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSaveVoucher} noValidate className="space-y-3.5 text-xs">
              {voucherForm.CuaHangId && (
                <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 text-xs flex items-center gap-2">
                  <Building2 size={16} className="text-blue-600 shrink-0" />
                  <span>
                    Voucher do Shop đối tác phát hành (Gian hàng #{voucherForm.CuaHangId}). Voucher sẽ áp dụng cho sản phẩm thuộc Shop này khi thanh toán.
                  </span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">
                    Mã Code Voucher <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="VD: BOOKORA50K"
                    value={voucherForm.MaCode}
                    onChange={(e) =>
                      setVoucherForm({
                        ...voucherForm,
                        MaCode: e.target.value.toUpperCase(),
                      })
                    }
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 font-mono font-bold text-slate-900 bg-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">
                    Loại giảm giá
                  </label>
                  <select
                    value={voucherForm.LoaiGiamGia}
                    onChange={(e) =>
                      setVoucherForm({ ...voucherForm, LoaiGiamGia: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl bg-white outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 text-slate-900 font-medium cursor-pointer"
                  >
                    <option value="PhanTram">Theo phần trăm (%)</option>
                    <option value="SoTien">Số tiền cố định (VNĐ)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">
                    Giá trị giảm ({voucherForm.LoaiGiamGia === 'SoTien' ? 'VNĐ' : '%'}) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={voucherForm.LoaiGiamGia === 'PhanTram' ? 100 : undefined}
                    value={voucherForm.GiaTriGiam}
                    onChange={(e) =>
                      setVoucherForm({
                        ...voucherForm,
                        GiaTriGiam: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 text-slate-900 font-medium bg-white"
                  />
                  {voucherForm.LoaiGiamGia === 'PhanTram' && (
                    <span className="text-[10px] text-slate-400 mt-0.5 block">Tối đa 100%</span>
                  )}
                </div>
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">
                    Số lượt sử dụng
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={voucherForm.SoLuotSuDung}
                    onChange={(e) =>
                      setVoucherForm({ ...voucherForm, SoLuotSuDung: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 text-slate-900 font-medium bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">
                    Giảm tối đa (VNĐ)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    value={voucherForm.GiamToiDa}
                    onChange={(e) =>
                      setVoucherForm({ ...voucherForm, GiamToiDa: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 text-slate-900 font-medium bg-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">
                    Đơn tối thiểu (VNĐ)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    value={voucherForm.DonHangToiThieu}
                    onChange={(e) =>
                      setVoucherForm({
                        ...voucherForm,
                        DonHangToiThieu: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 text-slate-900 font-medium bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-800 mb-1">
                  Hạn sử dụng voucher <span className="text-rose-500">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={voucherForm.NgayKetThuc}
                  onChange={(e) =>
                    setVoucherForm({ ...voucherForm, NgayKetThuc: e.target.value })
                  }
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 text-slate-900 font-medium bg-white cursor-pointer"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-800 mb-1">
                  Mô tả chương trình ưu đãi
                </label>
                <textarea
                  rows={2}
                  placeholder="Mô tả đối tượng hoặc điều kiện áp dụng mã giảm giá..."
                  value={voucherForm.MoTa}
                  onChange={(e) =>
                    setVoucherForm({ ...voucherForm, MoTa: e.target.value })
                  }
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 text-slate-900 font-medium bg-white"
                />
              </div>

              {/* Modal Footer Buttons */}
              <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setVoucherModal(false)}
                  className="px-4 py-2 border border-slate-200 rounded-xl font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer transition"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-orange-500 hover:bg-orange-600 text-white rounded-xl font-bold shadow-xs cursor-pointer transition"
                >
                  {voucherForm.MaGiamGiaId ? 'Lưu Cập Nhật' : 'Phát Hành Ngay'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default VoucherManagement;
