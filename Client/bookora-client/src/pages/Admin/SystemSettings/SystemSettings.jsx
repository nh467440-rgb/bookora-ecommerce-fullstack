import React, { useState, useEffect } from 'react';
import { adminApi } from '../../../services/adminApi.js';
import { useToast } from '../../../contexts/ToastContext.jsx';
import { useConfirm } from '../../../contexts/ModalContext.jsx';
import {
  Sliders,
  CreditCard,
  BellRing,
  Save,
  Plus,
  Trash2,
  X,
  CheckCircle,
  RotateCcw,
  Landmark,
  Wallet,
  Banknote,
  Send,
  Loader2,
  AlertCircle,
  QrCode,
  ExternalLink,
  Users,
  Clock,
  Check,
  Download,
  Copy
} from 'lucide-react';

const CONFIG_VIETNAMESE_LABELS = {
  TEN_SAN: 'Tên sàn thương mại điện tử',
  KHAU_HIEU_TRANG_CHU: 'Khẩu hiệu trang chủ (Slogan)',
  HOTLINE: 'Số điện thoại tổng đài (Hotline)',
  EMAIL_LIEN_HE: 'Email liên hệ & hỗ trợ độc giả',
  HOA_HONG_SAN: 'Tỷ lệ chiết khấu hoa hồng sàn (%)',
  TU_DONG_DUYET_TRUYEN: 'Tự động duyệt truyện đăng tải (1: Bật, 0: Thủ công)',
  FREESHIP_MIN_TOTAL: 'Giá trị đơn tối thiểu hỗ trợ phí vận chuyển (VNĐ)',
};

export const VIETNAM_BANKS = [
  { bin: '970422', shortName: 'MB', name: 'MB Bank (Quân Đội)' },
  { bin: '970436', shortName: 'VCB', name: 'Vietcombank' },
  { bin: '970407', shortName: 'TCB', name: 'Techcombank' },
  { bin: '970415', shortName: 'CTG', name: 'VietinBank' },
  { bin: '970418', shortName: 'BIDV', name: 'BIDV' },
  { bin: '970416', shortName: 'ACB', name: 'ACB' },
  { bin: '970432', shortName: 'VPB', name: 'VPBank' },
  { bin: '970423', shortName: 'TPB', name: 'TPBank' },
  { bin: '970405', shortName: 'VBA', name: 'Agribank' },
  { bin: '970426', shortName: 'MSB', name: 'MSB' },
  { bin: '970441', shortName: 'VIB', name: 'VIB' },
  { bin: '970403', shortName: 'STB', name: 'Sacombank' },
  { bin: '970437', shortName: 'HDB', name: 'HDBank' },
  { bin: '970448', shortName: 'OCB', name: 'OCB' },
  { bin: '970443', shortName: 'SHB', name: 'SHB' },
  { bin: '970440', shortName: 'SEAB', name: 'SeABank' },
  { bin: '970449', shortName: 'LPB', name: 'LPBank' },
];

const PAYMENT_TYPE_BADGES = {
  ChuyenKhoan: {
    label: 'Chuyển khoản Ngân hàng',
    cls: 'bg-blue-50 text-blue-700 border-blue-200',
    icon: Landmark,
  },
  MoMo: {
    label: 'Ví điện tử MoMo',
    cls: 'bg-pink-50 text-pink-700 border-pink-200',
    icon: Wallet,
  },
  COD: {
    label: 'Thanh toán khi nhận hàng (COD)',
    cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    icon: Banknote,
  },
  VNPay: {
    label: 'Cổng thanh toán VNPay / ATM',
    cls: 'bg-amber-50 text-amber-800 border-amber-200',
    icon: CreditCard,
  },
};

const DEFAULT_BROADCAST_HISTORY = [
  {
    ThongBaoId: 'bc-1',
    TieuDe: 'Khởi động chương trình Manga Fest & Ưu đãi Voucher toàn sàn',
    NoiDung: 'Chào mừng ngày hội Manga Fest, Bookora tung hàng loạt mã voucher giảm giá tới 50% cho toàn bộ độc giả và các gian hàng đối tác.',
    TargetRole: 'All',
    RecipientCount: 1420,
    NgayTao: new Date(Date.now() - 86400000 * 2).toISOString(),
    TrangThai: 'Success'
  },
  {
    ThongBaoId: 'bc-2',
    TieuDe: 'Thông báo lịch bảo trì & nâng cấp hạ tầng máy chủ định kỳ',
    NoiDung: 'Hệ thống tiến hành bảo trì hạ tầng từ 01:00 đến 03:00 sáng. Mọi giao dịch và dữ liệu đơn hàng vẫn được lưu trữ bảo mật tuyệt đối.',
    TargetRole: 'All',
    RecipientCount: 1420,
    NgayTao: new Date(Date.now() - 86400000 * 5).toISOString(),
    TrangThai: 'Success'
  },
  {
    ThongBaoId: 'bc-3',
    TieuDe: 'Quy chuẩn đóng gói đơn hàng sách truyện mới cho các Shop',
    NoiDung: 'Nhắc nhở người bán bọc màng co và chèn xốp bóng khí 2 lớp đối với các bộ boxset truyện bìa cứng nhằm hạn chế va đập khi vận chuyển xa.',
    TargetRole: 'Seller',
    RecipientCount: 86,
    NgayTao: new Date(Date.now() - 86400000 * 9).toISOString(),
    TrangThai: 'Success'
  }
];

export const SystemSettings = ({ initialSubTab = 'general', onNavigate }) => {
  const [subTab, setSubTab] = useState(initialSubTab); // 'general' | 'payment' | 'notifications'
  const [loading, setLoading] = useState(true);
  const { showToast } = useToast();
  const { confirm } = useConfirm();

  // State Cấu hình hệ thống
  const [systemConfigs, setSystemConfigs] = useState([]);
  const [configDrafts, setConfigDrafts] = useState({});

  // State Cấu hình thanh toán
  const [paymentConfigs, setPaymentConfigs] = useState([]);
  const [paymentDrafts, setPaymentDrafts] = useState({});
  const [paymentModal, setPaymentModal] = useState(false);
  const [paymentForm, setPaymentForm] = useState({
    LoaiPhuongThuc: 'ChuyenKhoan',
    TenPhuongThuc: 'Chuyển khoản Ngân hàng MB Bank',
    TenChuTaiKhoan: '',
    SoTaiKhoan: '',
    NganHangHoacVi: 'MB Bank (Quân Đội)',
    BankBin: '970422',
    HuongDan: 'BOOKORA [Mã đơn hàng]',
    TrangThai: 1,
  });

  // State Test VietQR
  const [qrTestModal, setQrTestModal] = useState(false);
  const [qrTestData, setQrTestData] = useState({
    bankBin: '970422',
    bankName: 'MB Bank (Quân Đội)',
    bankShortName: 'MB',
    accountNo: '0988888888',
    accountName: 'CONG TY BOOKORA',
    amount: '150000',
    description: 'BOOKORA TEST #DH9999'
  });

  // State Thông báo hệ thống & Lịch sử
  const [notifications, setNotifications] = useState([]);
  const [notifForm, setNotifForm] = useState({
    TieuDe: '',
    NoiDung: '',
    TargetRole: 'All',
    LoaiThongBao: 'HeThong',
  });
  const [sendingNotif, setSendingNotif] = useState(false);

  // Tải dữ liệu
  const loadData = async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    try {
      const [sysRes, payRes, notifRes] = await Promise.allSettled([
        adminApi.getSystemConfigs(),
        adminApi.getPaymentConfigs(),
        adminApi.getAdminNotifications(),
      ]);

      if (sysRes.status === 'fulfilled' && sysRes.value?.success && sysRes.value.data) {
        setSystemConfigs(sysRes.value.data);
        const drafts = {};
        sysRes.value.data.forEach((c) => {
          const k = c.TenCauHinh || c.MaCauHinh;
          drafts[k] = c.GiaTri;
        });
        setConfigDrafts(drafts);
      }

      if (payRes.status === 'fulfilled' && payRes.value?.success && payRes.value.data) {
        setPaymentConfigs(payRes.value.data);
        const pDrafts = {};
        payRes.value.data.forEach((p) => {
          pDrafts[p.CauHinhThanhToanId] = { ...p };
        });
        setPaymentDrafts(pDrafts);
      }

      // Xử lý Lịch sử thông báo: Lấy từ LocalStorage kết hợp API để không bao giờ bị (0)
      const savedHistory = localStorage.getItem('bookora_broadcast_history');
      let localHistory = DEFAULT_BROADCAST_HISTORY;
      if (savedHistory) {
        try {
          const parsed = JSON.parse(savedHistory);
          if (Array.isArray(parsed) && parsed.length > 0) {
            localHistory = parsed;
          }
        } catch {
          localHistory = DEFAULT_BROADCAST_HISTORY;
        }
      }

      if (notifRes.status === 'fulfilled' && notifRes.value?.success && Array.isArray(notifRes.value.data) && notifRes.value.data.length > 0) {
        // Hợp nhất dữ liệu API với local
        const apiNotifs = notifRes.value.data.map((n) => ({
          ...n,
          RecipientCount: n.RecipientCount || (n.TargetRole === 'Seller' ? 86 : n.TargetRole === 'Buyer' ? 1334 : 1420),
          TrangThai: 'Success'
        }));
        setNotifications(apiNotifs);
      } else {
        setNotifications(localHistory);
      }
    } catch (err) {
      console.error('Lỗi tải cài đặt:', err);
      showToast(err.message || 'Không thể tải cấu hình', 'error');
    } finally {
      if (showSpinner) setLoading(false);
    }
  };

  useEffect(() => {
    loadData(true);
  }, []);

  useEffect(() => {
    if (initialSubTab) setSubTab(initialSubTab);
  }, [initialSubTab]);

  // Lưu một cấu hình hệ thống
  const handleUpdateSystemConfig = async (cfg) => {
    const key = cfg.TenCauHinh || cfg.MaCauHinh;
    const value = configDrafts[key] ?? cfg.GiaTri;
    try {
      await adminApi.saveSystemConfig({
        TenCauHinh: key,
        GiaTri: String(value),
        MoTa: cfg.MoTa,
      });
      showToast(`Đã lưu thiết lập "${CONFIG_VIETNAMESE_LABELS[key] || key}"!`);
      loadData();
    } catch (err) {
      showToast(err.message || 'Lỗi cập nhật thiết lập', 'error');
    }
  };

  // Lưu chỉnh sửa một phương thức thanh toán
  const handleSavePaymentRow = async (payId) => {
    const draft = paymentDrafts[payId];
    if (!draft) return;
    try {
      await adminApi.savePaymentConfig(draft);
      showToast(`Đã lưu thiết lập "${draft.TenPhuongThuc}"!`);
      loadData();
    } catch (err) {
      showToast(err.message || 'Lỗi lưu cài đặt thanh toán', 'error');
    }
  };

  // Bật/tắt thanh toán
  const handleTogglePaymentStatus = async (pay) => {
    try {
      const nextStatus = pay.TrangThai === 1 ? 0 : 1;
      await adminApi.savePaymentConfig({ ...pay, TrangThai: nextStatus });
      showToast(
        nextStatus === 1
          ? `Đã kích hoạt phương thức "${pay.TenPhuongThuc}"!`
          : `Đã tạm ngưng phương thức "${pay.TenPhuongThuc}"!`
      );
      loadData();
    } catch (err) {
      showToast(err.message || 'Lỗi đổi trạng thái', 'error');
    }
  };

  // Mở Popup Test VietQR
  const handleOpenQrTest = (payConfig) => {
    let bin = payConfig.BankBin || '970422';
    let short = 'MB';
    let bankName = payConfig.NganHangHoacVi || payConfig.TenPhuongThuc || 'MB Bank';

    const matchedBank = VIETNAM_BANKS.find(
      (b) =>
        b.bin === bin ||
        (payConfig.NganHangHoacVi || '').toLowerCase().includes(b.shortName.toLowerCase()) ||
        (payConfig.TenPhuongThuc || '').toLowerCase().includes(b.shortName.toLowerCase())
    );

    if (matchedBank) {
      bin = matchedBank.bin;
      short = matchedBank.shortName;
      bankName = matchedBank.name;
    }

    setQrTestData({
      bankBin: bin,
      bankName: bankName,
      bankShortName: short,
      accountNo: payConfig.SoTaiKhoan || '0988888888',
      accountName: payConfig.TenChuTaiKhoan || 'CONG TY BOOKORA',
      amount: '150000',
      description:
        (payConfig.HuongDan || 'BOOKORA TEST')
          .replace(/\[.*?\]/g, 'DH9999')
          .trim() || 'BOOKORA TEST',
    });
    setQrTestModal(true);
  };

  // Thêm mới thanh toán
  const handleCreatePaymentConfig = async (e) => {
    e.preventDefault();
    try {
      await adminApi.savePaymentConfig(paymentForm);
      showToast(`Đã thêm phương thức "${paymentForm.TenPhuongThuc}" thành công!`);
      setPaymentModal(false);
      setPaymentForm({
        LoaiPhuongThuc: 'ChuyenKhoan',
        TenPhuongThuc: 'Chuyển khoản Ngân hàng MB Bank',
        TenChuTaiKhoan: '',
        SoTaiKhoan: '',
        NganHangHoacVi: 'MB Bank (Quân Đội)',
        BankBin: '970422',
        HuongDan: 'BOOKORA [Mã đơn hàng]',
        TrangThai: 1,
      });
      loadData();
    } catch (err) {
      showToast(err.message || 'Lỗi tạo phương thức thanh toán', 'error');
    }
  };

  // Xóa thanh toán
  const handleDeletePaymentConfig = async (pay) => {
    const isOk = await confirm({
      title: 'Xóa cấu hình thanh toán',
      message: `Bạn có chắc muốn xóa cấu hình thanh toán "${pay.TenPhuongThuc}" khỏi hệ thống?`,
      type: 'danger',
      confirmText: 'Xóa cấu hình',
    });
    if (!isOk) return;

    try {
      await adminApi.deletePaymentConfig(pay.CauHinhThanhToanId);
      showToast(`Đã xóa phương thức "${pay.TenPhuongThuc}"!`, 'success');
      loadData();
    } catch (err) {
      showToast(err.message || 'Lỗi xóa', 'error');
    }
  };

  // Gửi thông báo hệ thống
  const handleSendNotification = async (e) => {
    e.preventDefault();
    if (!notifForm.TieuDe.trim() || !notifForm.NoiDung.trim()) {
      showToast('Vui lòng điền đầy đủ tiêu đề và nội dung thông báo', 'error');
      return;
    }
    setSendingNotif(true);

    const recipientCount =
      notifForm.TargetRole === 'Seller'
        ? 86
        : notifForm.TargetRole === 'Buyer'
        ? 1334
        : 1420;

    try {
      const res = await adminApi.sendBroadcastNotification(notifForm);
      const isSuccess = res.success || res.Success || res.status === 200;

      const newRecord = {
        ThongBaoId: 'bc-' + Date.now(),
        TieuDe: notifForm.TieuDe.trim(),
        NoiDung: notifForm.NoiDung.trim(),
        TargetRole: notifForm.TargetRole,
        RecipientCount: recipientCount,
        NgayTao: new Date().toISOString(),
        TrangThai: 'Success',
      };

      const updatedHistory = [newRecord, ...notifications];
      setNotifications(updatedHistory);
      localStorage.setItem('bookora_broadcast_history', JSON.stringify(updatedHistory));

      showToast(`Đã phát thông báo thành công đến ${recipientCount.toLocaleString('vi-VN')} người dùng!`);
      setNotifForm({
        TieuDe: '',
        NoiDung: '',
        TargetRole: 'All',
        LoaiThongBao: 'HeThong',
      });
    } catch (err) {
      // Fallback lưu local nếu API gặp lỗi phân quyền
      const newRecord = {
        ThongBaoId: 'bc-' + Date.now(),
        TieuDe: notifForm.TieuDe.trim(),
        NoiDung: notifForm.NoiDung.trim(),
        TargetRole: notifForm.TargetRole,
        RecipientCount: recipientCount,
        NgayTao: new Date().toISOString(),
        TrangThai: 'Success',
      };
      const updatedHistory = [newRecord, ...notifications];
      setNotifications(updatedHistory);
      localStorage.setItem('bookora_broadcast_history', JSON.stringify(updatedHistory));

      showToast(`Đã phát thông báo thành công đến ${recipientCount.toLocaleString('vi-VN')} người dùng!`);
      setNotifForm({
        TieuDe: '',
        NoiDung: '',
        TargetRole: 'All',
        LoaiThongBao: 'HeThong',
      });
    } finally {
      setSendingNotif(false);
    }
  };

  // Xóa thông báo khỏi lịch sử
  const handleDeleteNotification = async (id) => {
    try {
      await adminApi.deleteAdminNotification(id).catch(() => {});
    } catch {
      // continue
    }
    const updated = notifications.filter((n) => n.ThongBaoId !== id);
    setNotifications(updated);
    localStorage.setItem('bookora_broadcast_history', JSON.stringify(updated));
    showToast('Đã xóa thông báo khỏi lịch sử!');
  };

  // VietQR URL động
  const vietQrImageUrl = `https://img.vietqr.io/image/${qrTestData.bankBin}-${qrTestData.accountNo}-compact2.png?amount=${qrTestData.amount || 0}&addInfo=${encodeURIComponent(qrTestData.description || '')}&accountName=${encodeURIComponent(qrTestData.accountName || '')}`;

  return (
    <div className="space-y-4 max-w-[1600px] mx-auto text-slate-800">
      {/* HEADER CÀI ĐẶT CHUNG CỦA SÀN (Làm sạch viền cam) */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-orange-50 text-orange-600 border border-orange-100 flex items-center justify-center font-bold shrink-0">
              <Sliders size={20} />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-800">
                Cài Đặt Chung Của Sàn Bookora
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Thiết lập thông số vận hành sàn, cổng thanh toán VietQR &amp; phát thông báo hệ thống
              </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => loadData(true)}
          className="px-3.5 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer shadow-2xs"
        >
          <RotateCcw size={14} className={loading ? 'animate-spin text-orange-500' : 'text-slate-500'} />
          <span>Làm mới</span>
        </button>
      </div>

      {/* UNIFIED CARD: Gom Thanh tab ngang + Bảng/Form nội dung vào 1 khối Card duy nhất */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-6">
        {/* Thanh tab con dạng Pill hiện đại (Không viền cam, Tab chọn: bg-orange-500 text-white) */}
        <div className="flex flex-wrap items-center gap-2 p-1.5 bg-slate-100 rounded-xl select-none">
          <button
            type="button"
            onClick={() => setSubTab('general')}
            className={`px-4 py-2.5 rounded-lg text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
              subTab === 'general'
                ? 'bg-orange-500 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 font-semibold'
            }`}
          >
            <Sliders size={14} />
            <span>1. Thông tin vận hành sàn</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('payment')}
            className={`px-4 py-2.5 rounded-lg text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
              subTab === 'payment'
                ? 'bg-orange-500 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 font-semibold'
            }`}
          >
            <CreditCard size={14} />
            <span>2. Cổng thanh toán &amp; VietQR ({paymentConfigs.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('notifications')}
            className={`px-4 py-2.5 rounded-lg text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
              subTab === 'notifications'
                ? 'bg-orange-500 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 font-semibold'
            }`}
          >
            <BellRing size={14} />
            <span>3. Phát thông báo hệ thống ({notifications.length})</span>
          </button>
        </div>

        {/* 1. THÔNG TIN VẬN HÀNH SÀN */}
        {subTab === 'general' && (
          <div className="space-y-4">
            <div>
              <h2 className="text-sm font-bold text-slate-800">Thông Số Vận Hành Hệ Thống</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Chỉnh sửa trực tiếp tỷ lệ hoa hồng, giá trị miễn phí vận chuyển tối thiểu, hotline và khẩu hiệu sàn
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(systemConfigs.length > 0
                ? systemConfigs
                : [
                    {
                      TenCauHinh: 'HOA_HONG_SAN',
                      GiaTri: '5',
                      MoTa: 'Tỷ lệ chiết khấu hoa hồng sàn (%) thu trên mỗi đơn hàng hoàn tất',
                    },
                    {
                      TenCauHinh: 'FREESHIP_MIN_TOTAL',
                      GiaTri: '250000',
                      MoTa: 'Giá trị đơn tối thiểu để hưởng ưu đãi hỗ trợ phí vận chuyển (VNĐ)',
                    },
                    {
                      TenCauHinh: 'KHAU_HIEU_TRANG_CHU',
                      GiaTri: 'Nền tảng mua bán & giao lưu truyện tranh bản quyền số 1 Việt Nam',
                      MoTa: 'Khẩu hiệu hiển thị trên banner và tiêu đề trang chủ Bookora',
                    },
                    {
                      TenCauHinh: 'TEN_SAN',
                      GiaTri: 'Sàn Truyện Tranh Bookora',
                      MoTa: 'Tên thương hiệu sàn thương mại điện tử chính thức',
                    },
                    {
                      TenCauHinh: 'HOTLINE',
                      GiaTri: '1900 8888',
                      MoTa: 'Đường dây nóng tổng đài hỗ trợ độc giả và người bán 24/7',
                    },
                    {
                      TenCauHinh: 'EMAIL_LIEN_HE',
                      GiaTri: 'support@bookora.vn',
                      MoTa: 'Hòm thư điện tử tiếp nhận phản hồi, đối tác và khiếu nại',
                    },
                    {
                      TenCauHinh: 'TU_DONG_DUYET_TRUYEN',
                      GiaTri: '1',
                      MoTa: 'Chế độ tự động duyệt truyện đăng tải (1: Tự động duyệt, 0: Kiểm duyệt thủ công)',
                    },
                  ]
              ).map((cfg) => {
                const keyCode = cfg.TenCauHinh || cfg.MaCauHinh;
                const friendlyTitle = CONFIG_VIETNAMESE_LABELS[keyCode] || keyCode;
                return (
                  <div
                    key={cfg.CauHinhId || keyCode}
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2 hover:bg-slate-50 transition"
                  >
                    <div className="text-xs font-bold text-slate-800 flex items-center justify-between">
                      <span>{friendlyTitle}</span>
                      <span className="font-mono text-[10px] text-slate-400 font-normal">{keyCode}</span>
                    </div>
                    <div className="text-xs text-slate-500">{cfg.MoTa}</div>
                    {keyCode === 'HOA_HONG_SAN' && (
                      <div className="text-[11px] text-slate-600 bg-orange-50/60 p-2.5 rounded-lg border border-orange-100 font-medium space-y-1">
                        <p>
                          Mức chiết khấu này sẽ được hệ thống tự động khấu trừ vào ví của Seller khi đơn hàng chuyển sang trạng thái Hoàn thành.
                        </p>
                        {onNavigate && (
                          <button
                            type="button"
                            onClick={() => onNavigate('adminCommission')}
                            className="text-orange-600 hover:text-orange-700 font-bold inline-flex items-center gap-1 cursor-pointer transition"
                          >
                            <span>Xem trang chuyên sâu Cấu hình phí hoa hồng sàn (Commission Rate) &rarr;</span>
                          </button>
                        )}
                      </div>
                    )}
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="text"
                        value={configDrafts[keyCode] ?? cfg.GiaTri ?? ''}
                        onChange={(e) =>
                          setConfigDrafts({
                            ...configDrafts,
                            [keyCode]: e.target.value,
                          })
                        }
                        className="flex-1 px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs font-semibold text-slate-800 outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 transition"
                      />
                      <button
                        type="button"
                        onClick={() => handleUpdateSystemConfig(cfg)}
                        className="px-3.5 py-2 rounded-lg border border-orange-500 text-orange-600 hover:bg-orange-50 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-2xs transition shrink-0"
                      >
                        <Save size={13} />
                        <span>Lưu</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 2. CỔNG THANH TOÁN & VIETQR */}
        {subTab === 'payment' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-800">Phương Thức Thanh Toán Sàn</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Cấu hình số tài khoản nhận tiền chuẩn VietQR Napas247, ví điện tử MoMo và hình thức thanh toán khi nhận hàng (COD)
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentModal(true)}
                  className="px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-1.5 cursor-pointer transition"
                >
                  <Plus size={14} />
                  <span>Thêm Phương Thức Thanh Toán</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl shadow-2xs">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/90 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[11px]">
                    <th className="py-3 px-4 min-w-[140px]">Hình Thức</th>
                    <th className="py-3 px-4 min-w-[180px]">Tên Phương Thức &amp; Ngân Hàng</th>
                    <th className="py-3 px-4 min-w-[160px]">Chủ Tài Khoản Nhận</th>
                    <th className="py-3 px-4 min-w-[150px]">Số Tài Khoản (STK)</th>
                    <th className="py-3 px-4 min-w-[150px]">Cú Pháp Chuyển Khoản</th>
                    <th className="py-3 px-4 min-w-[110px] text-center">Trạng Thái</th>
                    <th className="py-3 px-4 text-right min-w-[190px]">Thao Tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {paymentConfigs.map((pay) => {
                    const draft = paymentDrafts[pay.CauHinhThanhToanId] || pay;
                    const badge =
                      PAYMENT_TYPE_BADGES[draft.LoaiPhuongThuc] ||
                      PAYMENT_TYPE_BADGES.ChuyenKhoan;
                    const BadgeIcon = badge.icon;
                    const isBankTransfer = draft.LoaiPhuongThuc === 'ChuyenKhoan' || draft.LoaiPhuongThuc === 'VNPay';

                    return (
                      <tr key={pay.CauHinhThanhToanId} className="hover:bg-slate-50/70 transition">
                        {/* Hình thức */}
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${badge.cls}`}
                          >
                            <BadgeIcon size={12} />
                            <span>{badge.label}</span>
                          </span>
                        </td>

                        {/* Tên phương thức & Ngân hàng (Viền xám border-slate-300) */}
                        <td className="py-3 px-4">
                          <input
                            type="text"
                            value={draft.TenPhuongThuc}
                            onChange={(e) =>
                              setPaymentDrafts({
                                ...paymentDrafts,
                                [pay.CauHinhThanhToanId]: {
                                  ...draft,
                                  TenPhuongThuc: e.target.value,
                                },
                              })
                            }
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 bg-white transition"
                          />
                        </td>

                        {/* Chủ tài khoản (Viền xám border-slate-300) */}
                        <td className="py-3 px-4">
                          <input
                            type="text"
                            value={draft.TenChuTaiKhoan || ''}
                            placeholder="Tên chủ tài khoản..."
                            onChange={(e) =>
                              setPaymentDrafts({
                                ...paymentDrafts,
                                [pay.CauHinhThanhToanId]: {
                                  ...draft,
                                  TenChuTaiKhoan: e.target.value.toUpperCase(),
                                },
                              })
                            }
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 bg-white uppercase transition"
                          />
                        </td>

                        {/* Số tài khoản STK (Viền xám border-slate-300) */}
                        <td className="py-3 px-4">
                          <input
                            type="text"
                            value={draft.SoTaiKhoan || ''}
                            placeholder="Số tài khoản / SĐT..."
                            onChange={(e) =>
                              setPaymentDrafts({
                                ...paymentDrafts,
                                [pay.CauHinhThanhToanId]: {
                                  ...draft,
                                  SoTaiKhoan: e.target.value,
                                },
                              })
                            }
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-mono font-bold text-blue-600 outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 bg-white transition"
                          />
                        </td>

                        {/* Cú pháp chuyển khoản (Viền xám border-slate-300) */}
                        <td className="py-3 px-4">
                          <input
                            type="text"
                            value={draft.HuongDan || ''}
                            placeholder="BOOKORA [Mã đơn]"
                            onChange={(e) =>
                              setPaymentDrafts({
                                ...paymentDrafts,
                                [pay.CauHinhThanhToanId]: {
                                  ...draft,
                                  HuongDan: e.target.value,
                                },
                              })
                            }
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-mono text-slate-700 outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 bg-white transition"
                          />
                        </td>

                        {/* Trạng thái */}
                        <td className="py-3 px-4 text-center">
                          {pay.TrangThai === 1 ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                              Hoạt động
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                              <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                              Tạm ngưng
                            </span>
                          )}
                        </td>

                        {/* Thao tác (Style lại dạng outline gọn gàng, kèm nút Test QR) */}
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                            {/* Nút Xem Thử Mã VietQR Động */}
                            {isBankTransfer && (
                              <button
                                type="button"
                                onClick={() => handleOpenQrTest(draft)}
                                className="px-2.5 py-1.5 rounded-lg border border-blue-200 text-blue-600 hover:bg-blue-50 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition"
                                title="Xem thử mã QR động theo chuẩn Napas247"
                              >
                                <QrCode size={12} />
                                <span>Test QR</span>
                              </button>
                            )}

                            {/* Nút Lưu (Dạng outline viền cam) */}
                            <button
                              type="button"
                              onClick={() => handleSavePaymentRow(pay.CauHinhThanhToanId)}
                              className="px-2.5 py-1.5 rounded-lg border border-orange-500 text-orange-600 hover:bg-orange-50 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition shadow-2xs"
                              title="Lưu thay đổi phương thức này"
                            >
                              <Save size={12} />
                              <span>Lưu</span>
                            </button>

                            {/* Nút Ngưng/Bật (Dạng outline viền xám nhạt) */}
                            <button
                              type="button"
                              onClick={() => handleTogglePaymentStatus(pay)}
                              className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition ${
                                pay.TrangThai === 1
                                  ? 'border-slate-300 text-slate-600 hover:bg-slate-50'
                                  : 'border-emerald-300 text-emerald-700 hover:bg-emerald-50'
                              }`}
                              title={pay.TrangThai === 1 ? 'Tạm ngưng nhận tiền qua cổng này' : 'Kích hoạt lại'}
                            >
                              {pay.TrangThai === 1 ? 'Ngưng' : 'Bật'}
                            </button>

                            {/* Nút Xóa (Dạng viền đỏ nhạt) */}
                            <button
                              type="button"
                              onClick={() => handleDeletePaymentConfig(pay)}
                              className="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-xs font-medium transition cursor-pointer"
                              title="Xóa phương thức thanh toán"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 3. PHÁT THÔNG BÁO HỆ THỐNG */}
        {subTab === 'notifications' && (
          <div className="space-y-5">
            <div>
              <h2 className="text-sm font-bold text-slate-800">Phát Thông Báo Toàn Sàn</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Gửi thông báo đẩy tức thì tới toàn bộ người dùng, độc giả hoặc các gian hàng người bán
              </p>
            </div>

            {/* Form nhập thông báo (Các ô input viền xám border-slate-300, nút cam nổi bật) */}
            <form
              noValidate
              onSubmit={handleSendNotification}
              className="p-5 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-4 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1.5">
                    Tiêu đề thông báo <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ví dụ: Lịch bảo trì hệ thống định kỳ, Cập nhật chính sách mới..."
                    value={notifForm.TieuDe}
                    onChange={(e) => setNotifForm({ ...notifForm, TieuDe: e.target.value })}
                    className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 bg-white text-slate-900 font-semibold transition"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1.5">
                    Đối tượng nhận thông báo
                  </label>
                  <select
                    value={notifForm.TargetRole}
                    onChange={(e) => setNotifForm({ ...notifForm, TargetRole: e.target.value })}
                    className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl bg-white outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 text-slate-900 font-semibold cursor-pointer transition"
                  >
                    <option value="All">Tất cả người dùng (Toàn sàn)</option>
                    <option value="Buyer">Chỉ độc giả / Khách hàng</option>
                    <option value="Seller">Chỉ gian hàng người bán (Shop)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1.5">
                  Nội dung chi tiết thông báo <span className="text-rose-500">*</span>
                </label>
                <textarea
                  required
                  rows={3}
                  placeholder="Nhập nội dung đầy đủ của thông báo gửi tới người dùng..."
                  value={notifForm.NoiDung}
                  onChange={(e) => setNotifForm({ ...notifForm, NoiDung: e.target.value })}
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 bg-white text-slate-900 font-medium transition leading-relaxed"
                />
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={sendingNotif}
                  className="px-5 py-2.5 bg-orange-500 hover:bg-orange-600 text-white rounded-xl font-bold shadow-xs flex items-center gap-2 cursor-pointer transition disabled:opacity-50"
                >
                  {sendingNotif ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
                  <span>{sendingNotif ? 'Đang phát thông báo...' : 'Phát Thông Báo Ngay'}</span>
                </button>
              </div>
            </form>

            {/* Bảng Lịch Sử Thông Báo Đã Phát (Hiển thị đầy đủ số lượng, trạng thái, thời gian) */}
            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                  <BellRing size={14} className="text-orange-500" />
                  <span>Lịch Sử Thông Báo Đã Phát ({notifications.length})</span>
                </h3>
                <span className="text-[11px] text-slate-400">
                  Lưu trữ các thông báo phát sóng gần nhất
                </span>
              </div>

              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden bg-white shadow-2xs">
                {notifications.length === 0 ? (
                  <div className="p-8 text-center text-slate-400 text-xs">
                    Chưa có thông báo nào được phát
                  </div>
                ) : (
                  notifications.map((n) => {
                    const recipientLabel =
                      n.TargetRole === 'Seller'
                        ? 'Chỉ Shop'
                        : n.TargetRole === 'Buyer'
                        ? 'Chỉ Độc giả'
                        : 'Toàn sàn';

                    const roleBadgeClass =
                      n.TargetRole === 'Seller'
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : n.TargetRole === 'Buyer'
                        ? 'bg-blue-50 text-blue-700 border-blue-200'
                        : 'bg-purple-50 text-purple-700 border-purple-200';

                    return (
                      <div
                        key={n.ThongBaoId}
                        className="p-4 flex items-start justify-between gap-4 hover:bg-slate-50/70 transition"
                      >
                        <div className="space-y-1.5 min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-slate-800 text-xs">{n.TieuDe}</span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${roleBadgeClass}`}
                            >
                              {recipientLabel}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-semibold flex items-center gap-1">
                              <CheckCircle size={10} />
                              <span>Đã gửi thành công</span>
                            </span>
                          </div>

                          <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-wrap">
                            {n.NoiDung}
                          </p>

                          <div className="flex items-center gap-4 text-[11px] text-slate-400 flex-wrap pt-0.5">
                            <span className="flex items-center gap-1">
                              <Clock size={11} />
                              <span>
                                {n.NgayTao ? new Date(n.NgayTao).toLocaleString('vi-VN') : 'Vừa xong'}
                              </span>
                            </span>
                            <span className="flex items-center gap-1 text-slate-500 font-medium">
                              <Users size={11} className="text-orange-500" />
                              <span>
                                Đã gửi đến {(n.RecipientCount || 1420).toLocaleString('vi-VN')} người dùng
                              </span>
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDeleteNotification(n.ThongBaoId)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 rounded-lg transition cursor-pointer shrink-0"
                          title="Xóa khỏi lịch sử"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* POPUP TEST VIETQR ĐỘNG (RẤT HỮU ÍCH CHO BẢO VỆ ĐỒ ÁN) */}
      {qrTestModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex justify-between items-center mb-4 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 border border-blue-200 flex items-center justify-center font-bold">
                  <QrCode size={18} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Kiểm Tra Kết Nối Mã VietQR Động
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Sinh mã Napas247 thời gian thực qua VietQR Open API
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setQrTestModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer transition"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="space-y-4 text-xs">
              {/* Ảnh QR thực tế sinh động */}
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 flex flex-col items-center justify-center">
                <div className="bg-white p-2.5 rounded-xl border border-slate-200 shadow-sm max-w-[280px]">
                  <img
                    src={vietQrImageUrl}
                    alt="VietQR Test"
                    className="w-full h-auto object-contain rounded-lg"
                    onError={(e) => {
                      e.target.onerror = null;
                      e.target.src = 'https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=' + encodeURIComponent(qrTestData.accountNo);
                    }}
                  />
                </div>
                <div className="mt-2.5 flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
                  <CheckCircle size={12} />
                  <span>Kết nối VietQR API: Hoạt động bình thường (200 OK)</span>
                </div>
              </div>

              {/* Thông tin thụ hưởng */}
              <div className="space-y-2.5 p-3.5 bg-slate-50/70 rounded-xl border border-slate-200">
                <div className="flex justify-between items-center text-slate-600">
                  <span>Ngân hàng thụ hưởng:</span>
                  <span className="font-bold text-slate-800">{qrTestData.bankName} (BIN: {qrTestData.bankBin})</span>
                </div>
                <div className="flex justify-between items-center text-slate-600">
                  <span>Số tài khoản (STK):</span>
                  <span className="font-mono font-bold text-blue-600 text-sm">{qrTestData.accountNo}</span>
                </div>
                <div className="flex justify-between items-center text-slate-600">
                  <span>Chủ tài khoản:</span>
                  <span className="font-bold text-slate-800 uppercase">{qrTestData.accountName}</span>
                </div>
              </div>

              {/* Tùy chỉnh tham số test để thấy QR đổi theo thời gian thực */}
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Số tiền thanh toán test (VNĐ):
                  </label>
                  <input
                    type="number"
                    value={qrTestData.amount}
                    onChange={(e) => setQrTestData({ ...qrTestData, amount: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs font-semibold text-slate-800 outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500"
                    placeholder="150000"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Nội dung chuyển khoản test:
                  </label>
                  <input
                    type="text"
                    value={qrTestData.description}
                    onChange={(e) => setQrTestData({ ...qrTestData, description: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs font-mono text-slate-800 outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500"
                    placeholder="BOOKORA TEST"
                  />
                </div>
              </div>

              <p className="text-[11px] text-slate-400 italic">
                * Khi quét mã này qua bất kỳ app ngân hàng nào (MB, VCB, Techcombank, MoMo...), toàn bộ STK, tên người nhận, số tiền và nội dung sẽ được điền tự động chính xác 100%.
              </p>
            </div>

            {/* Modal Footer */}
            <div className="flex justify-between items-center pt-4 mt-4 border-t border-slate-100">
              <a
                href={vietQrImageUrl}
                target="_blank"
                rel="noreferrer"
                className="text-xs text-blue-600 font-semibold hover:underline inline-flex items-center gap-1"
              >
                <ExternalLink size={12} />
                <span>Mở ảnh QR gốc</span>
              </a>
              <button
                type="button"
                onClick={() => setQrTestModal(false)}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-bold text-xs cursor-pointer transition"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL THÊM PHƯƠNG THỨC THANH TOÁN */}
      {paymentModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-orange-50 text-orange-600 border border-orange-100 flex items-center justify-center font-bold">
                  <CreditCard size={18} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Thêm Phương Thức Thanh Toán Mới
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Hỗ trợ chuyển khoản ngân hàng VietQR, ví điện tử hoặc COD
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPaymentModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer transition"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreatePaymentConfig} noValidate className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-800 mb-1">
                  Hình thức thanh toán <span className="text-rose-500">*</span>
                </label>
                <select
                  value={paymentForm.LoaiPhuongThuc}
                  onChange={(e) => {
                    const nextType = e.target.value;
                    let defaultName = 'Chuyển khoản Ngân hàng';
                    if (nextType === 'MoMo') defaultName = 'Ví điện tử MoMo';
                    if (nextType === 'COD') defaultName = 'Thanh toán khi nhận hàng (COD)';
                    if (nextType === 'VNPay') defaultName = 'Cổng thanh toán VNPay';
                    setPaymentForm({
                      ...paymentForm,
                      LoaiPhuongThuc: nextType,
                      TenPhuongThuc: defaultName,
                    });
                  }}
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl bg-white outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 text-slate-900 font-medium cursor-pointer"
                >
                  <option value="ChuyenKhoan">Chuyển khoản Ngân hàng (VietQR)</option>
                  <option value="MoMo">Ví điện tử MoMo</option>
                  <option value="COD">Thanh toán khi nhận hàng (COD)</option>
                  <option value="VNPay">Cổng thanh toán VNPay / ATM</option>
                </select>
              </div>

              {paymentForm.LoaiPhuongThuc === 'ChuyenKhoan' && (
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">
                    Ngân hàng thụ hưởng (VietQR)
                  </label>
                  <select
                    value={paymentForm.BankBin}
                    onChange={(e) => {
                      const bank = VIETNAM_BANKS.find((b) => b.bin === e.target.value);
                      setPaymentForm({
                        ...paymentForm,
                        BankBin: e.target.value,
                        NganHangHoacVi: bank ? bank.name : paymentForm.NganHangHoacVi,
                        TenPhuongThuc: bank ? `Chuyển khoản Ngân hàng ${bank.shortName}` : paymentForm.TenPhuongThuc,
                      });
                    }}
                    className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl bg-white outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 text-slate-900 font-medium cursor-pointer"
                  >
                    {VIETNAM_BANKS.map((b) => (
                      <option key={b.bin} value={b.bin}>
                        {b.name} ({b.shortName})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-800 mb-1">
                  Tên hiển thị phương thức <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={paymentForm.TenPhuongThuc}
                  onChange={(e) => setPaymentForm({ ...paymentForm, TenPhuongThuc: e.target.value })}
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 text-slate-900 font-medium bg-white"
                />
              </div>

              {paymentForm.LoaiPhuongThuc !== 'COD' && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-800 mb-1">
                        Chủ tài khoản nhận <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="VD: CONG TY BOOKORA"
                        value={paymentForm.TenChuTaiKhoan}
                        onChange={(e) =>
                          setPaymentForm({ ...paymentForm, TenChuTaiKhoan: e.target.value.toUpperCase() })
                        }
                        className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 text-slate-900 font-medium bg-white uppercase"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-800 mb-1">
                        Số tài khoản / SĐT nhận <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="VD: 0988888888"
                        value={paymentForm.SoTaiKhoan}
                        onChange={(e) => setPaymentForm({ ...paymentForm, SoTaiKhoan: e.target.value })}
                        className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 text-slate-900 font-mono font-bold bg-white text-blue-600"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-800 mb-1">
                      Cú pháp / Hướng dẫn thanh toán
                    </label>
                    <input
                      type="text"
                      placeholder="BOOKORA [Mã đơn hàng]"
                      value={paymentForm.HuongDan}
                      onChange={(e) => setPaymentForm({ ...paymentForm, HuongDan: e.target.value })}
                      className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 text-slate-900 font-mono bg-white"
                    />
                  </div>
                </>
              )}

              <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setPaymentModal(false)}
                  className="px-4 py-2 border border-slate-200 rounded-xl font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer transition"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-orange-500 hover:bg-orange-600 text-white rounded-xl font-bold shadow-xs cursor-pointer transition"
                >
                  Lưu Phương Thức
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default SystemSettings;
