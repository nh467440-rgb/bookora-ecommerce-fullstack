import React, { useState, useEffect } from 'react';
import { adminApi } from '../../../services/adminApi.js';
import { useToast } from '../../../contexts/ToastContext.jsx';
import { useConfirm } from '../../../contexts/ModalContext.jsx';
import {
  Users,
  Store,
  BookOpen,
  DollarSign,
  TrendingUp,
  Clock,
  CheckCircle,
  AlertTriangle,
  Award,
  ShoppingBag,
  Eye,
  Filter,
  Search,
  X,
  MapPin,
  Printer,
  RotateCcw,
  CreditCard,
  History,
  FileSpreadsheet,
  Download,
  Package,
  Truck,
  XCircle,
  Copy,
  Check,
  Zap,
} from 'lucide-react';

const formatDateTime = (dateStr) => {
  if (!dateStr) return '---';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    const hours = String(d.getHours()).padStart(2, '0');
    const minutes = String(d.getMinutes()).padStart(2, '0');
    const seconds = String(d.getSeconds()).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${hours}:${minutes}:${seconds} ${day}/${month}/${year}`;
  } catch {
    return dateStr;
  }
};

const getOrderStatusBadge = (status) => {
  switch (status) {
    case 'HoanThanh':
      return { label: 'Hoàn thành', className: 'bg-emerald-50 text-emerald-700 border-emerald-200', dot: 'bg-emerald-500' };
    case 'DangGiao':
      return { label: 'Đang giao hàng', className: 'bg-blue-50 text-blue-700 border-blue-200', dot: 'bg-blue-500' };
    case 'DangChuanBi':
      return { label: 'Đang chuẩn bị', className: 'bg-indigo-50 text-indigo-700 border-indigo-200', dot: 'bg-indigo-500' };
    case 'DaXacNhan':
      return { label: 'Đã xác nhận', className: 'bg-sky-50 text-sky-700 border-sky-200', dot: 'bg-sky-500' };
    case 'ChoXacNhan':
      return { label: 'Chờ xác nhận', className: 'bg-amber-50 text-amber-700 border-amber-200', dot: 'bg-amber-500' };
    case 'DaHuy':
      return { label: 'Đã hủy', className: 'bg-rose-50 text-rose-700 border-rose-200', dot: 'bg-rose-500' };
    case 'DaDoiTra':
      return { label: 'Đã đổi trả', className: 'bg-purple-50 text-purple-700 border-purple-200', dot: 'bg-purple-500' };
    case 'YeuCauDoiTra':
      return { label: 'Yêu cầu đổi trả', className: 'bg-pink-50 text-pink-700 border-pink-200', dot: 'bg-pink-500' };
    case 'HoanTien':
      return { label: 'Đã hoàn tiền', className: 'bg-violet-50 text-violet-700 border-violet-200', dot: 'bg-violet-500' };
    default:
      return { label: status || 'Chờ xử lý', className: 'bg-slate-100 text-slate-700 border-slate-200', dot: 'bg-slate-400' };
  }
};

// Trang tổng quan doanh thu, thống kê toàn sàn và quản lý đơn hàng Bookora
export const Dashboard = ({ viewMode = 'overview', onNavigate }) => {
  const [activeTab, setActiveTab] = useState(viewMode);
  const [stats, setStats] = useState({
    totalUsers: 0,
    totalSellers: 0,
    totalCustomers: 0,
    totalShops: 0,
    activeShops: 0,
    pendingShops: 0,
    totalProducts: 0,
    activeProducts: 0,
    pendingProducts: 0,
    totalOrders: 0,
    totalRevenue: 0,
    pendingComplaints: 0,
    pendingReturns: 0,
    monthlyRevenue: [],
    topBooks: [],
    topShops: [],
    orderStatusCounts: {
      HoanThanh: 0,
      ChoXacNhan: 0,
      DangGiao: 0,
      DaHuy: 0,
    },
  });
  const [authError, setAuthError] = useState(false);
  const [shops, setShops] = useState([]);
  const [products, setProducts] = useState([]);
  const [complaints, setComplaints] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Điều hướng nội bộ an toàn giữa các phân hệ Admin
  const handleNavigate = (targetTab, payload) => {
    if (onNavigate) {
      const tabMap = {
        orders: 'adminOrders',
        adminOrders: 'adminOrders',
        complaints: 'adminComplaints',
        adminComplaints: 'adminComplaints',
        'shops-books': 'adminApprove',
        adminApprove: 'adminApprove',
        shops: 'adminApprove',
        users: 'adminUsers',
        adminUsers: 'adminUsers',
        payouts: 'adminPayouts',
        adminPayouts: 'adminPayouts',
        commission: 'adminCommission',
        adminCommission: 'adminCommission',
        settings: 'adminSettings',
        adminSettings: 'adminSettings'
      };
      const mapped = tabMap[targetTab] || targetTab;
      onNavigate(mapped, payload);
    } else {
      setActiveTab(targetTab);
    }
  };

  // Các biến lưu trạng thái bộ lọc biểu đồ doanh thu và số đơn hàng
  const [chartPeriod, setChartPeriod] = useState('year');
  const [chartYear, setChartYear] = useState('2026');
  const [chartShop, setChartShop] = useState('all');
  const [chartType, setChartType] = useState('time');

  // Các biến lưu trạng thái bộ lọc in và xuất báo cáo doanh thu
  const [exportPeriod, setExportPeriod] = useState('month');
  const [exportMonth, setExportMonth] = useState('11');
  const [exportYear, setExportYear] = useState('2026');
  const [exportShop, setExportShop] = useState('all');
  const [exportStatus, setExportStatus] = useState('all');
  const [showPrintModal, setShowPrintModal] = useState(false);

  // Trạng thái quản lý danh sách đơn hàng và thanh toán toàn sàn
  const [orders, setOrders] = useState([]);
  const [orderSubTab, setOrderSubTab] = useState('all');
  const [orderFilter, setOrderFilter] = useState('all');
  const [orderShopFilter, setOrderShopFilter] = useState('all');
  const [orderSearch, setOrderSearch] = useState('');
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [copiedAccount, setCopiedAccount] = useState(false);
  const { showToast } = useToast();
  const { confirm, promptText } = useConfirm();

  useEffect(() => {
    setActiveTab(viewMode);
  }, [viewMode]);

  const handleCopyAccount = (stk) => {
    if (!stk) return;
    navigator.clipboard.writeText(stk);
    setCopiedAccount(true);
    showToast('Đã sao chép số tài khoản vào bộ nhớ tạm!');
    setTimeout(() => setCopiedAccount(false), 2500);
  };

  // Tải đồng thời dữ liệu thống kê, đơn hàng, cửa hàng, truyện và khiếu nại
  const loadData = async (isSilent = false) => {
    if (!isSilent) setLoading(true);
    else setRefreshing(true);
    setAuthError(false);
    try {
      const [statsRes, ordersRes, shopsRes, prodsRes, compRes] = await Promise.all([
        adminApi.getDashboardStats().catch((err) => {
          if (String(err?.message).includes('401')) setAuthError(true);
          return { success: false };
        }),
        adminApi.getOrders().catch(() => ({ success: false })),
        adminApi.getShops().catch(() => ({ success: false })),
        adminApi.getProducts().catch(() => ({ success: false })),
        adminApi.getComplaints().catch(() => ({ success: false })),
      ]);
      if (statsRes?.success && statsRes.data) {
        setStats((prev) => ({
          ...prev,
          ...statsRes.data,
          orderStatusCounts: {
            ...prev.orderStatusCounts,
            ...(statsRes.data.orderStatusCounts || {}),
          },
        }));
      }
      if (ordersRes?.success && ordersRes.data) setOrders(ordersRes.data);
      if (shopsRes?.success && shopsRes.data) setShops(shopsRes.data);
      if (prodsRes?.success && prodsRes.data) setProducts(prodsRes.data);
      if (compRes?.success && compRes.data) setComplaints(compRes.data);
    } catch (e) {
      console.error('Lỗi tải Dashboard:', e);
      if (String(e?.message).includes('401')) {
        setAuthError(true);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Hàm hỗ trợ tải tệp trực tiếp xuống máy tính người dùng (hoạt động ổn định trong mọi môi trường)
  const triggerFileDownload = (content, fileName, mimeType = 'text/plain;charset=utf-8') => {
    try {
      const blob = new Blob([content], { type: mimeType });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      setTimeout(() => {
        if (document.body.contains(link)) document.body.removeChild(link);
        window.URL.revokeObjectURL(url);
      }, 300);
    } catch (err) {
      console.error('Lỗi khi tải tệp:', err);
    }
  };

  // Lấy dữ liệu 12 tháng hoàn toàn từ số liệu thực tế của các đơn hàng trong cơ sở dữ liệu (không dùng dữ liệu mẫu)
  const getFull12MonthsData = () => {
    // Khởi tạo 12 tháng từ T1 đến T12 với giá trị mặc định là 0
    const months = Array.from({ length: 12 }, (_, i) => ({
      month: `T${i + 1}`,
      revenue: 0,
      orders: 0,
    }));

    // Tính toán từ danh sách đơn hàng thực tế đã nạp từ CSDL
    if (orders && orders.length > 0) {
      orders.forEach((o) => {
        if (!o.NgayDat) return;
        const d = new Date(o.NgayDat);
        if (isNaN(d.getTime())) return;

        // Lọc theo năm đã chọn (hoặc mặc định năm 2026 / năm hiện tại)
        if (chartYear && chartYear !== 'all') {
          if (d.getFullYear() !== Number(chartYear)) return;
        }

        // Lọc theo cửa hàng (Shop)
        if (chartShop !== 'all' && String(o.CuaHangId) !== String(chartShop)) {
          return;
        }

        const mIdx = d.getMonth(); // 0 -> 11
        if (mIdx >= 0 && mIdx < 12) {
          // Chỉ cộng doanh thu đối với các đơn đã hoàn thành, đang giao hoặc đã thanh toán (loại trừ đơn hủy hoặc đổi trả hoàn tiền)
          const isCollected =
            (o.TrangThaiDonHang === 'HoanThanh' ||
             o.TrangThaiDonHang === 'DangGiao' ||
             o.TrangThaiThanhToan === 'DaThanhToan') &&
            o.TrangThaiDonHang !== 'DaDoiTra' &&
            o.TrangThaiDonHang !== 'DaHuy' &&
            o.TrangThaiThanhToan !== 'HoanTien';

          if (isCollected) {
            months[mIdx].revenue += Number(o.TongTien || 0);
          }
          if (o.TrangThaiDonHang !== 'DaHuy' && o.TrangThaiDonHang !== 'DaDoiTra') {
            months[mIdx].orders += 1;
          }
        }
      });
    } else if (stats?.monthlyRevenue && stats.monthlyRevenue.length > 0) {
      // Trường hợp nạp từ stats.monthlyRevenue của backend
      const monthMap = {};
      stats.monthlyRevenue.forEach((m) => {
        monthMap[m.month] = m;
      });
      months.forEach((item) => {
        const sm = monthMap[item.month];
        if (sm) {
          item.revenue = Number(sm.revenue || 0);
          item.orders = Number(sm.orders || 0);
        }
      });
    }

    if (chartPeriod === '6months') return months.slice(6);
    if (chartPeriod === 'quarter') return months.slice(8);
    return months;
  };

  // Lọc danh sách đơn hàng phục vụ in báo cáo và xuất CSV theo bộ lọc kỳ báo cáo
  const getReportFilteredOrders = () => {
    return orders.filter((o) => {
      const matchShop =
        exportShop === 'all' || String(o.CuaHangId) === String(exportShop);
      const matchPay =
        exportStatus === 'all' ||
        (exportStatus === 'DaThanhToan' && o.TrangThaiThanhToan === 'DaThanhToan') ||
        (exportStatus === 'ChuaThanhToan' && o.TrangThaiThanhToan !== 'DaThanhToan');
      return matchShop && matchPay;
    });
  };

  // Xuất tài liệu ra file Excel (.xls) cho biểu đồ Doanh thu và Số đơn hàng 12 tháng bên trên
  const handleExport12MonthsExcel = () => {
    const data12 = getFull12MonthsData();
    const totalRev12 = data12.reduce((sum, item) => sum + item.revenue, 0);
    const totalOrd12 = data12.reduce((sum, item) => sum + item.orders, 0);
    const selectedShopName =
      chartShop === 'all'
        ? 'Tất cả cửa hàng toàn sàn Bookora'
        : shops.find((s) => String(s.CuaHangId) === String(chartShop))?.TenCuaHang ||
          'Cửa hàng';

    const excelHtml = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
      <head>
        <meta charset="UTF-8" />
        <style>
          body, table, th, td { font-family: 'Times New Roman', Times, serif; font-size: 12pt; }
          th { background-color: #ef7a34; color: #ffffff; font-weight: bold; padding: 8px; border: 1px solid #133146; }
          td { padding: 6px 8px; border: 1px solid #cbd5e1; }
          .title { font-size: 16pt; font-weight: bold; color: #133146; text-align: center; }
          .subtitle { font-size: 11pt; color: #475569; text-align: center; }
          .total { font-weight: bold; background-color: #fff7f0; color: #d96521; }
        </style>
      </head>
      <body>
        <table>
          <tr><td colspan="5" class="title">BÁO CÁO DOANH THU &amp; SỐ ĐƠN HÀNG 12 THÁNG SÀN BOOKORA (${chartYear})</td></tr>
          <tr><td colspan="5" class="subtitle">Phạm vi cửa hàng: ${selectedShopName} | Kỳ xem: ${
      chartPeriod === 'year'
        ? '12 tháng cả năm'
        : chartPeriod === '6months'
        ? '6 tháng gần nhất'
        : 'Theo quý'
    }</td></tr>
          <tr><td colspan="5"></td></tr>
          <thead>
            <tr>
              <th>STT</th>
              <th>Tháng / Năm</th>
              <th>Số Đơn Hàng (Đơn)</th>
              <th>Doanh Thu (VNĐ)</th>
              <th>Trung Bình / Đơn (VNĐ)</th>
            </tr>
          </thead>
          <tbody>
            ${data12
              .map(
                (m, idx) => `
              <tr>
                <td style="text-align:center;">${idx + 1}</td>
                <td style="text-align:center;font-weight:bold;">${m.month}/${chartYear}</td>
                <td style="text-align:right;">${m.orders}</td>
                <td style="text-align:right;">${m.revenue.toLocaleString('vi-VN')}</td>
                <td style="text-align:right;">${Math.round(
                  m.revenue / Math.max(m.orders, 1)
                ).toLocaleString('vi-VN')}</td>
              </tr>`
              )
              .join('')}
            <tr class="total">
              <td colspan="2" style="text-align:center;">TỔNG CỘNG KỲ BÁO CÁO</td>
              <td style="text-align:right;">${totalOrd12} đơn</td>
              <td style="text-align:right;">${totalRev12.toLocaleString('vi-VN')} đ</td>
              <td style="text-align:right;">${Math.round(
                totalRev12 / Math.max(totalOrd12, 1)
              ).toLocaleString('vi-VN')} đ</td>
            </tr>
          </tbody>
        </table>
      </body>
      </html>
    `;

    triggerFileDownload(
      '\uFEFF' + excelHtml,
      `BaoCao_DoanhThu_Va_SoDonHang_12Thang_Bookora_${chartYear}.xls`,
      'application/vnd.ms-excel;charset=utf-8'
    );
    showToast(
      `Đã xuất file Excel Doanh thu & Số đơn hàng (${data12.length} tháng - năm ${chartYear})!`
    );
  };

  // Tải xuống tệp báo cáo doanh thu định dạng CSV (mở trực tiếp bằng Microsoft Excel không lỗi font)
  const handleExportCSV = () => {
    const reportOrders = getReportFilteredOrders();
    const data12 = getFull12MonthsData();
    const rows = [
      ['BÁO CÁO THỐNG KÊ DOANH THU VÀ ĐƠN HÀNG SÀN TRUYỆN TRANH BOOKORA'],
      [
        `Kỳ báo cáo: ${
          exportPeriod === 'month'
            ? `Tháng ${exportMonth}/${exportYear}`
            : exportPeriod === 'quarter'
            ? `Theo Quý - Năm ${exportYear}`
            : `Năm ${exportYear}`
        }`,
      ],
      [''],
      ['I. BẢNG THỐNG KÊ DOANH THU & SỐ ĐƠN HÀNG THEO THÁNG'],
      ['Tháng', 'Số Đơn Hàng (Đơn)', 'Doanh Thu (VNĐ)'],
      ...data12.map((m) => [`${m.month}/${exportYear}`, m.orders, m.revenue]),
      [''],
      ['II. DANH SÁCH CHI TIẾT ĐƠN HÀNG TRONG KỲ'],
      [
        'Mã Đơn',
        'Khách Hàng Nhận',
        'Số Điện Thoại',
        'Cửa Hàng (Shop)',
        'Ngày Đặt',
        'Tổng Tiền (VNĐ)',
        'Trạng Thái Thanh Toán',
        'Trạng Thái Đơn Hàng',
      ],
      ...reportOrders.map((o) => [
        `#${o.DonHangId}`,
        `"${(o.TenNguoiNhan || '').replace(/"/g, '""')}"`,
        `"${o.SoDienThoaiNhan || ''}"`,
        `"${(o.TenCuaHang || '').replace(/"/g, '""')}"`,
        o.NgayDat,
        o.TongTien,
        o.TrangThaiThanhToan,
        o.TrangThaiDonHang,
      ]),
    ];

    const csvString = '\uFEFF' + rows.map((r) => r.join(',')).join('\r\n');
    triggerFileDownload(
      csvString,
      `BaoCao_DoanhThu_Bookora_${exportYear}_T${exportMonth}.csv`,
      'text/csv;charset=utf-8;'
    );
    showToast('Đã tải xuống file báo cáo CSV thành công!');
  };

  // Mở hộp thoại xem trước bản in A4 và cho phép in trực tiếp hoặc lưu PDF/HTML
  const handlePrintReport = () => {
    setShowPrintModal(true);
  };

  // Thực hiện lệnh in trang báo cáo chuẩn trình duyệt
  const executeBrowserPrint = () => {
    window.print();
  };

  // Cập nhật trạng thái xử lý và vận chuyển của đơn đặt sách
  const handleUpdateOrderStatus = async (orderId, newStatus) => {
    try {
      const res = await adminApi.updateOrderStatus(orderId, newStatus);
      if (res.success) {
        showToast(`Đã cập nhật trạng thái đơn #${orderId} sang [${newStatus}]`);
        loadData();
        if (selectedOrder && selectedOrder.DonHangId === orderId) {
          setSelectedOrder({ ...selectedOrder, TrangThaiDonHang: newStatus });
        }
      }
    } catch (err) {
      showToast(`Lỗi cập nhật trạng thái: ${err.message || ''}`);
    }
  };

  if (loading) {
    return (
      <div className="p-12 text-center text-slate-500">
        <div className="animate-spin w-8 h-8 border-4 border-[#ef7a34] border-t-transparent rounded-full mx-auto mb-3" />
        <span className="text-xs font-semibold">
          Đang tải số liệu thống kê &amp; danh sách đơn hàng toàn sàn...
        </span>
      </div>
    );
  }

  const full12Months = getFull12MonthsData();
  const maxRev = Math.max(...full12Months.map((m) => m.revenue), 1);
  const maxOrders12 = Math.max(...full12Months.map((m) => m.orders), 1);
  const total12MonthRevenue = full12Months.reduce((s, m) => s + m.revenue, 0);
  const total12MonthOrders = full12Months.reduce((s, m) => s + m.orders, 0);

  const pendingProducts = products.filter((p) => p.TrangThai === 'ChoDuyet');
  const pendingShops = shops.filter((s) => s.TrangThai === 0);

  // Lọc danh sách đơn hàng theo từ khóa, cửa hàng và trạng thái
  const filteredOrders = orders.filter((o) => {
    const matchStatus =
      orderSubTab === 'all'
        ? orderFilter === 'all' || o.TrangThaiDonHang === orderFilter
        : true;
    const matchShop =
      orderShopFilter === 'all' || String(o.CuaHangId) === String(orderShopFilter);
    const matchSubTab =
      orderSubTab === 'all'
        ? true
        : orderSubTab === 'priority'
        ? ['ChoXacNhan', 'DaXacNhan', 'DangChuanBi', 'DangGiao'].includes(
            o.TrangThaiDonHang
          )
        : orderSubTab === 'qrPending'
        ? o.PhuongThucThanhToan === 'ChuyenKhoan'
        : o.TrangThaiDonHang === 'HoanThanh';
    const matchSearch =
      !orderSearch ||
      String(o.DonHangId || '').includes(orderSearch.trim()) ||
      (o.TenNguoiNhan && o.TenNguoiNhan.toLowerCase().includes(orderSearch.toLowerCase().trim())) ||
      (o.TenCuaHang && o.TenCuaHang.toLowerCase().includes(orderSearch.toLowerCase().trim()));
    return matchStatus && matchShop && matchSubTab && matchSearch;
  });

  const handleConfirmPayment = async (orderId) => {
    const isOk = await confirm({
      title: 'Xác nhận kiểm tra sao kê ngân hàng',
      message: `Xác nhận đã kiểm tra sao kê ngân hàng và nhận đủ tiền cho đơn hàng #${orderId}?`,
      confirmText: 'Xác nhận nhận đủ tiền',
      type: 'warning',
    });
    if (!isOk) return;

    try {
      await adminApi.confirmPayment(orderId);
      showToast(`Đã xác nhận nhận tiền đơn hàng #${orderId} thành công! Người bán đã có thể chuẩn bị hàng.`);
      loadData();
    } catch (err) {
      showToast(err.message || 'Lỗi khi xác nhận thanh toán');
    }
  };

  const handleConfirmPayout = async (order) => {
    const netAmount = Number(order.SoTienQuyetToan || Math.round(Number(order.TongTien || 0) * 0.925));
    const shopBank = order.ShopNganHang || 'Chưa cập nhật';
    const shopSTK = order.ShopSoTaiKhoan || 'Chưa cập nhật';
    const shopOwner = order.ShopTenChuTaiKhoan || 'Chưa cập nhật';

    const isOk = await confirm({
      title: 'Xác nhận chuyển tiền quyết toán cho Shop',
      message: `Đơn hàng: #${order.DonHangId}\nGian hàng: ${order.TenCuaHang}\nNgân hàng nhận: ${shopBank}\nSố tài khoản: ${shopSTK}\nChủ tài khoản: ${shopOwner}\nSố tiền thực chuyển (sau chiết khấu sàn): ${netAmount.toLocaleString()} đ\n\nAdmin đã thực hiện chuyển tiền ngân hàng thành công cho Shop này chưa?`,
      confirmText: 'Đã chuyển tiền',
      type: 'warning',
    });
    if (!isOk) return;

    try {
      const res = await adminApi.confirmPayout(order.DonHangId);
      if (res.success) {
        showToast(`Đã xác nhận chuyển tiền quyết toán ${netAmount.toLocaleString()} đ cho Shop thành công!`);
        loadData();
        if (selectedOrder && selectedOrder.DonHangId === order.DonHangId) {
          setSelectedOrder({ ...selectedOrder, TrangThaiQuyetToan: 'DaQuyetToan', SoTienQuyetToan: netAmount });
        }
      } else {
        showToast(res.message || 'Lỗi khi xác nhận quyết toán');
      }
    } catch (err) {
      showToast(err.message || 'Lỗi kết nối khi quyết toán');
    }
  };

  const completedRevenue = orders
    .filter((o) => o.TrangThaiDonHang === 'HoanThanh')
    .reduce((sum, o) => sum + Number(o.TongTien || 0), 0);

  const pendingOrderValue = orders
    .filter((o) => ['ChoXacNhan', 'DaXacNhan', 'DangGiao'].includes(o.TrangThaiDonHang))
    .reduce((sum, o) => sum + Number(o.TongTien || 0), 0);

  const reportOrders = getReportFilteredOrders();

  return (
    <div className="space-y-5 max-w-[1600px] mx-auto">
      {/* Chế độ 1: Bảng điều khiển tổng quan và phân tích doanh thu */}
      {activeTab === 'overview' && (
        <>
          {/* Thanh tiêu đề Dashboard & Nút Làm Mới Dữ Liệu Thời Gian Thực */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-1">
            <div>
              <h1 className="text-xl font-black text-slate-800 tracking-tight flex items-center gap-2">
                <span>Tổng Quan &amp; Báo Cáo Sàn Bookora</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-orange-100 text-orange-700">
                  Live Real-time
                </span>
              </h1>
              <p className="text-xs text-slate-500">
                Hệ thống giám sát doanh số, đơn hàng và hoạt động của tất cả gian hàng trên toàn sàn
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  setRefreshing(true);
                  await loadData(true);
                  setRefreshing(false);
                  showToast('✓ Đã làm mới dữ liệu thống kê toàn sàn mới nhất!');
                }}
                disabled={loading || refreshing}
                className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 hover:border-slate-300 text-slate-700 text-xs font-bold transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                title="Tải lại số liệu từ cơ sở dữ liệu"
              >
                <RotateCcw size={14} className={refreshing ? 'animate-spin text-orange-500' : 'text-slate-500'} />
                <span>{refreshing ? 'Đang đồng bộ...' : 'Làm mới số liệu'}</span>
              </button>
            </div>
          </div>

          {/* Thông báo nếu phiên đăng nhập 401 Unauthorized */}
          {authError && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex flex-wrap items-center justify-between gap-3 shadow-xs">
              <div className="flex items-center gap-2.5">
                <AlertTriangle size={18} className="text-amber-600 shrink-0" />
                <div>
                  <p className="font-bold">Phiên đăng nhập Quản Trị Viên (Admin) đã hết hạn hoặc chưa xác thực (HTTP 401)</p>
                  <p className="text-amber-700 text-[11px] mt-0.5">Vui lòng đăng nhập lại tài khoản Admin để dữ liệu thống kê CSDL hiển thị đầy đủ.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  localStorage.removeItem('accessToken');
                  localStorage.removeItem('userRole');
                  window.location.reload();
                }}
                className="px-3.5 py-1.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-white font-bold text-xs shadow-xs transition cursor-pointer"
              >
                Đăng Nhập Lại Admin
              </button>
            </div>
          )}

          {/* Hàng 6 thẻ chỉ số tóm tắt hoạt động toàn sàn (Bao gồm thống kê User, Seller, Shop, Truyện, Đơn hàng, Doanh thu) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
            <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-orange-50 text-orange-500 flex items-center justify-center shrink-0">
                <Store size={20} />
              </div>
              <div>
                <div className="text-[11px] font-semibold text-slate-500">
                  Tổng Cửa Hàng (Shop)
                </div>
                <div className="text-xl font-bold text-slate-900">{shops.length}</div>
                <div className="text-[10px] text-slate-500">
                  Hoạt động: {stats.activeShops || shops.filter((s) => s.TrangThai === 1).length}
                </div>
              </div>
            </div>

            <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-orange-50 text-orange-500 flex items-center justify-center shrink-0">
                <Users size={20} />
              </div>
              <div>
                <div className="text-[11px] font-semibold text-slate-500">
                  Người Dùng &amp; Seller
                </div>
                <div className="text-xl font-bold text-slate-900">{stats.totalUsers || 0}</div>
                <div className="text-[10px] text-slate-500">
                  Seller: {stats.totalSellers || 0} | Khách: {stats.totalCustomers || 0}
                </div>
              </div>
            </div>

            <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-orange-50 text-orange-500 flex items-center justify-center shrink-0">
                <DollarSign size={20} />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-slate-500">
                  Doanh Thu Đã Thu
                </div>
                <div className="text-base font-bold text-slate-900 truncate">
                  {(stats.totalRevenue || 0).toLocaleString()} đ
                </div>
                <div className="text-[10px] text-slate-500">
                  Hoàn thành: {stats.orderStatusCounts?.HoanThanh || 0} đơn
                </div>
              </div>
            </div>

            <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-orange-50 text-orange-500 flex items-center justify-center shrink-0">
                <Clock size={20} />
              </div>
              <div>
                <div className="text-[11px] font-semibold text-slate-500">
                  Đơn Đang Chờ Xử Lý
                </div>
                <div className="text-xl font-bold text-slate-900">
                  {stats.orderStatusCounts?.ChoXacNhan || 0}
                </div>
                <div className="text-[10px] text-slate-500">
                  Tổng đơn: {stats.totalOrders || 0} đơn
                </div>
              </div>
            </div>

            <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <AlertTriangle size={20} />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-slate-500">
                  Giá Trị Đơn Đang Giao
                </div>
                <div className="text-base font-bold text-slate-900 truncate">
                  {(pendingOrderValue || 0).toLocaleString()} đ
                </div>
                <div className="text-[10px] text-slate-500">
                  Đang giao: {stats.orderStatusCounts?.DangGiao || 0} đơn
                </div>
              </div>
            </div>

            <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-orange-50 text-orange-500 flex items-center justify-center shrink-0">
                <BookOpen size={20} />
              </div>
              <div>
                <div className="text-[11px] font-semibold text-slate-500">
                  Truyện &amp; Shop Chờ Duyệt
                </div>
                <div className="text-xl font-bold text-slate-900">
                  {(stats.pendingProducts || 0) + (stats.pendingShops || 0)}
                </div>
                <div className="text-[10px] text-slate-500">
                  Tổng truyện: {stats.totalProducts || 0} bộ
                </div>
              </div>
            </div>
          </div>

          {/* Thanh công cụ lọc dữ liệu biểu đồ và xuất Excel doanh thu + số đơn hàng 12 tháng */}
          <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-orange-50 text-orange-500 flex items-center justify-center shrink-0">
                  <Filter size={18} />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-slate-800">
                    Bộ lọc cho biểu đồ doanh thu &amp; số đơn hàng
                  </h2>
                  <p className="text-xs text-slate-500">
                    Lọc riêng biểu đồ theo năm, cửa hàng hoặc xuất bảng dữ liệu Doanh thu &amp; Số đơn hàng ra file Excel
                  </p>
                </div>
              </div>

              {/* Nút xuất tài liệu ra Excel cho Doanh thu và Số đơn hàng 12 tháng ngay trên thanh công cụ */}
              <button
                type="button"
                onClick={handleExport12MonthsExcel}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-2 shadow-sm transition cursor-pointer"
              >
                <FileSpreadsheet size={15} />
                <span>Xuất Excel Doanh thu &amp; Số đơn hàng (12 tháng)</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
              <div className="lg:col-span-3">
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Xem biểu đồ theo
                </label>
                <select
                  value={chartPeriod}
                  onChange={(e) => setChartPeriod(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-800 bg-white outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500"
                >
                  <option value="year">Theo năm (12 tháng)</option>
                  <option value="6months">6 tháng gần nhất</option>
                  <option value="quarter">Theo quý</option>
                </select>
              </div>

              <div className="lg:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Năm
                </label>
                <input
                  type="text"
                  value={chartYear}
                  onChange={(e) => setChartYear(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-800 outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500"
                />
              </div>

              <div className="lg:col-span-3">
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Cửa hàng (Shop)
                </label>
                <select
                  value={chartShop}
                  onChange={(e) => setChartShop(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-800 bg-white outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500"
                >
                  <option value="all">Tất cả cửa hàng trên sàn</option>
                  {shops.map((s) => (
                    <option key={s.CuaHangId} value={s.CuaHangId}>
                      {s.TenCuaHang}
                    </option>
                  ))}
                </select>
              </div>

              <div className="lg:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Kiểu biểu đồ 12 tháng
                </label>
                <select
                  value={chartType}
                  onChange={(e) => setChartType(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-800 bg-white outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500"
                >
                  <option value="time">Doanh thu (VNĐ)</option>
                  <option value="orders">Số đơn hàng (Đơn)</option>
                </select>
              </div>

              <div className="lg:col-span-2 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    showToast('Đã áp dụng bộ lọc cho biểu đồ doanh thu & số đơn hàng!')
                  }
                  className="flex-1 py-2 px-3 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-xs font-semibold transition cursor-pointer shadow-sm"
                >
                  Lọc biểu đồ
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setChartPeriod('year');
                    setChartYear('2026');
                    setChartShop('all');
                    setChartType('time');
                  }}
                  className="py-2 px-3 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-medium flex items-center gap-1 transition cursor-pointer"
                >
                  <RotateCcw size={12} />
                  <span>Reset</span>
                </button>
              </div>
            </div>
          </div>

          {/* Khu vực 2 biểu đồ phân tích doanh thu / đơn hàng 12 tháng và tỷ trọng vận hành */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Biểu đồ trái (7 cột): Cho phép bấm chuyển qua lại giữa Doanh thu (Màu cam #F97316) và Số đơn hàng (Màu đỏ) trong 12 tháng */}
            <div className="lg:col-span-7 bg-white rounded-xl p-5 border border-slate-200 shadow-sm flex flex-col justify-between">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-800">
                      {chartType === 'orders'
                        ? `Biểu đồ số đơn hàng sàn Bookora (${chartYear})`
                        : `Biểu đồ doanh thu sàn Bookora (${chartYear})`}
                    </h3>
                    <p className="text-xs text-slate-500">
                      Tổng kỳ: <strong className="text-slate-900 font-bold">{total12MonthRevenue.toLocaleString()} đ</strong> — <strong className="text-slate-900 font-bold">{total12MonthOrders} đơn hàng</strong>
                    </p>
                  </div>

                  {/* Hai nút chấm màu Cam và Đỏ chuyển qua lại + Nút Xuất Excel trực tiếp trên biểu đồ */}
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1.5 bg-slate-50 p-1 rounded-lg border border-slate-200">
                      <button
                        type="button"
                        onClick={() => setChartType('time')}
                        className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                          chartType === 'time'
                            ? 'bg-orange-500 text-white shadow-sm'
                            : 'text-orange-600 hover:bg-orange-50'
                        }`}
                      >
                        <span
                          className={`w-2.5 h-2.5 rounded-full inline-block ${
                            chartType === 'time' ? 'bg-white' : 'bg-orange-500'
                          }`}
                        />
                        <span>Doanh thu</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setChartType('orders')}
                        className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                          chartType === 'orders'
                            ? 'bg-rose-500 text-white shadow-sm'
                            : 'text-rose-600 hover:bg-rose-50'
                        }`}
                      >
                        <span
                          className={`w-2.5 h-2.5 rounded-full inline-block ${
                            chartType === 'orders' ? 'bg-white' : 'bg-rose-500'
                          }`}
                        />
                        <span>Số đơn hàng</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={handleExport12MonthsExcel}
                      title="Xuất bảng số liệu Doanh thu & Số đơn hàng ra Excel"
                      className="px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm transition cursor-pointer"
                    >
                      <FileSpreadsheet size={14} />
                      <span>Xuất Excel</span>
                    </button>
                  </div>
                </div>

                <div className="mt-4 pt-4 border-t border-slate-100">
                  <div className="h-52 flex items-end justify-between gap-2 px-2 pb-2 border-b border-l border-slate-200 relative">
                    {full12Months.map((m, idx) => {
                      const isOrderMode = chartType === 'orders';
                      const heightPct = isOrderMode
                        ? (m.orders > 0 ? Math.max(Math.round((m.orders / maxOrders12) * 100), 8) : 0)
                        : (m.revenue > 0 ? Math.max(Math.round((m.revenue / maxRev) * 100), 8) : 0);

                      return (
                        <div
                          key={idx}
                          className="flex-1 flex flex-col items-center justify-end h-full group"
                        >
                          <span
                            className={`text-[10px] font-bold mb-1 ${
                              isOrderMode ? 'text-rose-600' : 'text-orange-600'
                            }`}
                          >
                            {isOrderMode
                              ? `${m.orders} đơn`
                              : m.revenue > 0
                              ? (m.revenue >= 1000000
                                  ? `${(m.revenue / 1000000).toFixed(1)}tr`
                                  : m.revenue >= 1000
                                  ? `${Math.round(m.revenue / 1000)}k`
                                  : `${m.revenue} đ`)
                              : '0 đ'}
                          </span>
                          <div className="w-full max-w-[28px] bg-slate-50 rounded-t-md h-36 flex items-end overflow-hidden">
                            <div
                              style={{ height: `${heightPct}%` }}
                              className={`w-full rounded-t-md transition-all duration-300 ${
                                isOrderMode
                                  ? 'bg-rose-500 group-hover:bg-rose-600'
                                  : 'bg-orange-500 group-hover:bg-orange-600'
                              }`}
                              title={`${m.month}/${chartYear}: ${m.revenue.toLocaleString()} đ (${m.orders} đơn)`}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <div className="flex justify-between px-2 pt-2 text-[11px] font-semibold text-slate-500">
                    {full12Months.map((m, i) => (
                      <span key={i} className="flex-1 text-center">
                        {m.month}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Biểu đồ phải (5 cột): Tăng trưởng đơn hàng 6 tháng & cơ cấu kho truyện */}
            <div className="lg:col-span-5 bg-white rounded-xl p-5 border border-slate-200 shadow-sm flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2.5 mb-2">
                  <div className="w-8 h-8 rounded-lg bg-orange-50 text-orange-500 flex items-center justify-center shrink-0">
                    <TrendingUp size={16} />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-slate-800">
                      Tỷ trọng trạng thái kho truyện &amp; Đơn hàng 6 tháng
                    </h3>
                    <p className="text-xs text-slate-500">
                      Số lượng đơn đặt sách thành công qua 6 tháng gần nhất
                    </p>
                  </div>
                </div>

                {/* Biểu đồ 6 tháng gần nhất */}
                <div className="h-40 flex items-end justify-between gap-3 px-4 pb-2 border-b border-l border-slate-200 mt-4">
                  {(stats?.monthlyRevenue || []).map((m, idx) => {
                    const orderHeight = Math.max(Math.min((m.orders || 0) * 15, 100), 12);
                    return (
                      <div key={idx} className="flex-1 flex flex-col items-center justify-end h-full">
                        <span className="text-[10px] font-bold text-slate-900 mb-1">
                          {m.orders || 0} đơn
                        </span>
                        <div className="w-full max-w-[34px] bg-slate-50 rounded-t-md h-28 flex items-end overflow-hidden">
                          <div
                            style={{ height: `${orderHeight}%` }}
                            className="w-full bg-orange-500 hover:bg-orange-600 rounded-t-md transition-colors"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="flex justify-between px-4 pt-2 text-[11px] font-semibold text-slate-500">
                  {(stats?.monthlyRevenue || []).map((m, idx) => (
                    <span key={idx} className="flex-1 text-center">
                      {m.month}/26
                    </span>
                  ))}
                </div>
              </div>

              {/* 3 thẻ tóm tắt trạng thái vận hành dưới đáy */}
              <div className="grid grid-cols-3 gap-2 mt-4 pt-3 border-t border-slate-100">
                <div className="py-2 px-3 rounded-lg bg-slate-50 border border-slate-200 text-center text-xs font-semibold text-slate-700">
                  Đang bán: {stats?.activeProducts || 0}
                </div>
                <div className="py-2 px-3 rounded-lg bg-amber-50 border border-amber-200 text-center text-xs font-semibold text-amber-700">
                  Chờ duyệt: {stats?.pendingProducts || 0}
                </div>
                <div className="py-2 px-3 rounded-lg bg-rose-50 border border-rose-200 text-center text-xs font-semibold text-rose-600">
                  Khiếu nại: {stats?.pendingComplaints || 0}
                </div>
              </div>
            </div>
          </div>

          {/* Thanh công cụ lọc in báo cáo và xuất tệp Excel (CSV) */}
          <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-9 h-9 rounded-xl bg-orange-50 text-orange-500 flex items-center justify-center shrink-0">
                <Printer size={18} />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-800">
                  Bộ lọc cho in &amp; xuất báo cáo doanh thu
                </h2>
                <p className="text-xs text-slate-500">
                  Tùy chỉnh kỳ báo cáo để xem bản in A4 chuẩn hoặc tải xuống file báo cáo CSV / Excel
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
              <div className="lg:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Kỳ báo cáo
                </label>
                <select
                  value={exportPeriod}
                  onChange={(e) => setExportPeriod(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-800 bg-white outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500"
                >
                  <option value="month">Theo tháng</option>
                  <option value="quarter">Theo quý</option>
                  <option value="year">Theo năm</option>
                </select>
              </div>

              <div className="lg:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Tháng
                </label>
                <select
                  value={exportMonth}
                  onChange={(e) => setExportMonth(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-800 bg-white outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500"
                >
                  {Array.from({ length: 12 }, (_, i) => (
                    <option key={i + 1} value={String(i + 1)}>
                      Tháng {i + 1}
                    </option>
                  ))}
                </select>
              </div>

              <div className="lg:col-span-1">
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Năm
                </label>
                <input
                  type="text"
                  value={exportYear}
                  onChange={(e) => setExportYear(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-800 outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500"
                />
              </div>

              <div className="lg:col-span-3">
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Cửa hàng (Shop)
                </label>
                <select
                  value={exportShop}
                  onChange={(e) => setExportShop(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-800 bg-white outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500"
                >
                  <option value="all">Tất cả cửa hàng</option>
                  {shops.map((s) => (
                    <option key={s.CuaHangId} value={s.CuaHangId}>
                      {s.TenCuaHang}
                    </option>
                  ))}
                </select>
              </div>

              <div className="lg:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Trạng thái thanh toán
                </label>
                <select
                  value={exportStatus}
                  onChange={(e) => setExportStatus(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-800 bg-white outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500"
                >
                  <option value="all">Tất cả</option>
                  <option value="DaThanhToan">Đã thanh toán</option>
                  <option value="ChuaThanhToan">Chưa thanh toán</option>
                </select>
              </div>

              <div className="lg:col-span-2 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handlePrintReport}
                  className="flex-1 py-2 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold flex items-center justify-center gap-1 transition cursor-pointer"
                >
                  <Printer size={13} />
                  <span>In</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportCSV}
                  className="flex-1 py-2 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1 transition cursor-pointer shadow-sm"
                >
                  <FileSpreadsheet size={13} />
                  <span>CSV</span>
                </button>
              </div>
            </div>
          </div>

          {/* Lưới hiển thị các bảng dữ liệu quản trị trọng tâm (Bổ sung thêm Bảng Thống kê Shop & Seller bán chạy) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Bảng 1: Đơn hàng hoàn thành gần đây */}
            <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-orange-50 text-orange-500 flex items-center justify-center">
                      <ShoppingBag size={18} />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-slate-800">
                        Đơn hàng hoàn thành gần đây
                      </h3>
                      <p className="text-xs text-slate-500">
                        Theo dõi tiến độ giao nhận sách và dòng tiền các đơn hàng mới hoàn tất trên sàn
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleNavigate('orders')}
                    className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-medium transition cursor-pointer"
                  >
                    Xem tất cả →
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 font-semibold">
                        <th className="py-2">Mã đơn</th>
                        <th className="py-2">Người nhận</th>
                        <th className="py-2">Shop</th>
                        <th className="py-2">Tổng tiền</th>
                        <th className="py-2 text-right">Trạng thái</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {orders.slice(0, 5).map((o) => {
                        const badge = getOrderStatusBadge(o.TrangThaiDonHang);
                        return (
                          <tr key={o.DonHangId} className="hover:bg-slate-50 transition-colors">
                            <td className="py-2.5 font-mono font-bold text-slate-700">
                              #{o.DonHangId}
                            </td>
                            <td className="py-2.5 font-semibold text-slate-800">
                              {o.TenNguoiNhan}
                            </td>
                            <td className="py-2.5 text-slate-600">{o.TenCuaHang}</td>
                            <td className="py-2.5 font-bold text-slate-900">
                              {Number(o.TongTien || 0).toLocaleString()} đ
                            </td>
                            <td className="py-2.5 text-right">
                              <span
                                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${badge.className}`}
                              >
                                <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`} />
                                <span>{badge.label}</span>
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Bảng 2: Danh sách truyện và cửa hàng mới đăng ký chờ duyệt */}
            <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-orange-50 text-orange-500 flex items-center justify-center">
                      <BookOpen size={18} />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-slate-800">
                        Truyện &amp; Cửa hàng đang chờ duyệt
                      </h3>
                      <p className="text-xs text-slate-500">
                        Kiểm duyệt bản quyền truyện tranh và hồ sơ mở Shop mới
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleNavigate('shops-books')}
                    className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-medium transition cursor-pointer"
                  >
                    Duyệt ngay →
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 font-semibold">
                        <th className="py-2">Tên truyện / Cửa hàng</th>
                        <th className="py-2">Đơn vị phát hành</th>
                        <th className="py-2">Giá bán</th>
                        <th className="py-2 text-right">Phân loại</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {pendingProducts.map((p) => (
                        <tr key={`prod-${p.SanPhamId}`} className="hover:bg-slate-50 transition-colors">
                          <td className="py-2.5 font-semibold text-slate-800">
                            {p.TenSanPham}
                          </td>
                          <td className="py-2.5 text-slate-600">{p.TenCuaHang}</td>
                          <td className="py-2.5 font-bold text-slate-900">
                            {Number(p.Gia || 0).toLocaleString()} đ
                          </td>
                          <td className="py-2.5 text-right">
                            <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 text-[10px] font-bold">
                              Truyện chờ duyệt
                            </span>
                          </td>
                        </tr>
                      ))}
                      {pendingShops.map((s) => (
                        <tr key={`shop-${s.CuaHangId}`} className="hover:bg-slate-50 transition-colors">
                          <td className="py-2.5 font-semibold text-slate-800">
                            {s.TenCuaHang}
                          </td>
                          <td className="py-2.5 text-slate-600">{s.TenNguoiBan}</td>
                          <td className="py-2.5 text-slate-400">—</td>
                          <td className="py-2.5 text-right">
                            <span className="px-2 py-0.5 rounded-full bg-orange-50 text-orange-600 text-[10px] font-bold">
                              Shop mới đăng ký
                            </span>
                          </td>
                        </tr>
                      ))}
                      {pendingProducts.length === 0 && pendingShops.length === 0 && (
                        <tr>
                          <td colSpan={4} className="py-8 text-center">
                            <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-2 border border-emerald-100 shadow-2xs">
                              <CheckCircle size={22} className="stroke-[2.5]" />
                            </div>
                            <p className="font-bold text-slate-700 text-xs">
                              Tất cả hồ sơ Shop và Truyện đã được phê duyệt hoàn tất!
                            </p>
                            <p className="text-[11px] text-slate-400 mt-0.5">
                              Không có yêu cầu chờ kiểm duyệt tồn đọng trên hệ thống
                            </p>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Bảng 3: Xếp hạng các bộ truyện tranh bán chạy nhất toàn sàn */}
            <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-orange-50 text-orange-500 flex items-center justify-center">
                      <Award size={18} />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-slate-800">
                        Top Truyện Tranh Bán Chạy Toàn Sàn
                      </h3>
                      <p className="text-xs text-slate-500">
                        Xếp hạng theo sản lượng tiêu thụ và doanh thu đóng góp
                      </p>
                    </div>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 font-semibold">
                        <th className="py-2">Hạng</th>
                        <th className="py-2">Tên bộ truyện</th>
                        <th className="py-2">Cửa hàng</th>
                        <th className="py-2">Đã bán</th>
                        <th className="py-2 text-right">Doanh thu</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(stats.topBooks || stats.topSellingBooks || []).map((book, idx) => (
                        <tr key={book.SanPhamId} className="hover:bg-slate-50 transition-colors">
                          <td className="py-2.5 font-bold text-orange-500">#{idx + 1}</td>
                          <td className="py-2.5 font-semibold text-slate-800">
                            {book.TenSanPham}
                          </td>
                          <td className="py-2.5 text-slate-600">{book.TenCuaHang}</td>
                          <td className="py-2.5 font-bold text-slate-700">
                            {book.SoLuongDaBan} cuốn
                          </td>
                          <td className="py-2.5 text-right font-bold text-slate-900">
                            {Number(
                              book.DoanhThu || book.DoanhThuUocTinh || 0
                            ).toLocaleString()}{' '}
                            đ
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Bảng 4: Thống kê Cửa hàng (Shop) & Seller Bán Chạy Toàn Sàn */}
            <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-orange-50 text-orange-500 flex items-center justify-center">
                      <Store size={18} />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-slate-800">
                        Thống Kê Shop &amp; Seller Bán Chạy Toàn Sàn
                      </h3>
                      <p className="text-xs text-slate-500">
                        Xếp hạng doanh thu và số đơn hàng của các đối tác nhà bán (Seller)
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleNavigate('shops')}
                    className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-medium transition cursor-pointer"
                  >
                    Quản lý Shop →
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 font-semibold">
                        <th className="py-2">Hạng</th>
                        <th className="py-2">Tên Cửa Hàng (Shop)</th>
                        <th className="py-2">Chủ Shop (Seller)</th>
                        <th className="py-2">Số Đơn</th>
                        <th className="py-2 text-right">Doanh Thu</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(stats.topShops || []).map((shop, idx) => (
                        <tr key={shop.CuaHangId} className="hover:bg-slate-50 transition-colors">
                          <td className="py-2.5 font-bold text-orange-500">#{idx + 1}</td>
                          <td className="py-2.5 font-semibold text-slate-800">
                            {shop.TenCuaHang}
                          </td>
                          <td className="py-2.5 text-slate-600">{shop.TenNguoiBan}</td>
                          <td className="py-2.5 font-bold text-slate-700">
                            {shop.TongDonHang ?? shop.tongDonHang ?? shop.SoDon ?? 0} đơn
                          </td>
                          <td className="py-2.5 text-right font-bold text-slate-900">
                            {Number(shop.DoanhThu ?? shop.doanhThu ?? shop.TongDoanhThu ?? 0).toLocaleString()} đ
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>

          {/* Bảng 5: Khiếu nại và yêu cầu hỗ trợ mới nhất từ khách hàng */}
          <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
                  <AlertTriangle size={18} />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-800">
                    Khiếu nại &amp; Yêu cầu hỗ trợ gần đây
                  </h3>
                  <p className="text-xs text-slate-500">
                    Danh sách phản ánh từ người mua và người bán cần Admin xử lý
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleNavigate('complaints')}
                className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-medium transition cursor-pointer"
              >
                Giải quyết →
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 font-semibold">
                    <th className="py-2">Mã phiếu</th>
                    <th className="py-2">Người gửi</th>
                    <th className="py-2">Tiêu đề phản ánh</th>
                    <th className="py-2 text-right">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {complaints.slice(0, 5).map((c) => (
                    <tr
                      key={c.KhieuNaiId}
                      onClick={() => handleNavigate('complaints')}
                      className="hover:bg-slate-50 transition-colors cursor-pointer group"
                      title="Bấm để chuyển tới trang giải quyết khiếu nại chi tiết"
                    >
                      <td className="py-2.5 font-mono font-bold text-blue-600 group-hover:underline">
                        #KN{c.KhieuNaiId}
                      </td>
                      <td className="py-2.5 font-semibold text-slate-800">
                        {c.HoTen || c.TenNguoiGui}
                      </td>
                      <td className="py-2.5 text-slate-600 truncate max-w-[380px]">
                        {c.TieuDe}
                      </td>
                      <td className="py-2.5 text-right">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            c.TrangThai === 'DaXuLy'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {c.TrangThai === 'DaXuLy' ? 'Đã xử lý' : 'Chờ xử lý'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Chế độ 2: Quản lý thu tiền và danh sách đơn hàng toàn sàn */}
      {activeTab === 'orders' && (
        <div className="space-y-5">
          {/* 3 thẻ tóm tắt tài chính đơn hàng */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-orange-50 text-orange-500 flex items-center justify-center shrink-0">
                <Clock size={20} />
              </div>
              <div>
                <div className="text-xs font-medium text-slate-500">
                  Đơn Đang Chờ Xử Lý / Đang Giao
                </div>
                <div className="text-xl font-bold text-slate-900">
                  {
                    orders.filter((o) =>
                      ['ChoXacNhan', 'DaXacNhan', 'DangChuanBi', 'DangGiao'].includes(
                        o.TrangThaiDonHang
                      )
                    ).length
                  }{' '}
                  đơn
                </div>
              </div>
            </div>

            <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-orange-50 text-orange-500 flex items-center justify-center shrink-0">
                <CreditCard size={20} />
              </div>
              <div>
                <div className="text-xs font-medium text-slate-500">
                  Tổng Tiền Đơn Hoàn Thành
                </div>
                <div className="text-xl font-bold text-slate-900">
                  {completedRevenue.toLocaleString()} đ
                </div>
              </div>
            </div>

            <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-orange-50 text-orange-500 flex items-center justify-center shrink-0">
                <History size={20} />
              </div>
              <div>
                <div className="text-xs font-medium text-slate-500">
                  Tổng Số Đơn Toàn Sàn
                </div>
                <div className="text-xl font-bold text-slate-900">
                  {orders.length} đơn hàng
                </div>
              </div>
            </div>
          </div>

          {/* Khối Card lớn gộp Tabs, Bộ lọc & Bảng dữ liệu */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            {/* Phần 1: Tabs Trạng thái dạng Pill */}
            <div className="p-4 border-b border-slate-200 bg-slate-50/40">
              <div className="flex flex-wrap items-center gap-2">
                {/* 1. Tất cả đơn hàng */}
                <button
                  type="button"
                  onClick={() => {
                    setOrderSubTab('all');
                  }}
                  className={`px-4 py-2 rounded-lg text-xs font-semibold transition cursor-pointer flex items-center gap-2 ${
                    orderSubTab === 'all'
                      ? 'bg-orange-500 text-white shadow-xs font-bold'
                      : 'bg-slate-100 text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
                  }`}
                >
                  <span>Tất cả đơn</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      orderSubTab === 'all'
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {orders.length}
                  </span>
                </button>

                {/* 2. Đơn chờ xử lý & Đang giao */}
                <button
                  type="button"
                  onClick={() => {
                    setOrderSubTab('priority');
                    setOrderFilter('all');
                  }}
                  className={`px-4 py-2 rounded-lg text-xs font-semibold transition cursor-pointer flex items-center gap-2 ${
                    orderSubTab === 'priority'
                      ? 'bg-orange-500 text-white shadow-xs font-bold'
                      : 'bg-slate-100 text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
                  }`}
                >
                  <span>Đơn chờ xử lý &amp; Đang giao</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      orderSubTab === 'priority'
                        ? 'bg-white/20 text-white'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {
                      orders.filter((o) =>
                        ['ChoXacNhan', 'DaXacNhan', 'DangChuanBi', 'DangGiao'].includes(
                          o.TrangThaiDonHang
                        )
                      ).length
                    }
                  </span>
                </button>

                {/* 3. Đối Soát Thanh Toán QR */}
                <button
                  type="button"
                  onClick={() => {
                    setOrderSubTab('qrPending');
                    setOrderFilter('all');
                  }}
                  className={`px-4 py-2 rounded-lg text-xs font-semibold transition cursor-pointer flex items-center gap-2 ${
                    orderSubTab === 'qrPending'
                      ? 'bg-orange-500 text-white shadow-xs font-bold'
                      : 'bg-slate-100 text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
                  }`}
                >
                  <span>Đối Soát Thanh Toán QR</span>
                  {orders.filter(
                    (o) =>
                      o.PhuongThucThanhToan === 'ChuyenKhoan' &&
                      o.TrangThaiThanhToan !== 'DaThanhToan' &&
                      o.TrangThaiThanhToan !== 'HoanTien' &&
                      o.TrangThaiDonHang !== 'DaDoiTra' &&
                      o.TrangThaiDonHang !== 'DaHuy'
                  ).length > 0 ? (
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      orderSubTab === 'qrPending'
                        ? 'bg-white/20 text-white'
                        : 'bg-rose-100 text-rose-700 animate-pulse'
                    }`}>
                      {
                        orders.filter(
                          (o) =>
                            o.PhuongThucThanhToan === 'ChuyenKhoan' &&
                            o.TrangThaiThanhToan !== 'DaThanhToan' &&
                            o.TrangThaiThanhToan !== 'HoanTien' &&
                            o.TrangThaiDonHang !== 'DaDoiTra' &&
                            o.TrangThaiDonHang !== 'DaHuy'
                        ).length
                      }{' '}
                      chờ duyệt
                    </span>
                  ) : (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        orderSubTab === 'qrPending'
                          ? 'bg-white/20 text-white'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {orders.filter((o) => o.PhuongThucThanhToan === 'ChuyenKhoan').length}
                    </span>
                  )}
                </button>

                {/* 4. Lịch sử đơn đã hoàn thành */}
                <button
                  type="button"
                  onClick={() => {
                    setOrderSubTab('completed');
                    setOrderFilter('all');
                  }}
                  className={`px-4 py-2 rounded-lg text-xs font-semibold transition cursor-pointer flex items-center gap-2 ${
                    orderSubTab === 'completed'
                      ? 'bg-orange-500 text-white shadow-xs font-bold'
                      : 'bg-slate-100 text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
                  }`}
                >
                  <span>Lịch sử hoàn thành</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      orderSubTab === 'completed'
                        ? 'bg-white/20 text-white'
                        : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {orders.filter((o) => o.TrangThaiDonHang === 'HoanThanh').length}
                  </span>
                </button>
              </div>
            </div>

            {/* Phần 2: Thanh bộ lọc tra cứu đơn hàng */}
            <div className="p-5 border-b border-slate-200 bg-white">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-5">
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    {orderSubTab === 'qrPending'
                      ? 'Tìm kiếm mã đơn, mã QR hoặc khách hàng'
                      : 'Tìm kiếm mã đơn, khách hàng hoặc tên Shop'}
                  </label>
                  <div className="relative">
                    <Search
                      size={15}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                    />
                    <input
                      type="text"
                      placeholder="Nhập mã đơn, tên khách hàng..."
                      value={orderSearch}
                      onChange={(e) => setOrderSearch(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 text-xs text-slate-800 placeholder-slate-400 bg-white outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 transition-colors"
                    />
                  </div>
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Lọc theo cửa hàng (Shop)
                  </label>
                  <select
                    value={orderShopFilter}
                    onChange={(e) => setOrderShopFilter(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-800 bg-white outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 transition-colors"
                  >
                    <option value="all">Tất cả cửa hàng</option>
                    {shops.map((s) => (
                      <option key={s.CuaHangId} value={s.CuaHangId}>
                        {s.TenCuaHang}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Trạng thái đơn
                  </label>
                  <select
                    value={orderFilter}
                    onChange={(e) => setOrderFilter(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-800 bg-white outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 transition-colors"
                  >
                    <option value="all">Tất cả trạng thái</option>
                    <option value="ChoXacNhan">Chờ xác nhận</option>
                    <option value="DaXacNhan">Đã xác nhận</option>
                    <option value="DangGiao">Đang giao hàng</option>
                    <option value="HoanThanh">Hoàn thành</option>
                    <option value="DaHuy">Đã hủy</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <button
                    type="button"
                    onClick={() => {
                      setOrderSearch('');
                      setOrderShopFilter('all');
                      setOrderFilter('all');
                    }}
                    className="w-full py-2 px-3 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <RotateCcw size={13} />
                    <span>Đặt lại</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Phần 3: Bảng danh sách chi tiết đơn hàng */}
            <div className="overflow-x-auto">
              {orderSubTab === 'qrPending' ? (
                /* Bảng chuyên biệt cho nghiệp vụ Đối Soát Dòng Tiền QR */
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold">
                      <th className="py-3.5 px-4">Mã Đơn / Mã GD QR</th>
                      <th className="py-3.5 px-4">Khách Hàng</th>
                      <th className="py-3.5 px-4">Cửa Hàng (Shop)</th>
                      <th className="py-3.5 px-4">Số Tiền Đã Nhận</th>
                      <th className="py-3.5 px-4">Thời Gian Đặt</th>
                      <th className="py-3.5 px-4">Trạng Thái Đối Soát</th>
                      <th className="py-3.5 px-4 text-right">Thao Tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredOrders.map((order) => {
                      const isReconciled = order.TrangThaiThanhToan === 'DaThanhToan';
                      return (
                        <tr key={order.DonHangId} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3.5 px-4 font-mono">
                            <div className="font-bold text-slate-900 text-xs">#{order.DonHangId}</div>
                            <span className="font-mono text-[10px] text-blue-700 bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded font-bold inline-block mt-0.5">
                              BOOKORA DH{order.DonHangId}
                            </span>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="font-semibold text-slate-800">{order.TenNguoiNhan}</div>
                            <div className="text-[11px] text-slate-500 mt-0.5">{order.SoDienThoaiNhan}</div>
                          </td>
                          <td className="py-3.5 px-4 font-semibold text-slate-800">
                            {order.TenCuaHang}
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="font-bold text-slate-900 text-sm">
                              {Number(order.TongTien || 0).toLocaleString()} đ
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-slate-600">
                            {formatDateTime(order.NgayDat)}
                          </td>
                          <td className="py-3.5 px-4">
                            {isReconciled ? (
                              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1.5 whitespace-nowrap">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                Khớp 100% (Đã nhận tiền)
                              </span>
                            ) : (order.TrangThaiThanhToan === 'HoanTien' || order.TrangThaiDonHang === 'DaDoiTra') ? (
                              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-teal-50 text-teal-700 border border-teal-200 inline-flex items-center gap-1.5 whitespace-nowrap">
                                <span className="w-1.5 h-1.5 rounded-full bg-teal-500" />
                                Đã hoàn tiền (Đổi trả)
                              </span>
                            ) : order.TrangThaiDonHang === 'DaHuy' ? (
                              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-600 border border-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap">
                                <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                                Đã hủy
                              </span>
                            ) : order.TrangThaiThanhToan === 'ChoXacNhanThanhToan' ? (
                              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200 inline-flex items-center gap-1.5 whitespace-nowrap animate-pulse">
                                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                                Chờ đối soát sao kê
                              </span>
                            ) : (
                              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-600 border border-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap">
                                <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                                Chờ khách quét QR
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {!isReconciled &&
                                order.TrangThaiThanhToan !== 'HoanTien' &&
                                order.TrangThaiDonHang !== 'DaDoiTra' &&
                                order.TrangThaiDonHang !== 'DaHuy' && (
                                <button
                                  type="button"
                                  onClick={() => handleConfirmPayment(order.DonHangId)}
                                  className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs shadow-xs inline-flex items-center gap-1 cursor-pointer transition-colors"
                                  title="Khớp tiền sao kê VietQR và xác nhận đã nhận tiền vào Sàn Bookora"
                                >
                                  <CheckCircle size={13} />
                                  <span>Khớp &amp; Nhận tiền</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setSelectedOrder(order)}
                                className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 font-semibold text-xs inline-flex items-center gap-1 cursor-pointer transition-colors"
                              >
                                <Eye size={13} />
                                <span>Chi tiết</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {filteredOrders.length === 0 && (
                      <tr>
                        <td colSpan={7} className="py-10 text-center text-slate-400">
                          Không có giao dịch VietQR nào phù hợp với bộ lọc.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              ) : (
                /* Bảng tổng quan danh sách đơn hàng */
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold">
                      <th className="py-3.5 px-4">Mã Đơn</th>
                      <th className="py-3.5 px-4">Khách Hàng</th>
                      <th className="py-3.5 px-4">Cửa Hàng (Shop)</th>
                      <th className="py-3.5 px-4">Ngày Đặt</th>
                      <th className="py-3.5 px-4">Tổng Thanh Toán</th>
                      <th className="py-3.5 px-4">Trạng Thái Đơn Hàng</th>
                      <th className="py-3.5 px-4 text-right">Thao Tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredOrders.map((order) => {
                      const badge = getOrderStatusBadge(order.TrangThaiDonHang);
                      return (
                        <tr key={order.DonHangId} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3.5 px-4 font-mono font-bold text-slate-900">
                            #{order.DonHangId}
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="font-semibold text-slate-800">{order.TenNguoiNhan}</div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {order.SoDienThoaiNhan}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 font-semibold text-slate-800">
                            {order.TenCuaHang}
                          </td>
                          <td className="py-3.5 px-4 text-slate-600">{formatDateTime(order.NgayDat)}</td>
                          <td className="py-3.5 px-4">
                            <div className="font-bold text-slate-900">
                              {Number(order.TongTien || 0).toLocaleString()} đ
                            </div>
                            <div className="mt-1 flex flex-col gap-0.5">
                              {order.PhuongThucThanhToan === 'ChuyenKhoan' ? (
                                order.TrangThaiThanhToan === 'DaThanhToan' ? (
                                  <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded w-fit inline-flex items-center gap-1">
                                    ✓ Sàn đã nhận tiền
                                  </span>
                                ) : (order.TrangThaiThanhToan === 'HoanTien' || order.TrangThaiDonHang === 'DaDoiTra') ? (
                                  <span className="text-[10px] font-semibold text-teal-700 bg-teal-50 border border-teal-200 px-1.5 py-0.5 rounded w-fit inline-flex items-center gap-1">
                                    ✓ Sàn đã hoàn tiền
                                  </span>
                                ) : order.TrangThaiDonHang === 'DaHuy' ? (
                                  <span className="text-[10px] font-medium text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded w-fit">
                                    Đơn đã hủy
                                  </span>
                                ) : order.TrangThaiThanhToan === 'ChoXacNhanThanhToan' ? (
                                  <span className="text-[10px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded w-fit inline-flex items-center gap-1 animate-pulse">
                                    ⚡ Khách đã chuyển (Chờ duyệt)
                                  </span>
                                ) : (
                                  <span className="text-[10px] font-medium text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded w-fit">
                                    Chờ khách quét QR
                                  </span>
                                )
                              ) : (
                                (order.TrangThaiThanhToan === 'HoanTien' || order.TrangThaiDonHang === 'DaDoiTra') ? (
                                  <span className="text-[10px] font-semibold text-teal-700 bg-teal-50 border border-teal-200 px-1.5 py-0.5 rounded w-fit inline-flex items-center gap-1">
                                    ✓ Đã hoàn COD
                                  </span>
                                ) : order.TrangThaiDonHang === 'HoanThanh' ? (
                                  <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded w-fit inline-flex items-center gap-1">
                                    ✓ Shop đã thu COD
                                  </span>
                                ) : order.TrangThaiDonHang === 'DaHuy' ? (
                                  <span className="text-[10px] text-slate-500 font-medium bg-slate-100 px-1.5 py-0.5 rounded w-fit">
                                    COD: Đã hủy
                                  </span>
                                ) : (
                                  <span className="text-[10px] text-slate-500 font-medium bg-slate-100 px-1.5 py-0.5 rounded w-fit">
                                    COD: Chưa thu tiền
                                  </span>
                                )
                              )}
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5 border ${badge.className}`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`} />
                              {badge.label}
                            </span>

                            {/* Trạng thái quyết toán tiền về Shop */}
                            {order.TrangThaiQuyetToan === 'ChoQuyetToan' && (
                              <div className="mt-1">
                                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200 inline-block animate-pulse">
                                  ⚡ Shop yêu cầu quyết toán ({Number(order.SoTienQuyetToan || Math.round(Number(order.TongTien || 0) * 0.95)).toLocaleString()}đ)
                                </span>
                              </div>
                            )}
                            {order.TrangThaiQuyetToan === 'DaQuyetToan' && (
                              <div className="mt-1">
                                <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 inline-block">
                                  ✓ Sàn đã quyết toán
                                </span>
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5 flex-wrap">
                              {/* Nút 1: Nhận tiền từ khách chuyển khoản vào Sàn */}
                              {order.PhuongThucThanhToan === 'ChuyenKhoan' &&
                                order.TrangThaiThanhToan !== 'DaThanhToan' &&
                                order.TrangThaiThanhToan !== 'HoanTien' &&
                                order.TrangThaiDonHang !== 'DaDoiTra' &&
                                order.TrangThaiDonHang !== 'DaHuy' && (
                                <button
                                  type="button"
                                  onClick={() => handleConfirmPayment(order.DonHangId)}
                                  title="Kiểm tra sao kê VietQR và xác nhận đã nhận tiền vào tài khoản Sàn Bookora"
                                  className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs shadow-xs inline-flex items-center gap-1 cursor-pointer transition-colors shrink-0"
                                >
                                  <CheckCircle size={12} />
                                  <span>Nhận tiền</span>
                                </button>
                              )}

                              {/* Nút 2: Chuyển tiền quyết toán từ Sàn về Shop */}
                              {order.TrangThaiQuyetToan === 'ChoQuyetToan' && (
                                <button
                                  type="button"
                                  onClick={() => handleConfirmPayout(order)}
                                  title="Chuyển tiền quyết toán doanh thu cho Shop"
                                  className="px-2.5 py-1.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-white font-semibold text-xs shadow-xs inline-flex items-center gap-1 cursor-pointer transition-colors shrink-0"
                                >
                                  <CreditCard size={12} />
                                  <span>Chuyển tiền</span>
                                </button>
                              )}

                              {/* Nút 3: Xử lý đổi trả / chuyển khoản hoàn tiền cho người mua */}
                              {(order.TrangThaiDonHang === 'YeuCauDoiTra' || order.TrangThaiDoiTra === 'DaNhanHang') && (
                                <button
                                  type="button"
                                  onClick={() => setSelectedOrder(order)}
                                  title="Xem STK và thực hiện chuyển khoản hoàn tiền cho người mua"
                                  className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs shadow-xs inline-flex items-center gap-1 cursor-pointer transition-colors shrink-0"
                                >
                                  <CreditCard size={12} />
                                  <span>{order.TrangThaiDoiTra === 'DaNhanHang' ? 'Chuyển tiền hoàn' : 'Xử lý đổi trả'}</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => setSelectedOrder(order)}
                                className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                              >
                                <Eye size={13} />
                                <span>Chi tiết</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {filteredOrders.length === 0 && (
                      <tr>
                        <td colSpan={7} className="py-10 text-center text-slate-400">
                          Không tìm thấy đơn hàng nào khớp với điều kiện lọc.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Hộp thoại xem chi tiết đơn hàng (Modal chuẩn UI/UX 2 cột rộng rãi) */}
      {selectedOrder && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl max-w-5xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 text-xs">
            {/* 1. MODAL HEADER (Sticky Top) */}
            <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between shrink-0">
              <div className="flex flex-wrap items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-orange-100 text-[#d96521] flex items-center justify-center font-bold">
                  <ShoppingBag size={18} />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base font-extrabold text-slate-900 tracking-tight">
                      Chi Tiết Đơn Đặt Sách #{selectedOrder.DonHangId}
                    </h3>
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5 border ${getOrderStatusBadge(selectedOrder.TrangThaiDonHang).className}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${getOrderStatusBadge(selectedOrder.TrangThaiDonHang).dot}`} />
                      {getOrderStatusBadge(selectedOrder.TrangThaiDonHang).label}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                      selectedOrder.TrangThaiThanhToan === 'DaThanhToan' 
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200' 
                        : (selectedOrder.TrangThaiThanhToan === 'HoanTien' || selectedOrder.TrangThaiDonHang === 'DaDoiTra')
                        ? 'bg-teal-50 text-teal-700 border-teal-200'
                        : selectedOrder.TrangThaiDonHang === 'DaHuy'
                        ? 'bg-slate-100 text-slate-600 border-slate-200'
                        : 'bg-amber-50 text-amber-700 border-amber-200'
                    }`}>
                      {selectedOrder.TrangThaiThanhToan === 'DaThanhToan' 
                        ? '✓ Đã thanh toán Sàn' 
                        : (selectedOrder.TrangThaiThanhToan === 'HoanTien' || selectedOrder.TrangThaiDonHang === 'DaDoiTra')
                        ? '✓ Đã hoàn tiền cho khách'
                        : selectedOrder.TrangThaiDonHang === 'DaHuy'
                        ? 'Đã hủy'
                        : 'Chờ xác nhận tiền'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Thời gian đặt: {formatDateTime(selectedOrder.NgayDat)}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="w-8 h-8 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 flex items-center justify-center transition-colors cursor-pointer"
                title="Đóng hộp thoại"
              >
                <X size={18} />
              </button>
            </div>

            {/* 2. MODAL BODY (Scrollable 2-Column Grid) */}
            <div className="overflow-y-auto p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
              
              {/* ================= CỘT TRÁI (58%): Thông tin đơn hàng & Danh sách ấn phẩm ================= */}
              <div className="lg:col-span-7 space-y-4">
                
                {/* Khối Thông tin giao nhận & Gian hàng */}
                <div className="bg-slate-50/70 p-4 rounded-xl border border-slate-200 space-y-3">
                  <div className="font-bold text-slate-800 flex items-center gap-1.5 text-xs pb-2 border-b border-slate-200">
                    <Store size={14} className="text-[#d96521]" />
                    <span>Thông Tin Giao Nhận &amp; Gian Hàng Cung Cấp</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="text-slate-500 block text-[11px]">Người nhận:</span>
                      <strong className="text-slate-900 font-semibold">{selectedOrder.TenNguoiNhan}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block text-[11px]">Số điện thoại:</span>
                      <strong className="font-mono text-blue-600 font-bold">{selectedOrder.SoDienThoaiNhan}</strong>
                    </div>
                    <div className="sm:col-span-2">
                      <span className="text-slate-500 block text-[11px]">Địa chỉ giao hàng:</span>
                      <div className="text-slate-800 flex items-start gap-1.5 mt-0.5 font-medium">
                        <MapPin size={13} className="text-orange-500 shrink-0 mt-0.5" />
                        <span>{selectedOrder.DiaChiGiaoHang}</span>
                      </div>
                    </div>
                    <div>
                      <span className="text-slate-500 block text-[11px]">Gian hàng cung cấp:</span>
                      <strong className="text-slate-900">{selectedOrder.TenCuaHang || 'Gian hàng Bookora'}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block text-[11px]">Hình thức thanh toán:</span>
                      <span className={`inline-flex items-center gap-1 font-semibold px-2 py-0.5 rounded text-[11px] border ${selectedOrder.PhuongThucThanhToan === 'ChuyenKhoan' ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-amber-50 text-amber-700 border-amber-200'}`}>
                        {selectedOrder.PhuongThucThanhToan === 'ChuyenKhoan' ? 'VietQR (Sàn giữ tiền)' : 'COD (Tiền mặt)'}
                      </span>
                    </div>
                  </div>

                  {/* Nút xác nhận thanh toán chuyển khoản nếu chưa thanh toán (chỉ hiện khi đơn chưa hoàn tiền / chưa hủy / chưa đổi trả) */}
                  {selectedOrder.PhuongThucThanhToan === 'ChuyenKhoan' &&
                    selectedOrder.TrangThaiThanhToan !== 'DaThanhToan' &&
                    selectedOrder.TrangThaiThanhToan !== 'HoanTien' &&
                    selectedOrder.TrangThaiDonHang !== 'DaDoiTra' &&
                    selectedOrder.TrangThaiDonHang !== 'DaHuy' && (
                    <button
                      type="button"
                      onClick={async () => {
                        await handleConfirmPayment(selectedOrder.DonHangId);
                        setSelectedOrder((prev) => ({ ...prev, TrangThaiThanhToan: 'DaThanhToan', TrangThaiDonHang: 'DaXacNhan' }));
                      }}
                      className="w-full mt-2 py-2 px-3 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-xs transition-colors"
                    >
                      <CheckCircle size={13} />
                      <span>Xác nhận đã nhận tiền vào Sàn &amp; Duyệt đơn</span>
                    </button>
                  )}
                </div>

                {/* Khối Bảng danh sách ấn phẩm đặt mua & Tóm tắt tiền (Khắc phục hoàn toàn lỗi NaN đ) */}
                {(() => {
                  const orderItems = selectedOrder.ChiTiet || selectedOrder.chiTiet || selectedOrder.Items || selectedOrder.items || [];
                  const shippingFee = Number(selectedOrder.PhiVanChuyen || 0);
                  const orderTotal = Number(selectedOrder.TongTien || 0);
                  const bookSubtotal = Math.max(0, orderTotal - shippingFee);

                  return (
                    <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
                      <div className="p-3 bg-slate-50/80 border-b border-slate-200 flex items-center justify-between">
                        <span className="font-bold text-slate-800 flex items-center gap-1.5 text-xs">
                          <BookOpen size={14} className="text-blue-600" />
                          <span>Danh Sách Ấn Phẩm Đặt Mua ({orderItems.length})</span>
                        </span>
                        <span className="text-[11px] text-slate-500 font-medium">
                          Tổng đơn: <strong className="text-slate-900">{orderTotal.toLocaleString('vi-VN')} đ</strong>
                        </span>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="bg-slate-50 text-[11px] font-bold text-slate-600 uppercase border-b border-slate-200">
                              <th className="py-2.5 px-3">Tác phẩm</th>
                              <th className="py-2.5 px-3 text-center">SL</th>
                              <th className="py-2.5 px-3 text-right">Đơn giá</th>
                              <th className="py-2.5 px-3 text-right">Thành tiền</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {orderItems.length === 0 ? (
                              <tr>
                                <td colSpan={4} className="py-6 text-center text-slate-400 italic">
                                  Không có thông tin chi tiết sản phẩm.
                                </td>
                              </tr>
                            ) : (
                              orderItems.map((item, i) => {
                                const name = item.TenSanPham || item.tenSanPham || item.TenTruyen || 'Tác phẩm';
                                const variant = item.TenBienThe || item.tenBienThe || '';
                                const qty = Number(item.SoLuong || item.soLuong || 1);
                                const unitPrice = Number(item.DonGia ?? item.donGia ?? item.GiaMua ?? item.giaMua ?? 0)
                                  || (item.ThanhTien && qty ? Math.round(Number(item.ThanhTien) / qty) : 0);
                                const itemTotal = Number(item.ThanhTien ?? item.thanhTien ?? (unitPrice * qty) ?? 0);

                                return (
                                  <tr key={i} className="hover:bg-slate-50/50 transition-colors">
                                    <td className="py-2.5 px-3">
                                      <div className="font-semibold text-slate-900 line-clamp-1">{name}</div>
                                      {variant && <div className="text-[10px] text-slate-400">Phân loại: {variant}</div>}
                                    </td>
                                    <td className="py-2.5 px-3 text-center font-bold text-slate-700">
                                      x{qty}
                                    </td>
                                    <td className="py-2.5 px-3 text-right font-medium text-slate-600">
                                      {unitPrice.toLocaleString('vi-VN')} đ
                                    </td>
                                    <td className="py-2.5 px-3 text-right font-bold text-slate-900 font-mono">
                                      {itemTotal.toLocaleString('vi-VN')} đ
                                    </td>
                                  </tr>
                                );
                              })
                            )}
                          </tbody>
                          <tfoot>
                            <tr className="bg-slate-50/70 border-t border-slate-200 text-slate-600 text-[11px]">
                              <td colSpan={3} className="py-1.5 px-3 text-right">
                                Tiền sách:
                              </td>
                              <td className="py-1.5 px-3 text-right font-semibold text-slate-700 font-mono">
                                {bookSubtotal.toLocaleString('vi-VN')} đ
                              </td>
                            </tr>
                            <tr className="bg-slate-50/70 text-slate-600 text-[11px]">
                              <td colSpan={3} className="py-1.5 px-3 text-right">
                                Phí vận chuyển:
                              </td>
                              <td className="py-1.5 px-3 text-right font-semibold text-slate-700 font-mono">
                                +{shippingFee.toLocaleString('vi-VN')} đ
                              </td>
                            </tr>
                            <tr className="bg-slate-100/80 border-t border-slate-200 font-bold text-slate-900 text-xs">
                              <td colSpan={3} className="py-2.5 px-3 text-right font-bold uppercase text-[11px]">
                                Tổng cộng thanh toán:
                              </td>
                              <td className="py-2.5 px-3 text-right font-black text-slate-900 text-sm font-mono text-[#d96521]">
                                {orderTotal.toLocaleString('vi-VN')} đ
                              </td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    </div>
                  );
                })()}

                {/* Can thiệp khẩn cấp của Admin: Hủy đơn nếu vi phạm/khiếu nại */}
                {selectedOrder.TrangThaiDonHang !== 'DaHuy' && selectedOrder.TrangThaiDonHang !== 'HoanThanh' && selectedOrder.TrangThaiDonHang !== 'DaDoiTra' && (
                  <div className="pt-2 flex items-center justify-between">
                    <span className="text-[11px] text-slate-400 italic">Thao tác can thiệp quản trị:</span>
                    <button
                      type="button"
                      onClick={async () => {
                        const isOk = await confirm({
                          title: 'Can thiệp Hủy đơn hàng',
                          message: `Bạn có chắc chắn muốn can thiệp HỦY đơn hàng #${selectedOrder.DonHangId} này?`,
                          type: 'danger',
                          confirmText: 'Xác nhận Hủy',
                        });
                        if (isOk) {
                          handleUpdateOrderStatus(selectedOrder.DonHangId, 'DaHuy');
                          setSelectedOrder((prev) => ({ ...prev, TrangThaiDonHang: 'DaHuy' }));
                        }
                      }}
                      className="text-xs font-semibold text-rose-600 hover:text-rose-700 hover:bg-rose-50 border border-rose-200 px-3 py-1.5 rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1 shadow-2xs"
                    >
                      <X size={13} />
                      <span>Hủy đơn (Can thiệp Admin)</span>
                    </button>
                  </div>
                )}

                {/* Thông tin quyết toán doanh thu cho Shop (Chỉ hiện khi đơn hoàn thành bình thường, không trong đổi trả) */}
                {selectedOrder.TrangThaiDonHang !== 'YeuCauDoiTra' && selectedOrder.TrangThaiDonHang !== 'DaDoiTra' && (
                  <div className="bg-amber-50/70 p-4 rounded-xl border border-amber-200/80 space-y-2">
                    <div className="font-semibold text-amber-900 flex items-center justify-between text-xs">
                      <span>Quyết toán tiền đơn hàng cho Shop:</span>
                      <span className="font-bold font-mono text-slate-900 text-sm">
                        {Number(selectedOrder.SoTienQuyetToan || Math.round(Number(selectedOrder.TongTien || 0) * 0.925)).toLocaleString()} đ
                      </span>
                    </div>
                    <p className="text-[10px] text-amber-800">
                      (Đã trừ hoa hồng sàn: -{Number(Math.round(Number(selectedOrder.TongTien || 0) - Number(selectedOrder.SoTienQuyetToan || Math.round(Number(selectedOrder.TongTien || 0) * 0.925)))).toLocaleString()} đ)
                    </p>
                    <div className="text-[11px] text-slate-700 space-y-0.5 pt-1.5 border-t border-amber-200/60">
                      <div>Ngân hàng: <strong>{selectedOrder.ShopNganHang || 'Chưa cung cấp'}</strong></div>
                      <div>Số tài khoản: <strong>{selectedOrder.ShopSoTaiKhoan || 'Chưa cung cấp'}</strong></div>
                      <div>Chủ tài khoản: <strong>{selectedOrder.ShopTenChuTaiKhoan || 'Chưa cung cấp'}</strong></div>
                      <div className="pt-1">
                        Trạng thái quyết toán:{' '}
                        {selectedOrder.TrangThaiQuyetToan === 'DaQuyetToan' ? (
                          <span className="font-bold text-emerald-600">✓ Sàn đã chuyển khoản cho Shop</span>
                        ) : selectedOrder.TrangThaiQuyetToan === 'ChoQuyetToan' ? (
                          <span className="font-bold text-rose-600">⚡ Shop đã yêu cầu Sàn chuyển tiền</span>
                        ) : (
                          <span className="text-slate-500">Quyết toán trực tiếp vào ví Shop</span>
                        )}
                      </div>
                    </div>
                    {selectedOrder.TrangThaiQuyetToan === 'ChoQuyetToan' && (
                      <button
                        type="button"
                        onClick={() => handleConfirmPayout(selectedOrder)}
                        className="w-full mt-2 py-2 px-3 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-xs transition-colors"
                      >
                        <CreditCard size={13} />
                        <span>Xác nhận đã chuyển tiền quyết toán cho Shop</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* ================= CỘT PHẢI (42%): Xử lý đổi trả & Hoàn tiền (Card chuyên biệt) ================= */}
              <div className="lg:col-span-5 space-y-4">
                {(selectedOrder.DoiTraId || selectedOrder.TrangThaiDonHang === 'YeuCauDoiTra' || selectedOrder.TrangThaiDonHang === 'DaDoiTra') ? (() => {
                  const orderTotal = Number(selectedOrder.TongTien || 0);
                  const returnShipFee = Number(selectedOrder.PhiVanChuyen > 0 ? selectedOrder.PhiVanChuyen : 32000);
                  const totalRefundToBuyer = orderTotal + returnShipFee;
                  const isShopReceived = selectedOrder.TrangThaiDoiTra === 'DaNhanHang';
                  const isWaitingGoods = selectedOrder.TrangThaiDoiTra === 'ChoShopNhanHang' || selectedOrder.TrangThaiDoiTra === 'NguoiBanChapNhan' || selectedOrder.TrangThaiDoiTra === 'DangTraHang';
                  const isSellerRejected = selectedOrder.TrangThaiDoiTra === 'NguoiBanTuChoi';
                  const isRefunded = selectedOrder.TrangThaiDonHang === 'DaDoiTra' || selectedOrder.TrangThaiDoiTra === 'HoanTat' || selectedOrder.TrangThaiDoiTra === 'ChapNhanHoanTien';
                  const isRejected = selectedOrder.TrangThaiDoiTra === 'TuChoi';
                  const isPendingApproval = isSellerRejected || (!isShopReceived && !isWaitingGoods && !isRefunded && !isRejected && (selectedOrder.TrangThaiDoiTra === 'ChoDuyet' || selectedOrder.TrangThaiDoiTra === 'ChoXuLy' || selectedOrder.TrangThaiDonHang === 'YeuCauDoiTra'));

                  return (
                    <div className="bg-gradient-to-b from-emerald-50/50 via-teal-50/20 to-white rounded-xl border border-emerald-300 p-4 space-y-3.5 shadow-xs">
                      {/* Header Card Đổi Trả */}
                      <div className="flex items-center justify-between pb-2.5 border-b border-emerald-200 flex-wrap gap-2">
                        <div className="flex items-center gap-1.5 font-bold text-emerald-950 text-xs">
                          <CreditCard size={15} className="text-emerald-700 shrink-0" />
                          <span>QUY TRÌNH ĐỔI TRẢ &amp; HOÀN TIỀN</span>
                        </div>
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          isRefunded 
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' 
                            : isShopReceived
                            ? 'bg-blue-100 text-blue-800 border border-blue-300 animate-pulse'
                            : isWaitingGoods
                            ? 'bg-amber-100 text-amber-800 border border-amber-300'
                            : isSellerRejected
                            ? 'bg-purple-100 text-purple-800 border border-purple-300 animate-pulse'
                            : isRejected
                            ? 'bg-rose-100 text-rose-800 border border-rose-300'
                            : 'bg-amber-100 text-amber-800 border border-amber-300'
                        }`}>
                          {isRefunded 
                            ? '✓ Đã hoàn tất hoàn tiền' 
                            : isShopReceived 
                            ? 'Shop đã nhận sách (Chờ Admin hoàn)' 
                            : isWaitingGoods
                            ? 'Chờ khách gửi sách về Shop'
                            : isSellerRejected
                            ? 'Shop từ chối • Sàn phân xử'
                            : isRejected
                            ? 'Admin đã từ chối đổi trả'
                            : 'Chờ Shop phản hồi'}
                        </span>
                      </div>

                      {/* Lý do từ Người Mua */}
                      <div className="bg-white p-3 rounded-xl border border-slate-200 space-y-1.5 shadow-2xs">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-600">Lý do từ Người Mua:</span>
                          <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-orange-50 text-[#d96521] border border-orange-200">
                            {selectedOrder.LyDoDoiTra || 'Khách yêu cầu đổi trả'}
                          </span>
                        </div>
                        {selectedOrder.MoTaDoiTra && (
                          <div className="text-[11px] italic text-slate-700 bg-slate-50 p-2 rounded-lg border border-slate-100">
                            "{selectedOrder.MoTaDoiTra}"
                          </div>
                        )}
                      </div>

                      {/* Phản hồi từ Shop (nếu có) */}
                      {selectedOrder.PhanHoiNguoiBan && (
                        <div className="bg-purple-50/80 p-3 rounded-xl border border-purple-200 text-purple-950 space-y-1.5">
                          <div className="flex items-center justify-between font-bold text-xs">
                            <span>🏪 Phản hồi từ Người Bán:</span>
                            <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                              isSellerRejected ? 'bg-rose-100 text-rose-700 border border-rose-200' : 'bg-purple-100 text-purple-800'
                            }`}>
                              {isSellerRejected ? 'Shop đã từ chối' : 'Ghi chú Shop'}
                            </span>
                          </div>
                          <div className="italic text-slate-800 bg-white/90 p-2 rounded-lg border border-purple-100 text-[11px]">
                            "{selectedOrder.PhanHoiNguoiBan}"
                          </div>
                          {isSellerRejected && (
                            <p className="text-[10px] text-purple-800 leading-relaxed pt-0.5">
                              ℹ️ Shop đã từ chối yêu cầu. Admin xem xét bằng chứng để chấp thuận hoặc bác bỏ.
                            </p>
                          )}
                        </div>
                      )}

                      {/* Phán quyết của Ban Quản Trị nếu có */}
                      {selectedOrder.PhanHoiAdmin && (
                        <div className="bg-blue-50/80 p-2.5 rounded-xl border border-blue-200 text-blue-950 text-xs">
                          <span className="font-bold">⚖️ Phán quyết Ban Quản Trị: </span>
                          <span className="italic">"{selectedOrder.PhanHoiAdmin}"</span>
                        </div>
                      )}

                      {/* Tài khoản nhận tiền hoàn của Khách (Kèm nút Copy STK nhanh) */}
                      <div className="bg-white p-3 rounded-xl border border-emerald-200 space-y-2 shadow-2xs">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-800 text-xs">Tài khoản nhận tiền hoàn của Khách:</span>
                          {selectedOrder.NganHangHoanTien && (
                            <span className="text-[10px] text-blue-700 font-mono font-bold bg-blue-50 px-2 py-0.5 rounded border border-blue-200 uppercase">
                              {selectedOrder.NganHangHoanTien}
                            </span>
                          )}
                        </div>

                        {selectedOrder.SoTaiKhoanHoanTien ? (
                          <div className="bg-slate-50/80 p-2.5 rounded-lg border border-slate-200 space-y-1 text-xs">
                            <div className="flex items-center justify-between">
                              <span className="text-slate-500">Số tài khoản:</span>
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono text-sm font-extrabold text-slate-900 tracking-wider">
                                  {selectedOrder.SoTaiKhoanHoanTien}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleCopyAccount(selectedOrder.SoTaiKhoanHoanTien)}
                                  className="px-2 py-0.5 rounded bg-white hover:bg-slate-100 border border-slate-300 text-slate-600 hover:text-slate-900 transition-all cursor-pointer inline-flex items-center gap-1 text-[10px] font-semibold"
                                  title="Sao chép số tài khoản"
                                >
                                  {copiedAccount ? (
                                    <>
                                      <Check size={11} className="text-emerald-600" />
                                      <span className="text-emerald-600">Đã chép</span>
                                    </>
                                  ) : (
                                    <>
                                      <Copy size={11} />
                                      <span>Sao chép</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="text-slate-500">Chủ tài khoản:</span>
                              <span className="font-bold uppercase text-slate-800 font-mono">
                                {selectedOrder.TenChuTaiKhoanHoanTien}
                              </span>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="text-slate-500">Ngân hàng:</span>
                              <span className="font-semibold text-slate-800">
                                {selectedOrder.NganHangHoanTien}
                              </span>
                            </div>
                          </div>
                        ) : (
                          <p className="text-amber-800 italic text-[11px] bg-amber-50 p-2 rounded-lg border border-amber-200">
                            Khách hàng chưa cập nhật số tài khoản nhận tiền hoàn.
                          </p>
                        )}
                      </div>

                      {/* Khối Số tiền Admin cần chuyển khoản hoàn cho Khách (Nổi Bật Nhất) */}
                      <div className="bg-emerald-500/10 p-3.5 rounded-xl border-2 border-emerald-400 space-y-2">
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="text-[11px] font-bold text-emerald-950 uppercase tracking-wider">
                              Số tiền Admin cần chuyển khoản:
                            </div>
                            <div className="text-[11px] text-emerald-700 mt-0.5">
                              Tiền hàng ({orderTotal.toLocaleString('vi-VN')}đ) + Ship hoàn ({returnShipFee.toLocaleString('vi-VN')}đ)
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-xl font-black text-emerald-800 font-mono tracking-tight">
                              {totalRefundToBuyer.toLocaleString('vi-VN')} đ
                            </div>
                          </div>
                        </div>
                        <p className="text-[10px] text-slate-500 italic pt-1 border-t border-emerald-200/80">
                          ℹ️ Tự động khấu trừ đúng {totalRefundToBuyer.toLocaleString('vi-VN')}đ vào Ví tiền của Shop ({selectedOrder.TenCuaHang}) và miễn thu hoa hồng 100%.
                        </p>
                      </div>

                      {/* Hướng dẫn theo từng trạng thái */}
                      {isWaitingGoods && (
                        <div className="bg-amber-50 p-2.5 rounded-xl border border-amber-200 text-amber-900 text-xs flex items-center gap-2">
                          <Package size={16} className="text-amber-600 shrink-0" />
                          <span className="text-[11px] leading-snug">
                            Yêu cầu đổi trả đã được chấp thuận. Khách hàng đang gửi sách về địa chỉ kho Shop.
                          </span>
                        </div>
                      )}

                      {isShopReceived && (
                        <div className="bg-blue-50 p-2.5 rounded-xl border border-blue-200 text-blue-900 text-xs flex items-center gap-2">
                          <CheckCircle size={16} className="text-blue-600 shrink-0" />
                          <span className="text-[11px] leading-snug">
                            Shop đã nhận sách hoàn tại kho. Ban Quản Trị vui lòng chuyển khoản đúng <strong>{totalRefundToBuyer.toLocaleString('vi-VN')}đ</strong> cho khách.
                          </span>
                        </div>
                      )}

                      {/* CỤM NÚT HÀNH ĐỘNG (ACTION BAR) CHUẨN UI/UX */}
                      <div className="space-y-2 pt-1 border-t border-slate-100">
                        {/* Trường hợp 1: Chờ Admin trọng tài / duyệt (Shop từ chối hoặc chờ duyệt) */}
                        {isPendingApproval && !isRefunded && (
                          <div className="space-y-2">
                            <button
                              type="button"
                              onClick={async () => {
                                const targetDoiTraId = selectedOrder.DoiTraId;
                                if (!targetDoiTraId) {
                                  showToast('Không tìm thấy mã yêu cầu đổi trả của đơn hàng này.', 'warning');
                                  return;
                                }
                                const note = await promptText({
                                  title: 'Căn cứ phán quyết chấp thuận đổi trả',
                                  message: 'Nội dung này sẽ được gửi thông báo đến Khách hàng và Shop:',
                                  defaultValue: 'Ban Quản Trị chấp thuận cho phép đổi trả. Khách hàng vui lòng đóng gói sách gửi trả về địa chỉ Shop.',
                                  confirmText: 'Chấp thuận đổi trả',
                                  required: true,
                                });
                                if (note === null) return;
                                try {
                                  const res = await adminApi.decideReturn(targetDoiTraId, 'ChoShopNhanHang', note);
                                  if (res.success) {
                                    showToast('Đã chấp thuận đổi trả! Đơn hàng đã được nhả về cho Shop để tiếp tục tiến trình.');
                                    loadData();
                                    setSelectedOrder((prev) => ({
                                      ...prev,
                                      TrangThaiDoiTra: 'ChoShopNhanHang',
                                      PhanHoiAdmin: note,
                                    }));
                                  } else {
                                    showToast(res.message || 'Lỗi khi duyệt đổi trả', 'error');
                                  }
                                } catch (err) {
                                  showToast(err.message || 'Lỗi kết nối', 'error');
                                }
                              }}
                              className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-sm hover:shadow transition-all cursor-pointer"
                            >
                              <CheckCircle size={15} />
                              <span>Chấp Thuận Cho Đổi Trả (Duyệt Cho Khách Gửi Sách Về Shop)</span>
                            </button>

                            <div className="grid grid-cols-2 gap-2">
                              <button
                                type="button"
                                onClick={async () => {
                                  const targetDoiTraId = selectedOrder.DoiTraId;
                                  if (!targetDoiTraId) {
                                    showToast('Không tìm thấy mã yêu cầu đổi trả của đơn hàng này.', 'warning');
                                    return;
                                  }
                                  const note = await promptText({
                                    title: 'Lý do từ chối yêu cầu đổi trả',
                                    message: 'Nhập lý do từ chối yêu cầu đổi trả (bảo vệ quyền lợi Shop):',
                                    defaultValue: 'Ban Quản Trị từ chối yêu cầu đổi trả do sản phẩm không thuộc diện bảo hành đổi trả.',
                                    confirmText: 'Từ chối đổi trả',
                                    required: true,
                                  });
                                  if (note === null) return;
                                  try {
                                    const res = await adminApi.decideReturn(targetDoiTraId, 'TuChoi', note);
                                    if (res.success) {
                                      showToast('Đã từ chối đổi trả! Đơn hàng giữ nguyên trạng thái Hoàn thành và mở khóa ký quỹ cho Shop.');
                                      loadData();
                                      setSelectedOrder((prev) => ({
                                        ...prev,
                                        TrangThaiDonHang: 'HoanThanh',
                                        TrangThaiDoiTra: 'TuChoi',
                                        PhanHoiAdmin: note,
                                      }));
                                    } else {
                                      showToast(res.message || 'Lỗi khi từ chối', 'error');
                                    }
                                  } catch (err) {
                                    showToast(err.message || 'Lỗi kết nối', 'error');
                                  }
                                }}
                                className="py-2 px-3 bg-white hover:bg-rose-50 text-rose-700 border border-rose-300 font-semibold rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-all"
                                title="Từ chối yêu cầu đổi trả để bảo vệ doanh thu cho Shop"
                              >
                                <XCircle size={14} />
                                <span>Từ Chối Đổi Trả</span>
                              </button>

                              <button
                                type="button"
                                onClick={async () => {
                                  const targetDoiTraId = selectedOrder.DoiTraId;
                                  if (!targetDoiTraId) {
                                    showToast('Không tìm thấy mã yêu cầu đổi trả của đơn hàng này.', 'warning');
                                    return;
                                  }
                                  const isOk = await confirm({
                                    title: 'Đặc cách hoàn tiền ngay cho khách',
                                    message: `Xác nhận Admin tự chuyển khoản ${totalRefundToBuyer.toLocaleString('vi-VN')}đ cho khách mà không cần chờ gửi hàng về Shop?\n(Hệ thống sẽ trừ ví Shop đúng ${totalRefundToBuyer.toLocaleString('vi-VN')}đ).`,
                                    type: 'warning',
                                    confirmText: 'Đặc cách hoàn tiền',
                                  });
                                  if (!isOk) return;

                                  try {
                                    const note = `Admin đặc cách duyệt hoàn tiền ngay ${totalRefundToBuyer.toLocaleString('vi-VN')}đ cho người mua.`;
                                    const res = await adminApi.decideReturn(targetDoiTraId, 'ChapNhanHoanTien', note);
                                    if (res.success) {
                                      showToast(`Đã đặc cách hoàn tiền ${totalRefundToBuyer.toLocaleString('vi-VN')}đ cho khách thành công!`);
                                      loadData();
                                      setSelectedOrder((prev) => ({ ...prev, TrangThaiDonHang: 'DaDoiTra', TrangThaiDoiTra: 'HoanTat' }));
                                    } else {
                                      showToast(res.message || 'Lỗi khi hoàn tiền', 'error');
                                    }
                                  } catch (err) {
                                    showToast(err.message || 'Lỗi kết nối', 'error');
                                  }
                                }}
                                className="py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-all"
                                title="Chỉ dùng khi đặc cách hoàn tiền ngay mà không cần thu hồi sách"
                              >
                                <Zap size={14} className="text-amber-500" />
                                <span>Đặc cách hoàn tiền ngay</span>
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Trường hợp 2: Đang chờ Shop nhận hàng hoàn */}
                        {isWaitingGoods && !isRefunded && (
                          <button
                            type="button"
                            onClick={async () => {
                              const targetDoiTraId = selectedOrder.DoiTraId;
                              if (!targetDoiTraId) {
                                showToast('Không tìm thấy mã yêu cầu đổi trả của đơn hàng này.', 'warning');
                                return;
                              }
                              const isOk = await confirm({
                                title: 'Admin xác nhận thay Shop đã nhận hàng',
                                message: `Xác nhận Admin xác nhận thay: Sách hoàn đã về tới kho của Shop (${selectedOrder.TenCuaHang})?`,
                                type: 'info',
                                confirmText: 'Xác nhận đã nhận sách',
                              });
                              if (!isOk) return;

                              try {
                                const res = await adminApi.confirmReturnReceived(targetDoiTraId, 'Admin xác nhận sách hoàn đã về tới kho Shop.');
                                if (res.success) {
                                  showToast('Đã xác nhận nhận lại sách hoàn thành công! Đã chuyển sang bước Chờ Admin chuyển khoản.');
                                  loadData();
                                  setSelectedOrder((prev) => ({ ...prev, TrangThaiDoiTra: 'DaNhanHang' }));
                                } else {
                                  showToast(res.message || 'Lỗi xác nhận', 'error');
                                }
                              } catch (err) {
                                showToast(err.message || 'Lỗi kết nối', 'error');
                              }
                            }}
                            className="w-full py-2.5 px-4 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-all"
                          >
                            <Package size={15} />
                            <span>Admin Xác Nhận Thay: Shop Đã Nhận Sách Hoàn Tại Kho</span>
                          </button>
                        )}

                        {/* Trường hợp 3: Shop ĐÃ NHẬN SÁCH HOÀN -> Nút chuyển khoản hoàn tiền sáng lên */}
                        {(isShopReceived || (!isRefunded && !isPendingApproval && !isWaitingGoods && !isRejected)) && (
                          <button
                            type="button"
                            onClick={async () => {
                              const targetDoiTraId = selectedOrder.DoiTraId;
                              if (!targetDoiTraId) {
                                showToast('Không tìm thấy mã yêu cầu đổi trả của đơn hàng này. Vui lòng mở trang Đổi Trả / Khiếu Nại để xử lý.', 'warning');
                                return;
                              }
                              const isOk = await confirm({
                                title: 'Xác nhận đã chuyển khoản hoàn tiền',
                                message: `Xác nhận Admin đã tự chuyển khoản ${totalRefundToBuyer.toLocaleString('vi-VN')}đ cho người mua (${selectedOrder.NganHangHoanTien || 'N/A'} - ${selectedOrder.SoTaiKhoanHoanTien || 'N/A'})?\nHệ thống sẽ tự động trừ ví Shop đúng ${totalRefundToBuyer.toLocaleString('vi-VN')}đ và miễn thu hoa hồng.`,
                                type: 'warning',
                                confirmText: 'Đã chuyển hoàn tiền',
                              });
                              if (!isOk) return;

                              try {
                                const note = `Admin đã tự chuyển khoản hoàn tiền ${totalRefundToBuyer.toLocaleString('vi-VN')}đ (gồm tiền hàng & ship lúc đầu ${orderTotal.toLocaleString('vi-VN')}đ + ship lấy sách hoàn ${returnShipFee.toLocaleString('vi-VN')}đ) cho người mua vào STK: ${selectedOrder.NganHangHoanTien} - ${selectedOrder.SoTaiKhoanHoanTien} (${selectedOrder.TenChuTaiKhoanHoanTien}).`;
                                const res = await adminApi.decideReturn(targetDoiTraId, 'ChapNhanHoanTien', note);
                                if (res.success) {
                                  showToast(`Đã xác nhận hoàn tiền ${totalRefundToBuyer.toLocaleString('vi-VN')}đ cho khách thành công!`);
                                  loadData();
                                  setSelectedOrder((prev) => ({ ...prev, TrangThaiDonHang: 'DaDoiTra', TrangThaiDoiTra: 'HoanTat' }));
                                } else {
                                  showToast(res.message || 'Lỗi khi hoàn tiền', 'error');
                                }
                              } catch (err) {
                                showToast(err.message || 'Lỗi kết nối', 'error');
                              }
                            }}
                            className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 shadow-md ring-2 ring-emerald-300 ring-offset-1 cursor-pointer transition-all"
                          >
                            <CheckCircle size={15} />
                            <span>Xác Nhận Đã Chuyển Khoản Hoàn Tiền Cho Người Mua ({totalRefundToBuyer.toLocaleString('vi-VN')}đ)</span>
                          </button>
                        )}

                        {/* Trường hợp 4: Đã hoàn tất */}
                        {isRefunded && (
                          <div className="py-2.5 px-3 bg-emerald-50 text-emerald-800 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border border-emerald-200">
                            <CheckCircle size={15} className="text-emerald-600" />
                            <span>Đã Hoàn Tất Quy Trình Hoàn Tiền 100% Cho Người Mua</span>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })() : (
                  /* Khi đơn không có đổi trả: Hiển thị tiến trình & thông tin bảo vệ sàn */
                  <div className="bg-slate-50/80 p-4 rounded-xl border border-slate-200 space-y-3">
                    <div className="font-bold text-slate-800 flex items-center gap-1.5 text-xs pb-2 border-b border-slate-200">
                      <Truck size={14} className="text-blue-600" />
                      <span>Tiến Trình Đơn Hàng &amp; Dòng Tiền</span>
                    </div>

                    <div className="space-y-2 text-xs">
                      <div className="flex justify-between items-center">
                        <span className="text-slate-500">Mã đơn hàng:</span>
                        <span className="font-mono font-bold text-slate-900">#{selectedOrder.DonHangId}</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-slate-500">Trạng thái vận chuyển:</span>
                        <span className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${getOrderStatusBadge(selectedOrder.TrangThaiDonHang).className}`}>
                          {getOrderStatusBadge(selectedOrder.TrangThaiDonHang).label}
                        </span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-slate-500">Thanh toán:</span>
                        <span className="font-semibold text-slate-800">
                          {selectedOrder.PhuongThucThanhToan === 'ChuyenKhoan' ? 'VietQR Online' : 'COD Tiền mặt'}
                        </span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-slate-500">Trạng thái thanh toán:</span>
                        <span className={`font-bold ${
                          selectedOrder.TrangThaiThanhToan === 'DaThanhToan' 
                            ? 'text-emerald-600' 
                            : (selectedOrder.TrangThaiThanhToan === 'HoanTien' || selectedOrder.TrangThaiDonHang === 'DaDoiTra')
                            ? 'text-teal-600'
                            : selectedOrder.TrangThaiDonHang === 'DaHuy'
                            ? 'text-slate-500'
                            : 'text-amber-600'
                        }`}>
                          {selectedOrder.TrangThaiThanhToan === 'DaThanhToan' 
                            ? '✓ Đã thanh toán' 
                            : (selectedOrder.TrangThaiThanhToan === 'HoanTien' || selectedOrder.TrangThaiDonHang === 'DaDoiTra')
                            ? '✓ Đã hoàn tiền'
                            : selectedOrder.TrangThaiDonHang === 'DaHuy'
                            ? 'Đã hủy'
                            : 'Chờ xác nhận'}
                        </span>
                      </div>
                    </div>

                    <div className="p-3 bg-white rounded-lg border border-slate-200 text-[11px] text-slate-500 space-y-1">
                      <div className="font-semibold text-slate-700 flex items-center gap-1">
                        <CheckCircle size={12} className="text-emerald-600" />
                        <span>Chính sách sàn Bookora:</span>
                      </div>
                      <p>
                        Đơn hàng thanh toán online hoặc COD được cập nhật dòng tiền minh bạch, tự động bảo vệ quyền lợi giữa Độc giả và Gian hàng.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Hộp thoại Xem Trước & In Báo Cáo Doanh Thu Chuẩn A4 */}
      {showPrintModal && (
        <div className="fixed inset-0 bg-slate-900/70 flex items-center justify-center z-50 p-4 overflow-y-auto print:p-0 print:bg-white print:static">
          <style>{`
            @media print {
              body * {
                visibility: hidden !important;
              }
              #bookora-printable-report, #bookora-printable-report * {
                visibility: visible !important;
              }
              #bookora-printable-report {
                position: absolute !important;
                left: 0 !important;
                top: 0 !important;
                width: 100% !important;
                margin: 0 !important;
                padding: 24px !important;
                background: white !important;
                z-index: 999999 !important;
                box-shadow: none !important;
                border: none !important;
              }
            }
          `}</style>
          <div className="bg-white rounded-xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden print:shadow-none print:border-none print:max-h-none print:w-full">
            {/* Thanh điều khiển trên cùng của cửa sổ in */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 bg-slate-900 text-white print:hidden">
              <div className="flex items-center gap-2.5">
                <Printer size={18} className="text-orange-500" />
                <div>
                  <h3 className="text-sm font-semibold">
                    Bản Xem Trước &amp; In Báo Cáo Doanh Thu Toàn Sàn Bookora
                  </h3>
                  <p className="text-[11px] text-slate-300">
                    Kỳ báo cáo:{' '}
                    {exportPeriod === 'month'
                      ? `Tháng ${exportMonth}/${exportYear}`
                      : exportPeriod === 'quarter'
                      ? `Theo Quý - Năm ${exportYear}`
                      : `Cả Năm ${exportYear}`}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={executeBrowserPrint}
                  className="px-3.5 py-2 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer shadow-sm"
                >
                  <Printer size={14} />
                  <span>In Ngay / Lưu PDF</span>
                </button>
                <button
                  type="button"
                  onClick={handleExport12MonthsExcel}
                  className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer shadow-sm"
                >
                  <FileSpreadsheet size={14} />
                  <span>Xuất File Excel (.xls)</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportCSV}
                  className="px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Download size={14} />
                  <span>Tải CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowPrintModal(false)}
                  className="p-2 rounded-lg text-slate-300 hover:text-white cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Nội dung trang giấy A4 chuẩn bị in */}
            <div
              id="bookora-printable-report"
              className="p-8 overflow-y-auto space-y-6 text-xs text-[#133146] bg-white"
            >
              <div className="flex justify-between items-start border-b-2 border-[#ef7a34] pb-4">
                <div>
                  <div className="text-base font-black text-[#133146]">
                    HỆ THỐNG SÀN THƯƠNG MẠI ĐIỆN TỬ TRUYỆN TRANH BOOKORA
                  </div>
                  <div className="text-xs text-slate-600">
                    Đơn vị quản lý: Ban Quản Trị Trung Tâm Bookora Marketplace
                  </div>
                  <div className="text-xs text-slate-600">
                    Ngày lập báo cáo: {new Date().toLocaleDateString('vi-VN')}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-sm font-bold text-[#d96521]">
                    MẪU BÁO CÁO QUẢN TRỊ
                  </div>
                  <div className="text-xs text-slate-500">
                    Kỳ:{' '}
                    {exportPeriod === 'month'
                      ? `Tháng ${exportMonth}/${exportYear}`
                      : exportPeriod === 'quarter'
                      ? `Quý - Năm ${exportYear}`
                      : `Năm ${exportYear}`}
                  </div>
                </div>
              </div>

              <div className="text-center py-2">
                <h1 className="text-lg font-black text-[#133146] uppercase">
                  BÁO CÁO THỐNG KÊ DOANH THU, SỐ ĐƠN HÀNG &amp; HOẠT ĐỘNG SÀN BOOKORA
                </h1>
                <p className="text-xs text-slate-600 mt-1">
                  Phạm vi cửa hàng:{' '}
                  {exportShop === 'all'
                    ? 'Tất cả cửa hàng trên toàn hệ thống'
                    : shops.find((s) => String(s.CuaHangId) === String(exportShop))
                        ?.TenCuaHang}{' '}
                  | Trạng thái thanh toán: {exportStatus === 'all' ? 'Tất cả' : exportStatus}
                </p>
              </div>

              {/* Phần I: Bảng Doanh thu và Số đơn hàng 12 tháng */}
              <div>
                <h2 className="text-sm font-bold text-[#133146] mb-2">
                  I. Bảng Thống Kê Doanh Thu &amp; Số Đơn Hàng 12 Tháng ({chartYear})
                </h2>
                <table className="w-full border-collapse border border-slate-300 text-xs">
                  <thead>
                    <tr className="bg-[#fff7f0] text-[#133146]">
                      <th className="border border-slate-300 py-2 px-3 text-center">Tháng</th>
                      <th className="border border-slate-300 py-2 px-3 text-right">
                        Số Đơn Hàng (Đơn)
                      </th>
                      <th className="border border-slate-300 py-2 px-3 text-right">
                        Doanh Thu (VNĐ)
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {full12Months.map((m, index) => (
                      <tr key={index}>
                        <td className="border border-slate-300 py-1.5 px-3 text-center font-bold">
                          {m.month}/{chartYear}
                        </td>
                        <td className="border border-slate-300 py-1.5 px-3 text-right">
                          {m.orders} đơn
                        </td>
                        <td className="border border-slate-300 py-1.5 px-3 text-right font-semibold text-[#d96521]">
                          {m.revenue.toLocaleString()} đ
                        </td>
                      </tr>
                    ))}
                    <tr className="bg-orange-50 font-black">
                      <td className="border border-slate-300 py-2 px-3 text-center">
                        TỔNG CỘNG
                      </td>
                      <td className="border border-slate-300 py-2 px-3 text-right">
                        {total12MonthOrders} đơn
                      </td>
                      <td className="border border-slate-300 py-2 px-3 text-right text-[#d96521]">
                        {total12MonthRevenue.toLocaleString()} đ
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Phần II: Danh sách đơn hàng theo bộ lọc */}
              <div>
                <h2 className="text-sm font-bold text-[#133146] mb-2">
                  II. Danh Sách Chi Tiết Đơn Hàng Trong Kỳ ({reportOrders.length} đơn)
                </h2>
                <table className="w-full border-collapse border border-slate-300 text-xs">
                  <thead>
                    <tr className="bg-[#fff7f0] text-[#133146]">
                      <th className="border border-slate-300 py-2 px-3">Mã Đơn</th>
                      <th className="border border-slate-300 py-2 px-3">Người Nhận</th>
                      <th className="border border-slate-300 py-2 px-3">Cửa Hàng</th>
                      <th className="border border-slate-300 py-2 px-3">Ngày Đặt</th>
                      <th className="border border-slate-300 py-2 px-3">Trạng Thái</th>
                      <th className="border border-slate-300 py-2 px-3 text-right">
                        Tổng Tiền (VNĐ)
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {reportOrders.map((o) => (
                      <tr key={o.DonHangId}>
                        <td className="border border-slate-300 py-1.5 px-3 font-bold">
                          #{o.DonHangId}
                        </td>
                        <td className="border border-slate-300 py-1.5 px-3">
                          {o.TenNguoiNhan}
                        </td>
                        <td className="border border-slate-300 py-1.5 px-3">
                          {o.TenCuaHang}
                        </td>
                        <td className="border border-slate-300 py-1.5 px-3">{formatDateTime(o.NgayDat)}</td>
                        <td className="border border-slate-300 py-1.5 px-3">
                          {getOrderStatusBadge(o.TrangThaiDonHang).label}
                        </td>
                        <td className="border border-slate-300 py-1.5 px-3 text-right font-bold text-[#d96521]">
                          {Number(o.TongTien || 0).toLocaleString()} đ
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-2 pt-4 text-center text-xs">
                <div>
                  <div className="font-bold">NGƯỜI LẬP BÁO CÁO</div>
                  <div className="text-slate-400 italic mt-1">(Ký và ghi rõ họ tên)</div>
                  <div className="mt-12 font-bold">Kế Toán Vận Hành Sàn</div>
                </div>
                <div>
                  <div className="font-bold">XÁC NHẬN CỦA QUẢN TRỊ VIÊN (ADMIN)</div>
                  <div className="text-slate-400 italic mt-1">(Ký tên và đóng dấu)</div>
                  <div className="mt-12 font-bold text-[#d96521]">
                    Ban Quản Trị Hệ Thống Bookora
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Dashboard;
