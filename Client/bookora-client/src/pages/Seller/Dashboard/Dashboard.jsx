import React, { useState, useEffect } from 'react';
import { useAuth } from '../../../contexts/AuthContext.jsx';
import { useToast } from '../../../contexts/ToastContext.jsx';
import sellerApi from '../../../services/sellerApi.js';
import { 
  Store, 
  Users, 
  Coins, 
  Clock, 
  AlertTriangle, 
  BookOpen, 
  Filter, 
  FileSpreadsheet, 
  RotateCcw, 
  Printer, 
  Download,
  TrendingUp,
  Package,
  Truck,
  Check,
  ChevronRight,
  RefreshCw,
  Loader2,
  ExternalLink
} from 'lucide-react';

export default function Dashboard({
  onNavigateToAddProduct,
  onNavigateToOrders,
  onNavigateToProducts,
  onViewShop,
}) {
  const { user } = useAuth();
  const userId = user?.NguoiDungId || 2;

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [shop, setShop] = useState(null);
  const [dashboardData, setDashboardData] = useState(null);
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);

  // Filter state for Chart
  const [filterPeriod, setFilterPeriod] = useState('year');
  const [filterYear, setFilterYear] = useState('2026');
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterChartType, setFilterChartType] = useState('revenue');

  // Chart legend state
  const [showRevenue, setShowRevenue] = useState(true);
  const [showOrders, setShowOrders] = useState(false);
  const { showToast } = useToast();

  // Filter state for Report Print
  const [reportPeriod, setReportPeriod] = useState('month');
  const [reportMonth, setReportMonth] = useState('10');
  const [reportYear, setReportYear] = useState('2026');
  const [reportPayment, setReportPayment] = useState('all');
  const [showPrintModal, setShowPrintModal] = useState(false);

  const loadData = async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      // 1. Lấy thông tin Shop thật từ SQL Server
      let shopRes = null;
      try {
        shopRes = await sellerApi.getShop(userId);
      } catch (err) {
        console.warn('Shop not found, querying default shop:', err);
      }
      setShop(shopRes);

      const shopId = shopRes?.CuaHangId || 1;

      // 2. Lấy dữ liệu dashboard, products, orders song song từ SQL Server
      const [dashRes, prodsRes, ordsRes] = await Promise.allSettled([
        sellerApi.getDashboard(shopId),
        sellerApi.getProducts(shopId),
        sellerApi.getOrders(shopId),
      ]);

      if (dashRes.status === 'fulfilled' && dashRes.value) {
        setDashboardData(dashRes.value);
      }
      if (prodsRes.status === 'fulfilled' && prodsRes.value) {
        const pList = Array.isArray(prodsRes.value) ? prodsRes.value : (prodsRes.value?.Data || prodsRes.value?.data || []);
        setProducts(pList);
      }
      if (ordsRes.status === 'fulfilled' && ordsRes.value) {
        const oList = Array.isArray(ordsRes.value) ? ordsRes.value : (ordsRes.value?.Data || ordsRes.value?.data || []);
        setOrders(oList);
      }
    } catch (err) {
      console.error('Lỗi khi tải dữ liệu Kênh Người Bán:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [userId]);

  // Format currency VNĐ
  const formatCurrency = (val) => {
    return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(val || 0);
  };

  // Tính toán các chỉ số thực tế từ dữ liệu SQL Server
  const pendingOrders = orders.filter((o) => o.TrangThaiDonHang === 'ChoXacNhan');
  const shippingOrders = orders.filter((o) => o.TrangThaiDonHang === 'DangGiao');
  const returnOrders = orders.filter((o) => o.TrangThaiDonHang === 'YeuCauDoiTra' || o.TrangThaiDonHang === 'DaDoiTra');
  const activeProducts = products.filter((p) => p.TrangThaiHoatDong !== false && p.TrangThai !== 'An');
  const pendingProducts = products.filter((p) => p.TrangThai === 'ChoDuyet');
  const lowStockProducts = products.filter((p) => (p.SoLuongTon ?? 0) <= 20);

  const totalStock = products.reduce((acc, p) => acc + (p.SoLuongTon || 0), 0);
  const shippingValue = shippingOrders.reduce((sum, o) => sum + (o.TongTien || 0), 0);

  const totalRevenue = dashboardData?.totalRevenue ?? 
    orders.filter(o => o.TrangThaiDonHang === 'HoanThanh' || o.TrangThaiDonHang === 'DaGiao').reduce((sum, o) => sum + (o.TongTien || 0), 0);

  // Lọc đơn theo năm đang chọn trên bộ lọc
  const selectedYear = Number(filterYear) || 2026;
  const filteredOrdersByYear = orders.filter((o) => {
    if (!o.NgayDat) return false;
    const d = new Date(o.NgayDat);
    return d.getFullYear() === selectedYear;
  });

  const chartYearRevenue = filteredOrdersByYear
    .filter(o => o.TrangThaiDonHang === 'HoanThanh' || o.TrangThaiDonHang === 'DaGiao')
    .reduce((sum, o) => sum + (o.TongTien || 0), 0);

  const maxMonthRev = Math.max(
    ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) => {
      const mo = filteredOrdersByYear.filter(o => new Date(o.NgayDat).getMonth() + 1 === m);
      return mo.reduce((sum, o) => sum + (o.TongTien || 0), 0);
    }),
    1
  );

  const maxMonthOrders = Math.max(
    ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) => {
      return filteredOrdersByYear.filter(o => new Date(o.NgayDat).getMonth() + 1 === m).length;
    }),
    1
  );

  // Biểu đồ 12 tháng từ dữ liệu đơn hàng thực tế
  const monthlyData = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) => {
    const monthOrders = filteredOrdersByYear.filter((o) => {
      const d = new Date(o.NgayDat);
      return d.getMonth() + 1 === m;
    });
    const rev = monthOrders.reduce((sum, o) => sum + (o.TongTien || 0), 0);
    const count = monthOrders.length;
    // Tỷ lệ chiều cao biểu đồ thực tế
    const heightPercentRev = rev > 0 ? Math.max(12, Math.min(100, Math.round((rev / maxMonthRev) * 100))) : 0;
    const heightPercentOrders = count > 0 ? Math.max(15, Math.min(100, Math.round((count / maxMonthOrders) * 100))) : 0;
    return {
      month: `T${m}`,
      revenueVal: rev,
      revenueText: rev > 1000000 ? `${(rev / 1000000).toFixed(1)}tr` : (rev > 0 ? `${Math.round(rev / 1000)}k` : '0đ'),
      orders: count,
      heightRev: heightPercentRev,
      heightOrders: heightPercentOrders,
    };
  });

  // Xuất file CSV báo cáo thực tế
  const handleExportCsv = () => {
    if (!orders.length) {
      showToast('Không có dữ liệu đơn hàng để xuất CSV', 'warning');
      return;
    }
    const headers = ['Mã Đơn Hàng', 'Khách Hàng', 'Số Điện Thoại', 'Tổng Tiền', 'Trạng Thái', 'Ngày Đặt'];
    const rows = orders.map((o) => [
      `BK${o.DonHangId}`,
      `"${o.TenNguoiNhan || ''}"`,
      `"${o.SoDienThoaiNhan || ''}"`,
      o.TongTien,
      o.TrangThaiDonHang,
      o.NgayDat,
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Bao_Cao_Seller_Bookora_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleExportExcel = () => {
    handleExportCsv();
  };

  if (loading) {
    return (
      <div className="py-20 flex flex-col items-center justify-center space-y-3">
        <Loader2 className="w-8 h-8 text-[#e86328] animate-spin" />
        <p className="text-xs text-slate-500 font-medium">Đang tải dữ liệu Kênh Người Bán từ SQL Server...</p>
    </div>
    );
  }

  const shopName = shop?.TenCuaHang || 'Bookora Official Comic Hub';

  return (
    <div className="space-y-6">
      {/* Top Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
        <div>
          <h1 className="text-base font-semibold text-slate-800 tracking-tight">
            Tổng Quan Gian Hàng: {shopName}
          </h1>
      </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          {onViewShop && (
            <button
              type="button"
              onClick={() => {
                if (shop?.CuaHangId) onViewShop(shop.CuaHangId);
              }}
              className="flex items-center gap-1.5 px-3.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-600 border border-blue-200 text-xs font-semibold rounded-lg transition-all cursor-pointer"
              title="Xem trang hồ sơ công khai của gian hàng trên sàn Bookora"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Xem Hồ Sơ Shop</span>
            </button>
          )}

          <button
            onClick={() => loadData(true)}
            disabled={refreshing}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg transition-all cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-blue-600' : ''}`} />
            <span>Làm mới dữ liệu</span>
          </button>
      </div>
    </div>

      {/* 1. ROW OF 6 TOP STAT METRIC CARDS */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        {/* Card 1: Truyện Đang Bán */}
        <div 
          onClick={onNavigateToProducts}
          className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-sm hover:border-slate-300 transition-colors cursor-pointer flex items-center gap-3"
        >
          <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center text-blue-500 shrink-0">
            <Store className="w-5 h-5" />
        </div>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-slate-500 truncate">Truyện Đang Bán</p>
            <p className="text-lg font-bold font-mono text-slate-900 leading-tight">{activeProducts.length}</p>
            <p className="text-[10px] text-slate-400 truncate mt-0.5">Hoạt động: {activeProducts.length} tựa</p>
        </div>
      </div>

        {/* Card 2: Tổng Đơn Hàng */}
        <div 
          onClick={onNavigateToOrders}
          className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-sm hover:border-slate-300 transition-colors cursor-pointer flex items-center gap-3"
        >
          <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center text-blue-500 shrink-0">
            <Users className="w-5 h-5" />
        </div>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-slate-500 truncate">Tổng Đơn Hàng</p>
            <p className="text-lg font-bold font-mono text-slate-900 leading-tight">{orders.length}</p>
            <p className="text-[10px] text-slate-400 truncate mt-0.5">Từ độc giả mua sách</p>
        </div>
      </div>

        {/* Card 3: Doanh Thu Đã Thu */}
        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-sm flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center text-blue-500 shrink-0">
            <Coins className="w-5 h-5" />
        </div>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-slate-500 truncate">Doanh Thu Đã Thu</p>
            <p className="text-base font-bold font-mono text-slate-900 leading-tight truncate">
              {formatCurrency(totalRevenue)}
            </p>
            <p className="text-[10px] text-slate-400 truncate mt-0.5">Đơn hoàn thành / tất cả</p>
        </div>
      </div>

        {/* Card 4: Đơn Hàng Chờ Xử Lý */}
        <div 
          onClick={onNavigateToOrders}
          className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-sm hover:border-slate-300 transition-colors cursor-pointer flex items-center gap-3"
        >
          <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center text-blue-500 shrink-0">
            <Clock className="w-5 h-5" />
        </div>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-slate-500 truncate">Đơn Chờ Xử Lý</p>
            <p className="text-lg font-bold font-mono text-slate-900 leading-tight">{pendingOrders.length}</p>
            <p className="text-[10px] text-slate-400 truncate mt-0.5">Cần đóng gói ngay</p>
        </div>
      </div>

        {/* Card 5: Giá Trị Đơn Đang Giao */}
        <div 
          onClick={onNavigateToOrders}
          className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-sm hover:border-slate-300 transition-colors cursor-pointer flex items-center gap-3"
        >
          <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center text-blue-500 shrink-0">
            <AlertTriangle className="w-5 h-5" />
        </div>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-slate-500 truncate">Giá Trị Đang Giao</p>
            <p className="text-base font-bold font-mono text-slate-900 leading-tight truncate">
              {formatCurrency(shippingValue)}
            </p>
            <p className="text-[10px] text-slate-400 truncate mt-0.5">Đang giao: {shippingOrders.length} đơn</p>
        </div>
      </div>

        {/* Card 6: Truyện Chờ Duyệt & Tồn Kho */}
        <div 
          onClick={onNavigateToProducts}
          className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-sm hover:border-slate-300 transition-colors cursor-pointer flex items-center gap-3"
        >
          <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center text-blue-500 shrink-0">
            <BookOpen className="w-5 h-5" />
        </div>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-slate-500 truncate">Truyện Chờ Duyệt</p>
            <p className="text-lg font-bold font-mono text-slate-900 leading-tight">{pendingProducts.length}</p>
            <p className="text-[10px] text-slate-400 truncate mt-0.5">Tổng kho: {totalStock} cuốn</p>
        </div>
      </div>
    </div>

      {/* 2. BỘ LỌC CHO BIỂU ĐỒ DOANH THU & SỐ ĐƠN HÀNG */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-50 flex items-center justify-center text-blue-500">
              <Filter className="w-4 h-4" />
          </div>
            <div>
              <h2 className="text-xs font-semibold text-slate-800 uppercase tracking-tight">
                Bộ lọc cho biểu đồ doanh thu & số đơn hàng
              </h2>
              <p className="text-[11px] text-slate-500">
                Lọc riêng biểu đồ theo năm, cửa hàng hoặc xuất bảng dữ liệu Doanh thu & Số đơn hàng ra file Excel
              </p>
          </div>
        </div>

          <button
            onClick={handleExportExcel}
            className="flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg transition-colors shadow-sm shrink-0 self-start sm:self-auto"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Xuất Excel Doanh thu & Số đơn hàng</span>
          </button>
      </div>

        {/* Filter inputs in 1 row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-6 gap-3 items-end pt-1">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Xem biểu đồ theo</label>
            <select
              value={filterPeriod}
              onChange={(e) => setFilterPeriod(e.target.value)}
              className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white text-slate-800"
            >
              <option value="year">Theo năm (12 tháng)</option>
              <option value="month">Theo tháng (30 ngày)</option>
            </select>
        </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Năm</label>
            <input
              type="text"
              value={filterYear}
              onChange={(e) => setFilterYear(e.target.value)}
              className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-slate-800"
            />
        </div>

          <div className="md:col-span-2">
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Cửa hàng (Shop)</label>
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white text-slate-800"
            >
              <option value="all">{shopName} (Toàn bộ gian hàng)</option>
            </select>
        </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Kiểu biểu đồ 12 tháng</label>
            <select
              value={filterChartType}
              onChange={(e) => {
                const val = e.target.value;
                setFilterChartType(val);
                if (val === 'revenue') {
                  setShowRevenue(true);
                  setShowOrders(false);
                } else if (val === 'orders') {
                  setShowRevenue(false);
                  setShowOrders(true);
                } else if (val === 'both') {
                  setShowRevenue(true);
                  setShowOrders(true);
                }
              }}
              className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white text-slate-800"
            >
              <option value="revenue">Doanh thu (VNĐ)</option>
              <option value="orders">Số đơn hàng</option>
              <option value="both">Cả hai chỉ số</option>
            </select>
        </div>

          <div className="flex gap-2">
            <button
              onClick={() => {
                loadData(true);
                showToast(`Đã lọc dữ liệu biểu đồ theo năm ${filterYear}`);
              }}
              className="flex-1 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg transition-colors shadow-sm cursor-pointer"
            >
              Lọc biểu đồ
            </button>
            <button
              onClick={() => {
                setFilterPeriod('year');
                setFilterYear('2026');
                setFilterCategory('all');
                setFilterChartType('revenue');
                setShowRevenue(true);
                setShowOrders(false);
                showToast('Đã đặt lại bộ lọc biểu đồ về mặc định');
              }}
              className="px-2.5 py-1.5 bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-medium rounded-lg flex items-center gap-1 transition-colors cursor-pointer"
              title="Đặt lại bộ lọc"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
        </div>
      </div>
    </div>

      {/* 3. ROW OF 2 CHARTS */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Left Chart: Biểu đồ doanh thu shop */}
        <div className="lg:col-span-2 bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h3 className="text-xs font-semibold text-slate-800 tracking-tight">
                Biểu đồ doanh thu shop ({filterYear})
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Tổng kỳ ({filterYear}): <strong className="text-slate-900 font-bold font-mono">{formatCurrency(chartYearRevenue)}</strong> — <span className="text-slate-900 font-bold font-mono">{filteredOrdersByYear.length} đơn hàng</span>
              </p>
          </div>

            {/* Legend Buttons */}
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  const nextRev = !showRevenue;
                  setShowRevenue(nextRev);
                  if (nextRev && showOrders) setFilterChartType('both');
                  else if (nextRev) setFilterChartType('revenue');
                  else if (showOrders) setFilterChartType('orders');
                }}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer ${
                  showRevenue ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500'
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-white"></span>
                <span>Doanh thu</span>
              </button>

              <button
                onClick={() => {
                  const nextOrders = !showOrders;
                  setShowOrders(nextOrders);
                  if (nextOrders && showRevenue) setFilterChartType('both');
                  else if (nextOrders) setFilterChartType('orders');
                  else if (showRevenue) setFilterChartType('revenue');
                }}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer ${
                  showOrders ? 'bg-rose-500 text-white' : 'bg-slate-100 text-slate-600 border border-slate-200'
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
                <span>Số đơn hàng</span>
              </button>

              <button
                onClick={handleExportExcel}
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-700 text-white transition-colors cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Xuất Excel</span>
              </button>
          </div>
        </div>

          {/* 12 Months Column Chart */}
          <div className="pt-4">
            <div className="h-48 flex items-end justify-between gap-1.5 border-b border-slate-100 pb-2">
              {monthlyData.map((d, idx) => {
                const isBoth = showRevenue && showOrders;
                return (
                  <div key={idx} className="flex-1 flex flex-col items-center group relative h-full justify-end">
                    {/* Tooltip on hover */}
                    <div className="opacity-0 group-hover:opacity-100 transition-opacity absolute -top-14 bg-slate-900 text-white text-[10px] py-1.5 px-2.5 rounded-lg shadow-lg whitespace-nowrap z-20 pointer-events-none font-mono">
                      <p className="font-bold text-emerald-400">Doanh thu: {formatCurrency(d.revenueVal)}</p>
                      <p className="text-rose-300 font-semibold">{d.orders} đơn đặt mua</p>
                  </div>

                    {/* Top value text above bar */}
                    <span className="text-[10px] font-mono text-slate-600 mb-1 group-hover:text-blue-600 font-semibold text-center truncate max-w-full">
                      {isBoth ? `${d.revenueText}` : showOrders ? `${d.orders} đơn` : d.revenueText}
                    </span>

                    {/* Bars Container */}
                    <div className="w-full flex items-end justify-center gap-0.5 h-36">
                      {/* Cột Doanh thu */}
                      {showRevenue && (
                        <div
                          style={{ height: `${d.heightRev}%` }}
                          className={`w-full ${isBoth ? 'max-w-[14px]' : 'max-w-[26px]'} bg-blue-600 hover:bg-blue-700 rounded-t-md transition-all duration-300`}
                          title={`Doanh thu ${d.month}: ${formatCurrency(d.revenueVal)}`}
                        />
                      )}

                      {/* Cột Số đơn hàng */}
                      {showOrders && (
                        <div
                          style={{ height: `${d.heightOrders}%` }}
                          className={`w-full ${isBoth ? 'max-w-[14px]' : 'max-w-[26px]'} bg-rose-500 hover:bg-rose-600 rounded-t-md transition-all duration-300`}
                          title={`Số đơn ${d.month}: ${d.orders} đơn`}
                        />
                      )}
                  </div>

                    {/* Label Month T1..T12 */}
                    <span className="text-[11px] font-mono text-slate-500 mt-2">
                      {d.month}
                    </span>
                </div>
                );
              })}
          </div>
        </div>
      </div>

        {/* Right Chart: Tỷ trọng trạng thái kho & đơn hàng */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-blue-500" />
              <h3 className="text-xs font-semibold text-slate-800 tracking-tight">
                Tỷ trọng trạng thái kho truyện & Đơn hàng
              </h3>
          </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Tình trạng phân phối thực tế từ hệ thống Bookora
            </p>

            <div className="space-y-3 pt-4">
              <div>
                <div className="flex justify-between text-xs font-medium text-slate-700 mb-1">
                  <span>Truyện đang bán ({activeProducts.length})</span>
                  <span>{products.length > 0 ? Math.round((activeProducts.length / products.length) * 100) : 0}%</span>
              </div>
                <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div 
                    style={{ width: `${products.length > 0 ? (activeProducts.length / products.length) * 100 : 0}%` }}
                    className="h-full bg-blue-600 rounded-full"
                  />
              </div>
            </div>

              <div
                onClick={() => {
                  try {
                    localStorage.setItem('sellerProductFilter', 'SapHetHang');
                  } catch (e) {}
                  if (onNavigateToProducts) onNavigateToProducts('SapHetHang');
                }}
                className="cursor-pointer group hover:bg-amber-50/80 p-2 -mx-2 rounded-xl transition-all border border-transparent hover:border-amber-200"
                title="Nhấn để xem danh sách các tựa truyện sắp hết hàng (tồn ≤ 20 cuốn)"
              >
                <div className="flex justify-between text-xs font-medium text-slate-700 mb-1">
                  <span className="group-hover:text-amber-800 flex items-center gap-1 font-semibold">
                    <span>Cảnh báo tồn kho thấp (≤ 20 cuốn)</span>
                    <span className="text-[10px] text-amber-600 underline font-normal group-hover:font-semibold">Xem ngay →</span>
                  </span>
                  <span className="text-amber-600 font-bold font-mono">{lowStockProducts.length} tựa</span>
              </div>
                <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div 
                    style={{ width: `${products.length > 0 ? (lowStockProducts.length / products.length) * 100 : 0}%` }}
                    className="h-full bg-amber-500 rounded-full group-hover:bg-amber-600 transition-colors"
                  />
              </div>
            </div>

              <div>
                <div className="flex justify-between text-xs font-medium text-slate-700 mb-1">
                  <span>Đơn chờ xử lý đóng gói</span>
                  <span className="text-slate-800 font-bold">{pendingOrders.length} đơn</span>
              </div>
                <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div 
                    style={{ width: `${orders.length > 0 ? (pendingOrders.length / orders.length) * 100 : 0}%` }}
                    className="h-full bg-blue-500 rounded-full"
                  />
              </div>
            </div>
          </div>
        </div>

          {/* Bottom 3 Pill Status Indicators */}
          <div className="grid grid-cols-3 gap-2 pt-2">
            <div className="py-1.5 px-2 bg-slate-50 border border-slate-200 rounded-lg text-center">
              <span className="text-xs font-semibold text-slate-700">
                Đang bán: {activeProducts.length}
              </span>
          </div>
            <div className="py-1.5 px-2 bg-amber-50 border border-amber-200 rounded-lg text-center">
              <span className="text-xs font-semibold text-amber-700">
                Chờ duyệt: {pendingProducts.length}
              </span>
          </div>
            <div className="py-1.5 px-2 bg-red-50 border border-red-200 rounded-lg text-center">
              <span className="text-xs font-semibold text-red-600">
                Khiếu nại: {returnOrders.length}
              </span>
          </div>
        </div>
      </div>
    </div>

      {/* 4. BỘ LỌC CHO IN & XUẤT BÁO CÁO DOANH THU */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-blue-50 flex items-center justify-center text-blue-500">
            <Printer className="w-4 h-4" />
        </div>
          <div>
            <h2 className="text-xs font-semibold text-slate-800 uppercase tracking-tight">
              Bộ lọc cho in & xuất báo cáo doanh thu
            </h2>
            <p className="text-[11px] text-slate-500">
              Tùy chỉnh kỳ báo cáo để xem bản in A4 chuẩn hoặc tải xuống file báo cáo CSV / Excel
            </p>
        </div>
      </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-6 gap-3 items-end pt-1">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Kỳ báo cáo</label>
            <select
              value={reportPeriod}
              onChange={(e) => setReportPeriod(e.target.value)}
              className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white text-slate-800"
            >
              <option value="month">Theo tháng</option>
              <option value="quarter">Theo quý</option>
              <option value="year">Theo năm</option>
            </select>
        </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Tháng</label>
            <select
              value={reportMonth}
              onChange={(e) => setReportMonth(e.target.value)}
              className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white text-slate-800"
            >
              {[...Array(12).keys()].map((i) => (
                <option key={i + 1} value={String(i + 1)}>Tháng {i + 1}</option>
              ))}
            </select>
        </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Năm</label>
            <input
              type="text"
              value={reportYear}
              onChange={(e) => setReportYear(e.target.value)}
              className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-slate-800"
            />
        </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Cửa hàng (Shop)</label>
            <select
              className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white text-slate-800"
            >
              <option>{shopName}</option>
            </select>
        </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Trạng thái thanh toán</label>
            <select
              value={reportPayment}
              onChange={(e) => setReportPayment(e.target.value)}
              className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white text-slate-800"
            >
              <option value="all">Tất cả</option>
              <option value="paid">Đã thanh toán (Chuyển khoản)</option>
              <option value="cod">Thu hộ khi giao (COD)</option>
            </select>
        </div>

          <div className="flex gap-2">
            <button
              onClick={() => setShowPrintModal(true)}
              className="flex-1 py-1.5 bg-slate-800 text-white text-xs font-semibold rounded-lg hover:bg-slate-900 transition-colors flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>In A4</span>
            </button>

            <button
              onClick={handleExportCsv}
              className="flex-1 py-1.5 bg-emerald-600 text-white text-xs font-semibold rounded-lg hover:bg-emerald-700 transition-colors flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>
        </div>
      </div>
    </div>

      {/* 5. BOTTOM ROW: ĐƠN HÀNG HOÀN THÀNH GẦN ĐÂY & TRUYỆN TỒN KHO THẤP */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Left: Đơn hàng hoàn thành gần đây */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-xs font-semibold text-slate-800 tracking-tight">
                Đơn hàng hoàn thành gần đây
              </h3>
              <p className="text-[11px] text-slate-500">Theo dõi tiến độ giao nhận và doanh thu các đơn đã giao thành công</p>
          </div>
            <button
              onClick={() => {
                try {
                  localStorage.setItem('sellerOrderFilter', 'HoanThanh');
                } catch (e) {}
                if (onNavigateToOrders) onNavigateToOrders('HoanThanh');
              }}
              className="text-xs font-semibold text-blue-600 hover:underline flex items-center gap-1 cursor-pointer"
            >
              <span>Xem tất cả ({orders.length})</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
        </div>

          <div className="space-y-2">
            {orders.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">Chưa có đơn hàng nào phát sinh</p>
            ) : (
              (orders.filter(o => o.TrangThaiDonHang === 'HoanThanh' || o.TrangThaiDonHang === 'DaGiao').length > 0
                ? orders.filter(o => o.TrangThaiDonHang === 'HoanThanh' || o.TrangThaiDonHang === 'DaGiao')
                : orders
              ).slice(0, 4).map((o) => (
                <div key={o.DonHangId} className="p-3 bg-slate-50/60 rounded-xl border border-slate-100 flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-xs text-blue-600">#BK{o.DonHangId}</span>
                      <span className="text-[10px] text-slate-400">· {o.NgayDat ? new Date(o.NgayDat).toLocaleDateString('vi-VN') : ''}</span>
                  </div>
                    <p className="text-xs font-medium text-slate-800 truncate mt-0.5">{o.TenNguoiNhan || 'Khách Hàng'}</p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {o.Items && o.Items.length > 0 ? o.Items.map(i => i.TenSanPham).join(', ') : 'Sách Manga'}
                    </p>
                </div>
                  <div className="text-right shrink-0">
                    <p className="font-bold font-mono text-xs text-slate-900">{formatCurrency(o.TongTien)}</p>
                    <span className={`inline-block text-[10px] font-semibold px-2 py-0.5 rounded-md mt-1 ${
                      o.TrangThaiDonHang === 'ChoXacNhan' ? 'bg-amber-100 text-amber-800' :
                      (o.TrangThaiDonHang === 'DangChuanBi' || o.TrangThaiDonHang === 'DangXuLy') ? 'bg-orange-100 text-orange-700' :
                      o.TrangThaiDonHang === 'DangGiao' ? 'bg-indigo-100 text-indigo-800' :
                      (o.TrangThaiDonHang === 'HoanThanh' || o.TrangThaiDonHang === 'DaGiao') ? 'bg-emerald-100 text-emerald-800' :
                      o.TrangThaiDonHang === 'YeuCauDoiTra' ? 'bg-red-100 text-red-700' :
                      'bg-slate-100 text-slate-800'
                    }`}>
                      {o.TrangThaiDonHang === 'ChoXacNhan' ? 'Chờ xác nhận' :
                       (o.TrangThaiDonHang === 'DangChuanBi' || o.TrangThaiDonHang === 'DangXuLy') ? 'Đang chuẩn bị' :
                       o.TrangThaiDonHang === 'DangGiao' ? 'Đang giao' :
                       (o.TrangThaiDonHang === 'HoanThanh' || o.TrangThaiDonHang === 'DaGiao') ? 'Hoàn thành' :
                       o.TrangThaiDonHang === 'YeuCauDoiTra' ? 'Yêu cầu đổi trả' : (o.TrangThaiDonHang || 'Đã ghi nhận')}
                    </span>
                </div>
              </div>
              ))
            )}
        </div>
      </div>

        {/* Right: Truyện & Tình trạng kho truyện */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-xs font-semibold text-slate-800 tracking-tight">
                Truyện & Tình trạng kho truyện
              </h3>
              <p className="text-[11px] text-slate-500">Các ấn phẩm truyện manga & tình trạng số lượng</p>
          </div>
            <button
              onClick={onNavigateToProducts}
              className="text-xs font-semibold text-blue-600 hover:underline flex items-center gap-1"
            >
              <span>Kho truyện ({products.length})</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
        </div>

          <div className="space-y-2">
            {products.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">Chưa có tác phẩm nào trong kho</p>
            ) : (
              products.slice(0, 4).map((p) => (
                <div 
                  key={p.SanPhamId}
                  onClick={onNavigateToProducts}
                  className="p-3 bg-slate-50/60 rounded-xl border border-slate-100 flex items-center justify-between gap-3 cursor-pointer hover:bg-slate-100/60 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-14 rounded-lg overflow-hidden bg-white border border-slate-200 shrink-0">
                      <img 
                        src={p.HinhAnhChinh || 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=150'} 
                        alt={p.TenSanPham} 
                        className="w-full h-full object-cover" 
                        referrerPolicy="no-referrer" 
                      />
                  </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-800 truncate">{p.TenSanPham}</p>
                      <p className="text-[11px] text-slate-500 truncate">{p.TenDanhMuc || 'Manga'} · {p.TacGia || 'Tác giả'}</p>
                      <p className="text-[11px] font-mono text-slate-900 font-bold">{formatCurrency(p.Gia)}</p>
                  </div>
                </div>

                  <div className="text-right shrink-0">
                    <span className={`inline-block text-[10px] font-semibold px-2 py-0.5 rounded-md ${
                      (p.SoLuongTon || 0) === 0 ? 'bg-red-100 text-red-700' :
                      (p.SoLuongTon || 0) <= 20 ? 'bg-amber-100 text-amber-800' :
                      'bg-emerald-100 text-emerald-800'
                    }`}>
                      Kho: {p.SoLuongTon ?? 0} cuốn
                    </span>
                    <p className="text-[10px] text-slate-400 mt-1">Đã bán: {p.SoLuongDaBan ?? 0}</p>
                </div>
              </div>
              ))
            )}
        </div>
      </div>
    </div>

      {/* Print Modal Preview */}
      {showPrintModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-2xs">
          <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full p-6 border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <Printer className="w-5 h-5 text-blue-500" />
                <h3 className="text-sm font-semibold text-slate-800">Bản In Báo Cáo Doanh Thu Chuẩn A4 ({reportMonth}/{reportYear})</h3>
            </div>
              <button onClick={() => setShowPrintModal(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">✕</button>
          </div>

            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3 text-xs font-mono">
              <div className="text-center font-bold text-slate-900 pb-2 border-b border-slate-200">
                <p className="text-sm">BOOKORA SELLER - BÁO CÁO TỔNG HỢP DOANH SỐ</p>
                <p className="text-[11px] text-slate-500">Gian hàng: {shopName} (Mã Shop: {shop?.CuaHangId || 1})</p>
            </div>
              <div className="flex justify-between">
                <span>Tổng doanh thu ghi nhận:</span>
                <span className="font-bold text-slate-900">{formatCurrency(totalRevenue)}</span>
            </div>
              <div className="flex justify-between">
                <span>Tổng đơn hoàn tất:</span>
                <span>{orders.length} đơn</span>
            </div>
              <div className="flex justify-between">
                <span>Tổng số tác phẩm truyện đang phân phối:</span>
                <span>{products.length} tựa truyện</span>
            </div>
              <div className="flex justify-between">
                <span>Tổng số lượng sách trong kho:</span>
                <span>{totalStock} cuốn</span>
            </div>
          </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                onClick={() => setShowPrintModal(false)}
                className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Đóng
              </button>
              <button
                onClick={() => {
                  window.print();
                  setShowPrintModal(false);
                }}
                className="px-5 py-2 bg-slate-800 text-white rounded-lg text-xs font-semibold hover:bg-slate-900 transition-colors cursor-pointer"
              >
                Gửi Tới Máy In (A4)
              </button>
          </div>
        </div>
      </div>
      )}
    </div>
  );
}
