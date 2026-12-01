import React, { useState, useEffect } from 'react';
import { adminApi } from '../../../services/adminApi.js';
import {
  Percent,
  TrendingUp,
  DollarSign,
  Calendar,
  CheckCircle2,
  AlertCircle,
  Save,
  RotateCcw,
  ShoppingBag,
  Store,
  ArrowUpRight,
  ShieldCheck,
  Info,
  Clock,
  Sparkles,
  BarChart3,
  Receipt,
  Timer,
  History,
  FileSpreadsheet,
  Download,
  Award,
  Layers,
  ChevronRight,
  UserCheck
} from 'lucide-react';

export default function CommissionSettings() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Dữ liệu từ API
  const [commissionRate, setCommissionRate] = useState(7.5);
  const [inputRate, setInputRate] = useState('7.5');
  const [changeReason, setChangeReason] = useState('');
  const [inputPeriodName, setInputPeriodName] = useState('');
  const [selectedPeriodTab, setSelectedPeriodTab] = useState('all');
  const [chartMetric, setChartMetric] = useState('commission'); // 'commission' | 'gmv' | 'orders'
  const [showAuditLogs, setShowAuditLogs] = useState(true);

  const [stats, setStats] = useState({
    totalCompletedOrders: 0,
    settledOrdersCount: 0,
    escrowOrdersCount: 0,
    totalGmv: 0,
    totalCommissionRevenue: 0, // Đã thu thực tế (đã hết 3 ngày)
    pendingCommissionRevenue: 0, // Đang ký quỹ (trong 3 ngày)
    totalExpectedCommission: 0, // Tổng dự kiến = đã thu + đang ký quỹ
    thisMonthCommissionRevenue: 0,
    thisMonthPendingCommission: 0,
    thisMonthGmv: 0,
    thisMonthOrders: 0,
    monthlyStats: [],
    recentOrders: [],
    topShops: [],
    rateAuditLogs: [],
    periods: [],
    currentPeriodId: '1'
  });

  // Toast notification
  const [toast, setToast] = useState({ show: false, message: '', type: 'success' });

  const showToast = (message, type = 'success') => {
    setToast({ show: true, message, type });
    setTimeout(() => setToast({ show: false, message: '', type: 'success' }), 3500);
  };

  // Nạp dữ liệu thống kê & cấu hình
  const loadData = async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const res = await adminApi.getCommissionStats();
      const d = res?.data || res?.Data || res;
      if (d && (d.rate !== undefined || d.totalGmv !== undefined || d.totalCompletedOrders !== undefined || res?.success)) {
        const rateVal = Number(d.rate ?? d.Rate) || 7.5;
        setCommissionRate(rateVal);
        setInputRate(String(rateVal));

        const totalComm = Number(d.totalCommissionRevenue ?? d.TotalCommissionRevenue) || 0;
        const pendingComm = Number(d.pendingCommissionRevenue ?? d.PendingCommissionRevenue) || 0;
        const expectedComm =
          Number(d.totalExpectedCommission ?? d.TotalExpectedCommission) ||
          totalComm + pendingComm;

        setStats({
          totalCompletedOrders: Number(d.totalCompletedOrders ?? d.TotalCompletedOrders) || 0,
          settledOrdersCount: Number(d.settledOrdersCount ?? d.SettledOrdersCount) || 0,
          escrowOrdersCount: Number(d.escrowOrdersCount ?? d.EscrowOrdersCount) || 0,
          totalGmv: Number(d.totalGmv ?? d.TotalGmv) || 0,
          totalCommissionRevenue: totalComm,
          pendingCommissionRevenue: pendingComm,
          totalExpectedCommission: expectedComm,
          thisMonthCommissionRevenue:
            Number(d.thisMonthCommissionRevenue ?? d.ThisMonthCommissionRevenue) || 0,
          thisMonthPendingCommission:
            Number(d.thisMonthPendingCommission ?? d.ThisMonthPendingCommission) || 0,
          thisMonthGmv: Number(d.thisMonthGmv ?? d.ThisMonthGmv) || 0,
          thisMonthOrders: Number(d.thisMonthOrders ?? d.ThisMonthOrders) || 0,
          monthlyStats: Array.isArray(d.monthlyStats || d.MonthlyStats)
            ? d.monthlyStats || d.MonthlyStats
            : [],
          recentOrders: Array.isArray(d.recentOrders || d.RecentOrders)
            ? d.recentOrders || d.RecentOrders
            : [],
          topShops: Array.isArray(d.topShops || d.TopShops) ? d.topShops || d.TopShops : [],
          rateAuditLogs: Array.isArray(d.rateAuditLogs || d.RateAuditLogs)
            ? d.rateAuditLogs || d.RateAuditLogs
            : [],
          periods: Array.isArray(d.periods || d.Periods) ? d.periods || d.Periods : [],
          currentPeriodId: String(d.currentPeriodId || d.CurrentPeriodId || '1')
        });
      } else {
        const cfgRes = await adminApi.getSystemConfigs();
        if (cfgRes?.success && Array.isArray(cfgRes.data)) {
          const cfg = cfgRes.data.find(
            (c) => c.TenCauHinh === 'HOA_HONG_SAN' || c.MaCauHinh === 'HOA_HONG_SAN'
          );
          if (cfg && cfg.GiaTri) {
            const r = parseFloat(cfg.GiaTri) || 7.5;
            setCommissionRate(r);
            setInputRate(String(r));
          }
        }
      }
    } catch (err) {
      console.error('Lỗi khi tải thông tin hoa hồng:', err);
      showToast(err.message || 'Không thể tải số liệu hoa hồng sàn', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Xử lý lưu thay đổi tỷ lệ hoa hồng (Thiết lập Kỳ hoa hồng mới)
  const handleSaveRate = async (e) => {
    e?.preventDefault();
    const rateNum = parseFloat(inputRate);
    if (isNaN(rateNum) || rateNum < 0 || rateNum > 50) {
      showToast('Vui lòng nhập tỷ lệ hoa hồng hợp lệ (từ 0% đến 50%)', 'error');
      return;
    }

    setSaving(true);
    try {
      const res = await adminApi.updateCommissionRate({
        rate: rateNum,
        reason: changeReason.trim() || undefined,
        tenKy: inputPeriodName.trim() || undefined
      });
      if (res?.success) {
        setCommissionRate(rateNum);
        setChangeReason('');
        setInputPeriodName('');
        showToast(`Đã thiết lập Kỳ hoa hồng mới thành công: ${rateNum}%!`, 'success');
        loadData(true);
      } else {
        await adminApi.saveSystemConfig({
          TenCauHinh: 'HOA_HONG_SAN',
          GiaTri: String(rateNum),
          MoTa: 'Tỷ lệ chiết khấu hoa hồng sàn (%) thu trên mỗi đơn hàng hoàn tất'
        });
        setCommissionRate(rateNum);
        setChangeReason('');
        setInputPeriodName('');
        showToast(`Đã lưu thay đổi: Tỷ lệ hoa hồng sàn hiện tại là ${rateNum}%!`, 'success');
        loadData(true);
      }
    } catch (err) {
      showToast(err.message || 'Lỗi khi lưu tỷ lệ hoa hồng', 'error');
    } finally {
      setSaving(false);
    }
  };

  const formatVND = (val) => {
    const num = Number(val) || 0;
    return `${num.toLocaleString('vi-VN')}đ`;
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '---';
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return dateStr;
    }
  };

  // Xuất file Excel báo cáo 12 tháng
  const handleExportMonthlyExcel = () => {
    if (stats.monthlyStats.length === 0) {
      showToast('Chưa có số liệu 12 tháng để xuất báo cáo!', 'error');
      return;
    }

    const headers = [
      'Tháng',
      'Năm',
      'Số Đơn Hoàn Tất',
      'Tổng Doanh Số GMV (VNĐ)',
      'Hoa Hồng Đã Thu (VNĐ)',
      'Hoa Hồng Đang Ký Quỹ (VNĐ)',
      'Tổng Hoa Hồng Dự Kiến (VNĐ)'
    ];

    const rows = stats.monthlyStats.map((m) => [
      `"${m.monthName || m.monthLabel}"`,
      m.yearNumber || new Date().getFullYear(),
      m.completedOrders || 0,
      Number(m.gmv || 0),
      Number(m.commissionRevenue || 0),
      Number(m.pendingCommissionRevenue || 0),
      Number(m.totalCommission || (Number(m.commissionRevenue || 0) + Number(m.pendingCommissionRevenue || 0)))
    ]);

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `BaoCao_HoaHongSan_12Thang_${new Date().getFullYear()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    showToast('Đã xuất file báo cáo 12 tháng thành công!', 'success');
  };

  // Tính toán mô phỏng một đơn hàng 200.000đ
  const sampleOrderGmv = 200000;
  const currentRateNum = parseFloat(inputRate) || commissionRate || 7.5;
  const sampleCommission = Math.round((sampleOrderGmv * currentRateNum) / 100);
  const sampleSellerPayout = sampleOrderGmv - sampleCommission;

  // Tính giá trị lớn nhất trong 12 tháng phục vụ vẽ biểu đồ
  const maxMonthCommission = Math.max(
    ...stats.monthlyStats.map(
      (m) =>
        Number(m.totalCommission || 0) ||
        Number(m.commissionRevenue || 0) + Number(m.pendingCommissionRevenue || 0)
    ),
    100000
  );

  const maxMonthGmv = Math.max(...stats.monthlyStats.map((m) => Number(m.gmv || 0)), 500000);
  const maxMonthOrders = Math.max(
    ...stats.monthlyStats.map((m) => Number(m.completedOrders || 0)),
    5
  );

  // Lọc danh sách đơn hàng theo Kỳ Hoa Hồng được chọn
  const displayedOrders = stats.recentOrders.filter((ord) => {
    if (selectedPeriodTab === 'all') return true;
    const pIdStr = String(selectedPeriodTab);
    const ordPeriodIdStr = String(ord.kyHoaHongId || '');
    if (ordPeriodIdStr && ordPeriodIdStr === pIdStr) return true;

    const currentP = stats.periods.find((p) => String(p.id || p.kyHoaHongId) === pIdStr);
    if (currentP && currentP.tyLeHoaHong !== undefined && currentP.tyLeHoaHong !== null) {
      return Number(ord.tyLe) === Number(currentP.tyLeHoaHong);
    }
    return false;
  });

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toast.show && (
        <div className="fixed top-6 right-6 z-50 animate-in fade-in slide-in-from-top-4 duration-300">
          <div
            className={`flex items-center gap-2.5 px-5 py-3 rounded-xl shadow-xl text-sm font-semibold border ${
              toast.type === 'success'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-rose-50 text-rose-800 border-rose-200'
            }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 text-rose-600 flex-shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
        </div>
      )}

      {/* HEADER TRANG (Clean Design chuẩn Admin Bookora) */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center font-bold">
              <Percent className="w-5 h-5" />
            </div>
            <h1 className="text-xl font-bold text-slate-800 tracking-tight">
              Cấu Hình Phí Hoa Hồng Sàn (Commission Rate)
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-orange-100 text-orange-700">
              Áp dụng toàn sàn: {commissionRate}%
            </span>
          </div>
          <p className="text-xs text-slate-500">
            Thiết lập tỷ lệ chiết khấu dịch vụ sàn trên mỗi đơn hàng thành công, theo dõi doanh thu hoa hồng thực tế và giám sát lịch sử thay đổi cấu hình.
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start md:self-auto">
          <button
            onClick={handleExportMonthlyExcel}
            className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl transition-all flex items-center gap-1.5 shadow-2xs hover:border-slate-300 cursor-pointer"
            title="Xuất file Excel báo cáo 12 tháng"
          >
            <Download size={14} className="text-emerald-600" />
            <span>Xuất báo cáo năm</span>
          </button>

          <button
            onClick={() => loadData(true)}
            disabled={refreshing}
            className="px-3.5 py-2 text-xs font-semibold text-slate-600 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RotateCcw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Làm mới số liệu</span>
          </button>
        </div>
      </div>

      {/* 5 THẺ THỐNG KÊ DOANH THU & HOA HỒNG (KPI Cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {/* 1. Hoa hồng đã thu */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm hover:border-emerald-300 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Hoa Hồng Đã Thu
            </span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <DollarSign size={16} />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black text-emerald-600 tracking-tight">
              {loading ? '---' : formatVND(stats.totalCommissionRevenue)}
            </div>
            <p className="mt-1 text-xs text-slate-500 flex items-center gap-1">
              <CheckCircle2 size={13} className="text-emerald-500" />
              Tích lũy từ đơn hết 3 ngày bảo hành
            </p>
          </div>
        </div>

        {/* 2. Hoa hồng chờ bảo hành (3 ngày) */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm hover:border-amber-300 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Chờ Bảo Hành (3 Ngày)
            </span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <Clock size={16} />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black text-amber-600 tracking-tight">
              {loading ? '---' : formatVND(stats.pendingCommissionRevenue)}
            </div>
            <p className="mt-1 text-xs text-slate-500 flex items-center gap-1">
              <Timer size={13} className="text-amber-500" />
              Đang ký quỹ ({stats.escrowOrdersCount} đơn hàng)
            </p>
          </div>
        </div>

        {/* 3. Tổng hoa hồng dự kiến */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm hover:border-orange-300 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Tổng Dự Kiến Thu
            </span>
            <div className="w-8 h-8 rounded-lg bg-orange-50 text-orange-600 flex items-center justify-center">
              <TrendingUp size={16} />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black text-orange-600 tracking-tight">
              {loading ? '---' : formatVND(stats.totalExpectedCommission)}
            </div>
            <p className="mt-1 text-xs text-slate-500 flex items-center gap-1">
              <Sparkles size={13} className="text-orange-500" />
              Đã thu + Ký quỹ bảo hành
            </p>
          </div>
        </div>

        {/* 4. Tổng giá trị đơn hàng (GMV Sàn) */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm hover:border-blue-300 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Tổng Doanh Số (GMV)
            </span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <ShoppingBag size={16} />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black text-slate-800 tracking-tight">
              {loading ? '---' : formatVND(stats.totalGmv)}
            </div>
            <p className="mt-1 text-xs text-slate-500 flex items-center gap-1">
              <CheckCircle2 size={13} className="text-blue-500" />
              Tổng tiền hàng các Shop
            </p>
          </div>
        </div>

        {/* 5. Đơn hàng hoàn tất */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm hover:border-slate-300 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Đơn Hoàn Tất
            </span>
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Receipt size={16} />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black text-slate-800 tracking-tight">
              {loading ? '---' : `${stats.totalCompletedOrders} đơn`}
            </div>
            <p className="mt-1 text-xs text-slate-500 flex items-center gap-1">
              <span>{stats.settledOrdersCount} đã xong</span> •{' '}
              <span className="text-amber-600 font-bold">{stats.escrowOrdersCount} bảo hành</span>
            </p>
          </div>
        </div>
      </div>

      {/* KHỐI CARD TRUNG TÂM (Cấu hình & Nhập tỷ lệ) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-6">
        <div className="border-b border-slate-100 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
              <span>Thiết Lập Tỷ Lệ Hoa Hồng Sàn</span>
              <span className="text-xs font-normal text-slate-400">
                (Commission Rate Setting)
              </span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Cấu hình phần trăm doanh thu sàn giữ lại từ mỗi đơn hàng sách truyện được bán thành công.
            </p>
          </div>
          <div className="text-xs font-semibold text-slate-500 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200 self-start sm:self-auto">
            Mặc định hệ thống: <span className="font-bold text-slate-800">7.5%</span>
          </div>
        </div>

        {/* Form nhập liệu tỷ lệ hoa hồng & nút Lưu thay đổi */}
        <form noValidate onSubmit={handleSaveRate} className="space-y-4">
          <div className="max-w-2xl space-y-2">
            <label className="block text-xs font-bold text-slate-700">
              Tỷ lệ hoa hồng sàn (%) <span className="text-rose-500">*</span>
            </label>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <div className="relative flex-1 max-w-xs">
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  max="50"
                  value={inputRate}
                  onChange={(e) => setInputRate(e.target.value)}
                  placeholder="Ví dụ: 5 hoặc 7.5"
                  className="w-full px-4 py-2.5 bg-white border border-slate-300 rounded-xl text-slate-800 font-bold text-base focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition shadow-2xs"
                  required
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm font-black text-slate-400">
                  %
                </span>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="px-6 py-2.5 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs font-bold shadow-md shadow-orange-500/20 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shrink-0"
              >
                <Save size={15} />
                <span>{saving ? 'Đang lưu...' : 'Lưu thay đổi'}</span>
              </button>
            </div>

            {/* Tên kỳ mới và lý do thay đổi */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 max-w-2xl">
              <input
                type="text"
                value={inputPeriodName}
                onChange={(e) => setInputPeriodName(e.target.value)}
                placeholder="Tên kỳ mới (VD: Kỳ 2: Tri ân Shop cuối năm 5%)..."
                className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-700 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 font-medium"
              />
              <input
                type="text"
                value={changeReason}
                onChange={(e) => setChangeReason(e.target.value)}
                placeholder="Lý do thay đổi (Ghi vào Audit Log)..."
                className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-700 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500"
              />
            </div>

            <p className="text-xs text-slate-500 leading-relaxed pt-1 flex items-start gap-1.5">
              <Info size={14} className="text-slate-400 mt-0.5 shrink-0" />
              <span>
                <strong className="text-slate-700">
                  Khi thay đổi hoa hồng, hệ thống tự động chốt kỳ hiện tại và mở ra một Kỳ Hoa Hồng Mới. Toàn bộ đơn hàng cũ được giữ nguyên 100% số liệu gốc và quản lý riêng biệt tại Tab của kỳ đó.
                </strong>
              </span>
            </p>

            <div className="flex items-center gap-2 pt-1">
              <span className="text-[11px] font-semibold text-slate-400">Chọn nhanh:</span>
              {[3, 5, 7.5, 10, 12].map((rateOption) => (
                <button
                  key={rateOption}
                  type="button"
                  onClick={() => setInputRate(String(rateOption))}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-lg border transition cursor-pointer ${
                    parseFloat(inputRate) === rateOption
                      ? 'bg-orange-50 text-orange-700 border-orange-300 font-bold'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {rateOption}%
                </button>
              ))}
            </div>
          </div>

          {/* Hộp mô phỏng phân chia doanh thu */}
          <div className="p-4 rounded-xl bg-slate-50/80 border border-slate-200 text-xs text-slate-600 space-y-2">
            <div className="font-bold text-slate-800 flex items-center gap-2">
              <Sparkles size={14} className="text-orange-500" />
              <span>Mô phỏng phân chia doanh thu trên một đơn hàng 200.000đ:</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <div className="bg-white p-3 rounded-lg border border-slate-200">
                <span className="text-slate-400 text-[11px] block">Tiền hàng (Giá sách)</span>
                <span className="font-bold text-slate-800 text-sm">{formatVND(sampleOrderGmv)}</span>
              </div>
              <div className="bg-white p-3 rounded-lg border border-orange-200/80 bg-orange-50/20">
                <span className="text-orange-600 text-[11px] font-bold block">
                  Hoa hồng Sàn thu ({currentRateNum}%)
                </span>
                <span className="font-bold text-orange-600 text-sm">+{formatVND(sampleCommission)}</span>
              </div>
              <div className="bg-white p-3 rounded-lg border border-blue-200/80 bg-blue-50/20">
                <span className="text-blue-600 text-[11px] font-bold block">
                  Tiền Shop thực nhận ({100 - currentRateNum}%)
                </span>
                <span className="font-bold text-blue-600 text-sm">+{formatVND(sampleSellerPayout)}</span>
              </div>
            </div>
          </div>
        </form>

        {/* LỊCH SỬ THAY ĐỔI CẤU HÌNH HOA HỒNG (Audit Trail riêng cho Setting) */}
        <div className="pt-4 border-t border-slate-100 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <History size={16} className="text-orange-500" />
              <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                Nhật Ký Thay Đổi Tỷ Lệ Hoa Hồng Sàn (Audit Trail)
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">
                Kiểm soát nội bộ
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowAuditLogs(!showAuditLogs)}
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
            >
              {showAuditLogs ? 'Thu gọn' : 'Xem chi tiết'}
            </button>
          </div>

          {showAuditLogs && (
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 text-[11px] font-bold text-slate-600 uppercase border-b border-slate-200">
                    <th className="py-2.5 px-3">Thời Gian</th>
                    <th className="py-2.5 px-3">Quản Trị Viên (Admin)</th>
                    <th className="py-2.5 px-3">Hành Động</th>
                    <th className="py-2.5 px-3">Nội Dung Chi Tiết</th>
                    <th className="py-2.5 px-3 text-right">Địa Chỉ IP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {stats.rateAuditLogs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-4 text-center text-slate-400 text-xs">
                        Chưa ghi nhận lịch sử thay đổi cấu hình
                      </td>
                    </tr>
                  ) : (
                    stats.rateAuditLogs.map((log, i) => (
                      <tr key={log.logId || i} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3 whitespace-nowrap text-slate-600 font-mono text-[11px]">
                          {formatDate(log.ngayTao)}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap font-bold text-slate-800 flex items-center gap-1.5">
                          <UserCheck size={13} className="text-emerald-600" />
                          <span>{log.adminName || 'Admin'}</span>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-orange-100 text-orange-800">
                            {log.hanhDong || 'CAP_NHAT_HOA_HONG'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-slate-700">
                          {log.chiTiet}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-[11px] text-slate-500 whitespace-nowrap">
                          {log.ipAddress || '127.0.0.1'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* KHỐI 2 BIỂU ĐỒ TRỰC QUAN (CHARTS INTEGRATION) & TOP SHOP */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Cột trái (2/3): Biểu Đồ Doanh Thu & Hoa Hồng Theo Tháng (Interactive Chart) */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4 flex flex-col justify-between">
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
                  <BarChart3 size={18} className="text-orange-500" />
                  <span>Biểu Đồ Doanh Thu Hoa Hồng Theo Tháng</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Phân tích xu hướng biến động hoa hồng sàn thu được qua 12 tháng năm {new Date().getFullYear()}
                </p>
              </div>

              {/* 3 Nút chuyển Metric biểu đồ */}
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setChartMetric('commission')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                    chartMetric === 'commission'
                      ? 'bg-orange-500 text-white shadow-xs'
                      : 'text-slate-600 hover:text-orange-600'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${chartMetric === 'commission' ? 'bg-white' : 'bg-orange-500'}`} />
                  <span>Hoa hồng sàn</span>
                </button>

                <button
                  type="button"
                  onClick={() => setChartMetric('gmv')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                    chartMetric === 'gmv'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-blue-600'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${chartMetric === 'gmv' ? 'bg-white' : 'bg-blue-500'}`} />
                  <span>Doanh số GMV</span>
                </button>

                <button
                  type="button"
                  onClick={() => setChartMetric('orders')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                    chartMetric === 'orders'
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-indigo-600'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${chartMetric === 'orders' ? 'bg-white' : 'bg-indigo-500'}`} />
                  <span>Số đơn</span>
                </button>
              </div>
            </div>

            {/* Chú giải Màu Sắc Biểu Đồ */}
            <div className="flex items-center justify-between text-[11px] text-slate-500 pt-2">
              <div className="flex items-center gap-3">
                {chartMetric === 'commission' ? (
                  <>
                    <span className="flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block" />
                      <span>Đã thu quỹ sàn (Hoàn tất)</span>
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-sm bg-amber-400 inline-block" />
                      <span>Đang ký quỹ (3 ngày bảo hành)</span>
                    </span>
                  </>
                ) : chartMetric === 'gmv' ? (
                  <span className="flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-sm bg-blue-500 inline-block" />
                    <span>Tổng doanh số giao dịch (GMV)</span>
                  </span>
                ) : (
                  <span className="flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-sm bg-indigo-500 inline-block" />
                    <span>Số đơn hàng sách hoàn thành</span>
                  </span>
                )}
              </div>
              <span className="font-semibold text-slate-400">12 Tháng</span>
            </div>

            {/* KHU VỰC VẼ BIỂU ĐỒ CỘT 12 THÁNG */}
            <div className="mt-4 pt-2">
              <div className="h-56 flex items-end justify-between gap-1.5 sm:gap-2 px-1 pb-2 border-b border-slate-200 relative">
                {/* Đường gióng mờ ngang (Grid lines) */}
                <div className="absolute inset-x-0 top-0 border-t border-dashed border-slate-100 pointer-events-none" />
                <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-slate-100 pointer-events-none" />

                {stats.monthlyStats.map((item, idx) => {
                  const commSettled = Number(item.commissionRevenue || 0);
                  const commPending = Number(item.pendingCommissionRevenue || 0);
                  const commTotal = Number(item.totalCommission || (commSettled + commPending));
                  const gmv = Number(item.gmv || 0);
                  const orders = Number(item.completedOrders || 0);

                  // Chiều cao cột %
                  let heightPct = 0;
                  if (chartMetric === 'commission') {
                    heightPct = commTotal > 0 ? Math.max(8, Math.round((commTotal / maxMonthCommission) * 100)) : 0;
                  } else if (chartMetric === 'gmv') {
                    heightPct = gmv > 0 ? Math.max(8, Math.round((gmv / maxMonthGmv) * 100)) : 0;
                  } else {
                    heightPct = orders > 0 ? Math.max(8, Math.round((orders / maxMonthOrders) * 100)) : 0;
                  }

                  // Tỷ lệ màu xanh / vàng trong cột hoa hồng
                  const settledRatio = commTotal > 0 ? (commSettled / commTotal) * 100 : 0;
                  const pendingRatio = commTotal > 0 ? (commPending / commTotal) * 100 : 0;

                  return (
                    <div
                      key={idx}
                      className="flex-1 flex flex-col items-center justify-end h-full group relative"
                    >
                      {/* Tooltip Card khi Hover vào cột */}
                      <div className="opacity-0 group-hover:opacity-100 pointer-events-none transition-all duration-200 absolute -top-24 z-30 bg-slate-900 text-white rounded-xl p-2.5 text-[10px] shadow-xl w-44 -translate-x-1/2 left-1/2 space-y-1">
                        <div className="font-bold border-b border-slate-700 pb-1 text-orange-400">
                          {item.monthName || item.monthLabel} / {item.yearNumber || 2026}
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Hoa hồng Sàn:</span>
                          <span className="font-bold text-emerald-400">{formatVND(commTotal)}</span>
                        </div>
                        <div className="flex justify-between text-[9px] text-slate-300">
                          <span>• Đã thu:</span>
                          <span>{formatVND(commSettled)}</span>
                        </div>
                        <div className="flex justify-between text-[9px] text-slate-300">
                          <span>• Ký quỹ:</span>
                          <span>{formatVND(commPending)}</span>
                        </div>
                        <div className="flex justify-between pt-0.5 border-t border-slate-800">
                          <span className="text-slate-400">GMV:</span>
                          <span className="font-semibold text-blue-300">{formatVND(gmv)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Đơn hoàn tất:</span>
                          <span className="font-semibold">{orders} đơn</span>
                        </div>
                      </div>

                      {/* Nhãn giá trị trên đỉnh cột */}
                      <span className="text-[9px] font-bold mb-1 text-slate-600 truncate max-w-full">
                        {chartMetric === 'commission'
                          ? commTotal > 0
                            ? commTotal >= 1000000
                              ? `${(commTotal / 1000000).toFixed(1)}tr`
                              : `${Math.round(commTotal / 1000)}k`
                            : ''
                          : chartMetric === 'gmv'
                          ? gmv > 0
                            ? gmv >= 1000000
                              ? `${(gmv / 1000000).toFixed(1)}tr`
                              : `${Math.round(gmv / 1000)}k`
                            : ''
                          : orders > 0
                          ? `${orders}đ`
                          : ''}
                      </span>

                      {/* Khung thân cột biểu đồ */}
                      <div className="w-full max-w-[26px] bg-slate-100 rounded-t-md h-40 flex items-end overflow-hidden">
                        {chartMetric === 'commission' ? (
                          <div
                            style={{ height: `${heightPct}%` }}
                            className="w-full rounded-t-md flex flex-col justify-end overflow-hidden transition-all duration-500 group-hover:brightness-110"
                          >
                            {/* Phần chờ bảo hành (màu cam/hổ phách) */}
                            {pendingRatio > 0 && (
                              <div
                                style={{ height: `${pendingRatio}%` }}
                                className="w-full bg-amber-400"
                              />
                            )}
                            {/* Phần đã thu (màu xanh lục) */}
                            {settledRatio > 0 && (
                              <div
                                style={{ height: `${settledRatio}%` }}
                                className="w-full bg-emerald-500"
                              />
                            )}
                          </div>
                        ) : chartMetric === 'gmv' ? (
                          <div
                            style={{ height: `${heightPct}%` }}
                            className="w-full bg-blue-500 rounded-t-md transition-all duration-500 group-hover:bg-blue-600"
                          />
                        ) : (
                          <div
                            style={{ height: `${heightPct}%` }}
                            className="w-full bg-indigo-500 rounded-t-md transition-all duration-500 group-hover:bg-indigo-600"
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Nhãn trục hoành 12 tháng */}
              <div className="flex justify-between px-1 pt-2 text-[11px] font-semibold text-slate-500">
                {stats.monthlyStats.map((m, i) => (
                  <span key={i} className="flex-1 text-center">
                    {m.monthLabel || `T${i + 1}`}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Cột phải (1/3): Top các Shop đóng góp hoa hồng nhiều nhất (Ranking Cards) */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
          <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
                <Store size={18} className="text-orange-500" />
                <span>Top Gian Hàng Đóng Góp</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Xếp hạng Shop theo tỷ trọng hoa hồng nộp Sàn
              </p>
            </div>
            <Award size={18} className="text-amber-500" />
          </div>

          {stats.topShops.length === 0 ? (
            <div className="py-10 text-center text-slate-400 text-xs space-y-1">
              <Store size={28} className="mx-auto text-slate-300 mb-2" />
              <p className="font-semibold text-slate-600">Chưa có dữ liệu xếp hạng Shop</p>
              <p className="text-[11px] text-slate-400">Các Shop sẽ tự động xếp hạng khi phát sinh đơn</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {stats.topShops.map((shop, i) => {
                const shopCommission = Number(shop.totalCommission ?? shop.TotalCommission ?? 0);
                const totalComm = stats.totalExpectedCommission || stats.totalCommissionRevenue || 1;
                const ratioPct = Math.min(100, Math.round((shopCommission / totalComm) * 100));

                return (
                  <div key={i} className="py-3 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        {/* Huy hiệu thứ hạng */}
                        <span
                          className={`w-6 h-6 rounded-lg font-bold flex items-center justify-center text-[11px] shrink-0 ${
                            i === 0
                              ? 'bg-amber-100 text-amber-800 border border-amber-300'
                              : i === 1
                              ? 'bg-slate-200 text-slate-700 border border-slate-300'
                              : i === 2
                              ? 'bg-orange-100 text-orange-800 border border-orange-300'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `#${i + 1}`}
                        </span>

                        <div className="truncate">
                          <div
                            className="font-bold text-slate-800 truncate"
                            title={shop.tenCuaHang || shop.TenCuaHang}
                          >
                            {shop.tenCuaHang || shop.TenCuaHang || `Shop #${shop.cuaHangId || shop.CuaHangId}`}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {shop.orderCount || 0} đơn • GMV: {formatVND(shop.totalGmv || 0)}
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="font-bold text-orange-600">
                          {formatVND(shopCommission)}
                        </div>
                        <div className="text-[10px] text-slate-400 font-semibold">{ratioPct}% toàn sàn</div>
                      </div>
                    </div>

                    {/* Progress Bar tỷ trọng đóng góp */}
                    <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-orange-400 to-amber-500 rounded-full transition-all duration-500"
                        style={{ width: `${ratioPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* KHỐI QUẢN LÝ KỲ HOA HỒNG & PHÂN LOẠI TAB THEO KHUNG THỜI GIAN */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
              <Calendar size={18} className="text-orange-500" />
              <span>Kỳ Hoa Hồng Sàn Theo Khung Thời Gian Áp Dụng</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Phân tách rõ ràng các kỳ hoa hồng từ ngày nào đến ngày nào, tỷ lệ bao nhiêu %. Các đơn hàng thuộc kỳ nào sẽ giữ nguyên 100% số liệu gốc, không bao giờ bị xáo trộn khi điều chỉnh hoa hồng.
            </p>
          </div>
          <span className="px-3 py-1 rounded-xl text-xs font-bold bg-orange-50 text-orange-700 border border-orange-200 shrink-0 self-start sm:self-auto">
            Tổng cộng: {stats.periods.filter(p => p.id !== 'all' && p.kyHoaHongId !== 'all').length || 1} kỳ hoa hồng
          </span>
        </div>

        {/* THANH TABS NGANG CHỌN KỲ HOA HỒNG */}
        <div className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-slate-100 no-scrollbar">
          {/* Tab Tất cả các kỳ */}
          <button
            type="button"
            onClick={() => setSelectedPeriodTab('all')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer shrink-0 ${
              selectedPeriodTab === 'all'
                ? 'bg-slate-900 text-white shadow-sm ring-2 ring-slate-900/10'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
            }`}
          >
            <Layers size={15} />
            <span>Tất cả các kỳ</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
              selectedPeriodTab === 'all' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
            }`}>
              {stats.totalCompletedOrders} đơn
            </span>
          </button>

          {/* Các Tab Kỳ Hoa Hồng */}
          {stats.periods.filter(p => p.id !== 'all' && p.kyHoaHongId !== 'all').map((p) => {
            const pId = String(p.id || p.kyHoaHongId);
            const isSelected = String(selectedPeriodTab) === pId;
            const isOngoing = p.isDangApDung || !p.ngayKetThuc;

            return (
              <button
                key={pId}
                type="button"
                onClick={() => setSelectedPeriodTab(pId)}
                className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer shrink-0 ${
                  isSelected
                    ? 'bg-orange-500 text-white shadow-md shadow-orange-500/20 ring-2 ring-orange-500/20'
                    : 'bg-slate-50 text-slate-700 hover:bg-slate-100 border border-slate-200/80'
                }`}
              >
                <span className={`w-2 h-2 rounded-full shrink-0 ${isOngoing ? 'bg-emerald-400 animate-pulse' : 'bg-slate-400'}`} />
                <span>{p.tenKy || `Kỳ ${p.tyLeHoaHong}%`}</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  isSelected ? 'bg-white/20 text-white' : 'bg-slate-200/70 text-slate-600'
                }`}>
                  {p.orderCount || 0} đơn ({p.tyLeHoaHong}%)
                </span>
              </button>
            );
          })}
        </div>

        {/* CARD THÔNG TIN CHI TIẾT CỦA KỲ ĐANG ĐƯỢC CHỌN */}
        {selectedPeriodTab === 'all' ? (
          <div className="bg-gradient-to-r from-slate-50 to-orange-50/30 p-4 rounded-xl border border-slate-200 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-800 text-sm">Toàn Sàn: Tất Cả Các Kỳ Hoạt Động</span>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-800">
                  Tổng hợp dữ liệu
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Đang hiển thị tổng cộng {stats.totalCompletedOrders} đơn hàng trên mọi mốc thời gian. Bạn có thể chọn từng Tab kỳ phía trên để lọc và kiểm tra riêng rẽ số liệu từng thời kỳ.
              </p>
            </div>

            <div className="flex items-center gap-4 shrink-0">
              <div className="text-right">
                <span className="text-[11px] text-slate-400 block">Tổng GMV toàn sàn</span>
                <span className="font-bold text-slate-800 text-sm">{formatVND(stats.totalGmv)}</span>
              </div>
              <div className="h-8 w-px bg-slate-200" />
              <div className="text-right">
                <span className="text-[11px] text-slate-400 block">Tổng hoa hồng sàn</span>
                <span className="font-bold text-orange-600 text-sm">{formatVND(stats.totalExpectedCommission)}</span>
              </div>
            </div>
          </div>
        ) : (
          (() => {
            const activeP = stats.periods.find(p => String(p.id || p.kyHoaHongId) === String(selectedPeriodTab));
            if (!activeP) return null;
            const isOngoing = activeP.isDangApDung || !activeP.ngayKetThuc;

            return (
              <div className="space-y-3">
                <div className="bg-orange-50/40 p-4 rounded-xl border border-orange-200/80 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-black text-slate-900 text-base">{activeP.tenKy}</span>
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-orange-100 text-orange-800 border border-orange-300">
                        Tỷ lệ cố định: {activeP.tyLeHoaHong}%
                      </span>
                      {isOngoing ? (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" />
                          Đang áp dụng hiện hành
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-300">
                          Đã kết thúc kỳ
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                      <span className="flex items-center gap-1 font-semibold text-slate-700">
                        <Calendar size={13} className="text-orange-500" />
                        <span>Khung thời gian:</span>
                        <span className="font-bold text-slate-900">{formatDate(activeP.ngayBatDau)}</span>
                        <span>➔</span>
                        <span className="font-bold text-slate-900">
                          {activeP.ngayKetThuc ? formatDate(activeP.ngayKetThuc) : 'Hiện tại (Chưa kết thúc)'}
                        </span>
                      </span>
                    </div>

                    {activeP.ghiChu && (
                      <p className="text-xs text-slate-500 italic">
                        Ghi chú: "{activeP.ghiChu}"
                      </p>
                    )}
                  </div>

                  <div className="shrink-0 flex items-center gap-2">
                    <span className="text-xs text-slate-500 font-medium">
                      Người thiết lập: <strong className="text-slate-700">{activeP.nguoiTao || 'Admin Bookora'}</strong>
                    </span>
                  </div>
                </div>

                {/* 4 Thống kê thu nhỏ của riêng kỳ này */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 bg-white rounded-xl border border-slate-200 shadow-2xs">
                    <span className="text-[11px] text-slate-400 block font-medium">Đơn hàng trong kỳ</span>
                    <span className="font-black text-slate-800 text-base">{activeP.orderCount || 0} đơn</span>
                  </div>
                  <div className="p-3 bg-white rounded-xl border border-slate-200 shadow-2xs">
                    <span className="text-[11px] text-slate-400 block font-medium">Doanh số GMV kỳ</span>
                    <span className="font-black text-blue-600 text-base">{formatVND(activeP.gmv || 0)}</span>
                  </div>
                  <div className="p-3 bg-white rounded-xl border border-emerald-200 bg-emerald-50/20 shadow-2xs">
                    <span className="text-[11px] text-emerald-700 block font-bold">Hoa hồng đã thu</span>
                    <span className="font-black text-emerald-600 text-base">+{formatVND(activeP.commissionRevenue || 0)}</span>
                  </div>
                  <div className="p-3 bg-white rounded-xl border border-amber-200 bg-amber-50/20 shadow-2xs">
                    <span className="text-[11px] text-amber-700 block font-bold">Hoa hồng ký quỹ (3 ngày)</span>
                    <span className="font-black text-amber-600 text-base">+{formatVND(activeP.pendingCommissionRevenue || 0)}</span>
                  </div>
                </div>
              </div>
            );
          })()
        )}
      </div>

      {/* BẢNG ĐƠN HÀNG HOÀN TẤT & ĐỐI SOÁT HOA HỒNG */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-800">
              Đơn Hàng Gần Nhất & Quyết Toán Hoa Hồng Sàn
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Danh sách các đơn hàng hoàn tất, đối soát chính xác theo tỷ lệ % và số tiền của từng kỳ hoa hồng.
            </p>
          </div>
          <span className="text-xs text-slate-500 font-medium">
            Hiển thị {displayedOrders.length} / {stats.recentOrders.length} đơn hàng
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                <th className="py-3 px-4">Mã Đơn</th>
                <th className="py-3 px-4">Kỳ Hoa Hồng</th>
                <th className="py-3 px-4">Gian Hàng (Seller)</th>
                <th className="py-3 px-4">Khách Hàng</th>
                <th className="py-3 px-4 text-right">Tiền Hàng</th>
                <th className="py-3 px-4 text-center">Tỷ Lệ</th>
                <th className="py-3 px-4 text-right">Hoa Hồng Sàn</th>
                <th className="py-3 px-4 text-right">Shop Thực Nhận</th>
                <th className="py-3 px-4">Thời Gian Hoàn Tất</th>
                <th className="py-3 px-4">Thời Hạn Bảo Hành (3 Ngày)</th>
                <th className="py-3 px-4 text-center">Trạng Thái Quyết Toán</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {displayedOrders.length === 0 ? (
                <tr>
                  <td colSpan="11" className="py-10 text-center text-slate-400">
                    <Receipt size={28} className="mx-auto text-slate-300 mb-2" />
                    <p className="font-semibold text-slate-600">Không có đơn hàng nào trong kỳ hoa hồng này</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {selectedPeriodTab === 'all'
                        ? 'Chưa có đơn hàng nào hoàn tất trên sàn'
                        : 'Kỳ này chưa phát sinh đơn hoàn tất hoặc các đơn thuộc về kỳ hoa hồng khác'}
                    </p>
                  </td>
                </tr>
              ) : (
                displayedOrders.map((ord) => {
                  const orderId = ord.donHangId || ord.DonHangId;
                  const shopName =
                    ord.tenCuaHang || ord.TenCuaHang || `Shop #${ord.cuaHangId || ord.CuaHangId}`;
                  const customerName = ord.tenNguoiNhan || ord.TenNguoiNhan || 'Khách hàng';
                  const gmv = Number(ord.tongTien || ord.TongTien || ord.tienHang || ord.TienHang || 0);
                  const rate = Number(ord.tyLe || ord.TyLe || commissionRate);
                  const comm = Number(ord.hoaHongSan || ord.HoaHongSan || 0);
                  const isQr = String(ord.phuongThucThanhToan || '').toLowerCase().includes('qr') || String(ord.phuongThucThanhToan || '').toLowerCase().includes('chuyenkhoan');
                  const shopNet = Number(
                    ord.shopThucNhan || ord.tienSellerNhan || ord.TienSellerNhan || (isQr ? gmv - comm : Number(ord.tienHang || 0) - comm)
                  );
                  const completedDate = ord.ngayHoanThanh || ord.NgayHoanThanh;
                  const expiryDate = ord.ngayHetHanBaoHanh || ord.NgayHetHanBaoHanh;
                  const isEscrow =
                    ord.isDangChoBaoHanh !== undefined
                      ? ord.isDangChoBaoHanh
                      : ord.trangThaiQuyetToan === 'DangChoBaoHanh' ||
                        ord.TrangThaiQuyetToan === 'DangChoBaoHanh';
                  const remainingText = ord.conLaiText || ord.ConLaiText;
                  const periodTitle = ord.tenKy || `Kỳ ${rate}%`;

                  const orderStatus = ord.trangThaiDonHang || ord.TrangThaiDonHang || '';
                  const isReturned = ['DaDoiTra', 'HoanTien', 'DaHuy', 'YeuCauDoiTra'].includes(orderStatus);
                  const isPendingDelivery = ['DangChuanBi', 'ChoXacNhan', 'DaXacNhan', 'DangGiao'].includes(orderStatus);

                  return (
                    <tr key={orderId} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-blue-600">
                        #{orderId}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-orange-50 text-orange-700 border border-orange-200">
                          <Calendar size={10} />
                          <span>{periodTitle}</span>
                        </span>
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-800">
                        {shopName}
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {customerName}
                      </td>
                      <td className="py-3 px-4 text-right font-medium text-slate-700">
                        {formatVND(gmv)}
                      </td>
                      <td className="py-3 px-4 text-center font-bold text-slate-700">
                        <span className="inline-block px-1.5 py-0.5 rounded bg-slate-100 text-slate-800 font-mono">
                          {rate}%
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {isReturned ? (
                          <div>
                            <span className="font-bold text-slate-400">0đ</span>
                            <span className="block text-[10px] text-purple-600 font-semibold">Miễn thu hoa hồng</span>
                          </div>
                        ) : isPendingDelivery ? (
                          <div>
                            <span className="font-bold text-slate-400">+{formatVND(comm)}</span>
                            <span className="block text-[10px] text-slate-400">Dự kiến (chưa giao)</span>
                          </div>
                        ) : (
                          <div>
                            <span
                              className={`font-black ${
                                isEscrow ? 'text-amber-600' : 'text-emerald-600'
                              }`}
                            >
                              +{formatVND(comm)}
                            </span>
                            <span className="block text-[10px] text-slate-400">
                              {isEscrow ? 'Tạm giữ ký quỹ' : 'Đã thu quỹ sàn'}
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-slate-800">
                        {formatVND(shopNet)}
                      </td>
                      <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                        {isPendingDelivery ? 'Chưa giao hàng' : formatDate(completedDate)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {isReturned ? (
                          <span className="text-purple-600 text-[11px] font-semibold">Đơn đã hoàn trả</span>
                        ) : isPendingDelivery ? (
                          <span className="text-slate-400 text-[11px]">Chưa kích hoạt (chờ giao)</span>
                        ) : isEscrow ? (
                          <div className="space-y-0.5">
                            <span className="text-amber-700 font-semibold block">
                              {formatDate(expiryDate)}
                            </span>
                            <span className="text-[10px] text-amber-600 flex items-center gap-1 font-bold">
                              <Timer size={11} className="animate-spin" />
                              <span>{remainingText || 'Còn bảo hành'}</span>
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400 text-[11px]">Đã hết hạn 3 ngày</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        {isReturned ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
                            Đã đổi trả (Hủy)
                          </span>
                        ) : isPendingDelivery ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                            Chờ giao hàng
                          </span>
                        ) : isEscrow ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                            <Clock size={11} className="text-amber-600" />
                            Ký quỹ bảo hành (3 ngày)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <CheckCircle2 size={11} />
                            Đã quyết toán
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
