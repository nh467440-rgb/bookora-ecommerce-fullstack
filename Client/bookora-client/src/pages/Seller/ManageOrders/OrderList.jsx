import React, { useState, useEffect } from 'react';
import { useAuth } from '../../../contexts/AuthContext.jsx';
import { useToast } from '../../../contexts/ToastContext.jsx';
import { useConfirm } from '../../../contexts/ModalContext.jsx';
import sellerApi from '../../../services/sellerApi.js';
import { 
  Search, 
  CheckCircle2, 
  Truck, 
  RotateCcw, 
  Eye, 
  Clock, 
  X, 
  Check, 
  FileText, 
  MapPin, 
  Phone, 
  User, 
  Package,
  PackageCheck,
  RefreshCw,
  Loader2,
  AlertCircle,
  DollarSign,
  CreditCard,
  Building,
  Printer
} from 'lucide-react';

export default function OrderList() {
  const { user } = useAuth();
  const userId = user?.NguoiDungId || 2;

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState(() => {
    try {
      const saved = localStorage.getItem('sellerOrderFilter');
      if (saved) {
        localStorage.removeItem('sellerOrderFilter');
        return saved;
      }
    } catch (e) {}
    return 'ALL';
  });
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [actionLoadingId, setActionLoadingId] = useState(null);
  const { showToast } = useToast();
  const { confirm } = useConfirm();

  // Trạng thái modal Xử lý Đổi trả / Khiếu nại 3 bên (Buyer - Seller - Admin)
  const [returnsList, setReturnsList] = useState([]);
  const [returnModalTicket, setReturnModalTicket] = useState(null);
  const [sellerReturnResponseText, setSellerReturnResponseText] = useState('');
  const [submittingReturnResponse, setSubmittingReturnResponse] = useState(false);
  const [confirmingReturnLoading, setConfirmingReturnLoading] = useState(false);
  const [confirmReceivedNote, setConfirmReceivedNote] = useState('');

  // Trạng thái modal Yêu cầu Sàn chuyển tiền (quyết toán sau 3 ngày)
  const [commissionRate, setCommissionRate] = useState(7.5);
  const [payoutModalOrder, setPayoutModalOrder] = useState(null);
  const [payoutBank, setPayoutBank] = useState('');
  const [payoutAccount, setPayoutAccount] = useState('');
  const [payoutAccountName, setPayoutAccountName] = useState('');
  const [payoutSubmitting, setPayoutSubmitting] = useState(false);

  const loadOrders = async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const data = await sellerApi.getOrders();
      if (Array.isArray(data)) {
        setOrders(data);
      } else if (data && Array.isArray(data.data)) {
        setOrders(data.data);
      }

      try {
        const returnsRes = await sellerApi.getReturns().catch(() => null);
        const rData = returnsRes?.data || returnsRes?.Data || returnsRes;
        if (Array.isArray(rData)) {
          setReturnsList(rData);
        }
      } catch (e) {
        console.error('Lỗi khi tải danh sách đổi trả của shop:', e);
      }

      try {
        const walletRes = await sellerApi.getWallet().catch(() => null);
        const wData = walletRes?.data || walletRes?.Data || walletRes;
        if (wData?.hoaHongSanPercent) {
          setCommissionRate(Number(wData.hoaHongSanPercent));
        }
      } catch (e) {
        // Fallback default 7.5%
      }
    } catch (err) {
      console.error('Lỗi khi tải đơn hàng:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadOrders();
  }, [userId]);

  // Tính toán thời gian 3 ngày sau khi giao hàng thành công
  const getDeliveryElapsedInfo = (order) => {
    const deliveryDateStr = order.NgayGiaoHang || order.NgayCapNhat || order.NgayDat;
    if (!deliveryDateStr) return { isReady: false, hoursLeft: 72, daysLeft: 3 };

    const deliveryTime = new Date(deliveryDateStr).getTime();
    const now = Date.now();
    const threeDaysMs = 3 * 24 * 60 * 60 * 1000;
    const elapsedMs = now - deliveryTime;
    const remainingMs = threeDaysMs - elapsedMs;

    if (remainingMs <= 0) {
      return { isReady: true, hoursLeft: 0, daysLeft: 0 };
    } else {
      const hoursLeft = Math.ceil(remainingMs / (1000 * 60 * 60));
      const daysLeft = Math.ceil(remainingMs / (1000 * 60 * 60 * 24));
      return { isReady: false, hoursLeft, daysLeft };
    }
  };

  const handleOpenPayoutModal = (order) => {
    setPayoutModalOrder(order);
    setPayoutBank(order.ShopNganHang || '');
    setPayoutAccount(order.ShopSoTaiKhoan || '');
    setPayoutAccountName(order.ShopTenChuTaiKhoan || '');
  };

  const handleConfirmRequestPayout = async () => {
    if (!payoutBank.trim() || !payoutAccount.trim() || !payoutAccountName.trim()) {
      showToast('Vui lòng điền đầy đủ Tên Ngân Hàng, Số Tài Khoản và Tên Chủ Tài Khoản để Sàn chuyển tiền!', 'warning');
      return;
    }
    setPayoutSubmitting(true);
    try {
      await sellerApi.requestPayout(payoutModalOrder.DonHangId, {
        nganHang: payoutBank.trim(),
        soTaiKhoan: payoutAccount.trim(),
        tenChuTaiKhoan: payoutAccountName.trim().toUpperCase()
      });
      showToast('Đã gửi yêu cầu Sàn chuyển tiền quyết toán thành công! Vui lòng chờ Admin xử lý.');
      setPayoutModalOrder(null);
      loadOrders(true);
    } catch (err) {
      showToast(err.message || 'Lỗi khi gửi yêu cầu quyết toán', 'error');
    } finally {
      setPayoutSubmitting(false);
    }
  };

  const handleUpdateStatus = async (orderId, newStatus, label) => {
    setActionLoadingId(orderId);
    try {
      await sellerApi.updateOrderStatus(orderId, newStatus);
      showToast(`Đã chuyển đơn hàng #BK${orderId} sang trạng thái: ${label}`);
      loadOrders(true);
      if (selectedOrder?.DonHangId === orderId) {
        setSelectedOrder(prev => ({ ...prev, TrangThaiDonHang: newStatus }));
      }
    } catch (err) {
      showToast(`Không thể cập nhật trạng thái đơn: ${err.message}`, 'error');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleRespondReturn = async (action) => {
    if (!returnModalTicket) return;
    if (!sellerReturnResponseText.trim()) {
      showToast('Vui lòng nhập nội dung phản hồi gửi đến Người Mua và Ban Quản Trị Sàn.', 'warning');
      return;
    }
    setSubmittingReturnResponse(true);
    try {
      await sellerApi.respondReturn(returnModalTicket.DoiTraId, {
        action: action, // 'ChapNhan' or 'TuChoi'
        phanHoi: sellerReturnResponseText.trim()
      });
      showToast(action === 'ChapNhan' 
        ? 'Đã chấp nhận yêu cầu đổi trả! Đã gửi thông báo hướng dẫn gửi sách hoàn về Shop.'
        : 'Đã từ chối yêu cầu đổi trả! Hồ sơ khiếu nại đã chuyển lên Ban Quản Trị Sàn Bookora để phân xử.');
      setReturnModalTicket(null);
      setSellerReturnResponseText('');
      loadOrders(true);
    } catch (err) {
      showToast(err.message || 'Lỗi khi gửi phản hồi đổi trả', 'error');
    } finally {
      setSubmittingReturnResponse(false);
    }
  };

  const handleConfirmReturnReceived = async (ticketId) => {
    const isOk = await confirm({
      title: 'Xác nhận đã nhận lại sách hoàn về kho',
      message: 'Shop xác nhận đã nhận lại sách hoàn về kho?\nHệ thống sẽ gửi yêu cầu đến Admin để tự chuyển khoản hoàn trả cho người mua (gồm tiền hàng + tiền ship lúc đầu chưa trừ hoa hồng + thêm tiền ship lấy sách hoàn).\nLúc này số dư ví của Shop sẽ bị trừ đúng số tiền này và tồn kho sách sẽ được khôi phục.',
      type: 'warning',
      confirmText: 'Xác nhận nhận sách',
    });
    if (!isOk) return;

    setConfirmingReturnLoading(true);
    try {
      await sellerApi.confirmReturnReceived(ticketId, { ghiChu: confirmReceivedNote.trim() });
      showToast('Đã xác nhận nhận hàng hoàn về kho! Đã chuyển thông tin tới Admin để tự chuyển khoản hoàn tiền cho người mua.');
      setReturnModalTicket(null);
      setConfirmReceivedNote('');
      loadOrders(true);
    } catch (err) {
      showToast(`Không thể xác nhận nhận hàng: ${err.message || err}`, 'error');
    } finally {
      setConfirmingReturnLoading(false);
    }
  };

  const handleConfirmReturnedStock = async (orderId) => {
    const isOk = await confirm({
      title: 'Xác nhận nhận kiện hàng hoàn',
      message: `Xác nhận Shop đã nhận lại kiện hàng bưu cục gửi hoàn đơn #BK${orderId}?\nHệ thống sẽ tự động khôi phục số lượng tồn kho cho các sản phẩm trong đơn.`,
      type: 'info',
      confirmText: 'Xác nhận nhận lại hàng',
    });
    if (!isOk) return;

    setActionLoadingId(orderId);
    try {
      const res = await sellerApi.confirmReturnedStock(orderId);
      showToast(res?.message || 'Đã xác nhận nhận lại hàng và hoàn tồn kho thành công!');
      loadOrders(true);
      if (selectedOrder?.DonHangId === orderId) {
        setSelectedOrder(prev => ({
          ...prev,
          GhiChu: (prev?.GhiChu || '').replace('[Chờ người bán xác nhận nhận lại hàng để hoàn tồn kho]', '[Đã nhận lại hàng và hoàn tồn kho]')
        }));
      }
    } catch (err) {
      showToast(`Không thể xác nhận nhận hàng hoàn: ${err.message || err}`, 'error');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handlePrintOrder = (order) => {
    setSelectedOrder(order);
    showToast(`Đang mở phiếu in cho đơn hàng #BK${order.DonHangId}...`);
    setTimeout(() => {
      window.print();
    }, 400);
  };

  const formatCurrency = (val) => {
    return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(val || 0);
  };

  const filteredOrders = orders.filter((o) => {
    const term = searchTerm.toLowerCase();
    const matchesSearch = 
      String(o.DonHangId).includes(term) ||
      (o.TenNguoiNhan || '').toLowerCase().includes(term) ||
      (o.SoDienThoaiNhan || '').includes(term) ||
      (o.DiaChiGiaoHang || '').toLowerCase().includes(term);

    const matchesStatus = statusFilter === 'ALL' || 
      (statusFilter === 'DangChuanBi' ? ['DangChuanBi', 'DangXuLy', 'DaXacNhan'].includes(o.TrangThaiDonHang) : 
       statusFilter === 'YeuCauDoiTra' ? ['YeuCauDoiTra', 'DaDoiTra'].includes(o.TrangThaiDonHang) : 
       o.TrangThaiDonHang === statusFilter);
    return matchesSearch && matchesStatus;
  });

  const getStatusBadge = (status, returnStatus) => {
    switch (status) {
      case 'ChoXacNhan':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded-lg bg-yellow-100 text-yellow-800 border border-yellow-200">
            <Clock className="w-3.5 h-3.5 text-yellow-700" />
            <span>Chờ xác nhận</span>
          </span>
        );
      case 'DaXacNhan':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded-lg bg-blue-100 text-blue-700 border border-blue-200">
            <Check className="w-3.5 h-3.5 text-blue-600" />
            <span>Đã xác nhận</span>
          </span>
        );
      case 'DangChuanBi':
      case 'DangXuLy':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded-lg bg-blue-100 text-blue-700 border border-blue-200">
            <Package className="w-3.5 h-3.5 text-blue-600" />
            <span>Đang chuẩn bị</span>
          </span>
        );
      case 'DangGiao':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded-lg bg-blue-100 text-blue-700 border border-blue-200">
            <Truck className="w-3.5 h-3.5 text-blue-600" />
            <span>Đang giao hàng</span>
          </span>
        );
      case 'HoanThanh':
      case 'DaGiao':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded-lg bg-emerald-100 text-emerald-800 border border-emerald-200">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            <span>Giao thành công</span>
          </span>
        );
      case 'YeuCauDoiTra':
        if (returnStatus === 'NguoiBanTuChoi') {
          return (
            <span className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-bold rounded-lg bg-purple-100 text-purple-800 border border-purple-200">
              <span>Shop từ chối - Chờ Sàn</span>
            </span>
          );
        } else if (returnStatus === 'NguoiBanChapNhan' || returnStatus === 'ChoShopNhanHang') {
          return (
            <span className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-bold rounded-lg bg-amber-100 text-amber-800 border border-amber-200">
              <Package className="w-3.5 h-3.5 text-amber-600" />
              <span>Chờ nhận hàng hoàn</span>
            </span>
          );
        } else if (returnStatus === 'DaNhanHang') {
          return (
            <span className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-bold rounded-lg bg-blue-100 text-blue-800 border border-blue-200">
              <Package className="w-3.5 h-3.5 text-blue-600" />
              <span>Đã nhận sách (Chờ Sàn)</span>
            </span>
          );
        } else if (returnStatus === 'HoanTat' || returnStatus === 'ChapNhanHoanTien') {
          return (
            <span className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-bold rounded-lg bg-emerald-100 text-emerald-800 border border-emerald-200">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>Đã hoàn tất đổi trả</span>
            </span>
          );
        }
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded-lg bg-red-100 text-red-700 border border-red-200 animate-pulse">
            <RotateCcw className="w-3.5 h-3.5 text-red-600" />
            <span>Khiếu nại đổi trả</span>
          </span>
        );
      case 'DaDoiTra':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded-lg bg-emerald-100 text-emerald-800 border border-emerald-200">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            <span>Đã hoàn đổi trả 100%</span>
          </span>
        );
      case 'DaHuy':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-red-100 text-red-700 border border-red-200">
            <span>Đã hủy</span>
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-lg bg-slate-100 text-slate-700">
            {status || 'Đang xử lý'}
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
        <div>
          <h2 className="text-base font-bold text-slate-900 tracking-tight">
            Xử Lý &amp; Vận Chuyển Đơn Hàng Shop
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Xác nhận đóng gói, in vận đơn, bàn giao bưu tá và theo dõi tiến trình đơn hàng của gian hàng
          </p>
        </div>

        <button
          onClick={() => loadOrders(true)}
          disabled={refreshing}
          className="flex items-center gap-1.5 px-3.5 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold transition-colors self-start sm:self-auto cursor-pointer shadow-xs"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-blue-600' : 'text-slate-500'}`} />
          <span>Làm mới danh sách</span>
        </button>
      </div>

      {/* Khối Card lớn duy nhất bọc Search, Filters và Bảng Dữ Liệu */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {/* Search and Filters */}
        <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Tìm theo mã đơn (#BK...), tên khách, SĐT, địa chỉ..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-xs border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 sm:pb-0">
            {[
              { id: 'ALL', label: 'Tất cả' },
              { id: 'ChoXacNhan', label: 'Chờ xác nhận' },
              { id: 'DangChuanBi', label: 'Đang chuẩn bị' },
              { id: 'DangGiao', label: 'Đang giao' },
              { id: 'HoanThanh', label: 'Hoàn thành' },
              { id: 'YeuCauDoiTra', label: 'Đổi trả / Khiếu nại' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap transition-colors cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-blue-600 text-white font-bold shadow-xs'
                    : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200/60'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Order List Table */}
        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center space-y-2">
            <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
            <p className="text-xs text-slate-500 font-medium">Đang tải danh sách đơn hàng từ SQL Server...</p>
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="py-16 text-center space-y-3">
            <Package className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="text-sm font-semibold text-slate-700">Không tìm thấy đơn hàng nào</p>
            <p className="text-xs text-slate-400">Các đơn đặt mua từ độc giả sẽ hiển thị tại đây</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[10px]">
                  <th className="py-3.5 px-4">Mã Đơn &amp; Thời Gian</th>
                  <th className="py-3.5 px-4">Khách Hàng &amp; Liên Hệ</th>
                  <th className="py-3.5 px-4">Sản Phẩm Đặt</th>
                  <th className="py-3.5 px-4">Tổng Thanh Toán</th>
                  <th className="py-3.5 px-4 text-center">Trạng Thái</th>
                  <th className="py-3.5 px-4 text-right">Hành Động Xử Lý</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-800">
                {filteredOrders.map((o) => {
                  const isPending = o.TrangThaiDonHang === 'ChoXacNhan';
                  const isProcessing = ['DaXacNhan', 'DangChuanBi', 'DangXuLy'].includes(o.TrangThaiDonHang);
                  const isShipping = o.TrangThaiDonHang === 'DangGiao';
                  const isReturn = o.TrangThaiDonHang === 'YeuCauDoiTra' || o.TrangThaiDonHang === 'DaDoiTra';
                  const isWaitingPlatformMoney = o.PhuongThucThanhToan === 'ChuyenKhoan' && o.TrangThaiThanhToan === 'ChuaThanhToan';

                  return (
                    <tr key={o.DonHangId} className="hover:bg-slate-50/70 transition-colors">
                      {/* Order Code & Date */}
                      <td className="py-3.5 px-4">
                        <button
                          type="button"
                          onClick={() => setSelectedOrder(o)}
                          className="font-mono font-bold text-xs text-blue-600 hover:text-blue-700 hover:underline cursor-pointer block text-left"
                          title="Nhấn để xem chi tiết đơn hàng"
                        >
                          #BK{o.DonHangId}
                        </button>
                        <p className="text-[10px] text-slate-400 mt-0.5">
                          {o.NgayDat ? new Date(o.NgayDat).toLocaleString('vi-VN') : 'Mới đặt'}
                        </p>
                        {/* Badge phương thức thanh toán rõ ràng */}
                        {o.PhuongThucThanhToan === 'ChuyenKhoan' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 rounded text-[10px] font-bold mt-1">
                            <CreditCard className="w-3 h-3 text-blue-600" />
                            <span>Chuyển khoản</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded text-[10px] font-bold mt-1">
                            <DollarSign className="w-3 h-3 text-emerald-600" />
                            <span>COD (Tiền mặt)</span>
                          </span>
                        )}
                      </td>

                      {/* Customer Info */}
                      <td className="py-3.5 px-4">
                        <p className="font-bold text-slate-900">{o.TenNguoiNhan || 'Khách Hàng'}</p>
                        <p className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                          <Phone className="w-3 h-3 text-slate-400" />
                          <span>{o.SoDienThoaiNhan || '098*******'}</span>
                        </p>
                        <p className="text-[10px] text-slate-400 truncate max-w-xs mt-0.5" title={o.DiaChiGiaoHang}>
                          {o.DiaChiGiaoHang || 'Địa chỉ giao hàng'}
                        </p>
                      </td>

                      {/* Items: Chỉ hiển thị sản phẩm đầu tiên và dòng "... và X sản phẩm khác" */}
                      <td className="py-3.5 px-4">
                        {o.Items && o.Items.length > 0 ? (
                          <div className="space-y-0.5">
                            <p className="text-xs text-slate-800 font-semibold truncate max-w-xs" title={`${o.Items[0].TenSanPham}${o.Items[0].TenBienThe ? ' (' + o.Items[0].TenBienThe + ')' : ''}`}>
                              • {o.Items[0].TenSanPham} {o.Items[0].TenBienThe && <span className="text-amber-700 font-medium">({o.Items[0].TenBienThe})</span>} <span className="text-slate-500 font-mono font-normal">x{o.Items[0].SoLuong}</span>
                            </p>
                            {o.Items.length > 1 && (
                              <button
                                type="button"
                                onClick={() => setSelectedOrder(o)}
                                className="text-[11px] text-blue-600 hover:text-blue-700 font-semibold hover:underline flex items-center gap-1 cursor-pointer"
                              >
                                ... và {o.Items.length - 1} sản phẩm khác
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400 italic text-xs">Chi tiết sách Manga</span>
                        )}
                      </td>

                      {/* Total & Payment Status: Giá tiền màu đen đậm text-slate-900 */}
                      <td className="py-3.5 px-4">
                        <p className="font-bold font-mono text-sm text-slate-900">{formatCurrency(o.TongTien)}</p>
                        {o.TrangThaiThanhToan === 'HoanTien' || o.TrangThaiDonHang === 'DaDoiTra' ? (
                          <div className="mt-1">
                            <span className="inline-block px-1.5 py-0.5 bg-purple-50 text-purple-700 border border-purple-200 rounded text-[9px] font-bold">
                              ↩ Đã hoàn tiền 100%
                            </span>
                            <p className="text-[9px] text-slate-400 mt-0.5">
                              Đổi trả hoàn tất • Đã tất toán
                            </p>
                          </div>
                        ) : o.TrangThaiDonHang === 'DaHuy' ? (
                          <div className="mt-1">
                            <span className="inline-block px-1.5 py-0.5 bg-rose-50 text-rose-700 border border-rose-200 rounded text-[9px] font-bold">
                              ✕ Đơn hàng đã hủy
                            </span>
                          </div>
                        ) : o.PhuongThucThanhToan === 'ChuyenKhoan' ? (
                          o.TrangThaiThanhToan === 'DaThanhToan' ? (
                            <div className="mt-1">
                              <span className="inline-block px-1.5 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded text-[9px] font-bold">
                                ✓ Sàn đã giữ tiền
                              </span>
                              <p className="text-[9px] text-slate-400 mt-0.5">
                                {o.TrangThaiDonHang === 'HoanThanh' || o.TrangThaiDonHang === 'DaGiao'
                                  ? 'Đã giao thành công (Ký quỹ bảo hành 3 ngày)'
                                  : 'Đã thanh toán về Sàn (Chờ giao hàng hoàn tất để cộng ví)'}
                              </p>
                            </div>
                          ) : (
                            <div className="mt-1">
                              <span className="inline-block px-1.5 py-0.5 bg-amber-50 text-amber-800 border border-amber-300 rounded text-[9px] font-bold animate-pulse">
                                ⏳ Chờ Sàn xác nhận tiền
                              </span>
                              <p className="text-[9px] text-amber-700 mt-0.5 font-medium">
                                Chưa được giao hàng
                              </p>
                            </div>
                          )
                        ) : (
                          <span className="text-[10px] text-slate-400 block mt-0.5">
                            {o.TrangThaiThanhToan === 'DaThanhToan' ? 'Đã thanh toán' : 'Thu hộ tiền mặt (COD)'}
                          </span>
                        )}

                        {/* Thông tin quyết toán khi đơn giao thành công */}
                        {['HoanThanh', 'DaGiao'].includes(o.TrangThaiDonHang) && (
                          <div className="mt-1.5 pt-1 border-t border-slate-100 text-[10px]">
                            {o.TrangThaiQuyetToan === 'TamGiuTranhChap' ? (
                              <span className="text-rose-600 font-bold block animate-pulse">
                                🚫 Tạm giữ Escrow (Tranh chấp đổi trả)
                              </span>
                            ) : o.TrangThaiQuyetToan === 'DaQuyetToan' ? (
                              <span className="text-emerald-700 font-bold block">
                                ✓ Đã quyết toán: {formatCurrency(o.SoTienQuyetToan || Math.round(o.TongTien * ((100 - commissionRate) / 100)))}
                              </span>
                            ) : o.TrangThaiQuyetToan === 'DangChoBaoHanh' ? (
                              <span className="text-amber-700 font-bold block">
                                ⏳ Ký quỹ bảo hành 3 ngày: {formatCurrency(o.SoTienQuyetToan || Math.round(o.TongTien * ((100 - commissionRate) / 100)))}
                              </span>
                            ) : o.TrangThaiQuyetToan === 'ChoQuyetToan' ? (
                              <span className="text-blue-700 font-bold block animate-pulse">
                                ⏳ Chờ Sàn chuyển tiền: {formatCurrency(o.SoTienQuyetToan || Math.round(o.TongTien * ((100 - commissionRate) / 100)))}
                              </span>
                            ) : (
                              <span className="text-slate-500 block">
                                Tiền đang giữ an toàn tại Sàn
                              </span>
                            )}
                          </div>
                        )}
                        {o.TrangThaiDonHang === 'YeuCauDoiTra' && (
                          <div className="mt-1.5 pt-1 border-t border-rose-100 text-[10px]">
                            <span className="text-rose-600 font-bold block animate-pulse">
                              🚫 Đóng băng Escrow 3 ngày (Đang giải quyết đổi trả)
                            </span>
                          </div>
                        )}
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-4 text-center">
                        {(() => {
                          const retTicket = isReturn ? returnsList.find(r => r.DonHangId === o.DonHangId) : null;
                          return getStatusBadge(o.TrangThaiDonHang, retTicket?.TrangThai);
                        })()}
                      </td>

                      {/* Action Buttons */}
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5 flex-wrap">
                          {/* Xem chi tiết */}
                          <button
                            onClick={() => setSelectedOrder(o)}
                            title="Xem chi tiết đơn"
                            className="p-1.5 border border-slate-200 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
                          >
                            <Eye className="w-4 h-4" />
                          </button>

                          {/* 1. Tab Chờ xác nhận: Nút 'Xác nhận đơn' (Xanh dương) và 'Từ chối' (Đỏ) */}
                          {isPending && (
                            isWaitingPlatformMoney ? (
                              <button
                                disabled
                                title="Đơn chuyển khoản VietQR đang chờ Sàn đối soát và xác nhận nhận tiền trước khi đóng gói"
                                className="px-2.5 py-1.5 bg-slate-100 text-slate-500 rounded-lg text-[11px] font-bold border border-slate-200 cursor-not-allowed flex items-center gap-1 opacity-75"
                              >
                                <Clock className="w-3.5 h-3.5 text-amber-600" />
                                <span>Chờ Sàn duyệt tiền</span>
                              </button>
                            ) : (
                              <div className="flex items-center gap-1">
                                <button
                                  onClick={() => handleUpdateStatus(o.DonHangId, 'DangChuanBi', 'Đang chuẩn bị')}
                                  disabled={actionLoadingId === o.DonHangId}
                                  className="px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[11px] font-bold shadow-xs transition-colors flex items-center gap-1 cursor-pointer"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Xác nhận</span>
                                </button>
                                <button
                                  onClick={async () => {
                                    const isOk = await confirm({
                                      title: 'Từ chối đơn hàng',
                                      message: `Bạn có chắc muốn từ chối/hủy đơn hàng #BK${o.DonHangId}?`,
                                      type: 'danger',
                                      confirmText: 'Từ chối đơn',
                                    });
                                    if (isOk) {
                                      handleUpdateStatus(o.DonHangId, 'DaHuy', 'Đã hủy đơn');
                                    }
                                  }}
                                  disabled={actionLoadingId === o.DonHangId}
                                  title="Từ chối đơn hàng"
                                  className="px-2 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-[11px] font-bold transition-colors flex items-center gap-1 cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                  <span>Từ chối</span>
                                </button>
                              </div>
                            )
                          )}

                          {/* 2. Tab Đang chuẩn bị / Đang xử lý: Nút 'In vận đơn' và 'Giao cho ĐVVC' (Xanh dương) */}
                          {isProcessing && (
                            isWaitingPlatformMoney ? (
                              <button
                                disabled
                                title="Đơn chuyển khoản VietQR đang chờ Sàn đối soát và xác nhận nhận tiền trước khi giao shipper"
                                className="px-2.5 py-1.5 bg-slate-100 text-slate-500 rounded-lg text-[11px] font-bold border border-slate-200 cursor-not-allowed flex items-center gap-1 opacity-75"
                              >
                                <Clock className="w-3.5 h-3.5 text-amber-600" />
                                <span>Chờ Sàn duyệt tiền</span>
                              </button>
                            ) : (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handlePrintOrder(o)}
                                  title="In phiếu đóng gói & vận đơn"
                                  className="px-2 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-lg text-[11px] font-semibold transition-colors flex items-center gap-1 cursor-pointer shadow-2xs"
                                >
                                  <Printer className="w-3.5 h-3.5 text-slate-500" />
                                  <span>In vận đơn</span>
                                </button>
                                <button
                                  onClick={() => handleUpdateStatus(o.DonHangId, 'DangGiao', 'Đang giao hàng')}
                                  disabled={actionLoadingId === o.DonHangId}
                                  className="px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[11px] font-bold shadow-xs transition-colors flex items-center gap-1 cursor-pointer"
                                >
                                  <Truck className="w-3.5 h-3.5" />
                                  <span>Giao cho ĐVVC</span>
                                </button>
                              </div>
                            )
                          )}

                          {/* 3. Tab Đang giao */}
                          {isShipping && (
                            <button
                              onClick={() => handleUpdateStatus(o.DonHangId, 'HoanThanh', 'Giao thành công')}
                              disabled={actionLoadingId === o.DonHangId}
                              className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold shadow-xs transition-colors flex items-center gap-1 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Giao thành công</span>
                            </button>
                          )}

                          {/* 4. Tab Hoàn thành: Quy trình quyết toán tiền sau 3 ngày */}
                          {['HoanThanh', 'DaGiao'].includes(o.TrangThaiDonHang) && (
                            o.TrangThaiQuyetToan === 'DaQuyetToan' ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                <span>Đã quyết toán</span>
                              </span>
                            ) : o.TrangThaiQuyetToan === 'DangChoBaoHanh' ? (
                              <div className="flex flex-col items-end text-right">
                                <span className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-bold rounded-lg bg-amber-50 text-amber-800 border border-amber-200">
                                  <Clock className="w-3 h-3 text-amber-600" />
                                  <span>Chờ bảo hành 3 ngày</span>
                                </span>
                                <span className="text-[9px] text-amber-700 font-semibold mt-0.5">
                                  {formatCurrency(o.SoTienQuyetToan || Math.round(o.TongTien * ((100 - commissionRate) / 100)))}
                                </span>
                              </div>
                            ) : o.TrangThaiQuyetToan === 'ChoQuyetToan' ? (
                              <div className="flex flex-col items-end text-right">
                                <span className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-bold rounded-lg bg-blue-50 text-blue-700 border border-blue-200 animate-pulse">
                                  <Clock className="w-3 h-3 text-blue-600" />
                                  <span>Chờ Admin chuyển tiền</span>
                                </span>
                                <span className="text-[9px] text-blue-600 font-semibold mt-0.5">
                                  {formatCurrency(o.SoTienQuyetToan || Math.round(o.TongTien * ((100 - commissionRate) / 100)))}
                                </span>
                              </div>
                            ) : (
                              (() => {
                                const elapsed = getDeliveryElapsedInfo(o);
                                if (elapsed.isReady) {
                                  return (
                                    <button
                                      type="button"
                                      onClick={() => handleOpenPayoutModal(o)}
                                      className="px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[11px] font-bold shadow-xs transition-all flex items-center gap-1 cursor-pointer shrink-0"
                                      title="Đã qua 3 ngày hoàn tất giao hàng không có khiếu nại. Nhấn để yêu cầu Sàn chuyển tiền!"
                                    >
                                      <DollarSign className="w-3.5 h-3.5" />
                                      <span>Yêu cầu Sàn chuyển tiền</span>
                                    </button>
                                  );
                                } else {
                                  return (
                                    <div className="flex flex-col items-end text-right">
                                      <span
                                        className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-medium rounded-lg bg-slate-100 text-slate-600 border border-slate-200"
                                        title={`Chờ người mua hết thời hạn khiếu nại 3 ngày kể từ khi nhận hàng. Còn ${elapsed.hoursLeft} giờ.`}
                                      >
                                        <Clock className="w-3 h-3 text-slate-500" />
                                        <span>Bảo hiểm khiếu nại (còn {elapsed.hoursLeft}h)</span>
                                      </span>
                                      <span className="text-[9px] text-slate-400 mt-0.5">
                                        Sau 3 ngày sẽ được rút tiền
                                      </span>
                                    </div>
                                  );
                                }
                              })()
                            )
                          )}

                          {/* 5. Tab Đổi trả / Khiếu nại 3 bên */}
                          {isReturn && (() => {
                            const ticket = returnsList.find(r => r.DonHangId === o.DonHangId) || {
                              DoiTraId: 0,
                              DonHangId: o.DonHangId,
                              TenKhachHang: o.TenNguoiNhan,
                              SoDienThoaiKhachHang: o.SoDienThoaiNhan,
                              TongTienDonHang: o.TongTien,
                              TenSanPham: o.Items?.[0]?.TenSanPham || 'Ấn phẩm theo đơn',
                              TenBienThe: o.Items?.[0]?.TenBienThe || null,
                              SoLuong: o.Items?.[0]?.SoLuong || 1,
                              DonGia: o.Items?.[0]?.DonGia || 0,
                              ThanhTien: o.Items?.[0]?.ThanhTien || o.TongTien,
                              LyDo: 'Khách yêu cầu đổi trả hàng',
                              MoTa: '',
                              TrangThai: o.TrangThaiDonHang === 'DaDoiTra' ? 'HoanTat' : 'ChoDuyet'
                            };
                            const isFinished = o.TrangThaiDonHang === 'DaDoiTra' || ticket.TrangThai === 'HoanTat' || ticket.TrangThai === 'ChapNhanHoanTien' || ticket.TrangThai === 'DaNhanHang';
                            const isWaitingStock = ticket.TrangThai === 'ChoShopNhanHang' || ticket.TrangThai === 'NguoiBanChapNhan';
                            return (
                              <button
                                type="button"
                                onClick={() => {
                                  setReturnModalTicket(ticket);
                                  setSellerReturnResponseText(ticket.PhanHoiNguoiBan || '');
                                  setConfirmReceivedNote('');
                                }}
                                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold shadow-xs transition-colors flex items-center gap-1 cursor-pointer ${
                                  isFinished
                                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-300 hover:bg-emerald-100'
                                    : isWaitingStock
                                    ? 'bg-amber-600 hover:bg-amber-700 text-white'
                                    : 'bg-rose-600 hover:bg-rose-700 text-white'
                                }`}
                                title={
                                  isFinished
                                    ? 'Xem thông tin hồ sơ đổi trả đã hoàn tất 100%'
                                    : isWaitingStock
                                    ? 'Xác nhận đã nhận sách hoàn về kho để hoàn tiền'
                                    : 'Xem bằng chứng khách gửi và phản hồi chấp nhận hoặc từ chối'
                                }
                              >
                                {isFinished ? (
                                  <>
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                    <span>Đã hoàn tất đổi trả</span>
                                  </>
                                ) : isWaitingStock ? (
                                  <>
                                    <Package className="w-3.5 h-3.5" />
                                    <span>Xác nhận nhận hàng</span>
                                  </>
                                ) : (
                                  <>
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    <span>Xem khiếu nại & Phản hồi</span>
                                  </>
                                )}
                              </button>
                            );
                          })()}

                          {/* 6. Đơn đã hủy: Nếu hủy khi đang vận chuyển -> Chờ Shop xác nhận nhận lại hàng bưu cục để hoàn tồn kho */}
                          {o.TrangThaiDonHang === 'DaHuy' && (
                            o.GhiChu?.includes('[Chờ người bán xác nhận nhận lại hàng để hoàn tồn kho]') ? (
                              <button
                                type="button"
                                onClick={() => handleConfirmReturnedStock(o.DonHangId)}
                                disabled={actionLoadingId === o.DonHangId}
                                className="px-2.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-[11px] font-bold shadow-xs transition-colors flex items-center gap-1 cursor-pointer"
                                title="Kiện hàng bưu cục gửi hoàn về kho. Nhấn để xác nhận đã nhận lại hàng và tự động hoàn tồn kho sản phẩm!"
                              >
                                <PackageCheck className="w-3.5 h-3.5" />
                                <span>Nhận lại hàng hoàn</span>
                              </button>
                            ) : o.GhiChu?.includes('[Đã nhận lại hàng và hoàn tồn kho]') ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                <span>Đã hoàn kho</span>
                              </span>
                            ) : null
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Order Detail Modal */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-2xs">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <span className="font-mono font-bold text-sm text-[#e86328]">#BK{selectedOrder.DonHangId}</span>
                <h3 className="text-base font-bold text-slate-900 mt-0.5">Chi Tiết Đơn Đặt Sách</h3>
              </div>
              <button onClick={() => setSelectedOrder(null)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 space-y-1.5">
                <p className="font-bold text-slate-800">Thông Tin Khách Hàng</p>
                <p><span className="text-slate-500">Người nhận:</span> {selectedOrder.TenNguoiNhan || 'Khách Hàng'}</p>
                <p><span className="text-slate-500">Số điện thoại:</span> {selectedOrder.SoDienThoaiNhan || 'Không có'}</p>
                <p><span className="text-slate-500">Địa chỉ giao:</span> {selectedOrder.DiaChiGiaoHang || 'Nhận tại điểm gửi'}</p>
                <p><span className="text-slate-500">Phương thức:</span> {selectedOrder.PhuongThucThanhToan || 'COD'}</p>
                <p><span className="text-slate-500">Trạng thái:</span> {selectedOrder.TrangThaiDonHang}</p>
              </div>

              <div>
                <p className="font-bold text-slate-800 mb-2">Danh Sách Tác Phẩm Đặt Mua</p>
                <div className="space-y-1.5 max-h-48 overflow-y-auto divide-y divide-slate-100">
                  {selectedOrder.Items && selectedOrder.Items.length > 0 ? (
                    selectedOrder.Items.map((item, idx) => (
                      <div key={idx} className="flex justify-between py-1.5">
                        <div>
                          <p className="font-medium text-slate-800">{item.TenSanPham}</p>
                          {item.TenBienThe && (
                            <p className="text-[11px] text-amber-700 font-medium bg-amber-50 px-1.5 py-0.5 rounded w-fit my-0.5">
                              Phân loại: {item.TenBienThe}
                            </p>
                          )}
                          <p className="text-[10px] text-slate-400 font-mono">
                            {formatCurrency(item.DonGia)} x {item.SoLuong}
                          </p>
                        </div>
                        <p className="font-bold font-mono text-slate-900">{formatCurrency(item.ThanhTien || (item.DonGia * item.SoLuong))}</p>
                      </div>
                    ))
                  ) : (
                    <p className="text-slate-400 italic">Sách manga Bookora</p>
                  )}
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 space-y-1.5">
                <div className="flex justify-between items-center text-xs text-slate-600">
                  <span>Tổng tiền thanh toán đơn:</span>
                  <span className="font-bold font-mono text-slate-800">{formatCurrency(selectedOrder.TongTien)}</span>
                </div>
                <div className="flex justify-between items-center text-xs text-slate-500">
                  <span>Chiết khấu hoa hồng Sàn ({commissionRate}%):</span>
                  <span className="font-mono text-rose-500">-{formatCurrency(Math.round(selectedOrder.TongTien * (commissionRate / 100)))}</span>
                </div>
                <div className="flex justify-between items-center text-sm font-bold pt-1 border-t border-slate-100">
                  <span className="text-slate-900">Doanh thu Shop thực nhận ({100 - commissionRate}%):</span>
                  <span className="text-[#e86328] font-mono text-base">{formatCurrency(selectedOrder.SoTienQuyetToan || Math.round(selectedOrder.TongTien * ((100 - commissionRate) / 100)))}</span>
                </div>

                {['HoanThanh', 'DaGiao'].includes(selectedOrder.TrangThaiDonHang) && (
                  <div className="mt-2 p-2.5 rounded-xl bg-orange-50 border border-orange-200 text-xs space-y-1">
                    <p className="font-bold text-[#e86328]">Trạng Thái Quyết Toán Doanh Thu:</p>
                    {selectedOrder.TrangThaiQuyetToan === 'DaQuyetToan' ? (
                      <p className="text-emerald-700 font-bold">
                        ✓ Sàn Bookora đã chuyển khoản số tiền {formatCurrency(selectedOrder.SoTienQuyetToan || Math.round(selectedOrder.TongTien * ((100 - commissionRate) / 100)))} vào tài khoản của Shop.
                      </p>
                    ) : selectedOrder.TrangThaiQuyetToan === 'ChoQuyetToan' ? (
                      <p className="text-amber-800 font-bold animate-pulse">
                        ⏳ Đã gửi yêu cầu quyết toán số tiền {formatCurrency(selectedOrder.SoTienQuyetToan || Math.round(selectedOrder.TongTien * ((100 - commissionRate) / 100)))}. Đang chờ Admin đối soát và chuyển khoản.
                      </p>
                    ) : (
                      (() => {
                        const elapsed = getDeliveryElapsedInfo(selectedOrder);
                        return elapsed.isReady ? (
                          <div className="space-y-1.5">
                            <p className="text-emerald-700 font-medium">
                              ✓ Đơn hàng đã hoàn tất quá 3 ngày không phát sinh khiếu nại! Shop có thể yêu cầu Sàn chuyển tiền ngay.
                            </p>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedOrder(null);
                                handleOpenPayoutModal(selectedOrder);
                              }}
                              className="w-full py-1.5 px-3 bg-gradient-to-r from-[#e86328] to-amber-500 hover:from-[#d2531d] hover:to-amber-600 text-white font-bold rounded-lg text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                            >
                              <DollarSign className="w-3.5 h-3.5" />
                              <span>Yêu Cầu Sàn Chuyển Tiền Ngay</span>
                            </button>
                          </div>
                        ) : (
                          <p className="text-slate-600">
                            ⏳ Chờ người mua hết thời hạn bảo đảm khiếu nại 3 ngày (còn {elapsed.hoursLeft} giờ). Sau thời gian này, Shop có thể yêu cầu Sàn chuyển tiền.
                          </p>
                        );
                      })()
                    )}
                  </div>
                )}

                {selectedOrder.TrangThaiDonHang === 'DaHuy' && (
                  <div className="mt-2 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs space-y-1">
                    <p className="font-bold text-rose-700">Thông Tin Đơn Hàng Đã Hủy:</p>
                    <p className="text-slate-600">{selectedOrder.GhiChu || 'Đơn hàng đã bị hủy.'}</p>
                    {selectedOrder.GhiChu?.includes('[Chờ người bán xác nhận nhận lại hàng để hoàn tồn kho]') && (
                      <p className="text-amber-800 font-semibold mt-1">
                        ⚠️ Đơn hàng đã xuất kho vận chuyển trước khi hủy. Tồn kho chưa được cộng lại. Khi nhận lại kiện hàng từ shipper/bưu cục hoàn về, hãy bấm nút <b>"Xác Nhận Đã Nhận Lại Hàng"</b> bên dưới để hệ thống tự động hoàn lại tồn kho!
                      </p>
                    )}
                    {selectedOrder.GhiChu?.includes('[Đã nhận lại hàng và hoàn tồn kho]') && (
                      <p className="text-emerald-700 font-semibold mt-1">
                        ✓ Shop đã xác nhận nhận lại kiện hàng hoàn từ bưu cục. Số lượng tồn kho sản phẩm đã được tự động hoàn lại.
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => setSelectedOrder(null)}
                className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl text-xs font-semibold hover:bg-slate-50 cursor-pointer"
              >
                Đóng
              </button>

              {selectedOrder.TrangThaiDonHang === 'ChoXacNhan' && (
                <button
                  onClick={() => handleUpdateStatus(selectedOrder.DonHangId, 'DangChuanBi', 'Đang chuẩn bị')}
                  className="px-4 py-2 bg-[#e86328] hover:bg-[#d2531d] text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
                >
                  Xác Nhận & Đóng Gói
                </button>
              )}

              {['DaXacNhan', 'DangChuanBi', 'DangXuLy'].includes(selectedOrder.TrangThaiDonHang) && (
                <button
                  onClick={() => handleUpdateStatus(selectedOrder.DonHangId, 'DangGiao', 'Đang giao hàng')}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <Truck className="w-3.5 h-3.5" />
                  <span>Bàn Giao Shipper</span>
                </button>
              )}

              {selectedOrder.TrangThaiDonHang === 'DangGiao' && (
                <button
                  onClick={() => handleUpdateStatus(selectedOrder.DonHangId, 'HoanThanh', 'Giao thành công')}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Xác Nhận Đã Giao Xong</span>
                </button>
              )}

              {selectedOrder.TrangThaiDonHang === 'DaHuy' && selectedOrder.GhiChu?.includes('[Chờ người bán xác nhận nhận lại hàng để hoàn tồn kho]') && (
                <button
                  type="button"
                  onClick={() => handleConfirmReturnedStock(selectedOrder.DonHangId)}
                  disabled={actionLoadingId === selectedOrder.DonHangId}
                  className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <PackageCheck className="w-3.5 h-3.5" />
                  <span>Xác Nhận Đã Nhận Lại Hàng (Hoàn Tồn Kho)</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Yêu Cầu Sàn Chuyển Tiền Quyết Toán Sau 3 Ngày */}
      {payoutModalOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-2xs">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <span className="font-mono font-bold text-xs text-[#e86328]">ĐƠN HÀNG #BK{payoutModalOrder.DonHangId}</span>
                <h3 className="text-base font-bold text-slate-900 mt-0.5">Yêu Cầu Sàn Chuyển Tiền Quyết Toán</h3>
              </div>
              <button
                onClick={() => !payoutSubmitting && setPayoutModalOrder(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Chi tiết số tiền */}
            <div className="p-3.5 bg-orange-50/80 rounded-xl border border-orange-200/80 space-y-2 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Tổng giá trị đơn hàng:</span>
                <span className="font-bold font-mono text-slate-900">{formatCurrency(payoutModalOrder.TongTien)}</span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>Chiết khấu hoa hồng Sàn ({commissionRate}%):</span>
                <span className="font-mono text-rose-500">-{formatCurrency(Math.round(payoutModalOrder.TongTien * (commissionRate / 100)))}</span>
              </div>
              <div className="flex justify-between text-sm font-bold pt-1.5 border-t border-orange-200/60">
                <span className="text-slate-900">Số tiền Shop thực nhận ({100 - commissionRate}%):</span>
                <span className="text-[#e86328] font-mono text-base">
                  {formatCurrency(payoutModalOrder.SoTienQuyetToan || Math.round(payoutModalOrder.TongTien * ((100 - commissionRate) / 100)))}
                </span>
              </div>
            </div>

            {/* Form tài khoản nhận tiền */}
            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-700 font-bold mb-1">
                  Tên Ngân Hàng Thụ Hưởng <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="Ví dụ: Vietcombank, MB Bank, Techcombank, BIDV, TPBank..."
                  value={payoutBank}
                  onChange={(e) => setPayoutBank(e.target.value)}
                  disabled={payoutSubmitting}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-orange-400 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">
                  Số Tài Khoản Ngân Hàng <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="Nhập số tài khoản ngân hàng của bạn..."
                  value={payoutAccount}
                  onChange={(e) => setPayoutAccount(e.target.value)}
                  disabled={payoutSubmitting}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl font-mono focus:ring-2 focus:ring-orange-400 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">
                  Tên Chủ Tài Khoản (Viết hoa không dấu) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="Ví dụ: NGUYEN VAN A"
                  value={payoutAccountName}
                  onChange={(e) => setPayoutAccountName(e.target.value)}
                  disabled={payoutSubmitting}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl uppercase focus:ring-2 focus:ring-orange-400 focus:outline-hidden"
                />
              </div>

              <div className="p-2.5 bg-slate-50 rounded-lg text-[11px] text-slate-500 border border-slate-200">
                ℹ️ Đơn hàng đã vượt qua 3 ngày hoàn thành giao sách và khách hàng không có khiếu nại đổi trả. Sau khi gửi yêu cầu, Admin Bookora sẽ đối soát chuyển khoản số tiền trên vào tài khoản ngân hàng của bạn trong vòng 24h làm việc.
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setPayoutModalOrder(null)}
                disabled={payoutSubmitting}
                className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl text-xs font-semibold hover:bg-slate-50 cursor-pointer"
              >
                Hủy Bỏ
              </button>
              <button
                type="button"
                onClick={handleConfirmRequestPayout}
                disabled={payoutSubmitting}
                className="px-4 py-2 bg-gradient-to-r from-[#e86328] to-amber-500 hover:from-[#d2531d] hover:to-amber-600 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {payoutSubmitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Đang gửi yêu cầu...</span>
                  </>
                ) : (
                  <>
                    <CreditCard className="w-3.5 h-3.5" />
                    <span>Xác Nhận & Gửi Yêu Cầu</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Xử Lý Đổi Trả / Khiếu Nại (3 Bên: Buyer - Seller - Admin) */}
      {returnModalTicket && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-2xs overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 border border-slate-200 space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <span className="font-mono font-bold text-xs text-rose-600">
                  {returnModalTicket.DoiTraId ? `#DT${returnModalTicket.DoiTraId}` : 'YÊU CẦU ĐỔI TRẢ'} • ĐƠN #BK{returnModalTicket.DonHangId}
                </span>
                <h3 className="text-base font-bold text-slate-900 mt-0.5">Xử Lý Khiếu Nại Đổi Trả</h3>
              </div>
              <button
                type="button"
                onClick={() => !submittingReturnResponse && setReturnModalTicket(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Thông tin người mua và đơn */}
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 space-y-1.5 text-xs">
              <div className="flex justify-between items-center">
                <span className="text-slate-500">Khách hàng:</span>
                <strong className="text-slate-800">{returnModalTicket.TenKhachHang || 'Khách Hàng'}</strong>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500">Số điện thoại:</span>
                <span className="font-mono text-slate-700">{returnModalTicket.SoDienThoaiKhachHang || 'Chưa cung cấp'}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500">Tổng tiền đơn hàng:</span>
                <span className="font-mono font-bold text-slate-900">{formatCurrency(returnModalTicket.TongTienDonHang)}</span>
              </div>
              <div className="flex justify-between items-center pt-1 border-t border-slate-200/60">
                <span className="text-slate-500">Trạng thái xử lý:</span>
                <span className="font-bold text-rose-600">
                  {returnModalTicket.TrangThai === 'ChoDuyet'
                    ? 'Chờ Shop phản hồi (trong 24h)'
                    : (returnModalTicket.TrangThai === 'NguoiBanChapNhan' || returnModalTicket.TrangThai === 'ChoShopNhanHang')
                    ? 'Chờ Shop nhận sách hoàn từ khách'
                    : returnModalTicket.TrangThai === 'NguoiBanTuChoi'
                    ? 'Shop từ chối - Chờ Sàn phân xử'
                    : returnModalTicket.TrangThai === 'DaNhanHang'
                    ? 'Shop đã nhận sách - Chờ Sàn duyệt hoàn tiền'
                    : (returnModalTicket.TrangThai === 'ChapNhanHoanTien' || returnModalTicket.TrangThai === 'HoanTat')
                    ? 'Đã nhận hàng & Hoàn tất hoàn tiền 100%'
                    : returnModalTicket.TrangThai === 'TuChoi'
                    ? 'Admin đã từ chối đổi trả'
                    : returnModalTicket.TrangThai}
                </span>
              </div>
            </div>

            {/* Chi tiết yêu cầu của khách */}
            <div className="p-3.5 bg-rose-50/70 rounded-xl border border-rose-200/80 space-y-2 text-xs">
              <div>
                <span className="font-bold text-rose-900 block mb-0.5">Ấn phẩm yêu cầu đổi trả:</span>
                <p className="text-slate-800 font-medium">
                  {returnModalTicket.TenSanPham || 'Ấn phẩm theo đơn'}
                  {returnModalTicket.TenBienThe && (
                    <span className="text-amber-800 font-semibold ml-1">({returnModalTicket.TenBienThe})</span>
                  )}
                  {returnModalTicket.SoLuong > 1 && (
                    <span className="text-slate-500 font-mono ml-1">x{returnModalTicket.SoLuong}</span>
                  )}
                </p>
              </div>

              <div>
                <span className="font-bold text-rose-900 block mb-0.5">Lý do từ người mua:</span>
                <span className="inline-block px-2 py-0.5 bg-rose-100 text-rose-800 rounded font-bold text-[11px]">
                  {returnModalTicket.LyDo || 'Khách yêu cầu đổi trả'}
                </span>
              </div>

              {returnModalTicket.MoTa && (
                <div>
                  <span className="font-bold text-slate-700 block mb-0.5">Mô tả của người mua:</span>
                  <div className="p-2 bg-white rounded-lg border border-rose-200/60 text-slate-700 italic">
                    "{returnModalTicket.MoTa}"
                  </div>
                </div>
              )}

              {returnModalTicket.AnhMinhChung && (
                <div>
                  <span className="font-bold text-slate-700 block mb-1">Ảnh / Video bằng chứng từ khách:</span>
                  <div className="relative group w-32 h-32 rounded-lg overflow-hidden border border-slate-300 bg-white">
                    <img
                      src={returnModalTicket.AnhMinhChung}
                      alt="Minh chứng đổi trả"
                      className="w-full h-full object-cover"
                    />
                    <a
                      href={returnModalTicket.AnhMinhChung}
                      target="_blank"
                      rel="noreferrer"
                      className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white text-[11px] font-bold transition-opacity"
                    >
                      Xem ảnh gốc
                    </a>
                  </div>
                </div>
              )}
            </div>

            {/* Phản hồi đã có từ người bán (nếu có) */}
            {returnModalTicket.PhanHoiNguoiBan && (
              <div className="p-3 bg-blue-50/80 rounded-xl border border-blue-200 text-xs space-y-1">
                <span className="font-bold text-blue-900 block">Phản hồi của Shop:</span>
                <p className="text-slate-800 italic bg-white/70 p-2 rounded-lg border border-blue-100">
                  "{returnModalTicket.PhanHoiNguoiBan}"
                </p>
              </div>
            )}

            {/* Phán quyết của Ban Quản Trị (nếu đã có) */}
            {returnModalTicket.PhanHoiAdmin && (
              <div className="p-3 bg-amber-50/80 rounded-xl border border-amber-200 text-xs space-y-1">
                <span className="font-bold text-amber-900 block">Phán quyết trọng tài từ Ban Quản Trị Sàn:</span>
                <p className="text-slate-800 italic bg-white/70 p-2 rounded-lg border border-amber-100">
                  "{returnModalTicket.PhanHoiAdmin}"
                </p>
              </div>
            )}

            {/* Form phản hồi của Shop khi trạng thái còn đang Chờ Duyệt (ChoDuyet) */}
            {returnModalTicket.TrangThai === 'ChoDuyet' && (
              <div className="space-y-3 text-xs pt-1 border-t border-slate-100">
                <div>
                  <label className="block text-slate-800 font-bold mb-1">
                    Nội dung phản hồi của Người Bán <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Nhập lý do chấp thuận hoặc từ chối (ví dụ: Đồng ý nhận lại ấn phẩm để gửi bản mới, hoặc từ chối vì sách đã bóc màng seal / lỗi bảo quản từ người mua)..."
                    value={sellerReturnResponseText}
                    onChange={(e) => setSellerReturnResponseText(e.target.value)}
                    disabled={submittingReturnResponse}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-rose-400 focus:outline-hidden text-xs"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">
                    ℹ️ Nếu từ chối, hồ sơ kèm phản hồi của bạn sẽ được chuyển lên Ban Quản Trị Sàn Bookora để phân xử trọng tài độc lập theo bằng chứng.
                  </p>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => handleRespondReturn('TuChoi')}
                    disabled={submittingReturnResponse || !sellerReturnResponseText.trim()}
                    className="px-3.5 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Từ Chối (Yêu Cầu Sàn Phân Xử)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleRespondReturn('ChapNhan')}
                    disabled={submittingReturnResponse || !sellerReturnResponseText.trim()}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-xs transition-colors"
                  >
                    {submittingReturnResponse ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Đang xử lý...</span>
                      </>
                    ) : (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Chấp Nhận Đổi Trả</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            {/* Bước 2: Xác nhận đã nhận được sách hoàn từ Khách hàng */}
            {(returnModalTicket.TrangThai === 'ChoShopNhanHang' || returnModalTicket.TrangThai === 'NguoiBanChapNhan') && (
              <div className="p-4 bg-amber-50/90 rounded-2xl border-2 border-amber-300 space-y-3 text-xs">
                <div className="flex items-center gap-2 text-amber-900 font-bold text-sm">
                  <Package className="w-5 h-5 text-amber-600" />
                  <span>Bước 2: Xác nhận Đã nhận sách hoàn từ Khách hàng</span>
                </div>
                <p className="text-slate-700 leading-relaxed">
                  Yêu cầu đổi trả đã được chấp thuận. Khi bưu kiện gửi trả sách đã về tới địa chỉ kho của bạn và đã kiểm tra ấn phẩm, vui lòng bấm nút dưới đây để <strong>xác nhận đã nhận lại sách hoàn</strong>. Hệ thống sẽ gửi yêu cầu đến <strong>Ban Quản Trị Sàn Bookora để tự chuyển khoản hoàn trả cho người mua</strong> gồm tiền hàng + tiền ship lúc đầu chưa trừ hoa hồng: <strong>{formatCurrency(returnModalTicket.TongTienDonHang)}</strong> và thêm tiền ship lấy sách lại từ người mua: <strong>{formatCurrency(returnModalTicket.PhiVanChuyen || 32000)}</strong>. Lúc này, <strong>số dư ví của gian hàng sẽ bị trừ đúng {formatCurrency((returnModalTicket.TongTienDonHang || 0) + (returnModalTicket.PhiVanChuyen || 32000))}</strong> và khôi phục tồn kho sách cho Shop.
                </p>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">
                    Ghi chú kiểm tra ấn phẩm nhận lại (tùy chọn):
                  </label>
                  <input
                    type="text"
                    placeholder="Ví dụ: Đã nhận đủ sách nguyên vẹn, đúng ấn phẩm..."
                    value={confirmReceivedNote}
                    onChange={(e) => setConfirmReceivedNote(e.target.value)}
                    disabled={confirmingReturnLoading}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-400 focus:outline-hidden text-xs bg-white"
                  />
                </div>
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={() => handleConfirmReturnReceived(returnModalTicket.DoiTraId)}
                    disabled={confirmingReturnLoading}
                    className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs flex items-center gap-2 cursor-pointer disabled:opacity-50 shadow-md transition-all"
                  >
                    {confirmingReturnLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Đang gửi thông báo tới Sàn...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Xác Nhận Đã Nhận Sách Hoàn (Báo Sàn Hoàn Tiền)</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            {/* Thông báo khi Shop đã nhận sách nhưng chờ Sàn duyệt hoàn tiền */}
            {returnModalTicket.TrangThai === 'DaNhanHang' && (
              <div className="p-3.5 bg-blue-50 rounded-xl border border-blue-200 text-blue-900 text-xs flex items-center gap-2">
                <Package className="w-5 h-5 text-blue-600 shrink-0" />
                <div>
                  <strong className="block text-blue-800">Shop đã xác nhận nhận lại sách hoàn về kho!</strong>
                  <p className="text-blue-700 mt-0.5">
                    Hồ sơ đang được chuyển tới Ban Quản Trị Sàn Bookora để kiểm tra STK và giải ngân chuyển khoản hoàn 100% tiền cho khách hàng.
                  </p>
                </div>
              </div>
            )}

            {/* Thông báo khi quy trình đổi trả đã hoàn tất */}
            {(returnModalTicket.TrangThai === 'HoanTat' || returnModalTicket.TrangThai === 'ChapNhanHoanTien') && (
              <div className="p-3.5 bg-emerald-50 rounded-xl border border-emerald-200 text-emerald-900 text-xs flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <div>
                  <strong className="block text-emerald-800">Quy trình đổi trả đã hoàn tất thành công!</strong>
                  <p className="text-emerald-700 mt-0.5">
                    Sách hoàn đã được nhận vào kho, tồn kho đã khôi phục và Sàn đã giải ngân hoàn 100% tiền cho khách hàng.
                  </p>
                </div>
              </div>
            )}

            {/* Nút đóng nếu đã phản hồi */}
            {returnModalTicket.TrangThai !== 'ChoDuyet' && (
              <div className="flex justify-end pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setReturnModalTicket(null)}
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold cursor-pointer"
                >
                  Đóng
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
