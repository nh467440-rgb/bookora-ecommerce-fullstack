import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { getProductPath } from '../../../utils/slugUtils.js';
import {
  Package,
  Clock,
  Truck,
  CheckCircle2,
  XCircle,
  RotateCcw,
  Star,
  ChevronRight,
  Eye,
  AlertCircle,
  FileText,
  Upload,
  Image as ImageIcon,
  X,
  Sparkles,
  ShoppingBag,
  Check,
  ChevronDown,
  ChevronUp,
  Printer,
  Receipt,
  QrCode,
  Copy,
  Store,
  CreditCard,
} from 'lucide-react';
import { numberToVietnameseWords } from '../../../components/Receipt/ReceiptModal.jsx';
import { customerApi } from '../../../services/customerApi.js';
import { useAuth } from '../../../contexts/AuthContext.jsx';
import { useCart } from '../../../contexts/CartContext.jsx';
import { OrderCardSkeleton } from '../components/CustomerSkeleton.jsx';
import styles from './OrderHistory.module.css';

// Các bước tiến trình đơn hàng (U041)
const TIMELINE_STEPS = [
  { key: 'ChoXacNhan', label: 'Chờ xác nhận', desc: 'Bookora đã tiếp nhận đơn', icon: Clock },
  { key: 'DaXacNhan', label: 'Đã xác nhận', desc: 'Người bán đã duyệt đơn', icon: CheckCircle2 },
  { key: 'DangChuanBi', label: 'Đang chuẩn bị', desc: 'Đang đóng gói bọc truyện', icon: Package },
  { key: 'DangGiao', label: 'Đang giao hàng', desc: 'Shipper đang trên đường giao', icon: Truck },
  { key: 'HoanThanh', label: 'Giao thành công', desc: 'Khách hàng đã nhận truyện', icon: CheckCircle2 },
];

// Các bước tiến trình đổi trả & hoàn tiền (Đồng bộ quy trình xử lý đổi trả của Người bán & Sàn)
const RETURN_TIMELINE_STEPS = [
  { key: 'YeuCauDoiTra', label: 'Gửi yêu cầu', desc: 'Khách gửi yêu cầu đổi trả', icon: RotateCcw },
  { key: 'ShopTiepNhan', label: 'Shop tiếp nhận', desc: 'Người bán chấp thuận yêu cầu', icon: Store },
  { key: 'GuiHangHoan', label: 'Gửi trả sách', desc: 'Khách gửi hàng hoàn & cung cấp STK', icon: Truck },
  { key: 'ShopNhanHang', label: 'Shop nhận hàng', desc: 'Shop kiểm tra sách hoàn tại kho', icon: Package },
  { key: 'HoanTien100', label: 'Hoàn tiền 100%', desc: 'Hoàn tất & chuyển khoản 100%', icon: CheckCircle2 },
];

export default function OrderHistory({ setCurrentTab }) {
  const { user } = useAuth();
  const { showToast, reOrder } = useCart();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedStatus, setSelectedStatus] = useState('All');

  // Chi tiết mở rộng (expanded timeline per order)
  const [expandedOrderId, setExpandedOrderId] = useState(null);

  // Review modal state (U045)
  const [reviewModalData, setReviewModalData] = useState(null); // { order, items, selectedProduct }
  const [selectedProductIdToReview, setSelectedProductIdToReview] = useState(null);
  const [reviewStars, setReviewStars] = useState(5);
  const [reviewContent, setReviewContent] = useState('');

  // Return modal state (U051, U052, U055)
  const [returnModalData, setReturnModalData] = useState(null);
  const [returnReason, setReturnReason] = useState('Sách bị rách hoặc lỗi in');
  const [returnDesc, setReturnDesc] = useState('');
  const [returnImagePreview, setReturnImagePreview] = useState(null);
  const [returnBankName, setReturnBankName] = useState('');
  const [returnAccountNo, setReturnAccountNo] = useState('');
  const [returnAccountName, setReturnAccountName] = useState('');

  // Modal cập nhật STK nhận tiền hoàn
  const [bankModalOrder, setBankModalOrder] = useState(null);
  const [updateBankName, setUpdateBankName] = useState('');
  const [updateAccountNo, setUpdateAccountNo] = useState('');
  const [updateAccountName, setUpdateAccountName] = useState('');
  const [savingBankInfo, setSavingBankInfo] = useState(false);

  // Modal hướng dẫn gửi trả sách cho Shop khi đổi trả được duyệt
  const [returnGuideOrder, setReturnGuideOrder] = useState(null);
  const [copiedAddress, setCopiedAddress] = useState(false);
  const [copiedPhone, setCopiedPhone] = useState(false);

  // Cancel order modal state
  const [cancelModalOrder, setCancelModalOrder] = useState(null);
  const [cancelReason, setCancelReason] = useState('Khách hàng thay đổi ý định');

  // Receipt modal state (In biên lai bán lẻ khổ chuẩn)
  const [receiptModalOrder, setReceiptModalOrder] = useState(null);

  // VietQR payment modal state
  const [qrPaymentOrder, setQrPaymentOrder] = useState(null);
  const [activeTransferMethod, setActiveTransferMethod] = useState(null);
  const [confirmingPayment, setConfirmingPayment] = useState(false);
  const [copiedBank, setCopiedBank] = useState(false);

  useEffect(() => {
    async function loadPaymentConfig() {
      try {
        const res = await customerApi.getActivePaymentConfigs();
        const list = Array.isArray(res) ? res : (res?.data || []);
        const method = list.find((c) => c.LoaiPhuongThuc === 'ChuyenKhoan' && (c.TrangThai === 1 || c.TrangThai === true));
        if (method) setActiveTransferMethod(method);
      } catch (err) {
        console.error('Lỗi tải cấu hình ngân hàng:', err);
      }
    }
    loadPaymentConfig();
  }, []);

  const handleConfirmOrderPayment = async (orderId) => {
    if (!orderId) return;
    setConfirmingPayment(true);
    try {
      await customerApi.confirmPayment(orderId);
      showToast('Xác nhận thanh toán thành công! Người bán đã có thể tiếp nhận và chuẩn bị hàng.', 'success');
      setQrPaymentOrder(null);
      fetchOrders();
    } catch (err) {
      showToast(err.message || 'Lỗi khi xác nhận thanh toán', 'error');
    } finally {
      setConfirmingPayment(false);
    }
  };

  // Kiểm tra thời hạn thanh toán (Lựa chọn 2: 48 giờ / 2 ngày)
  const getPaymentExpiryInfo = (ord) => {
    if (!ord || ord.PhuongThucThanhToan !== 'ChuyenKhoan') return null;
    if (ord.TrangThaiThanhToan === 'DaThanhToan' || ord.TrangThaiThanhToan === 'HoanTien') return null;
    if (['DaHuy', 'DaDoiTra', 'HoanThanh'].includes(ord.TrangThaiDonHang)) return null;

    const orderTime = new Date(ord.NgayDat).getTime();
    if (isNaN(orderTime)) return null;

    const expiryTime = orderTime + 48 * 60 * 60 * 1000; // 48 giờ
    const diffMs = expiryTime - Date.now();

    const expiryDate = new Date(expiryTime);
    const dateFormatted = `${expiryDate.getHours().toString().padStart(2, '0')}:${expiryDate.getMinutes().toString().padStart(2, '0')} ${expiryDate.toLocaleDateString('vi-VN')}`;

    if (diffMs <= 0) {
      return {
        isExpired: true,
        text: 'Đã quá hạn thanh toán 48 giờ (Đang tự động hủy)',
        dateFormatted,
      };
    }

    const totalMinutes = Math.floor(diffMs / (1000 * 60));
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;

    return {
      isExpired: false,
      text: `Hạn thanh toán: còn ${hours}h ${minutes}m (trước ${dateFormatted})`,
      hours,
      minutes,
      dateFormatted,
    };
  };

  const fetchOrders = async () => {
    if (!user) {
      setOrders([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await customerApi.getOrders({
        userId: user.NguoiDungId,
        status: selectedStatus,
      });
      setOrders(data || []);
    } catch (err) {
      console.error('Lỗi tải lịch sử đơn hàng:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, [user, selectedStatus]);

  const handleOpenCancelModal = (order) => {
    setCancelModalOrder(order);
    setCancelReason('Khách hàng thay đổi ý định');
  };

  const handleConfirmCancelOrder = async () => {
    if (!cancelModalOrder) return;
    try {
      await customerApi.cancelOrder(cancelModalOrder.DonHangId, { lyDo: cancelReason });
      showToast('Đã hủy đơn hàng thành công');
      setCancelModalOrder(null);
      fetchOrders();
    } catch (err) {
      showToast(err.message || 'Lỗi khi hủy đơn hàng', 'error');
    }
  };

  const handleConfirmReceived = async (orderId) => {
    try {
      await customerApi.confirmReceived(orderId);
      showToast('Đã xác nhận nhận hàng thành công! Bạn có thể đánh giá truyện ngay.');
      fetchOrders();
    } catch (err) {
      showToast(err.message || 'Lỗi xác nhận nhận hàng', 'error');
    }
  };

  const handleOpenReviewModal = (ord) => {
    const items = ord.ChiTietDonHangs || ord.Items || [];
    if (items.length === 0) return;
    setReviewModalData({ order: ord, items });
    setSelectedProductIdToReview(items[0].SanPhamId);
    setReviewStars(5);
    setReviewContent('');
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (!reviewModalData || !selectedProductIdToReview) return;
    const selectedItem = reviewModalData.items.find((i) => i.SanPhamId === selectedProductIdToReview);
    try {
      await customerApi.submitReview({
        sanPhamId: selectedProductIdToReview,
        chiTietDonHangId: selectedItem?.ChiTietDonHangId || null,
        userId: user?.NguoiDungId,
        soSao: reviewStars,
        noiDung: reviewContent.trim(),
      });
      showToast('Cảm ơn bạn đã đánh giá tác phẩm!');
      setReviewModalData(null);
      setReviewContent('');
    } catch (err) {
      showToast(err.message || 'Lỗi gửi đánh giá', 'error');
    }
  };

  // Xử lý upload ảnh minh chứng đổi trả (U055)
  const handleImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setReturnImagePreview(reader.result);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmitReturn = async (e) => {
    e.preventDefault();
    if (!returnModalData) return;
    try {
      await customerApi.submitReturn({
        userId: user?.NguoiDungId || returnModalData?.NguoiDungId,
        donHangId: returnModalData.DonHangId,
        chiTietDonHangId: returnModalData?.ChiTietDonHangs?.[0]?.ChiTietDonHangId,
        lyDo: returnReason,
        moTa: returnDesc.trim(),
        anhMinhChung: returnImagePreview || '',
        nganHangHoanTien: returnBankName.trim(),
        soTaiKhoanHoanTien: returnAccountNo.trim(),
        tenChuTaiKhoanHoanTien: returnAccountName.trim().toUpperCase(),
      });
      showToast('Yêu cầu đổi trả đã được gửi đi thành công. Shop sẽ xử lý trong 24h.');
      setReturnModalData(null);
      setReturnDesc('');
      setReturnImagePreview(null);
      setReturnBankName('');
      setReturnAccountNo('');
      setReturnAccountName('');
      fetchOrders();
    } catch (err) {
      showToast(err.message || 'Lỗi gửi yêu cầu đổi trả', 'error');
    }
  };

  const handleOpenBankModal = (ord) => {
    setBankModalOrder(ord);
    setUpdateBankName(ord.DoiTra?.NganHangHoanTien || '');
    setUpdateAccountNo(ord.DoiTra?.SoTaiKhoanHoanTien || '');
    setUpdateAccountName(ord.DoiTra?.TenChuTaiKhoanHoanTien || user?.HoTen || ord.TenNguoiNhan || '');
  };

  const handleSaveReturnBankInfo = async (e) => {
    e.preventDefault();
    if (!bankModalOrder || !bankModalOrder.DoiTra?.DoiTraId) return;
    if (!updateBankName.trim() || !updateAccountNo.trim() || !updateAccountName.trim()) {
      showToast('Vui lòng điền đầy đủ Tên ngân hàng, Số tài khoản và Tên chủ tài khoản', 'error');
      return;
    }
    setSavingBankInfo(true);
    try {
      await customerApi.updateReturnBankInfo(bankModalOrder.DoiTra.DoiTraId, {
        nganHang: updateBankName.trim(),
        soTaiKhoan: updateAccountNo.trim(),
        tenChuTaiKhoan: updateAccountName.trim().toUpperCase(),
      });
      showToast('Đã lưu thông tin tài khoản nhận tiền hoàn thành công!');
      setBankModalOrder(null);
      fetchOrders();
    } catch (err) {
      showToast(err.message || 'Lỗi cập nhật tài khoản nhận hoàn tiền', 'error');
    } finally {
      setSavingBankInfo(false);
    }
  };

  const handleReOrder = (ord) => {
    const items = ord.ChiTietDonHangs || ord.Items || [];
    if (reOrder) {
      reOrder(items);
      setCurrentTab('cart');
    }
  };

  const statusTabs = [
    { key: 'All', label: 'Tất cả đơn hàng' },
    { key: 'ChoXacNhan', label: 'Chờ xác nhận' },
    { key: 'DaXacNhan', label: 'Đã xác nhận' },
    { key: 'DangChuanBi', label: 'Đang chuẩn bị' },
    { key: 'DangGiao', label: 'Đang giao' },
    { key: 'HoanThanh', label: 'Hoàn thành' },
    { key: 'YeuCauDoiTra', label: 'Đổi trả / Hoàn tiền' },
    { key: 'DaHuy', label: 'Đã hủy' },
  ];

  const getStatusBadge = (status) => {
    switch (status) {
      case 'ChoXacNhan':
        return <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800">Chờ xác nhận</span>;
      case 'DaXacNhan':
        return <span className="px-3 py-1 rounded-full text-xs font-bold bg-sky-100 text-sky-800">Đã duyệt</span>;
      case 'DangChuanBi':
      case 'DangXuLy':
        return <span className="px-3 py-1 rounded-full text-xs font-bold bg-purple-100 text-purple-800">Đang chuẩn bị</span>;
      case 'DangGiao':
        return <span className="px-3 py-1 rounded-full text-xs font-bold bg-blue-100 text-blue-800">Đang giao hàng</span>;
      case 'DaGiao':
        return <span className="px-3 py-1 rounded-full text-xs font-bold bg-teal-100 text-teal-800">Đã giao hàng</span>;
      case 'HoanThanh':
      case 'HoanTat':
        return <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">Hoàn tất</span>;
      case 'YeuCauDoiTra':
        return <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300 flex items-center gap-1"><RotateCcw className="w-3 h-3 text-amber-600 animate-spin" /> Đang chờ duyệt đổi trả</span>;
      case 'DaDoiTra':
        return <span className="px-3 py-1 rounded-full text-xs font-bold bg-purple-100 text-purple-800 border border-purple-300 flex items-center gap-1"><CheckCircle2 className="w-3 h-3 text-purple-600" /> Đã chấp thuận đổi trả (100%)</span>;
      case 'DaHuy':
        return <span className="px-3 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-800">Đã hủy</span>;
      default:
        return <span className="px-3 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-800">{status}</span>;
    }
  };

  const getStepIndex = (status) => {
    switch (status) {
      case 'ChoXacNhan': return 0;
      case 'DaXacNhan': return 1;
      case 'DangChuanBi': return 2;
      case 'DangGiao': return 3;
      case 'HoanThanh': return 4;
      default: return -1;
    }
  };

  const getReturnStepIndex = (ord) => {
    const returnStatus = ord?.DoiTra?.TrangThai;
    const orderStatus = ord?.TrangThaiDonHang;

    // Đơn đã hủy hoặc yêu cầu đổi trả bị từ chối/hủy
    if (orderStatus === 'DaHuy' || returnStatus === 'DaHuy' || returnStatus === 'TuChoi') {
      return -1;
    }

    // 1. Hoàn tất đổi trả / hoàn tiền 100%
    if (
      orderStatus === 'DaDoiTra' ||
      ord?.TrangThaiQuyetToan === 'HoanTien' ||
      returnStatus === 'HoanTat' ||
      returnStatus === 'ChapNhanHoanTien'
    ) {
      return 4; // Cả 5 bước đã xong (0..4)
    }

    if (returnStatus === 'DaNhanHang') {
      return 3; // Shop nhận hàng -> bước 3 (đang chờ Sàn hoàn tiền bước 4)
    }

    // 2. Người bán hoặc Sàn đã chấp nhận yêu cầu
    if (
      returnStatus === 'NguoiBanChapNhan' ||
      returnStatus === 'ChoShopNhanHang' ||
      returnStatus === 'DangTraHang'
    ) {
      if (ord?.DoiTra?.SoTaiKhoanHoanTien) {
        return 2; // Đã gửi trả sách & nhập STK -> Chờ Shop nhận hàng tại kho
      }
      return 1; // Shop đã chấp thuận, đang chờ khách đóng gói gửi hàng & nhập STK
    }

    // 3. Người bán từ chối -> Đang chờ Sàn phân xử
    if (returnStatus === 'NguoiBanTuChoi') {
      return 1;
    }

    // 4. Mới gửi yêu cầu đổi trả
    return 0;
  };

  // Kiểm tra đơn hàng có đủ điều kiện yêu cầu đổi trả (U052) trong 3 ngày bảo hành không:
  const isEligibleForReturn = (ord) => {
    if (!ord) return false;
    const st = ord.TrangThaiDonHang;
    if (st !== 'HoanThanh' && st !== 'HoanTat' && st !== 'DaGiao') return false;

    // Đơn đã có yêu cầu đổi trả hoặc khiếu nại đang xử lý
    if (st === 'YeuCauDoiTra' || st === 'DoiTra' || ord.DoiTra) return false;

    // Nếu backend đã tính toán sẵn cờ isWithinWarranty
    if (ord.isWithinWarranty !== undefined) return Boolean(ord.isWithinWarranty);

    // Tính theo mốc thời gian hoàn tất / giao hàng (quy định 3 ngày = 72 giờ đổi trả)
    const completedDateStr = ord.NgayGiaoHang || ord.NgayCapNhat || ord.NgayDat;
    if (!completedDateStr) return false;

    const completedTime = new Date(completedDateStr).getTime();
    if (isNaN(completedTime)) return false;

    // 3 ngày = 3 * 24 * 60 * 60 * 1000 ms
    const threeDaysMs = 3 * 24 * 60 * 60 * 1000;
    return Date.now() < (completedTime + threeDaysMs);
  };

  return (
    <div className="space-y-8 pb-16">
      <div className="border-b border-slate-200 pb-4">
        <h1 className="text-2xl font-extrabold text-slate-900 font-display">
          Lịch Sử Đơn Hàng Của Bạn
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Theo dõi tiến trình vận chuyển đơn hàng theo thời gian thực, xác nhận nhận hàng và đánh giá chất lượng truyện
        </p>
      </div>

      {/* Status tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 no-scrollbar">
        {statusTabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setSelectedStatus(tab.key)}
            className={`px-4 py-2 rounded-2xl text-xs font-bold whitespace-nowrap transition-all ${
              selectedStatus === tab.key
                ? 'bg-orange-500 text-white shadow-md shadow-orange-500/25'
                : 'bg-white text-slate-600 border border-slate-200 hover:border-orange-300'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Orders List / Skeleton / Empty State */}
      {loading ? (
        <div className="space-y-4">
          <OrderCardSkeleton />
          <OrderCardSkeleton />
        </div>
      ) : !user ? (
        /* Not logged in State */
        <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center max-w-lg mx-auto space-y-4 shadow-2xs">
          <div className="w-20 h-20 bg-orange-50 text-orange-500 rounded-3xl flex items-center justify-center mx-auto shadow-inner">
            <Package className="w-10 h-10" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-800">Vui lòng đăng nhập</h3>
            <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto">
              Bạn cần đăng nhập vào tài khoản của mình để xem và quản lý lịch sử đơn hàng thực tế từ cơ sở dữ liệu Bookora.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCurrentTab('login')}
            className="px-6 py-2.5 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white rounded-xl text-xs font-bold shadow-lg shadow-orange-500/20 transition-all inline-flex items-center gap-2"
          >
            Đăng Nhập Tài Khoản
          </button>
        </div>
      ) : orders.length === 0 ? (
        /* Empty State */
        <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center max-w-lg mx-auto space-y-4 shadow-2xs">
          <div className="w-20 h-20 bg-orange-50 text-orange-500 rounded-3xl flex items-center justify-center mx-auto shadow-inner">
            <Package className="w-10 h-10" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-800">Chưa có đơn hàng nào</h3>
            <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto">
              Tài khoản của bạn chưa có giao dịch nào ở trạng thái này. Hãy dạo kho truyện Bookora để sắm cho mình những bộ truyện yêu thích!
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCurrentTab('productList')}
            className="px-6 py-2.5 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white rounded-xl text-xs font-bold shadow-lg shadow-orange-500/20 transition-all inline-flex items-center gap-2"
          >
            <ShoppingBag className="w-4 h-4" /> Đi Mua Sắm Ngay
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {orders.map((ord) => {
            const items = ord.ChiTietDonHangs || ord.Items || [];
            const isExpanded = expandedOrderId === ord.DonHangId;
            const isCancelled = ord.TrangThaiDonHang === 'DaHuy';
            const isReturnOrder = !isCancelled && (
              ord.TrangThaiDonHang === 'YeuCauDoiTra' ||
              ord.TrangThaiDonHang === 'DaDoiTra' ||
              ord.TrangThaiQuyetToan === 'HoanTien' ||
              (Boolean(ord.DoiTra) && ord.DoiTra?.TrangThai !== 'TuChoi' && ord.DoiTra?.TrangThai !== 'DaHuy')
            );
            const activeSteps = isReturnOrder ? RETURN_TIMELINE_STEPS : TIMELINE_STEPS;
            const currentStepIdx = isReturnOrder ? getReturnStepIndex(ord) : getStepIndex(ord.TrangThaiDonHang);

            return (
              <div
                key={ord.DonHangId}
                className="bg-white rounded-3xl border border-slate-200/90 p-5 sm:p-6 shadow-xs space-y-5 hover:border-slate-300 transition-all"
              >
                {/* Order Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-100 gap-2">
                  <div className="flex items-center gap-3 flex-wrap">
                    <span className="font-extrabold text-slate-900 text-sm font-display">
                      Mã đơn #{ord.DonHangId}
                    </span>
                    <span className="text-xs text-slate-300">|</span>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-orange-50 text-orange-700 border border-orange-200 font-bold text-xs shadow-2xs">
                      <Store className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                      <span>{ord.TenCuaHang || ord.CuaHang?.TenCuaHang || (ord.CuaHangId > 0 ? `Gian Hàng #${ord.CuaHangId}` : 'Gian Hàng Bookora')}</span>
                    </span>
                    <span className="text-xs text-slate-300">|</span>
                    <span className="text-xs text-slate-500">
                      {new Date(ord.NgayDat).toLocaleString('vi-VN')}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {/* Badge trạng thái thanh toán VietQR */}
                    {ord.PhuongThucThanhToan === 'ChuyenKhoan' && (
                      ord.TrangThaiThanhToan === 'HoanTien' ? (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-purple-100 text-purple-800 border border-purple-200">
                          ↩ Đã hoàn tiền VietQR
                        </span>
                      ) : ord.TrangThaiThanhToan === 'DaThanhToan' ? (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                          ✓ Đã thanh toán VietQR
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                          Chờ thanh toán VietQR
                        </span>
                      )
                    )}
                    <button
                      type="button"
                      onClick={() => setReceiptModalOrder(ord)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-orange-50 hover:text-orange-600 hover:border-orange-200 border border-slate-200 rounded-lg transition-all cursor-pointer"
                      title="Xem trước và in biên lai bán lẻ"
                    >
                      <Printer className="w-3.5 h-3.5 text-orange-500" />
                      <span className="hidden sm:inline">In biên lai</span>
                    </button>
                    {getStatusBadge(ord.TrangThaiDonHang)}
                  </div>
                </div>

                {/* TRACKING TIMELINE (U041: Thanh timeline trực quan - Tự động đồng bộ Tiến trình Vận chuyển hoặc Đổi trả) */}
                <div className={`p-4 rounded-2xl border space-y-3 transition-colors ${
                  isReturnOrder ? 'bg-emerald-50/50 border-emerald-100' : 'bg-slate-50/70 border-slate-100'
                }`}>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold flex items-center gap-1.5 text-slate-800">
                      {isReturnOrder ? (
                        <>
                          <RotateCcw className="w-4 h-4 text-emerald-600" />
                          <span className="text-emerald-950 font-extrabold">Tiến Trình Đổi Trả &amp; Hoàn Tiền</span>
                          {ord.TrangThaiDonHang === 'DaDoiTra' || ord.DoiTra?.TrangThai === 'HoanTat' || ord.DoiTra?.TrangThai === 'ChapNhanHoanTien' || ord.TrangThaiQuyetToan === 'HoanTien' ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                              Đã hoàn tiền 100%
                            </span>
                          ) : ord.DoiTra?.TrangThai === 'DaNhanHang' ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-200">
                              Shop đã nhận sách (Chờ Sàn hoàn tiền)
                            </span>
                          ) : (ord.DoiTra?.TrangThai === 'ChoShopNhanHang' || ord.DoiTra?.TrangThai === 'NguoiBanChapNhan') ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-200">
                              Chờ nhận hàng hoàn
                            </span>
                          ) : ord.DoiTra?.TrangThai === 'NguoiBanTuChoi' ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800 border border-purple-200">
                              Sàn đang phân xử
                            </span>
                          ) : (ord.DoiTra?.TrangThai === 'DaHuy' || ord.DoiTra?.TrangThai === 'TuChoi') ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                              Đã đóng khiếu nại
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                              Chờ Shop tiếp nhận
                            </span>
                          )}
                        </>
                      ) : (
                        <>
                          <Truck className="w-4 h-4 text-orange-500" />
                          <span>Tiến Trình Vận Chuyển Đơn Hàng</span>
                        </>
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() => setExpandedOrderId(isExpanded ? null : ord.DonHangId)}
                      className={`text-[11px] font-bold hover:underline flex items-center gap-0.5 ${
                        isReturnOrder ? 'text-emerald-700' : 'text-orange-600'
                      }`}
                    >
                      {isExpanded ? 'Thu gọn' : 'Xem chi tiết'}
                      {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                  </div>

                  {isCancelled ? (
                    <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-semibold flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2">
                        <XCircle className="w-4 h-4 text-rose-500 flex-shrink-0" />
                        <span>Đơn hàng đã được hủy bỏ. Lý do: {ord.GhiChu || 'Khách hàng yêu cầu hủy đơn'}</span>
                      </div>
                      {ord.TrangThaiThanhToan === 'HoanTien' && (
                        <span className="px-2.5 py-0.5 bg-purple-100 text-purple-800 font-bold rounded-lg border border-purple-200 text-[11px] shrink-0">
                          Đang hoàn tiền 100% VietQR ({Number(ord.TongTien || 0).toLocaleString()}đ)
                        </span>
                      )}
                    </div>
                  ) : (
                    <div className="pt-2">
                      {/* Timeline bar */}
                      <div className="relative flex items-center justify-between">
                        {/* Connecting Line */}
                        <div className="absolute top-4 left-6 right-6 h-1 bg-slate-200 -z-0">
                          <div
                            className={`h-full transition-all duration-500 ${
                              isReturnOrder ? 'bg-emerald-600' : 'bg-orange-500'
                            }`}
                            style={{
                              width: `${Math.max(0, (currentStepIdx / (activeSteps.length - 1)) * 100)}%`,
                            }}
                          ></div>
                        </div>

                        {activeSteps.map((step, idx) => {
                          const IconComp = step.icon;
                          const isDone = currentStepIdx >= idx;
                          const isCurrent = currentStepIdx === idx;

                          const doneClass = isReturnOrder
                            ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/30'
                            : 'bg-orange-500 text-white shadow-md shadow-orange-500/30';
                          const ringClass = isReturnOrder
                            ? 'ring-4 ring-emerald-200 scale-110'
                            : 'ring-4 ring-orange-200 scale-110';

                          return (
                            <div key={step.key} className="relative z-10 flex flex-col items-center text-center">
                              <div
                                className={`w-8 h-8 rounded-full flex items-center justify-center transition-all ${
                                  isDone
                                    ? doneClass
                                    : 'bg-white text-slate-300 border-2 border-slate-200'
                                } ${isCurrent ? ringClass : ''}`}
                                title={step.desc}
                              >
                                <IconComp className="w-4 h-4" />
                              </div>
                              <span
                                className={`text-[10px] mt-1.5 font-bold ${
                                  isDone
                                    ? isReturnOrder ? 'text-emerald-900' : 'text-slate-800'
                                    : 'text-slate-400'
                                }`}
                              >
                                {step.label}
                              </span>
                            </div>
                          );
                        })}
                      </div>

                      {/* Expanded History Logs */}
                      {isExpanded && (
                        <div className="mt-4 pt-3 border-t border-slate-200/60 space-y-2 text-xs">
                          {isReturnOrder ? (
                            <>
                              <div className="flex items-start gap-2 text-slate-600">
                                <span className="font-bold text-slate-800">Mã yêu cầu đổi trả:</span>
                                <span className="font-mono text-purple-700 font-bold">#DT{ord.DoiTra?.DoiTraId || ord.DonHangId}</span>
                              </div>
                              <div className="flex items-start gap-2 text-slate-600">
                                <span className="font-bold text-slate-800">Lý do đổi trả:</span>
                                <span>{ord.DoiTra?.LyDo || 'Khách yêu cầu đổi trả hàng'}</span>
                              </div>
                              {ord.DoiTra?.MoTa && (
                                <div className="flex items-start gap-2 text-slate-600">
                                  <span className="font-bold text-slate-800">Mô tả chi tiết:</span>
                                  <span className="italic">"{ord.DoiTra.MoTa}"</span>
                                </div>
                              )}
                              {ord.DoiTra?.PhanHoiNguoiBan && (
                                <div className="flex items-start gap-2 text-slate-600">
                                  <span className="font-bold text-slate-800">Phản hồi từ Shop:</span>
                                  <span className="italic text-blue-800">"{ord.DoiTra.PhanHoiNguoiBan}"</span>
                                </div>
                              )}
                              {ord.DoiTra?.SoTaiKhoanHoanTien && (
                                <div className="flex items-start gap-2 text-slate-600">
                                  <span className="font-bold text-slate-800">Tài khoản nhận tiền hoàn:</span>
                                  <span className="font-semibold text-emerald-800">
                                    {ord.DoiTra.NganHangHoanTien} - {ord.DoiTra.SoTaiKhoanHoanTien} ({ord.DoiTra.TenChuTaiKhoanHoanTien})
                                  </span>
                                </div>
                              )}
                              <div className="flex items-start gap-2 text-slate-400 text-[11px] pt-1 border-t border-slate-100">
                                <span>✓ Đơn hàng gốc đã giao thành công trước đó tới: {ord.TenNguoiNhan} ({ord.DiaChiGiaoHang})</span>
                              </div>
                            </>
                          ) : (
                            <>
                              <div className="flex items-start gap-2 text-slate-600">
                                <span className="font-bold text-slate-800">Địa chỉ giao:</span>
                                <span>{ord.DiaChiGiaoHang || 'Địa chỉ mặc định'}</span>
                              </div>
                              <div className="flex items-start gap-2 text-slate-600">
                                <span className="font-bold text-slate-800">Người nhận:</span>
                                <span>{ord.TenNguoiNhan} ({ord.SoDienThoaiNhan})</span>
                              </div>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Items in order */}
                <div className="divide-y divide-slate-100">
                  {items.map((it) => (
                    <div key={it.ChiTietDonHangId || it.SanPhamId} className="py-3 flex items-center justify-between gap-4">
                      <Link
                        to={getProductPath(it, it.TenSanPham)}
                        state={{ productId: it.SanPhamId, product: it }}
                        className="flex items-center gap-3 group no-underline text-left min-w-0 flex-1"
                      >
                        <img
                          src={it.HinhAnhChinh || 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=100&auto=format&fit=crop&q=80'}
                          alt=""
                          className="w-12 h-16 object-cover rounded-xl border border-slate-200 flex-shrink-0 group-hover:opacity-90 transition-opacity"
                        />
                        <div className="min-w-0">
                          <h4 className="text-xs sm:text-sm font-bold text-slate-800 line-clamp-1 group-hover:text-orange-600 transition-colors">
                            {it.TenSanPham}
                          </h4>
                          {it.TenBienThe && (
                            <span className="inline-block text-[11px] text-slate-600 font-medium bg-slate-100 px-2 py-0.5 rounded-sm mt-0.5">
                              Phân loại: {it.TenBienThe}
                            </span>
                          )}
                          <span className="text-xs text-slate-400 block mt-0.5">
                            {Number(it.DonGia || 0).toLocaleString()}đ x {it.SoLuong} cuốn
                          </span>
                        </div>
                      </Link>
                      <span className="text-xs font-black text-slate-800 shrink-0">
                        {Number(it.ThanhTien || it.DonGia * it.SoLuong || 0).toLocaleString()}đ
                      </span>
                    </div>
                  ))}
                </div>

                {/* RETURN STATUS BANNER (Hiển thị tiến trình tiếp nhận và quyết định đổi trả) */}
                {(ord.TrangThaiDonHang === 'YeuCauDoiTra' || ord.TrangThaiDonHang === 'DaDoiTra' || ord.DoiTra) && (
                  <div className="mt-4 pt-3 border-t border-dashed border-slate-200">
                    {/* Trường hợp 1: Chờ xử lý ban đầu */}
                    {(!ord.DoiTra?.TrangThai || ord.DoiTra?.TrangThai === 'ChoDuyet' || ord.DoiTra?.TrangThai === 'ChoXuLy') && ord.TrangThaiDonHang === 'YeuCauDoiTra' && !isCancelled && (
                      <div className="bg-amber-50/80 border border-amber-200/90 rounded-2xl p-4 text-xs space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="font-extrabold text-amber-900 flex items-center gap-1.5 text-sm">
                            <Clock className="w-4 h-4 text-amber-600" />
                            Yêu Cầu Hoàn Trả Đang Chờ Shop &amp; Sàn Tiếp Nhận
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-200/60 text-amber-900">
                            Đang xử lý trong 24h
                          </span>
                        </div>
                        <div className="text-slate-700">
                          <strong>Lý do bạn gửi:</strong> {ord.DoiTra?.LyDo || 'Khách yêu cầu đổi trả'}
                          {ord.DoiTra?.MoTa && <span className="text-slate-500 italic block mt-0.5">"{ord.DoiTra.MoTa}"</span>}
                        </div>
                        <p className="text-[11px] text-amber-800">
                          ℹ️ Yêu cầu của bạn đã được chuyển đến Shop và Ban Quản Trị Bookora. Tiền đơn hàng đang được đóng băng an toàn trong hệ thống ký quỹ Escrow.
                        </p>
                      </div>
                    )}

                    {/* Trường hợp 1.1: Người bán từ chối - Chuyển Ban Quản Trị Sàn phân xử trọng tài */}
                    {ord.DoiTra?.TrangThai === 'NguoiBanTuChoi' && !isCancelled && (
                      <div className="bg-purple-50/90 border border-purple-200 rounded-2xl p-4 text-xs space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="font-extrabold text-purple-900 flex items-center gap-1.5 text-sm">
                            <Clock className="w-4 h-4 text-purple-600" />
                            Shop Đã Từ Chối • Ban Quản Trị Bookora Đang Phân Xử Trọng Tài
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-purple-200 text-purple-900">
                            Đang trọng tài
                          </span>
                        </div>
                        <div className="text-slate-700">
                          <strong>Phản hồi từ Shop:</strong> "{ord.DoiTra?.PhanHoiNguoiBan || 'Người bán từ chối yêu cầu đổi trả.'}"
                        </div>
                        <p className="text-[11px] text-purple-800">
                          ℹ️ Tiền thanh toán của bạn vẫn được đóng băng an toàn trong quỹ Escrow. Ban Quản Trị Sàn Bookora đang xem xét bằng chứng và phản hồi của Shop để ban hành phán quyết công bằng nhất.
                        </p>
                      </div>
                    )}

                    {/* Trường hợp 1.2: Người bán hoặc Admin chấp nhận đổi trả -> Chờ Shop nhận hàng hoàn */}
                    {(ord.DoiTra?.TrangThai === 'NguoiBanChapNhan' || ord.DoiTra?.TrangThai === 'ChoShopNhanHang' || ord.DoiTra?.TrangThai === 'DangTraHang') && !isCancelled && (
                      <div className="bg-blue-50/90 border border-blue-200 rounded-2xl p-4 text-xs space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-blue-200 pb-2.5">
                          <div>
                            <span className="font-extrabold text-blue-900 flex items-center gap-1.5 text-sm">
                              <CheckCircle2 className="w-4 h-4 text-blue-600" />
                              Yêu Cầu Đổi Trả Đã Được Chấp Thuận • Chờ Shop Nhận Hàng Để Hoàn Tiền
                            </span>
                            <p className="text-[11px] text-blue-700 mt-0.5">
                              Vui lòng đóng gói và gửi trả sách về địa chỉ kho của Shop. Khi Shop tiếp nhận hàng hoàn, tiền sẽ được hoàn trả 100%.
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setReturnGuideOrder(ord)}
                              className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-xs flex items-center gap-1 cursor-pointer transition shadow-xs"
                            >
                              <Truck className="w-3.5 h-3.5" />
                              <span>Hướng dẫn gửi hàng</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenBankModal(ord)}
                              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs flex items-center gap-1 cursor-pointer transition shadow-xs"
                            >
                              <CreditCard className="w-3.5 h-3.5" />
                              <span>{ord.DoiTra?.SoTaiKhoanHoanTien ? 'Sửa STK nhận tiền' : 'Nhập STK nhận tiền'}</span>
                            </button>
                          </div>
                        </div>

                        {/* Thông tin tài khoản nhận hoàn tiền */}
                        <div className="bg-white/80 p-2.5 rounded-xl border border-blue-200 text-[11px] flex items-center justify-between">
                          <div>
                            <span className="font-bold text-slate-700">💳 Tài khoản nhận tiền hoàn: </span>
                            {ord.DoiTra?.SoTaiKhoanHoanTien ? (
                              <span className="font-semibold text-emerald-800">
                                {ord.DoiTra.NganHangHoanTien} - {ord.DoiTra.SoTaiKhoanHoanTien} ({ord.DoiTra.TenChuTaiKhoanHoanTien})
                              </span>
                            ) : (
                              <span className="text-amber-700 italic">Chưa cung cấp. Vui lòng bấm "Nhập STK nhận tiền" để nhận hoàn tiền.</span>
                            )}
                          </div>
                        </div>

                        {ord.DoiTra?.PhanHoiNguoiBan && (
                          <div className="text-slate-700 text-[11px]">
                            <strong>Hướng dẫn từ Shop:</strong> "{ord.DoiTra.PhanHoiNguoiBan}"
                          </div>
                        )}
                        {ord.DoiTra?.PhanHoiAdmin && (
                          <div className="text-slate-700 text-[11px]">
                            <strong>Phán quyết từ Ban Quản Trị:</strong> "{ord.DoiTra.PhanHoiAdmin}"
                          </div>
                        )}
                      </div>
                    )}

                    {/* Trường hợp 1.3: Shop đã nhận lại sách hoàn về kho -> Chờ Ban Quản Trị Sàn tự chuyển khoản hoàn tiền */}
                    {ord.DoiTra?.TrangThai === 'DaNhanHang' && !isCancelled && (
                      <div className="bg-sky-50 border border-sky-300 rounded-2xl p-4 text-xs space-y-2.5 shadow-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-extrabold text-sky-950 flex items-center gap-1.5 text-sm">
                            <Package className="w-4 h-4 text-sky-600" />
                            Shop Đã Nhận Lại Sách Hoàn • Chờ Admin Tự Chuyển Khoản Hoàn Tiền
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-sky-200 text-sky-900">
                            Chờ Admin chuyển khoản
                          </span>
                        </div>
                        <p className="text-slate-700 leading-relaxed">
                          Shop đã xác nhận nhận lại sách hoàn tại kho. Ban Quản Trị Sàn Bookora đang tiến hành tự chuyển khoản hoàn trả{' '}
                          <strong className="text-sky-900 font-bold">
                            {((ord.TongTien || 0) + (ord.PhiVanChuyen > 0 ? ord.PhiVanChuyen : 32000)).toLocaleString('vi-VN')} đ
                          </strong>{' '}
                          (gồm {ord.TongTien?.toLocaleString('vi-VN')}đ tiền hàng + tiền ship lúc đầu chưa trừ hoa hồng, và +{(ord.PhiVanChuyen > 0 ? ord.PhiVanChuyen : 32000).toLocaleString('vi-VN')}đ tiền ship lấy sách hoàn) về tài khoản ngân hàng của bạn.
                        </p>
                        {ord.DoiTra?.SoTaiKhoanHoanTien && (
                          <div className="bg-white/90 p-2.5 rounded-xl border border-sky-200 text-[11px]">
                            <span className="font-bold text-sky-900">💳 STK nhận hoàn tiền: </span>
                            <span className="font-semibold text-slate-800">
                              {ord.DoiTra.NganHangHoanTien} - {ord.DoiTra.SoTaiKhoanHoanTien} ({ord.DoiTra.TenChuTaiKhoanHoanTien})
                            </span>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Trường hợp 2: Chấp thuận hoàn tiền 100% / Hoàn tất đổi trả */}
                    {(ord.TrangThaiDonHang === 'DaDoiTra' || ord.DoiTra?.TrangThai === 'ChapNhanHoanTien' || ord.DoiTra?.TrangThai === 'HoanTat') && (
                      <div className="bg-gradient-to-r from-emerald-50 via-teal-50 to-green-50 border border-emerald-300 rounded-2xl p-4 text-xs space-y-3 shadow-xs">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-emerald-200/60 pb-2.5">
                          <div>
                            <div className="font-black text-emerald-900 flex items-center gap-1.5 text-sm">
                              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                              🎉 Đổi Trả Hoàn Tất • Đã Hoàn Tiền Thành Công!
                            </div>
                            <p className="text-[11px] text-emerald-700 mt-0.5">
                              Tổng số tiền Admin đã chuyển khoản hoàn trả:{' '}
                              <strong className="font-bold text-sm text-emerald-900">
                                {((ord.TongTien || 0) + (ord.PhiVanChuyen > 0 ? ord.PhiVanChuyen : 32000)).toLocaleString('vi-VN')} đ
                              </strong>{' '}
                              (Gồm {ord.TongTien?.toLocaleString('vi-VN')}đ tiền hàng &amp; ship lúc đầu chưa trừ hoa hồng + {(ord.PhiVanChuyen > 0 ? ord.PhiVanChuyen : 32000).toLocaleString('vi-VN')}đ tiền ship lấy sách lại từ người mua).
                            </p>
                          </div>
                          {ord.DoiTra?.SoTaiKhoanHoanTien && (
                            <button
                              type="button"
                              onClick={() => handleOpenBankModal(ord)}
                              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs flex items-center gap-1 cursor-pointer transition shadow-xs"
                            >
                              <CreditCard className="w-3.5 h-3.5" />
                              <span>Xem STK nhận tiền</span>
                            </button>
                          )}
                        </div>

                        {/* Thông tin tài khoản đã nhận tiền hoàn */}
                        {ord.DoiTra?.SoTaiKhoanHoanTien && (
                          <div className="bg-white/80 p-2.5 rounded-xl border border-emerald-200 text-[11px]">
                            <span className="font-bold text-emerald-900">✓ Tiền đã được xử lý hoàn về tài khoản: </span>
                            <span className="font-semibold text-slate-800">
                              {ord.DoiTra.NganHangHoanTien} - {ord.DoiTra.SoTaiKhoanHoanTien} ({ord.DoiTra.TenChuTaiKhoanHoanTien})
                            </span>
                          </div>
                        )}

                        {ord.DoiTra?.PhanHoiAdmin && (
                          <div className="text-[11px] text-slate-600 italic bg-white/60 p-2 rounded-lg border border-emerald-100">
                            <strong>Phán quyết BQT Bookora:</strong> "{ord.DoiTra.PhanHoiAdmin}"
                          </div>
                        )}
                      </div>
                    )}

                    {/* Trường hợp 3: Bị từ chối */}
                    {ord.DoiTra?.TrangThai === 'TuChoi' && (
                      <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 text-xs space-y-1">
                        <div className="font-bold text-rose-800 flex items-center gap-1">
                          <XCircle className="w-4 h-4 text-rose-600" />
                          Yêu cầu đổi trả không được chấp thuận
                        </div>
                        <div className="text-slate-600 text-[11px]">
                          <strong>Lý do từ Ban Quản Trị:</strong> "{ord.DoiTra.PhanHoiAdmin || 'Đơn hàng không đáp ứng đủ điều kiện chính sách đổi trả của Sàn.'}"
                        </div>
                      </div>
                    )}

                    {/* Trường hợp 4: Đơn hàng đã hủy hoặc Yêu cầu đổi trả đã hủy / đóng */}
                    {(ord.DoiTra?.TrangThai === 'DaHuy' || (isCancelled && ord.DoiTra && ord.DoiTra?.TrangThai !== 'TuChoi' && ord.DoiTra?.TrangThai !== 'HoanTat')) && (
                      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-xs space-y-1.5">
                        <div className="font-bold text-slate-800 flex items-center gap-1.5 text-xs">
                          <XCircle className="w-4 h-4 text-slate-500" />
                          Yêu Cầu Đổi Trả Đã Đóng • Đơn Hàng Đã Bị Hủy
                        </div>
                        {ord.DoiTra?.PhanHoiNguoiBan && (
                          <div className="text-slate-600 text-[11px]">
                            <strong>Phản hồi từ Shop:</strong> "{ord.DoiTra.PhanHoiNguoiBan}"
                          </div>
                        )}
                        {ord.DoiTra?.PhanHoiAdmin && (
                          <div className="text-slate-600 text-[11px]">
                            <strong>Ghi chú từ Ban Quản Trị:</strong> "{ord.DoiTra.PhanHoiAdmin}"
                          </div>
                        )}
                        <p className="text-[11px] text-slate-500 italic">
                          Đơn hàng đã được hủy bỏ và đóng khiếu nại (Không còn trong tiến trình trọng tài).
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {/* Bottom Action Footer */}
                <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex flex-col gap-1.5 text-xs">
                    <div className="flex items-center gap-2 sm:gap-4 text-slate-500 text-[11px] flex-wrap">
                      <span>Tiền hàng: <strong className="text-slate-700 font-semibold">{Number(ord.TienHang || 0).toLocaleString()}đ</strong></span>
                      <span>•</span>
                      <span>Phí ship: <strong className={Number(ord.PhiVanChuyen || 0) === 0 ? "text-emerald-600 font-semibold" : "text-slate-700 font-semibold"}>
                        {Number(ord.PhiVanChuyen || 0) === 0 ? "0đ (Freeship)" : `${Number(ord.PhiVanChuyen).toLocaleString()}đ`}
                      </strong></span>
                      {Number(ord.TienGiam || 0) > 0 && (
                        <>
                          <span>•</span>
                          <span>Giảm giá: <strong className="text-emerald-600 font-semibold">-{Number(ord.TienGiam).toLocaleString()}đ</strong></span>
                        </>
                      )}
                    </div>
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span className="text-slate-600 font-bold">Tổng thanh toán:</span>
                      <span className="text-base sm:text-lg font-black text-orange-600 font-mono">
                        {Number(ord.TongTien || 0).toLocaleString()}đ
                      </span>
                      <span className="text-[11px] text-slate-400">
                        ({ord.PhuongThucThanhToan === 'COD' ? 'Thanh toán COD' : 'Chuyển khoản VietQR'})
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {/* In biên lai bán lẻ khổ chuẩn */}
                    <button
                      type="button"
                      onClick={() => setReceiptModalOrder(ord)}
                      className="px-3.5 py-2 border border-slate-300 hover:border-slate-800 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs hover:shadow-xs"
                      title="In biên lai bán lẻ khổ chuẩn A4/A5"
                    >
                      <Printer className="w-3.5 h-3.5 text-orange-600" />
                      <span>In Biên Lai</span>
                    </button>

                    {/* Nút Thanh toán ngay (VietQR) chỉ cho đơn chuyển khoản chưa thanh toán và còn hạn 48 giờ */}
                    {ord.PhuongThucThanhToan === 'ChuyenKhoan' &&
                      (ord.TrangThaiThanhToan === 'ChuaThanhToan' || ord.TrangThaiThanhToan === 'ChoThanhToan') &&
                      !['DaHuy', 'DaDoiTra', 'YeuCauDoiTra', 'HoanThanh'].includes(ord.TrangThaiDonHang) && (
                        (() => {
                          const expiry = getPaymentExpiryInfo(ord);
                          if (expiry?.isExpired) {
                            return (
                              <span className="text-[11px] font-semibold text-rose-600 bg-rose-50 border border-rose-200 px-3 py-1.5 rounded-xl flex items-center gap-1.5 shadow-2xs">
                                <Clock className="w-3.5 h-3.5 shrink-0" />
                                <span>Quá hạn thanh toán 48h (Đơn đang được tự động hủy)</span>
                              </span>
                            );
                          }
                          return (
                            <div className="flex items-center gap-2 flex-wrap">
                              {expiry && (
                                <span className="text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200/90 px-2.5 py-1.5 rounded-xl flex items-center gap-1.5" title={`Hạn chót thanh toán: ${expiry.dateFormatted}`}>
                                  <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                  <span>{expiry.text}</span>
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => setQrPaymentOrder(ord)}
                                className="px-4 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-600/20 transition-all flex items-center gap-1.5 cursor-pointer"
                              >
                                <QrCode className="w-3.5 h-3.5" />
                                <span>Thanh toán ngay (VietQR)</span>
                              </button>
                            </div>
                          );
                        })()
                    )}

                    {/* Hủy đơn hàng (U042): Chỉ cho phép hủy khi ChoXacNhan hoặc DangXuLy (chưa bàn giao ĐVVC) */}
                    {['ChoXacNhan', 'DangXuLy', 'DaXacNhan', 'DangChuanBi', 'Chờ xử lý'].includes(ord.TrangThaiDonHang) && (
                      <button
                        type="button"
                        onClick={() => handleOpenCancelModal(ord)}
                        className="px-4 py-2 border border-rose-200 hover:bg-rose-50 text-rose-600 rounded-xl text-xs font-bold transition-all cursor-pointer"
                      >
                        Hủy đơn hàng
                      </button>
                    )}

                    {/* Khi đơn đã chuyển sang DangVanChuyen / DangGiao, nút Hủy bị vô hiệu hóa */}
                    {['DangVanChuyen', 'DangGiao'].includes(ord.TrangThaiDonHang) && (
                      <button
                        type="button"
                        disabled
                        title="Đơn hàng đã bàn giao cho ĐVVC và đang vận chuyển, khách hàng không thể hủy đơn."
                        className="px-4 py-2 border border-slate-200 bg-slate-100 text-slate-400 rounded-xl text-xs font-bold cursor-not-allowed transition-all opacity-60"
                      >
                        Hủy đơn hàng
                      </button>
                    )}

                    {/* Xác nhận nhận hàng */}
                    {ord.TrangThaiDonHang === 'DangGiao' && (
                      <button
                        type="button"
                        onClick={() => handleConfirmReceived(ord.DonHangId)}
                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-600/20 transition-all flex items-center gap-1.5"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Đã nhận được hàng
                      </button>
                    )}

                    {/* Hoàn thành: Đánh giá + Đổi trả + Mua lại */}
                    {ord.TrangThaiDonHang === 'HoanThanh' && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleOpenReviewModal(ord)}
                          className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-bold shadow-xs transition-all flex items-center gap-1.5"
                        >
                          <Star className="w-3.5 h-3.5 fill-white" /> Đánh giá truyện
                        </button>

                        {/* Chỉ hiển thị nút Đổi trả nếu đơn hàng còn trong thời hạn bảo hành 3 ngày */}
                        {isEligibleForReturn(ord) ? (
                          <button
                            type="button"
                            onClick={() => setReturnModalData(ord)}
                            className="px-4 py-2 border border-slate-300 hover:bg-slate-100 text-slate-700 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-2xs cursor-pointer"
                            title="Yêu cầu đổi trả hoặc hoàn tiền trong vòng 3 ngày kể từ khi nhận hàng"
                          >
                            <RotateCcw className="w-3.5 h-3.5 text-blue-600" /> Yêu cầu đổi trả
                          </button>
                        ) : (
                          <span
                            className="px-3 py-2 bg-slate-50 border border-slate-200 text-slate-400 rounded-xl text-xs font-medium flex items-center gap-1.5 select-none"
                            title="Đơn hàng đã hoàn tất quá thời hạn 3 ngày bảo hành đổi trả."
                          >
                            <RotateCcw className="w-3.5 h-3.5 text-slate-300" /> Hết hạn đổi trả (3 ngày)
                          </span>
                        )}
                      </>
                    )}

                    {/* Mua lại đơn hàng */}
                    {(ord.TrangThaiDonHang === 'HoanThanh' || ord.TrangThaiDonHang === 'DaHuy' || ord.TrangThaiDonHang === 'DaDoiTra') && (
                      <button
                        type="button"
                        onClick={() => handleReOrder(ord)}
                        className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5"
                      >
                        <ShoppingBag className="w-3.5 h-3.5 text-orange-500" /> Mua lại
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* REVIEW MODAL (U045: Hỗ trợ chọn từng cuốn trong đơn) */}
      {reviewModalData && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-2xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl relative">
            <button
              onClick={() => setReviewModalData(null)}
              className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-slate-600 rounded-full"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              <Star className="w-5 h-5 text-amber-500 fill-amber-500" /> Đánh Giá Truyện Đã Mua
            </h3>

            {/* Chọn cuốn truyện muốn đánh giá */}
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1.5">
                Chọn cuốn truyện bạn muốn đánh giá:
              </label>
              <select
                value={selectedProductIdToReview}
                onChange={(e) => setSelectedProductIdToReview(Number(e.target.value))}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800"
              >
                {reviewModalData.items.map((it) => (
                  <option key={it.SanPhamId} value={it.SanPhamId}>
                    {it.TenSanPham}
                  </option>
                ))}
              </select>
            </div>

            {/* Số sao */}
            <div className="space-y-1">
              <span className="text-xs font-bold text-slate-700 block">Chất lượng tác phẩm:</span>
              <div className="flex items-center gap-2 text-amber-400">
                {[1, 2, 3, 4, 5].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setReviewStars(s)}
                    className="p-1 hover:scale-125 transition-transform"
                  >
                    <Star
                      className={`w-6 h-6 ${s <= reviewStars ? 'fill-amber-400 text-amber-400' : 'text-slate-200'}`}
                    />
                  </button>
                ))}
                <span className="text-xs font-extrabold text-slate-700 ml-2">
                  {reviewStars === 5
                    ? 'Xuất sắc (5 sao)'
                    : reviewStars === 4
                    ? 'Hài lòng (4 sao)'
                    : reviewStars === 3
                    ? 'Bình thường (3 sao)'
                    : 'Chưa hài lòng'}
                </span>
              </div>
            </div>

            {/* Nhận xét */}
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Nhận xét & cảm nhận của bạn *
              </label>
              <textarea
                value={reviewContent}
                onChange={(e) => setReviewContent(e.target.value)}
                placeholder="Truyện in sắc nét, bọc góc bìa kỹ càng, bản dịch mượt mà..."
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs h-24 resize-none focus:ring-2 focus:ring-orange-500 focus:outline-none"
                required
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setReviewModalData(null)}
                className="px-4 py-2 bg-slate-100 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-200"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleSubmitReview}
                className="px-5 py-2 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs font-bold shadow-md shadow-orange-500/20"
              >
                Gửi Đánh Giá Ngay
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RETURN & COMPLAINT MODAL (U051, U052, U055: Upload & Preview ảnh minh chứng) */}
      {returnModalData && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-2xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl relative">
            <button
              onClick={() => setReturnModalData(null)}
              className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-slate-600 rounded-full"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              <RotateCcw className="w-5 h-5 text-rose-500" />
              Yêu Cầu Hoàn Trả Đơn #{returnModalData.DonHangId}
            </h3>

            {/* Lý do đổi trả */}
            <div className="space-y-1.5 text-xs">
              <label className="font-bold text-slate-700 block">Lý do hoàn trả:</label>
              {[
                'Sách bị rách hoặc lỗi in ấn',
                'Giao sai tập truyện đã đặt',
                'Hàng bị hư hỏng trong quá trình vận chuyển',
                'Thiếu quà tặng kèm (Postcard/Bookmark)',
                'Khác',
              ].map((r) => (
                <label key={r} className="flex items-center gap-2 p-2 bg-slate-50 rounded-xl cursor-pointer hover:bg-slate-100">
                  <input
                    type="radio"
                    name="returnReason"
                    checked={returnReason === r}
                    onChange={() => setReturnReason(r)}
                    className="accent-rose-500"
                  />
                  <span className="text-slate-700">{r}</span>
                </label>
              ))}
            </div>

            {/* Mô tả chi tiết */}
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">Mô tả cụ thể lỗi *</label>
              <textarea
                value={returnDesc}
                onChange={(e) => setReturnDesc(e.target.value)}
                placeholder="Mô tả cụ thể số trang bị lỗi, tình trạng móp góc..."
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs h-20 resize-none focus:ring-2 focus:ring-rose-500 focus:outline-none"
                required
              />
            </div>

            {/* Upload preview ảnh minh chứng (U055) */}
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Ảnh minh chứng lỗi (AnhMinhChung)
              </label>
              <div className="flex items-center gap-3">
                <label className="cursor-pointer px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center gap-1.5 border border-slate-200">
                  <Upload className="w-3.5 h-3.5" /> Chọn ảnh chụp
                  <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
                </label>
                {returnImagePreview && (
                  <div className="relative w-12 h-12 rounded-lg overflow-hidden border border-slate-200 shadow-xs">
                    <img src={returnImagePreview} alt="Preview" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setReturnImagePreview(null)}
                      className="absolute top-0 right-0 bg-black/60 text-white p-0.5 rounded-bl"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Thông tin tài khoản nhận tiền hoàn */}
            <div className="p-3 bg-amber-50/80 border border-amber-200 rounded-xl space-y-2 text-xs">
              <label className="font-bold text-amber-900 block">
                💳 Tài khoản ngân hàng nhận tiền hoàn (Khuyên dùng)
              </label>
              <p className="text-[11px] text-amber-700">
                Sau khi Shop xác nhận đã nhận lại sách hoàn về kho, hệ thống sẽ hoàn trả tiền 100% vào tài khoản này.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  placeholder="Ngân hàng (MB, VCB...)"
                  value={returnBankName}
                  onChange={(e) => setReturnBankName(e.target.value)}
                  className="px-2.5 py-1.5 bg-white border border-amber-200 rounded-lg text-xs outline-none focus:border-amber-500"
                />
                <input
                  type="text"
                  placeholder="Số tài khoản"
                  value={returnAccountNo}
                  onChange={(e) => setReturnAccountNo(e.target.value)}
                  className="px-2.5 py-1.5 bg-white border border-amber-200 rounded-lg text-xs font-mono outline-none focus:border-amber-500"
                />
                <input
                  type="text"
                  placeholder="Tên chủ tài khoản"
                  value={returnAccountName}
                  onChange={(e) => setReturnAccountName(e.target.value.toUpperCase())}
                  className="px-2.5 py-1.5 bg-white border border-amber-200 rounded-lg text-xs uppercase outline-none focus:border-amber-500"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setReturnModalData(null)}
                className="px-4 py-2 bg-slate-100 rounded-xl text-xs font-bold text-slate-600"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleSubmitReturn}
                className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shadow-md shadow-rose-600/20"
              >
                Gửi Yêu Cầu Hoàn Trả
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RETURN GUIDE MODAL (Hiển thị địa chỉ shop & hướng dẫn gửi trả sách) */}
      {returnGuideOrder && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-2xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-4 shadow-2xl relative max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setReturnGuideOrder(null)}
              className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-slate-600 rounded-full cursor-pointer hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                <Truck className="w-5 h-5 text-emerald-600" /> Hướng Dẫn Gửi Trả Sách Cho Shop
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Đơn hàng #{returnGuideOrder.DonHangId} • Số tiền hoàn: <strong className="text-emerald-700">{returnGuideOrder.TongTien?.toLocaleString()}đ</strong> (Full 100%)
              </p>
            </div>

            {/* Thông tin liên hệ và địa chỉ của Shop */}
            <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 text-xs space-y-3">
              <div className="font-extrabold text-emerald-900 text-sm flex items-center gap-1.5">
                📦 THÔNG TIN NGƯỜI NHẬN HÀNG HOÀN:
              </div>

              <div className="space-y-2 text-slate-800">
                <div>
                  <span className="text-slate-500 block text-[11px]">Tên gian hàng / Người nhận:</span>
                  <strong className="text-slate-900 text-sm">{returnGuideOrder.CuaHang?.TenCuaHang || 'Gian Hàng Bookora'}</strong>
                </div>

                <div>
                  <span className="text-slate-500 block text-[11px]">Số điện thoại liên hệ:</span>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="font-mono font-bold text-slate-900 text-sm">
                      {returnGuideOrder.CuaHang?.SoDienThoai || 'Chưa cập nhật'}
                    </span>
                    {returnGuideOrder.CuaHang?.SoDienThoai && (
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(returnGuideOrder.CuaHang.SoDienThoai);
                          setCopiedPhone(true);
                          setTimeout(() => setCopiedPhone(false), 2000);
                        }}
                        className="px-2 py-0.5 text-[10px] font-bold bg-white border border-emerald-300 text-emerald-800 rounded-lg hover:bg-emerald-100 cursor-pointer"
                      >
                        {copiedPhone ? '✓ Đã chép' : 'Sao chép SĐT'}
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <span className="text-slate-500 block text-[11px]">Địa chỉ kho nhận hàng hoàn:</span>
                  <div className="mt-0.5 p-2.5 bg-white border border-emerald-200 rounded-xl flex items-start justify-between gap-2">
                    <span className="font-medium text-slate-800 text-xs">
                      {returnGuideOrder.CuaHang?.DiaChi || 'Vui lòng liên hệ CSKH Bookora để nhận địa chỉ kho'}
                    </span>
                    {returnGuideOrder.CuaHang?.DiaChi && (
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(returnGuideOrder.CuaHang.DiaChi);
                          setCopiedAddress(true);
                          setTimeout(() => setCopiedAddress(false), 2000);
                        }}
                        className="px-2.5 py-1 text-[11px] font-bold bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 cursor-pointer whitespace-nowrap shadow-xs"
                      >
                        {copiedAddress ? '✓ Đã chép' : 'Sao chép địa chỉ'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Quy định cước phí và các bước */}
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-xs space-y-2 text-amber-950">
              <div className="font-bold flex items-center gap-1.5 text-amber-900">
                🚚 Trách Nhiệm Chi Trả Phí Ship:
              </div>
              <p className="leading-relaxed">
                • <strong>Toàn bộ cước vận chuyển hoàn hàng do Shop chi trả 100%</strong> cho nhân viên giao hàng (shipper) khi nhận lại bưu kiện.
              </p>
              <p className="font-bold text-emerald-800">
                • Quý khách KHÔNG phải thanh toán bất kỳ khoản tiền nào khi gửi trả sách cho shipper.
              </p>
            </div>

            <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 text-xs space-y-1.5 text-slate-700">
              <div className="font-bold text-slate-800">Các bước thực hiện gửi trả:</div>
              <p>1. Đóng gói sách truyện nguyên vẹn (bọc bìa carton hoặc xốp chống sốc).</p>
              <p>2. Dán giấy hoặc ghi mã đơn hàng: <strong>#BK{returnGuideOrder.DonHangId} (ĐỔI TRẢ BOOKORA)</strong> lên gói hàng.</p>
              <p>3. Bàn giao cho shipper để chuyển phát tới địa chỉ Shop ở trên.</p>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setReturnGuideOrder(null)}
                className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                Đã hiểu &amp; Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BANK INFO MODAL FOR RETURN REFUND */}
      {bankModalOrder && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-2xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl relative">
            <button
              onClick={() => setBankModalOrder(null)}
              className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-slate-600 rounded-full cursor-pointer hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>
            <div>
              <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-emerald-600" /> Tài Khoản Nhận Tiền Hoàn
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Đơn hàng #{bankModalOrder.DonHangId} • Số tiền hoàn: <strong className="text-emerald-700">{bankModalOrder.TongTien?.toLocaleString()}đ</strong>
              </p>
            </div>

            <form onSubmit={handleSaveReturnBankInfo} noValidate className="space-y-3 text-xs">
              <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 text-emerald-800 leading-relaxed">
                ℹ️ Sau khi Shop nhận lại sách hoàn về kho và xác nhận, hệ thống Bookora sẽ chuyển khoản hoàn tiền 100% về tài khoản bạn chỉ định bên dưới.
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Tên ngân hàng *</label>
                <input
                  type="text"
                  required
                  placeholder="Ví dụ: MB Bank, Vietcombank, Techcombank, VPBank..."
                  value={updateBankName}
                  onChange={(e) => setUpdateBankName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-emerald-500 text-xs"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Số tài khoản nhận tiền *</label>
                <input
                  type="text"
                  required
                  placeholder="Nhập số tài khoản ngân hàng"
                  value={updateAccountNo}
                  onChange={(e) => setUpdateAccountNo(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono outline-none focus:ring-2 focus:ring-emerald-500 text-xs"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Họ tên chủ tài khoản *</label>
                <input
                  type="text"
                  required
                  placeholder="NGUYEN VAN A (viết hoa không dấu)"
                  value={updateAccountName}
                  onChange={(e) => setUpdateAccountName(e.target.value.toUpperCase())}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl uppercase outline-none focus:ring-2 focus:ring-emerald-500 text-xs font-semibold"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setBankModalOrder(null)}
                  className="px-4 py-2 bg-slate-100 rounded-xl font-bold text-slate-600 hover:bg-slate-200 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingBankInfo}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold shadow-md shadow-emerald-600/20 cursor-pointer disabled:opacity-50"
                >
                  {savingBankInfo ? 'Đang lưu...' : 'Lưu Thông Tin Hoàn Tiền'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CANCEL ORDER MODAL (Thay thế window.confirm) */}
      {cancelModalOrder && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-2xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl relative">
            <h3 className="text-base font-extrabold text-slate-900">
              Xác nhận hủy đơn hàng #{cancelModalOrder.DonHangId}
            </h3>
            <p className="text-xs text-slate-500">
              Vui lòng cho Bookora biết lý do bạn muốn hủy đơn hàng này để nâng cao chất lượng dịch vụ:
            </p>

            <div className="space-y-2 text-xs">
              {[
                'Khách hàng thay đổi ý định',
                'Muốn thay đổi địa chỉ nhận hàng',
                'Quên áp dụng mã giảm giá',
                'Tìm thấy mức giá tốt hơn ở nơi khác',
                'Khác',
              ].map((r) => (
                <label key={r} className="flex items-center gap-2 p-2.5 bg-slate-50 rounded-xl cursor-pointer hover:bg-slate-100">
                  <input
                    type="radio"
                    name="cancelReason"
                    checked={cancelReason === r}
                    onChange={() => setCancelReason(r)}
                    className="accent-rose-500"
                  />
                  <span className="text-slate-700">{r}</span>
                </label>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCancelModalOrder(null)}
                className="px-4 py-2 bg-slate-100 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-200"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={handleConfirmCancelOrder}
                className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shadow-md shadow-rose-600/20"
              >
                Xác Nhận Hủy Đơn
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL IN BIÊN LAI BÁN LẺ KHỔ CHUẨN (A4 / A5)                   */}
      {/* ============================================================== */}
      {receiptModalOrder && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-2xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
          {/* Cấu hình cô lập trang khi in (Chỉ in duy nhất khung biên lai) */}
          <style>{`
            @media print {
              body * {
                visibility: hidden !important;
              }
              #bookora-order-receipt-print,
              #bookora-order-receipt-print * {
                visibility: visible !important;
              }
              #bookora-order-receipt-print {
                position: fixed !important;
                left: 0 !important;
                top: 0 !important;
                width: 100% !important;
                margin: 0 !important;
                padding: 16mm 20mm !important;
                border: none !important;
                box-shadow: none !important;
                background: white !important;
                z-index: 999999 !important;
              }
              .no-print {
                display: none !important;
              }
            }
          `}</style>

          <div className="bg-white rounded-3xl max-w-2xl w-full shadow-2xl relative my-auto overflow-hidden border border-slate-200">
            {/* Modal Controls Header (no-print) */}
            <div className="no-print p-4 sm:p-5 bg-slate-900 text-white flex items-center justify-between gap-4 border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-orange-500/20 text-orange-400 flex items-center justify-center border border-orange-500/30">
                  <Receipt className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                    Biên Lai Bán Lẻ Đơn Hàng #{receiptModalOrder.DonHangId}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Khổ chuẩn Bookora A4/A5 - Thích hợp lưu trữ hóa đơn hoặc in trực tiếp
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-4 py-2 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white rounded-xl text-xs font-bold shadow-md shadow-orange-500/30 transition-all flex items-center gap-1.5 cursor-pointer active:scale-95"
                >
                  <Printer className="w-4 h-4" />
                  <span>In Ngay / Lưu PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setReceiptModalOrder(null)}
                  className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition-colors"
                  title="Đóng cửa sổ"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Printable Receipt Paper Container */}
            <div className="max-h-[80vh] overflow-y-auto p-4 sm:p-8 bg-slate-50/50">
              <div
                id="bookora-order-receipt-print"
                className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-xs max-w-xl mx-auto text-slate-800 font-sans text-xs space-y-5"
              >
                {/* 1. Brand Header */}
                <div className="border-b-2 border-slate-800 pb-4">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-2xl font-black text-orange-600 tracking-wider font-display">
                          BOOKORA
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 bg-orange-100 text-orange-700 rounded-md uppercase">
                          Official Store
                        </span>
                      </div>
                      <p className="text-[11px] font-bold text-slate-700 uppercase">
                        Hệ Thống Sách Truyện & Xuất Bản Bản Quyền Bookora
                      </p>
                      <p className="text-[10px] text-slate-500 leading-relaxed">
                        Địa chỉ: 280 An Dương Vương, Phường 4, Quận 5, TP. Hồ Chí Minh<br />
                        Hotline: <strong className="text-slate-700">1900 6868</strong> | Email: <strong className="text-slate-700">hotro@bookora.vn</strong><br />
                        Website: <span className="text-sky-600 font-medium">https://bookora.vn</span>
                      </p>
                    </div>

                    <div className="text-left sm:text-right bg-slate-50 sm:bg-transparent p-3 sm:p-0 rounded-xl sm:rounded-none border sm:border-0 border-slate-100">
                      <div className="text-[11px] text-slate-500">Mã đơn hàng:</div>
                      <div className="text-base font-black text-slate-900 tracking-wide font-mono">
                        #{receiptModalOrder.DonHangId}
                      </div>
                      <div className="text-[10px] text-slate-500 mt-1">
                        Ngày đặt: {new Date(receiptModalOrder.NgayDat).toLocaleString('vi-VN')}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        Ngày in: {new Date().toLocaleString('vi-VN')}
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2. Receipt Title */}
                <div className="text-center space-y-1 py-1">
                  <h2 className="text-base sm:text-lg font-black text-slate-900 uppercase tracking-wide">
                    PHIẾU BIÊN LAI BÁN LẺ & GIAO HÀNG
                  </h2>
                  <p className="text-[11px] text-slate-500 italic">
                    (Chứng từ bán lẻ kiêm phiếu bảo hành, đổi trả sản phẩm trong vòng 7 ngày)
                  </p>
                </div>

                {/* 3. Customer & Transaction Information */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 bg-slate-50 rounded-xl border border-slate-100 text-[11px]">
                  <div className="space-y-1.5">
                    <div className="font-bold text-slate-900 text-xs flex items-center gap-1.5 pb-1 border-b border-slate-200">
                      <span>👤</span> THÔNG TIN NGƯỜI NHẬN
                    </div>
                    <div>
                      <span className="text-slate-500">Họ và tên: </span>
                      <strong className="text-slate-800">{receiptModalOrder.TenNguoiNhan || user?.HoTen || 'Khách hàng'}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">Số điện thoại: </span>
                      <strong className="text-slate-800">{receiptModalOrder.SoDienThoaiNhan || user?.SoDienThoai || '---'}</strong>
                    </div>
                    <div className="leading-tight">
                      <span className="text-slate-500">Địa chỉ: </span>
                      <span className="text-slate-800">{receiptModalOrder.DiaChiGiaoHang || 'Địa chỉ nhận hàng'}</span>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="font-bold text-slate-900 text-xs flex items-center gap-1.5 pb-1 border-b border-slate-200">
                      <span>📦</span> THÔNG TIN GIAO DỊCH
                    </div>
                    <div>
                      <span className="text-slate-500">Gian hàng: </span>
                      <strong className="text-orange-600">{receiptModalOrder.TenCuaHang || 'Bookora Official Store'}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">Thanh toán: </span>
                      <strong className="text-slate-800">
                        {receiptModalOrder.PhuongThucThanhToan === 'COD' ? 'Tiền mặt khi nhận hàng (COD)' : 'Chuyển khoản trực tuyến / QR'}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500">Trạng thái: </span>
                      <span className="font-bold text-slate-800">
                        {receiptModalOrder.TrangThaiDonHang === 'ChoXacNhan' && 'Chờ xác nhận'}
                        {receiptModalOrder.TrangThaiDonHang === 'DaXacNhan' && 'Đã xác nhận'}
                        {receiptModalOrder.TrangThaiDonHang === 'DangChuanBi' && 'Đang chuẩn bị'}
                        {receiptModalOrder.TrangThaiDonHang === 'DangGiao' && 'Đang giao hàng'}
                        {receiptModalOrder.TrangThaiDonHang === 'HoanThanh' && 'Giao thành công'}
                        {receiptModalOrder.TrangThaiDonHang === 'DaHuy' && 'Đã hủy'}
                        {!['ChoXacNhan','DaXacNhan','DangChuanBi','DangGiao','HoanThanh','DaHuy'].includes(receiptModalOrder.TrangThaiDonHang) && receiptModalOrder.TrangThaiDonHang}
                      </span>
                    </div>
                  </div>
                </div>

                {/* 4. Products Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-[11px] border-collapse">
                    <thead>
                      <tr className="bg-slate-100 text-slate-700 border-y border-slate-300 font-bold">
                        <th className="py-2 px-2 text-center w-8">STT</th>
                        <th className="py-2 px-2 text-left">Tên Sách / Tác Phẩm</th>
                        <th className="py-2 px-2 text-right w-20">Đơn Giá</th>
                        <th className="py-2 px-2 text-center w-12">SL</th>
                        <th className="py-2 px-2 text-right w-24">Thành Tiền</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {(receiptModalOrder.ChiTietDonHangs || receiptModalOrder.Items || []).map((it, idx) => (
                        <tr key={it.ChiTietDonHangId || idx} className="hover:bg-slate-50">
                          <td className="py-2 px-2 text-center text-slate-400">{idx + 1}</td>
                          <td className="py-2 px-2 font-medium text-slate-800">
                            <div>{it.TenSanPham}</div>
                            {it.SanPhamId && <span className="text-[9px] text-slate-400">Mã SP: #{it.SanPhamId}</span>}
                          </td>
                          <td className="py-2 px-2 text-right text-slate-600">
                            {(it.DonGia || 0).toLocaleString('vi-VN')} đ
                          </td>
                          <td className="py-2 px-2 text-center font-bold text-slate-800">
                            {it.SoLuong}
                          </td>
                          <td className="py-2 px-2 text-right font-bold text-slate-900">
                            {((it.ThanhTien || (it.DonGia * it.SoLuong)) || 0).toLocaleString('vi-VN')} đ
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* 5. Cost Summary & Words */}
                <div className="pt-2 border-t border-slate-200 space-y-1.5">
                  <div className="flex justify-between text-[11px] text-slate-600">
                    <span>Tạm tính tiền hàng:</span>
                    <span>{(receiptModalOrder.TienHang || receiptModalOrder.TongTien || 0).toLocaleString('vi-VN')} đ</span>
                  </div>
                  <div className="flex justify-between text-[11px] text-slate-600">
                    <span>Phí vận chuyển giao hàng:</span>
                    <span>+{(receiptModalOrder.PhiVanChuyen || 0).toLocaleString('vi-VN')} đ</span>
                  </div>
                  {Number(receiptModalOrder.TienGiam || 0) > 0 && (
                    <div className="flex justify-between text-[11px] text-emerald-600 font-medium">
                      <span>Giảm giá / Voucher Bookora:</span>
                      <span>-{(receiptModalOrder.TienGiam || 0).toLocaleString('vi-VN')} đ</span>
                    </div>
                  )}
                  <div className="flex justify-between items-center text-sm font-black pt-2 border-t-2 border-slate-800 text-slate-900">
                    <span className="uppercase tracking-wide">TỔNG TIỀN THANH TOÁN:</span>
                    <span className="text-base text-orange-600 font-mono">
                      {(receiptModalOrder.TongTien || 0).toLocaleString('vi-VN')} đ
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600 italic bg-amber-50/70 p-2 rounded-lg border border-amber-200/50">
                    <strong>Bằng chữ:</strong> {numberToVietnameseWords(receiptModalOrder.TongTien || 0)}
                  </div>
                </div>

                {/* 6. Terms & Guarantee Note */}
                <div className="text-[10px] text-slate-500 space-y-1 border-t border-slate-200 pt-3">
                  <p>• <strong>Kiểm tra hàng:</strong> Quý khách vui lòng kiểm tra kỹ số lượng, tựa sách và bọc màng co trước khi nhận hàng.</p>
                  <p>• <strong>Chính sách đổi trả:</strong> Bookora hỗ trợ đổi mới hoặc hoàn tiền 100% trong 07 ngày nếu sách bị lỗi in ấn, rách trang hoặc hư hại do vận chuyển.</p>
                  <p>• Cảm ơn Quý khách đã tin tưởng và đồng hành cùng các tác phẩm tại Bookora!</p>
                </div>

                {/* 7. Signatures */}
                <div className="pt-4 border-t border-slate-200 grid grid-cols-2 text-center text-[11px]">
                  <div className="space-y-12">
                    <div>
                      <div className="font-bold text-slate-800 uppercase">Khách Hàng / Người Nhận</div>
                      <div className="text-[10px] text-slate-400 italic">(Ký và ghi rõ họ tên)</div>
                    </div>
                    <div className="font-medium text-slate-600">{receiptModalOrder.TenNguoiNhan || user?.HoTen || ''}</div>
                  </div>

                  <div className="space-y-12">
                    <div>
                      <div className="font-bold text-slate-800 uppercase">Đại Diện Bookora</div>
                      <div className="text-[10px] text-slate-400 italic">(Ký, đóng dấu xác thực)</div>
                    </div>
                    <div className="relative inline-block mx-auto">
                      <div className="px-3 py-1 border-2 border-orange-500 rounded-lg text-orange-600 font-extrabold text-[10px] uppercase tracking-wider rotate-[-3deg] bg-orange-50/50">
                        ✓ BOOKORA VERIFIED
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Bottom Close (no-print) */}
            <div className="no-print p-4 bg-slate-100 flex items-center justify-end gap-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setReceiptModalOrder(null)}
                className="px-4 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-bold transition-all cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-5 py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-xs font-bold shadow-md shadow-orange-600/25 transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>In Phiếu Biên Lai</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VIETQR PAYMENT MODAL IN ORDER HISTORY */}
      {qrPaymentOrder && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-xl sm:max-w-2xl w-full shadow-2xl border border-slate-100 flex flex-col max-h-[92vh] overflow-hidden animate-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="p-3.5 sm:p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <QrCode className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm sm:text-base font-bold text-slate-900">
                      Thanh Toán Đơn Hàng #{qrPaymentOrder.DonHangId}
                    </h3>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-amber-50 text-amber-800 rounded-full text-[10px] font-bold border border-amber-200">
                      <Sparkles className="w-3 h-3 text-amber-600" />
                      <span>Sandbox Demo</span>
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Quét mã VietQR hoặc chuyển khoản theo thông tin bên dưới để hoàn tất thanh toán.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setQrPaymentOrder(null)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                title="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body: Two-column grid on desktop/tablet, stacked on mobile */}
            <div className="p-4 sm:p-5 overflow-y-auto flex-1">
              {activeTransferMethod && activeTransferMethod.SoTaiKhoan ? (
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 sm:gap-5 items-center">
                  {/* Left Column: QR Code + Amount */}
                  <div className="sm:col-span-5 flex flex-col items-center text-center">
                    <div className="p-2.5 bg-white border border-slate-200 rounded-xl shadow-xs inline-block">
                      <img
                        src={`https://img.vietqr.io/image/${activeTransferMethod.BankBin || '970422'}-${activeTransferMethod.SoTaiKhoan}-compact2.png?amount=${Math.max(1000, Math.round(Number(qrPaymentOrder.TongTien || 0)))}&addInfo=BOOKORA%20DH${qrPaymentOrder.DonHangId}&accountName=${encodeURIComponent(activeTransferMethod.TenChuTaiKhoan || 'BOOKORA')}`}
                        alt="VietQR Payment"
                        className="w-40 h-40 sm:w-44 sm:h-44 object-contain mx-auto"
                      />
                    </div>
                    <div className="mt-2.5 space-y-0.5">
                      <span className="text-[11px] font-semibold text-slate-500 block uppercase tracking-wider">
                        Số tiền cần thanh toán
                      </span>
                      <strong className="text-xl sm:text-2xl font-black text-orange-600 block">
                        {Math.max(1000, Math.round(Number(qrPaymentOrder.TongTien || 0))).toLocaleString()}đ
                      </strong>
                      <span className="text-[10px] text-slate-400 block">
                        Mở App Ngân hàng hoặc Ví để quét mã QR
                      </span>
                    </div>
                  </div>

                  {/* Right Column: Bank details + Guidance */}
                  <div className="sm:col-span-7 space-y-2.5 text-xs">
                    <div className="p-3 bg-slate-50 border border-slate-200/90 rounded-xl space-y-2">
                      <div className="flex justify-between items-center pb-1.5 border-b border-slate-200/70">
                        <span className="text-slate-500">Ngân hàng:</span>
                        <strong className="text-slate-800 font-bold">
                          {activeTransferMethod.NganHangHoacVi || activeTransferMethod.TenPhuongThuc}
                        </strong>
                      </div>
                      {activeTransferMethod.TenChuTaiKhoan && (
                        <div className="flex justify-between items-center pb-1.5 border-b border-slate-200/70">
                          <span className="text-slate-500">Chủ tài khoản:</span>
                          <strong className="text-slate-800 font-bold uppercase">
                            {activeTransferMethod.TenChuTaiKhoan}
                          </strong>
                        </div>
                      )}
                      <div className="flex justify-between items-center pb-1.5 border-b border-slate-200/70">
                        <span className="text-slate-500">Số tài khoản:</span>
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold font-mono text-slate-900 text-sm">
                            {activeTransferMethod.SoTaiKhoan}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(activeTransferMethod.SoTaiKhoan);
                              setCopiedBank(true);
                              setTimeout(() => setCopiedBank(false), 2000);
                            }}
                            className="p-1 hover:bg-slate-200 rounded text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
                            title="Sao chép số tài khoản"
                          >
                            {copiedBank ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </div>
                      <div className="flex justify-between items-center pt-0.5">
                        <span className="text-slate-500 font-medium">Nội dung CK:</span>
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-orange-700 bg-orange-100/90 border border-orange-200/80 px-2 py-0.5 rounded text-xs">
                            BOOKORA DH{qrPaymentOrder.DonHangId}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(`BOOKORA DH${qrPaymentOrder.DonHangId}`);
                              showToast('Đã sao chép nội dung chuyển khoản!');
                            }}
                            className="p-1 hover:bg-orange-200 rounded text-orange-700 transition-colors cursor-pointer"
                            title="Sao chép nội dung chuyển khoản"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Compact notices */}
                    <div className="p-2.5 bg-blue-50/80 border border-blue-200/70 rounded-xl text-[11px] text-blue-900 flex items-start gap-2">
                      <Clock className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-semibold">Hạn thanh toán: 48 giờ.</span> Đơn sẽ tự động hủy nếu quá hạn để hoàn lại số lượng tồn kho.
                      </div>
                    </div>

                    <div className="p-2 bg-amber-50 border border-amber-200/70 rounded-xl text-[11px] text-amber-900 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span>💡 <strong>Sandbox:</strong> Bấm nút bên dưới để mô phỏng thanh toán ngay!</span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 text-center">
                  Sàn chưa cấu hình tài khoản ngân hàng nhận tiền trực tuyến. Vui lòng liên hệ hỗ trợ hoặc chọn hình thức COD.
                </div>
              )}
            </div>

            {/* Footer Buttons */}
            <div className="p-3.5 sm:p-4 border-t border-slate-100 bg-slate-50 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setQrPaymentOrder(null)}
                className="px-4 py-2 border border-slate-300 text-slate-700 rounded-xl text-xs font-semibold hover:bg-slate-100 transition-colors cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="button"
                disabled={confirmingPayment}
                onClick={() => handleConfirmOrderPayment(qrPaymentOrder.DonHangId)}
                className="flex items-center gap-1.5 px-5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-xs transition-colors cursor-pointer"
              >
                {confirmingPayment ? (
                  <span>Đang xử lý mô phỏng...</span>
                ) : (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Xác nhận đã thanh toán (Sandbox)</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
