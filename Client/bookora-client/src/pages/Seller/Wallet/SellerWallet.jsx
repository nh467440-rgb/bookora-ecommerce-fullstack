import React, { useState, useEffect } from 'react';
import sellerApi from '../../../services/sellerApi.js';
import ReceiptModal from '../../../components/Receipt/ReceiptModal.jsx';
import {
  Wallet,
  ArrowUpRight,
  ArrowDownLeft,
  Clock,
  CheckCircle2,
  AlertCircle,
  Building2,
  CreditCard,
  RefreshCw,
  Search,
  Filter,
  DollarSign,
  Info,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
  X,
  Loader2,
  ExternalLink,
  QrCode,
  Banknote,
  ArrowRightLeft,
  Sparkles,
  Timer,
  FileCheck,
  Printer,
  Copy,
  Check,
  Calendar,
  Layers,
  Truck,
  RotateCcw
} from 'lucide-react';

const POPULAR_BANKS = [
  'Vietcombank',
  'MB Bank (Quân Đội)',
  'Techcombank',
  'BIDV',
  'VietinBank',
  'Agribank',
  'ACB (Á Châu)',
  'VPBank',
  'TPBank',
  'Sacombank',
  'VIB',
  'HDBank',
  'MSB',
  'SHB',
  'SeABank',
  'OCB'
];

export default function SellerWallet() {
  const [wallet, setWallet] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [selectedPeriodTab, setSelectedPeriodTab] = useState('all');

  // Phân trang danh sách lịch sử biến động số dư
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Modal Rút tiền
  const [showPayoutModal, setShowPayoutModal] = useState(false);
  const [payoutAmount, setPayoutAmount] = useState('');
  const [payoutBank, setPayoutBank] = useState('');
  const [payoutAccount, setPayoutAccount] = useState('');
  const [payoutAccountName, setPayoutAccountName] = useState('');
  const [payoutNote, setPayoutNote] = useState('');
  const [payoutLoading, setPayoutLoading] = useState(false);

  // Modal Cập nhật ngân hàng
  const [showBankModal, setShowBankModal] = useState(false);
  const [bankName, setBankName] = useState('');
  const [bankAccount, setBankAccount] = useState('');
  const [bankAccountName, setBankAccountName] = useState('');
  const [bankLoading, setBankLoading] = useState(false);

  // Modal Nộp tiền hoa hồng sàn (Thanh toán công nợ khi COD nhiều hơn QR)
  const [showDepositModal, setShowDepositModal] = useState(false);
  const [depositAmount, setDepositAmount] = useState('');
  const [depositNote, setDepositNote] = useState('');
  const [depositLoading, setDepositLoading] = useState(false);
  const [copiedAdminBank, setCopiedAdminBank] = useState(false);

  // Trạng thái đồng bộ ví
  const [recalculating, setRecalculating] = useState(false);

  // Modal In Biên Lai / Phiếu Chi Điện Tử
  const [receiptModal, setReceiptModal] = useState({ show: false, item: null });

  // Thông báo Toast
  const [toast, setToast] = useState({ show: false, message: '', type: 'success' });

  const showToast = (message, type = 'success') => {
    setToast({ show: true, message, type });
    setTimeout(() => {
      setToast({ show: false, message: '', type: 'success' });
    }, 4000);
  };

  const handlePrintReceipt = (item) => {
    const transId = item.giaoDichId || item.GiaoDichId;
    const type = item.loaiGiaoDich || item.LoaiGiaoDich;
    const isPayout = type === 'RutTien';
    const isDeposit = type === 'NopTien' || type === 'NopTienVi' || type === 'ShopNopTien' || type === 'TraNoSan' || type === 'TraNo';
    const orderId = item.donHangId || item.DonHangId;

    const receiptItem = {
      GiaoDichId: transId,
      MaGiaoDich: transId,
      SoTien: Math.abs(Number(item.soTien || item.SoTien || 0)),
      LoaiGiaoDich: type,
      DonHangId: orderId,
      TrangThai: item.trangThai || item.TrangThai,
      NgayTao: item.ngayTao || item.NgayTao,
      TenCuaHang: wallet?.tenCuaHang || 'Gian Hàng Bookora',
      TenChuShop: wallet?.thongTinNganHang?.tenChuTaiKhoan || 'Chủ Gian Hàng',
      ThongTinNganHang: item.thongTinNganHang || item.ThongTinNganHang || (wallet?.thongTinNganHang ? `${wallet.thongTinNganHang.nganHang} - ${wallet.thongTinNganHang.soTaiKhoan}` : 'Ngân hàng thụ hưởng'),
      GhiChu: item.ghiChu || item.GhiChu || (isDeposit ? 'Shop nộp tiền cấn trừ nợ ví sàn Bookora' : isPayout ? 'Giải ngân tiền về tài khoản ngân hàng' : `Quyết toán tiền đơn hàng #${orderId} (đã trừ hoa hồng sàn)`)
    };
    setReceiptModal({ show: true, item: receiptItem });
  };

  const fetchWalletData = async (isSilent = false) => {
    if (!isSilent) setLoading(true);
    else setRefreshing(true);

    try {
      const [walletRes, transRes] = await Promise.all([
        sellerApi.getWallet(),
        sellerApi.getWalletTransactions({
          type: typeFilter !== 'all' ? typeFilter : undefined,
          pageSize: 200
        })
      ]);

      const walletData = walletRes?.data || walletRes?.Data || walletRes;
      if (walletData) {
        setWallet(walletData);
        if (walletData.thongTinNganHang) {
          setPayoutBank(walletData.thongTinNganHang.nganHang || '');
          setPayoutAccount(walletData.thongTinNganHang.soTaiKhoan || '');
          setPayoutAccountName(walletData.thongTinNganHang.tenChuTaiKhoan || '');
          setBankName(walletData.thongTinNganHang.nganHang || '');
          setBankAccount(walletData.thongTinNganHang.soTaiKhoan || '');
          setBankAccountName(walletData.thongTinNganHang.tenChuTaiKhoan || '');
        }
      }

      const transData = transRes?.data || transRes?.Data || transRes;
      if (transData && Array.isArray(transData.items)) {
        setTransactions(transData.items);
      } else if (Array.isArray(transData)) {
        setTransactions(transData);
      }
    } catch (err) {
      console.error('Lỗi khi tải dữ liệu ví:', err);
      showToast(err.message || 'Không thể tải thông tin ví tiền', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchWalletData();
  }, [typeFilter]);

  // Tự động kiểm tra và đồng bộ thời gian thực khi có lệnh nộp tiền/rút tiền đang chờ Admin duyệt
  useEffect(() => {
    const hasPending = transactions.some(
      (t) => (t.TrangThai || t.trangThai) === 'DangXuLy'
    );
    const isDebt = Number(wallet?.soDuThucTe || wallet?.SoDuThucTe || 0) < 0;

    // Nếu không có lệnh chờ duyệt và không nợ thì polling chậm (20s) hoặc chỉ poll nhanh khi có giao dịch chờ (4s)
    if (!hasPending && !isDebt) return;

    const timer = setInterval(() => {
      fetchWalletData(true);
    }, 4000);

    return () => clearInterval(timer);
  }, [transactions, wallet?.soDuThucTe, wallet?.SoDuThucTe]);

  // Xử lý đối soát & đồng bộ ví
  const handleRecalculate = async () => {
    setRecalculating(true);
    try {
      await sellerApi.recalculateWallet();
      await fetchWalletData(true);
      showToast('Đồng bộ và đối soát ví tiền thành công!', 'success');
    } catch (err) {
      showToast(err.message || 'Lỗi khi đồng bộ ví tiền', 'error');
    } finally {
      setRecalculating(false);
    }
  };

  // Xử lý gửi yêu cầu rút tiền
  const handleRequestPayout = async (e) => {
    e.preventDefault();
    const amountNum = Number(payoutAmount);
    const available = Number(wallet?.soDuKhaDung || 0);

    if (!amountNum || amountNum <= 0) {
      showToast('Vui lòng nhập số tiền muốn rút hợp lệ', 'error');
      return;
    }

    if (amountNum < 1000 && amountNum !== available) {
      showToast('Số tiền rút tối thiểu là 1.000đ (hoặc bạn có thể rút toàn bộ số dư còn lại)', 'error');
      return;
    }

    if (wallet && amountNum > available) {
      showToast(
        `Số dư khả dụng không đủ (Hiện có: ${Number(wallet.soDuKhaDung).toLocaleString('vi-VN')}đ).`,
        'error'
      );
      return;
    }

    if (!payoutBank || !payoutAccount || !payoutAccountName) {
      showToast('Vui lòng điền đầy đủ thông tin tài khoản ngân hàng', 'error');
      return;
    }

    setPayoutLoading(true);
    try {
      const payload = {
        soTien: amountNum,
        nganHang: payoutBank,
        soTaiKhoan: payoutAccount,
        tenChuTaiKhoan: payoutAccountName,
        ghiChu: payoutNote || `Rút ${amountNum.toLocaleString('vi-VN')}đ về ${payoutBank}`
      };

      const res = await sellerApi.withdrawWallet(payload);
      const msg = res?.message || res?.Message || 'Yêu cầu rút tiền thành công!';
      showToast(msg, 'success');
      setShowPayoutModal(false);
      setPayoutAmount('');
      setPayoutNote('');
      fetchWalletData(true);
    } catch (err) {
      showToast(err.message || 'Lỗi khi gửi yêu cầu rút tiền', 'error');
    } finally {
      setPayoutLoading(false);
    }
  };

  // Xử lý gửi yêu cầu nộp tiền hoa hồng sàn (thanh toán công nợ COD)
  const handleRequestDeposit = async (e) => {
    e.preventDefault();
    const amountNum = Number(depositAmount);
    if (!amountNum || amountNum <= 0) {
      showToast('Vui lòng nhập số tiền nộp hợp lệ', 'error');
      return;
    }

    setDepositLoading(true);
    try {
      const payload = {
        soTien: amountNum,
        ghiChu: depositNote || `Shop nộp ${amountNum.toLocaleString('vi-VN')}đ thanh toán nợ hoa hồng sàn`
      };

      const res = await sellerApi.depositWallet(payload);
      const msg = res?.message || res?.Message || 'Đã gửi xác nhận nộp tiền thành công! Vui lòng chờ Quản trị viên duyệt.';
      showToast(msg, 'success');
      setShowDepositModal(false);
      setDepositAmount('');
      setDepositNote('');
      fetchWalletData(true);
    } catch (err) {
      showToast(err.message || 'Lỗi khi gửi xác nhận nộp tiền', 'error');
    } finally {
      setDepositLoading(false);
    }
  };

  // Xử lý cập nhật tài khoản ngân hàng
  const handleUpdateBank = async (e) => {
    e.preventDefault();
    if (!bankName || !bankAccount || !bankAccountName) {
      showToast('Vui lòng điền đầy đủ thông tin ngân hàng', 'error');
      return;
    }

    setBankLoading(true);
    try {
      await sellerApi.updateBankInfo({
        nganHang: bankName,
        soTaiKhoan: bankAccount,
        tenChuTaiKhoan: bankAccountName.toUpperCase()
      });
      showToast('Cập nhật tài khoản ngân hàng thành công!', 'success');
      setShowBankModal(false);
      fetchWalletData(true);
    } catch (err) {
      showToast(err.message || 'Lỗi khi cập nhật ngân hàng', 'error');
    } finally {
      setBankLoading(false);
    }
  };

  // Chọn nhanh số tiền rút
  const setQuickAmount = (amount) => {
    if (wallet && amount > Number(wallet.soDuKhaDung)) {
      setPayoutAmount(String(wallet.soDuKhaDung));
    } else {
      setPayoutAmount(String(amount));
    }
  };

  // Lọc lịch sử giao dịch theo từ khóa tìm kiếm (mã GD, mã đơn, ghi chú) - độc lập không phụ thuộc tab kỳ
  const filteredTransactions = transactions.filter((t) => {
    if (!searchTerm) return true;
    const term = searchTerm.toLowerCase();
    const idStr = String(t.giaoDichId || t.GiaoDichId || '').toLowerCase();
    const orderStr = String(t.donHangId || t.DonHangId || '').toLowerCase();
    const noteStr = String(t.ghiChu || t.GhiChu || '').toLowerCase();
    return idStr.includes(term) || orderStr.includes(term) || noteStr.includes(term);
  });

  // Tự động phân trang lịch sử giao dịch
  const totalPages = Math.max(1, Math.ceil(filteredTransactions.length / pageSize));
  const startIndex = (currentPage - 1) * pageSize;
  const paginatedTransactions = filteredTransactions.slice(startIndex, startIndex + pageSize);

  // Reset về trang 1 khi thay đổi tìm kiếm, bộ lọc loại giao dịch hoặc kích thước trang
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, typeFilter, pageSize]);

  const formatVND = (val) => {
    const num = Number(val) || 0;
    return `${num.toLocaleString('vi-VN')}đ`;
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '---';
    try {
      const d = new Date(dateStr);
      return d.toLocaleString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
      });
    } catch {
      return dateStr;
    }
  };

  // Lấy danh sách kỳ hoa hồng từ ví và kỳ đang được chọn
  const periods = Array.isArray(wallet?.periods) ? wallet.periods : [];
  const activePeriod = periods.find((p) => String(p.id || p.kyHoaHongId) === String(selectedPeriodTab))
    || periods.find((p) => p.id === 'all')
    || { dongTien: wallet?.dongTienTongQuan, tyLeHoaHong: wallet?.hoaHongSanPercent || 7.5 };

  const dongTien = activePeriod?.dongTien || wallet?.dongTienTongQuan;
  const currentRate = activePeriod?.tyLeHoaHong ?? wallet?.hoaHongSanPercent ?? 7.5;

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

      {/* Header Trang */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
              <Wallet className="w-5 h-5" />
            </div>
            <h1 className="text-xl font-bold text-slate-800 tracking-tight">Ví Tiền & Doanh Thu Shop</h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700">
              Quyết Toán Trực Tiếp
            </span>
          </div>
          <p className="text-xs text-slate-500">
            Theo dõi số dư khả dụng, doanh thu bán hàng, phân tích dòng tiền VietQR vs COD và đối soát công nợ sàn.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto">
          <button
            onClick={handleRecalculate}
            disabled={recalculating || refreshing}
            className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl transition-all flex items-center gap-1.5"
            title="Đồng bộ và tính toán lại đối soát ví"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${recalculating || refreshing ? 'animate-spin' : ''}`} />
            <span>{recalculating ? 'Đang đối soát...' : 'Đồng bộ ví'}</span>
          </button>

          <button
            onClick={() => setShowBankModal(true)}
            className="px-3.5 py-2 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl transition-all flex items-center gap-1.5"
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>Tài khoản ngân hàng</span>
          </button>

          <button
            onClick={() => setShowPayoutModal(true)}
            disabled={!wallet || Number(wallet.soDuKhaDung) < 20000 || Number(wallet?.soDuThucTe || 0) < 0}
            className="px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-md shadow-blue-600/20 transition-all flex items-center gap-1.5 disabled:opacity-50 disabled:hover:bg-blue-600"
          >
            <ArrowUpRight className="w-4 h-4" />
            <span>Rút Tiền Về Ngân Hàng</span>
          </button>
        </div>
      </div>

      {/* CẢNH BÁO CÔNG NỢ HOA HỒNG COD KHI ĐƠN COD NHIỀU HƠN ĐƠN QR */}
      {(() => {
        const debt = Number(wallet?.congNoSan || Math.abs(wallet?.soDuThucTe || 0));
        const isDebt = wallet?.isDebt || debt > 0 || Number(wallet?.soDuThucTe || 0) < 0;
        const isCodLocked = wallet?.isCodLocked || Number(wallet?.soDuThucTe || 0) < -200000;
        if (!isDebt) return null;

        if (isCodLocked) {
          return (
            <div className="bg-rose-50 border-2 border-rose-500 rounded-2xl p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4 animate-in fade-in">
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0 mt-0.5 shadow-sm">
                  <AlertCircle className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-rose-900 tracking-tight flex items-center gap-2">
                    <span>ĐÃ TẠM KHÓA HÌNH THỨC COD DO NỢ VƯỢT QUÁ 200.000đ</span>
                    <span className="px-2 py-0.5 text-[10px] uppercase font-black bg-rose-600 text-white rounded-full">
                      Bị Khóa COD
                    </span>
                  </h3>
                  <p className="text-xs text-rose-800 mt-1 font-semibold leading-relaxed">
                    Số dư ví của Shop đang bị âm <span className="font-black underline text-rose-900 text-sm">-{formatVND(debt)}</span> (vượt mức nợ tối đa cho phép 200.000đ).
                  </p>
                  <p className="text-xs text-rose-700 mt-0.5 leading-relaxed">
                    Hệ thống đã <span className="font-bold underline">tạm ẩn và khóa hình thức thanh toán khi nhận hàng (COD)</span> đối với gian hàng của bạn. Người mua chỉ có thể đặt hàng tại Shop qua phương thức Chuyển khoản QR.
                  </p>
                  <p className="text-[11px] text-rose-900 font-semibold mt-1.5 bg-rose-100/90 p-2 rounded-xl border border-rose-300">
                    👉 Để mở lại hình thức COD: Shop vui lòng <span className="font-bold underline">Nộp tiền thanh toán công nợ</span> hoặc tiếp tục bán hàng qua cổng QR để doanh thu tự cấn trừ công nợ về dưới 200.000đ.
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setDepositAmount(String(debt));
                  setShowDepositModal(true);
                }}
                className="px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-rose-600/30 shrink-0 flex items-center justify-center gap-2 cursor-pointer"
              >
                <Banknote className="w-4 h-4" />
                <span>Nộp Tiền Mở Lại COD</span>
              </button>
            </div>
          );
        }

        return (
          <div className="bg-amber-50 border-2 border-amber-300 rounded-2xl p-4.5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4 animate-in fade-in">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0 mt-0.5">
                <AlertCircle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-sm font-black text-amber-900 tracking-tight flex items-center gap-2">
                  <span>CẢNH BÁO CÔNG NỢ HOA HỒNG COD (HẠN MỨC CHO PHÉP ÂM 200.000đ)</span>
                  <span className="px-2 py-0.5 text-[10px] uppercase font-bold bg-amber-200 text-amber-900 rounded-full">
                    COD Vẫn Hoạt Động
                  </span>
                </h3>
                <p className="text-xs text-amber-800 mt-1 font-semibold leading-relaxed">
                  Shop đang nợ Sàn <span className="font-black text-amber-950 text-sm">-{formatVND(debt)}</span> phí hoa hồng từ các đơn COD. Số dư nợ hiện tại vẫn nằm trong hạn mức cho phép (-200.000đ), hình thức COD vẫn hoạt động bình thường.
                </p>
                <p className="text-[11px] text-amber-700 mt-0.5">
                  Lưu ý: Nếu số dư nợ vượt quá 200.000đ, hình thức thanh toán COD sẽ tự động bị khóa cho đến khi nợ được cấn trừ hoặc nộp bù.
                </p>
              </div>
            </div>
            <button
              onClick={() => {
                setDepositAmount(String(debt));
                setShowDepositModal(true);
              }}
              className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition-all shrink-0 flex items-center justify-center gap-2 cursor-pointer shadow-xs"
            >
              <Banknote className="w-4 h-4" />
              <span>Nộp Tiền Trước</span>
            </button>
          </div>
        );
      })()}

      {/* 4 Thẻ Tổng Quan Tài Chính */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* 1. Số dư khả dụng */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm relative overflow-hidden group hover:border-blue-300 transition-all flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Số Dư Khả Dụng</span>
              <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                <Wallet className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3">
              <div className={`text-2xl font-black tracking-tight ${Number(wallet?.soDuThucTe || 0) < 0 ? 'text-rose-600' : 'text-blue-600'}`}>
                {wallet ? formatVND(wallet.soDuKhaDung) : '---'}
              </div>
              <div className="mt-2 flex items-center justify-between text-xs bg-amber-50/90 border border-amber-200/80 rounded-lg px-2.5 py-1 text-amber-800">
                <span className="font-medium text-[11px] flex items-center gap-1">
                  <Clock className="w-3 h-3 text-amber-600" />
                  Ký quỹ đóng băng (3 ngày):
                </span>
                <span className="font-bold font-mono">
                  {wallet ? formatVND(wallet.soDuDangCho || 0) : '0đ'}
                </span>
              </div>
              {Number(wallet?.soDuThucTe || 0) < 0 ? (
                <p className="mt-1 text-xs text-rose-600 font-bold flex items-center gap-1.5 flex-wrap">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>Nợ hoa hồng sàn: -{formatVND(Math.abs(wallet.soDuThucTe))}</span>
                  {Number(wallet?.soDuThucTe || 0) < -200000 ? (
                    <span className="text-[10px] bg-rose-600 text-white px-1.5 py-0.2 rounded font-black uppercase">
                      Đã Khóa COD
                    </span>
                  ) : (
                    <span className="text-[10px] bg-amber-100 text-amber-800 px-1.5 py-0.2 rounded font-bold uppercase">
                      Trong Hạn Mức 200k
                    </span>
                  )}
                </p>
              ) : (
                <p className="mt-1 text-xs text-slate-500 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                  Sẵn sàng rút về tài khoản ngân hàng
                </p>
              )}
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-2">
            <button
              onClick={() => setShowPayoutModal(true)}
              disabled={!wallet || Number(wallet.soDuKhaDung) <= 0 || Number(wallet?.soDuThucTe || 0) < 0}
              className="flex-1 py-1.5 px-2 rounded-lg text-xs font-bold text-center bg-blue-600 hover:bg-blue-700 text-white transition-all disabled:opacity-40 disabled:hover:bg-blue-600 cursor-pointer disabled:cursor-not-allowed"
            >
              Rút tiền ngay
            </button>
            {Number(wallet?.soDuThucTe || 0) < 0 && (
              <button
                onClick={() => {
                  setDepositAmount(String(wallet.congNoSan || Math.abs(wallet.soDuThucTe)));
                  setShowDepositModal(true);
                }}
                className="flex-1 py-1.5 px-2 rounded-lg text-xs font-bold text-center bg-rose-600 hover:bg-rose-700 text-white transition-all cursor-pointer shadow-xs"
              >
                Nộp tiền
              </button>
            )}
          </div>
        </div>

        {/* 2. Đơn Hoàn Tất / Quyết toán trực tiếp */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm relative overflow-hidden group hover:border-emerald-300 transition-all flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Đơn Hoàn Tất</span>
                <span className="ml-1.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-700">
                  Quyết toán trực tiếp
                </span>
              </div>
              <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <CheckCircle2 className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3">
              <div className="text-2xl font-black text-slate-800 tracking-tight">
                {wallet?.thongKe?.completedOrders || 0} <span className="text-sm font-semibold text-slate-500">đơn</span>
              </div>
              <p className="mt-1 text-xs text-slate-500 flex items-center gap-1">
                <Check className="w-3.5 h-3.5 text-emerald-500" />
                <span>Cập nhật tiền &amp; hoa hồng trực tiếp vào ví</span>
              </p>
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>Tự động cấn trừ khi có hoàn trả</span>
            <span className="font-bold text-emerald-600">Thời gian thực</span>
          </div>
        </div>

        {/* 3. Doanh thu nhận từ Sàn & Note tổng doanh thu các đơn */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm relative overflow-hidden group hover:border-emerald-300 transition-all flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Tổng Doanh Thu Nhận</span>
                <span className="ml-1.5 px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-700">
                  Sàn Chuyển Khoản
                </span>
              </div>
              <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <TrendingUp className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3">
              <div className="text-2xl font-black text-emerald-600 tracking-tight">
                {wallet ? formatVND(wallet.sanChuyenKhoan ?? wallet.tongDoanhThuNhanSan ?? dongTien?.doiSoatCongNo?.canTruRong ?? 0) : '---'}
              </div>
              <p className="mt-1 text-xs text-slate-500 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
                Sàn chuyển khoản thực tế sau cấn trừ hoa hồng COD
              </p>
            </div>
          </div>

          <div className="mt-4 pt-2.5 border-t border-slate-100 space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-600 font-medium">Tổng doanh thu tất cả đơn:</span>
              <span className="font-black text-slate-800">
                {wallet ? formatVND(wallet.tongDoanhThuTatCaDon ?? ((wallet?.tienMatCod || dongTien?.codPayment?.tienHang || 0) + (wallet?.sanChuyenKhoan || dongTien?.doiSoatCongNo?.canTruRong || 0))) : '---'}
              </span>
            </div>
            <div className="text-[11px] font-semibold text-emerald-800 bg-emerald-50/90 px-2 py-1 rounded-md border border-emerald-200">
              Note: Tiền bán COD Shop giữ ({formatVND(wallet?.tienMatCod ?? dongTien?.codPayment?.tienHang ?? 0)}) + Sàn chuyển khoản ({formatVND(wallet?.sanChuyenKhoan ?? dongTien?.doiSoatCongNo?.canTruRong ?? 0)})
            </div>
            <div className="text-[10px] text-slate-400">
              {wallet?.thongKe?.completedOrders || 0} đơn hoàn thành (hoa hồng {wallet?.hoaHongSanPercent ?? 7.5}%)
            </div>
          </div>
        </div>

        {/* 4. Tài khoản ngân hàng liên kết */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm relative overflow-hidden group hover:border-blue-300 transition-all flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Tài Khoản Nhận Tiền</span>
              <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <CreditCard className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3">
              {wallet?.thongTinNganHang?.soTaiKhoan ? (
                <>
                  <div className="text-base font-black text-slate-800 tracking-tight flex items-center gap-1.5">
                    <span className="font-mono text-blue-600">{wallet.thongTinNganHang.soTaiKhoan}</span>
                  </div>
                  <p className="mt-0.5 text-xs font-bold text-slate-700 uppercase">
                    {wallet.thongTinNganHang.tenChuTaiKhoan}
                  </p>
                  <p className="text-xs text-slate-500">
                    {wallet.thongTinNganHang.nganHang}
                  </p>
                </>
              ) : (
                <div className="py-1">
                  <p className="text-xs font-medium text-amber-700 bg-amber-50 p-2 rounded-lg border border-amber-200">
                    Chưa liên kết tài khoản nhận tiền
                  </p>
                </div>
              )}
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100">
            <button
              onClick={() => setShowBankModal(true)}
              className="w-full py-1.5 px-3 rounded-lg text-xs font-semibold text-center border border-slate-200 hover:bg-slate-50 text-slate-700 transition-all"
            >
              {wallet?.thongTinNganHang?.soTaiKhoan ? 'Thay đổi tài khoản' : 'Thêm tài khoản'}
            </button>
          </div>
        </div>
      </div>

      {/* ================= KHỐI DASHBOARD TỔNG QUAN DÒNG TIỀN & ĐỐI SOÁT CÔNG NỢ ================= */}
      {dongTien && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-100 gap-2">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <span className="p-1 rounded-lg bg-blue-50 text-blue-600">
                  <ArrowRightLeft className="w-4 h-4" />
                </span>
                <h2 className="text-base font-bold text-slate-800">
                  Tổng Quan Dòng Tiền & Đối Soát Công Nợ Sàn
                </h2>
                <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-slate-100 text-slate-600">
                  GMV: {formatVND(dongTien.grossGmv)}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Phân tích minh bạch giữa dòng tiền Sàn đang giữ (VietQR) và Shop đang giữ (Tiền mặt COD) theo từng kỳ hoa hồng.
              </p>
            </div>
            <div className="text-xs text-slate-500 flex items-center gap-2">
              <span className={`inline-block w-2 h-2 rounded-full ${activePeriod?.isDangApDung ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'}`}></span>
              <span>
                {selectedPeriodTab === 'all' ? (
                  <>Tỷ lệ sàn hiện hành: <strong className="text-blue-600 font-bold">{wallet?.hoaHongSanPercent ?? 7.5}%</strong> (Tổng hợp các kỳ)</>
                ) : (
                  <>Tỷ lệ hoa hồng kỳ này: <strong className="text-orange-600 font-bold">{currentRate}%</strong> {activePeriod?.isDangApDung && <span className="text-emerald-600 font-bold ml-1">(Đang áp dụng)</span>}</>
                )}
              </span>
            </div>
          </div>

          {/* THANH TABS NGANG CHỌN KỲ HOA HỒNG (Seller View) */}
          {periods.length > 1 && (
            <div className="pt-1 pb-2 border-b border-slate-100 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-bold text-slate-700 flex items-center gap-1.5">
                  <Calendar size={14} className="text-orange-500" />
                  <span>Chọn Kỳ Hoa Hồng Đối Soát:</span>
                </span>
                <span className="text-[11px] text-slate-400">
                  Nhấn các Tab bên dưới để phân biệt dòng tiền và hoa hồng từng thời kỳ
                </span>
              </div>

              <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                {/* Tab Tất cả các kỳ */}
                <button
                  type="button"
                  onClick={() => setSelectedPeriodTab('all')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0 ${
                    selectedPeriodTab === 'all'
                      ? 'bg-slate-900 text-white shadow-xs ring-2 ring-slate-900/10'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  <Layers size={13} />
                  <span>Tất cả các kỳ</span>
                  <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                    selectedPeriodTab === 'all' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
                  }`}>
                    {wallet?.thongKe?.completedOrders || 0} đơn
                  </span>
                </button>

                {/* Các Tab Kỳ Hoa Hồng */}
                {periods.filter(p => p.id !== 'all' && p.kyHoaHongId !== 'all').map((p) => {
                  const pId = String(p.id || p.kyHoaHongId);
                  const isSelected = String(selectedPeriodTab) === pId;
                  const isOngoing = p.isDangApDung || !p.ngayKetThuc;

                  return (
                    <button
                      key={pId}
                      type="button"
                      onClick={() => setSelectedPeriodTab(pId)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0 ${
                        isSelected
                          ? 'bg-orange-500 text-white shadow-md shadow-orange-500/20 ring-2 ring-orange-500/20'
                          : 'bg-slate-50 text-slate-700 hover:bg-slate-100 border border-slate-200/80'
                      }`}
                    >
                      <span className={`w-2 h-2 rounded-full shrink-0 ${isOngoing ? 'bg-emerald-400 animate-pulse' : 'bg-slate-400'}`} />
                      <span>{p.tenKy || `Kỳ ${p.tyLeHoaHong}%`}</span>
                      <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                        isSelected ? 'bg-white/20 text-white' : 'bg-slate-200/70 text-slate-600'
                      }`}>
                        {p.orderCount || 0} đơn ({p.tyLeHoaHong}%)
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* NẾU KỲ ĐƯỢC CHỌN CHƯA CÓ ĐƠN HOÀN TẤT */}
          {selectedPeriodTab !== 'all' && (activePeriod?.orderCount === 0 || !dongTien?.grossGmv) ? (
            <div className="py-8 px-4 rounded-xl bg-orange-50/40 border border-orange-200 text-center space-y-2">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-orange-100 text-orange-800 text-xs font-bold">
                <Calendar size={13} />
                <span>{activePeriod?.tenKy || `Kỳ ${currentRate}%`}</span>
                <span>•</span>
                <span>Tỷ lệ hoa hồng: {currentRate}%</span>
                {activePeriod?.isDangApDung && <span className="text-emerald-700 font-black">• Đang áp dụng hiện hành</span>}
              </div>
              <p className="text-xs text-slate-700 font-semibold">
                Shop chưa có đơn hàng nào hoàn tất trong kỳ hoa hồng {currentRate}%.
              </p>
              <p className="text-[11px] text-slate-500 max-w-lg mx-auto leading-relaxed">
                {activePeriod?.isDangApDung
                  ? `Kỳ hoa hồng mới với tỷ lệ ${currentRate}% đang có hiệu lực. Khi đơn hàng mới phát sinh và giao thành công, số liệu dòng tiền và hoa hồng sẽ tự động ghi nhận tại Tab này.`
                  : `Kỳ hoa hồng này áp dụng từ ${formatDate(activePeriod?.ngayBatDau)} đến ${formatDate(activePeriod?.ngayKetThuc)} và không phát sinh đơn hàng nào của Shop.`}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Cột 1: Chuyển khoản VietQR (Sàn đang giữ) */}
              <div className="p-4 rounded-xl border border-blue-200 bg-gradient-to-b from-blue-50/40 to-white space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-blue-600 text-white flex items-center justify-center">
                      <QrCode className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-xs font-bold text-blue-900 uppercase">Thanh Toán Chuyển Khoản VietQR</h3>
                      <p className="text-[11px] text-slate-500">{dongTien.qrPayment?.soDon || 0} đơn hàng</p>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-800">
                    Sàn giữ hộ
                  </span>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-blue-100 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Khách trả Sàn (GMV):</span>
                    <span className="font-bold text-slate-800">{formatVND(dongTien.qrPayment?.tongTien)}</span>
                  </div>
                  <div className="flex justify-between text-slate-500 text-[11px] pl-2 border-l-2 border-blue-200">
                    <span>• Tiền hàng sách:</span>
                    <span className="font-semibold text-slate-700">{formatVND(dongTien.qrPayment?.tienHang)}</span>
                  </div>
                  <div className="flex justify-between text-emerald-600 text-[11px] pl-2 border-l-2 border-emerald-300">
                    <span title="Phí ship khách trả chuyển khoản được Sàn chuyển lại 100% cho Shop tự book giao">• Phí vận chuyển (Sàn trả lại Shop):</span>
                    <span className="font-bold text-emerald-700">+{formatVND(dongTien.qrPayment?.phiVanChuyen)}</span>
                  </div>
                  <div className="flex justify-between text-rose-600">
                    <span>- Hoa hồng Sàn thu ({currentRate}% tiền sách):</span>
                    <span className="font-bold">-{formatVND(dongTien.qrPayment?.hoaHongSan)}</span>
                  </div>
                  <div className="flex justify-between pt-1 border-t border-dashed border-blue-200 text-blue-700 font-bold">
                    <span>Sàn nợ chuyển trả Shop (Thực nhận):</span>
                    <span className="font-black text-sm text-blue-700">+{formatVND(dongTien.qrPayment?.shopThucNhan)}</span>
                  </div>
                  <div className="flex justify-between text-[11px] text-slate-500 pt-0.5">
                    <span className="text-emerald-700 font-medium">• Đã quyết toán vào ví: {formatVND(dongTien.qrPayment?.daKhaDung || dongTien.qrPayment?.shopThucNhan)}</span>
                  </div>
                </div>
              </div>

              {/* Cột 2: Tiền mặt COD (Shop / Shipper đang cầm) */}
              <div className="p-4 rounded-xl border border-amber-200 bg-gradient-to-b from-amber-50/40 to-white space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-amber-600 text-white flex items-center justify-center">
                      <Banknote className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-xs font-bold text-amber-900 uppercase">Thanh Toán Tiền Mặt COD</h3>
                      <p className="text-[11px] text-slate-500">{dongTien.codPayment?.soDon || 0} đơn hàng</p>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">
                    Shop cầm tiền mặt
                  </span>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-amber-100 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Shop cầm từ Shipper (GMV):</span>
                    <span className="font-bold text-slate-800">{formatVND(dongTien.codPayment?.tongTien)}</span>
                  </div>
                  <div className="flex justify-between text-slate-500 text-[11px] pl-2 border-l-2 border-slate-300">
                    <span>• Trừ tiền shipper (Phí ship):</span>
                    <span className="font-semibold text-slate-700">-{formatVND(dongTien.codPayment?.phiVanChuyen)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600 text-[11px] pl-2 border-l-2 border-amber-300">
                    <span>• Tiền gốc của Shop (Tiền hàng):</span>
                    <span className="font-bold text-slate-800">+{formatVND(dongTien.codPayment?.tienGocShop ?? dongTien.codPayment?.tienHang)}</span>
                  </div>
                  <div className="flex justify-between text-rose-600">
                    <span>- Shop nợ hoa hồng Sàn ({currentRate}% tiền sách):</span>
                    <span className="font-bold">-{formatVND(dongTien.codPayment?.congNoHoaHongSan)}</span>
                  </div>
                  <div className="flex justify-between pt-1 border-t border-dashed border-amber-200 text-amber-900 font-bold">
                    <span>Tiền Shop thực nhận (Thực giữ):</span>
                    <span className="font-black text-sm text-amber-700">+{formatVND(dongTien.codPayment?.shopThucNhan)}</span>
                  </div>
                  <div className="text-[11px] text-slate-500 italic pt-0.5">
                    Khoản hoa hồng COD này được Sàn tự động cấn trừ khi quyết toán đơn VietQR.
                  </div>
                </div>
              </div>

              {/* Cột 3: Cấn trừ công nợ ròng (Net Settlement) */}
              <div className="p-4 rounded-xl border border-indigo-200 bg-gradient-to-b from-indigo-50/40 to-white space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-indigo-600 text-white flex items-center justify-center">
                      <DollarSign className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-xs font-bold text-indigo-900 uppercase">Cân Đối & Đối Soát Công Nợ Ròng</h3>
                      <p className="text-[11px] text-slate-500">Quyết toán thực tế</p>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-100 text-indigo-800">
                    Cấn trừ tự động
                  </span>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-indigo-100 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Sàn nợ trả Shop (QR thực nhận):</span>
                    <span className="font-bold text-emerald-600">+{formatVND(dongTien.doiSoatCongNo?.sanNoShop)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Shop nợ trả Sàn (Hoa hồng COD):</span>
                    <span className="font-bold text-rose-600">-{formatVND(dongTien.doiSoatCongNo?.shopNoSan)}</span>
                  </div>
                  <div className="flex justify-between pt-1 border-t border-indigo-200 text-indigo-900 font-black text-sm">
                    <span>Sàn thanh toán ròng vào ví Shop:</span>
                    <span className="text-indigo-600">{formatVND(dongTien.doiSoatCongNo?.canTruRong)}</span>
                  </div>
                  <div className="pt-2 border-t border-dashed border-indigo-200 space-y-1 text-[11px]">
                    <div className="flex justify-between text-slate-600">
                      <span>+ Tiền COD thực giữ sau khi trả shipper:</span>
                      <span className="font-bold text-amber-700">+{formatVND(dongTien.codPayment?.shopThucNhan)}</span>
                    </div>
                    <div className="flex justify-between font-bold text-emerald-800 bg-emerald-50/80 px-2.5 py-1.5 rounded-lg border border-emerald-200">
                      <span>➔ Tổng doanh thu thực nhận:</span>
                      <span className="text-emerald-700 font-black">{formatVND(Number(dongTien.doiSoatCongNo?.canTruRong || 0) + Number(dongTien.codPayment?.shopThucNhan || 0))}</span>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-500 italic pt-0.5 leading-snug">
                    {dongTien.doiSoatCongNo?.ghiChu}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Dòng phân tách hoa hồng chi tiết */}
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-slate-700">
              <ShieldCheck className="w-4 h-4 text-blue-600 flex-shrink-0" />
              <span>
                <strong>Phân tách hoa hồng sàn ({currentRate}%): </strong>
                Tổng dự kiến: <strong className="text-slate-900">{formatVND(dongTien.phanTachHoaHong?.tongHoaHongDuKien)}</strong>
              </span>
            </div>
            <div className="flex items-center gap-4 text-xs">
              <span className="text-emerald-700 font-medium">
                • Đã khấu trừ chính thức: <strong>{formatVND(dongTien.phanTachHoaHong?.hoaHongDaKhauTru)}</strong>
              </span>
            </div>
          </div>
        </div>
      )}

      {/* ================= KHỐI LỊCH SỬ BIẾN ĐỘNG SỐ DƯ ================= */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {/* Header của Bảng: Tabs bộ lọc và Tìm kiếm */}
        <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-slate-800">Lịch Sử Biến Động Số Dư & Giao Dịch</h2>
            <p className="text-xs text-slate-500">
              Chi tiết các khoản tiền về từ đơn hàng, yêu cầu rút tiền và khấu trừ công nợ.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Search Box */}
            <div className="relative min-w-[220px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Tìm mã GD, mã đơn..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-700 placeholder-slate-400"
              />
            </div>

            {/* Filter Pills */}
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
              <button
                onClick={() => setTypeFilter('all')}
                className={`px-3 py-1 text-xs font-semibold rounded-lg transition-all ${
                  typeFilter === 'all'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Tất cả
              </button>
              <button
                onClick={() => setTypeFilter('TienVeDonHang')}
                className={`px-3 py-1 text-xs font-semibold rounded-lg transition-all ${
                  typeFilter === 'TienVeDonHang'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Tiền về đơn
              </button>
              <button
                onClick={() => setTypeFilter('RutTien')}
                className={`px-3 py-1 text-xs font-semibold rounded-lg transition-all ${
                  typeFilter === 'RutTien'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Rút tiền
              </button>
              <button
                onClick={() => setTypeFilter('PhiHoanHang')}
                className={`px-3 py-1 text-xs font-semibold rounded-lg transition-all ${
                  typeFilter === 'PhiHoanHang'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Phí hoàn hàng
              </button>
              <button
                onClick={() => setTypeFilter('HoanHoaHongCOD')}
                className={`px-3 py-1 text-xs font-semibold rounded-lg transition-all ${
                  typeFilter === 'HoanHoaHongCOD'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Hoàn hoa hồng
              </button>
              <button
                onClick={() => setTypeFilter('NopTien')}
                className={`px-3 py-1 text-xs font-semibold rounded-lg transition-all ${
                  typeFilter === 'NopTien'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Nộp tiền ví
              </button>
            </div>
          </div>
        </div>

        {/* Table Lịch sử */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                <th className="py-3 px-4">Mã Giao Dịch</th>
                <th className="py-3 px-4">Thời Gian</th>
                <th className="py-3 px-4">Loại Biến Động</th>
                <th className="py-3 px-4">Đơn Hàng</th>
                <th className="py-3 px-4 text-right">Số Tiền</th>
                <th className="py-3 px-4 text-right">Số Dư Khả Dụng</th>
                <th className="py-3 px-4 text-right">Số Dư Đóng Băng</th>
                <th className="py-3 px-4">Trạng Thái</th>
                <th className="py-3 px-4">Chi Tiết / Ghi Chú</th>
                <th className="py-3 px-4 text-center">Chứng Từ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                <tr>
                  <td colSpan="10" className="py-12 text-center text-slate-400">
                    <Loader2 className="w-6 h-6 animate-spin mx-auto text-blue-600 mb-2" />
                    <span>Đang tải dữ liệu lịch sử giao dịch...</span>
                  </td>
                </tr>
              ) : filteredTransactions.length === 0 ? (
                <tr>
                  <td colSpan="10" className="py-12 text-center text-slate-400">
                    <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center mx-auto mb-2 text-slate-400">
                      <Wallet className="w-6 h-6" />
                    </div>
                    <p className="font-semibold text-slate-600">Chưa có giao dịch nào</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {searchTerm ? 'Không tìm thấy giao dịch phù hợp với bộ lọc' : 'Lịch sử dòng tiền của gian hàng sẽ hiển thị tại đây'}
                    </p>
                  </td>
                </tr>
              ) : (
                paginatedTransactions.map((item) => {
                  const id = item.giaoDichId || item.GiaoDichId;
                  const type = item.loaiGiaoDich || item.LoaiGiaoDich;
                  const amount = Number(item.soTien || item.SoTien || 0);
                  const balanceAfter = Number(item.soDuSauGiaoDich || item.SoDuSauGiaoDich || 0);
                  const frozenBalance = Number(item.soDuDongBang ?? item.SoDuDongBang ?? 0);
                  const orderId = item.donHangId || item.DonHangId;
                  const status = item.trangThai || item.TrangThai;
                  const note = item.ghiChu || item.GhiChu;
                  const bankInfo = item.thongTinNganHang || item.ThongTinNganHang;
                  const createdAt = item.ngayTao || item.NgayTao;

                  const isPositive = amount > 0;
                  const isPayout = type === 'RutTien';
                  const isDeposit = type === 'NopTien' || type === 'NopTienVi' || type === 'ShopNopTien' || type === 'TraNoSan' || type === 'TraNo';
                  const isEscrow = status === 'DangChoBaoHanh';
                  const isCodRefund = type === 'ThuHoiTienHangCOD' || type === 'HoanTienDonHangCOD';
                  const isQrRefund = type === 'ThuHoiTienHangQR' || type === 'HoanTienDonHangQR' || (type === 'ThuHoiTienHang' && note?.toLowerCase().includes('qr'));
                  const isQrRefundFromFrozen = isQrRefund && ((note || '').toLowerCase().includes('đóng băng') || (bankInfo || '').toLowerCase().includes('đóng băng'));
                  const isCommRefund = type === 'HoanHoaHongCOD' || type === 'HoanPhiHoaHong';
                  const isCod = !isCodRefund && !isCommRefund && !isQrRefund && (type === 'TienVeDonHang' && (note?.toLowerCase().includes('tiền mặt') || note?.toLowerCase().includes('cod')));

                  return (
                    <tr key={id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3.5 px-4 font-mono font-bold text-blue-600">
                        #{String(id).padStart(6, '0')}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">
                        {formatDate(createdAt)}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {isPayout ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                            <ArrowUpRight className="w-3 h-3 text-amber-600" />
                            Rút tiền
                          </span>
                        ) : isCodRefund ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                            <ArrowUpRight className="w-3 h-3 text-rose-600" />
                            Thu hồi tiền hoàn COD
                          </span>
                        ) : isQrRefund ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                            <ArrowUpRight className="w-3 h-3 text-rose-600" />
                            Thu hồi tiền hoàn QR
                          </span>
                        ) : isCommRefund ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <RotateCcw className="w-3 h-3 text-emerald-600" />
                            Hoàn hoa hồng COD
                          </span>
                        ) : type === 'PhiHoanHang' || type === 'TruPhiShipperHoanHang' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                            <Truck className="w-3 h-3 text-rose-600" />
                            Phí hoàn hàng
                          </span>
                        ) : isDeposit ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                            <ArrowDownLeft className="w-3 h-3 text-blue-600" />
                            Nộp tiền ví
                          </span>
                        ) : isCod ? (
                          <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                            status === 'DaHuy'
                              ? 'bg-slate-100 text-slate-600 border-slate-300'
                              : 'bg-purple-50 text-purple-700 border-purple-200'
                          }`}>
                            <Banknote className="w-3 h-3 text-purple-600" />
                            {status === 'DaHuy' ? 'Miễn hoa hồng COD' : 'Cấn trừ hoa hồng COD'}
                          </span>
                        ) : type === 'TienVeDonHang' ? (
                          <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                            status === 'DaHuy'
                              ? 'bg-slate-100 text-slate-600 border-slate-300'
                              : isEscrow
                              ? 'bg-amber-50 text-amber-700 border-amber-200'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          }`}>
                            <ArrowDownLeft className="w-3 h-3" />
                            {status === 'DaHuy' ? 'Đơn hủy / Hoàn trả' : isEscrow ? 'Ký quỹ bảo hành (QR)' : 'Tiền về đơn QR (Sàn trả)'}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700">
                            {type}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {orderId ? (
                          <span className="font-semibold text-slate-800 bg-slate-100 px-2 py-0.5 rounded-md text-[11px]">
                            Đơn #{orderId}
                          </span>
                        ) : (
                          <span className="text-slate-400">---</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        {isCodRefund ? (
                          <div>
                            <span className="font-bold text-sm text-rose-700">
                              {amount.toLocaleString('vi-VN')}đ
                            </span>
                            <div className="text-[10px] text-rose-600 font-medium">Thu hồi tiền COD ban đầu</div>
                            <div className="text-[10px] text-slate-400 font-normal">Tiền hàng &amp; ship lúc đầu chưa trừ hoa hồng</div>
                          </div>
                        ) : isQrRefund ? (
                          <div>
                            <span className="font-bold text-sm text-rose-700">
                              {amount.toLocaleString('vi-VN')}đ
                            </span>
                            <div className="text-[10px] text-rose-600 font-medium">
                              {isQrRefundFromFrozen ? 'Thu hồi từ Số Dư Đóng Băng' : 'Thu hồi tiền QR ban đầu'}
                            </div>
                            <div className="text-[10px] text-slate-400 font-normal">
                              {isQrRefundFromFrozen
                                ? 'Đơn hoàn trong hạn 3 ngày (miễn hoa hồng)'
                                : 'Tiền thực nhận Sàn đã cộng ví lúc giao thành công'}
                            </div>
                          </div>
                        ) : isCommRefund ? (
                          <div>
                            <span className="font-bold text-sm text-emerald-600">
                              +{amount.toLocaleString('vi-VN')}đ
                            </span>
                            <div className="text-[10px] text-emerald-600 font-medium">Hoàn phí hoa hồng COD</div>
                            <div className="text-[10px] text-slate-400 font-normal">Miễn thu phí đơn đổi trả</div>
                          </div>
                        ) : isCod ? (
                          <div>
                            <span className="font-bold text-sm text-purple-700">
                              {amount.toLocaleString('vi-VN')}đ
                            </span>
                            <div className="text-[10px] text-purple-600 font-medium">
                              {status === 'DaHuy' ? 'Miễn thu hoa hồng' : 'Hoa hồng sàn cấn trừ'}
                            </div>
                            <div className="text-[10px] text-slate-400 font-normal">
                              {status === 'DaHuy' ? 'Đơn đổi trả / hủy' : 'Shop giữ tiền mặt ngoài'}
                            </div>
                          </div>
                        ) : type === 'PhiHoanHang' || type === 'TruPhiShipperHoanHang' ? (
                          <div>
                            <span className="font-bold text-sm text-rose-600">
                              {amount.toLocaleString('vi-VN')}đ
                            </span>
                            <div className="text-[10px] text-rose-600 font-medium">Trừ phí ship lấy lại sách</div>
                            <div className="text-[10px] text-slate-400 font-normal">Shop chi trả shipper chiều về</div>
                          </div>
                        ) : isDeposit ? (
                          <div>
                            <span className="font-bold text-sm text-blue-700">
                              +{amount.toLocaleString('vi-VN')}đ
                            </span>
                            <div className="text-[10px] text-blue-600 font-medium">
                              Trả tiền nợ sàn
                            </div>
                            <div className="text-[10px] text-slate-400 font-normal">
                              Shop nộp tiền cấn trừ nợ ví
                            </div>
                          </div>
                        ) : (
                          <div>
                            <span className={`font-bold text-sm ${
                              status === 'DaHuy'
                                ? 'text-slate-500'
                                : isPositive
                                ? (isEscrow ? 'text-amber-600' : 'text-emerald-600')
                                : 'text-rose-600'
                            }`}>
                              {isPositive ? `+${amount.toLocaleString('vi-VN')}đ` : `${amount.toLocaleString('vi-VN')}đ`}
                            </span>
                            {status === 'DaHuy' ? (
                              <div className="text-[10px] text-slate-400 font-medium">Đã hủy (Miễn thu / hoàn trả)</div>
                            ) : isPositive && (
                              <div className="text-[10px] text-emerald-600 font-medium">
                                {isEscrow ? 'Ký quỹ 3 ngày (Đã trừ hoa hồng)' : 'Sàn trả (Đã trừ hoa hồng sàn)'}
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <span className={`font-medium ${balanceAfter < 0 ? 'text-rose-600 font-bold' : 'text-slate-800'}`}>
                          {balanceAfter.toLocaleString('vi-VN')}đ
                        </span>
                        <div className="text-[10px] text-slate-400">Khả dụng rút</div>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <span className={`font-medium ${frozenBalance > 0 ? 'text-amber-700 font-bold' : 'text-slate-400'}`}>
                          {frozenBalance.toLocaleString('vi-VN')}đ
                        </span>
                        <div className="text-[10px] text-slate-400">
                          {frozenBalance > 0 ? 'Ký quỹ 3 ngày' : '---'}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {type === 'PhiHoanHang' || type === 'TruPhiShipperHoanHang' ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-md border border-rose-200" title="Shop chi trả tiền ship hoàn trả sách cho shipper">
                            <CheckCircle2 className="w-3 h-3 text-rose-600" />
                            Đã trừ ví (Phí hoàn hàng)
                          </span>
                        ) : isCodRefund ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-md border border-rose-200" title="Sàn thu hồi tiền hàng COD do đơn đổi trả hoàn tiền">
                            <CheckCircle2 className="w-3 h-3 text-rose-600" />
                            Đã trừ ví (Thu hồi COD)
                          </span>
                        ) : isQrRefund ? (
                          isQrRefundFromFrozen ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200" title="Đơn hàng QR hoàn trong hạn bảo hành 3 ngày: Sàn thu hồi trực tiếp từ Số Dư Đóng Băng (không trừ vào Số Dư Khả Dụng)">
                              <CheckCircle2 className="w-3 h-3 text-amber-600" />
                              Đã trừ đóng băng (Thu hồi QR)
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-md border border-rose-200" title="Sàn thu hồi khoản tiền thanh toán QR đã cộng ví ban đầu do đơn đổi trả hoàn tiền">
                              <CheckCircle2 className="w-3 h-3 text-rose-600" />
                              Đã trừ ví (Thu hồi QR)
                            </span>
                          )
                        ) : isCommRefund ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200" title="Sàn hoàn lại phí hoa hồng đã cấn trừ ban đầu do đơn hàng đổi trả thành công (Miễn thu hoa hồng sàn)">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            Đã cộng ví (Hoàn hoa hồng)
                          </span>
                        ) : isCod ? (
                          status === 'DaHuy' ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200" title="Đã hủy cấn trừ hoa hồng do đơn đổi trả hoàn tiền (Miễn phí hoa hồng)">
                              <X className="w-3 h-3 text-slate-500" />
                              Đã hủy (Miễn phí)
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-purple-700 bg-purple-50 px-2 py-0.5 rounded-md border border-purple-200" title="Shop đã nhận tiền mặt từ shipper/khách hàng. Hoa hồng sàn được tự động cấn trừ vào ví.">
                              <CheckCircle2 className="w-3 h-3 text-purple-600" />
                              Đã cấn trừ ví
                            </span>
                          )
                        ) : status === 'ThanhCong' ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            Khả dụng (Thành công)
                          </span>
                        ) : status === 'DangChoBaoHanh' ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
                            <Clock className="w-3 h-3 text-amber-600" />
                            Chờ bảo hành 3 ngày
                          </span>
                        ) : status === 'DangXuLy' ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md border border-blue-200">
                            <Loader2 className="w-3 h-3 animate-spin text-blue-600" />
                            Chờ Admin duyệt
                          </span>
                        ) : status === 'DaHuy' ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-md border border-rose-200">
                            <X className="w-3 h-3 text-rose-600" />
                            Đã hủy
                          </span>
                        ) : status === 'DaDoiTra' ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-purple-700 bg-purple-50 px-2 py-0.5 rounded-md border border-purple-200">
                            <CheckCircle2 className="w-3 h-3 text-purple-600" />
                            Đã đổi trả
                          </span>
                        ) : status === 'TamGiuTranhChap' ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
                            <Clock className="w-3 h-3 text-amber-600" />
                            Tạm giữ tranh chấp
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 bg-slate-50 px-2 py-0.5 rounded-md border border-slate-200">
                            {status}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 min-w-[260px] max-w-[400px] whitespace-normal break-words leading-relaxed" title={note || bankInfo || ''}>
                        {note || bankInfo || '---'}
                      </td>
                      <td className="py-3.5 px-4 text-center whitespace-nowrap">
                        <button
                          onClick={() => handlePrintReceipt(item)}
                          className="px-2.5 py-1 rounded-lg text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:border-orange-300 hover:text-orange-600 hover:bg-orange-50 transition-all inline-flex items-center justify-center gap-1 shadow-2xs cursor-pointer"
                          title={isDeposit ? "In phiếu thu nộp tiền ví" : isPayout ? "In phiếu chi giải ngân" : "In phiếu quyết toán đơn hàng"}
                        >
                          <Printer size={13} className="text-orange-500" />
                          <span>In phiếu</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Thanh Phân Trang & Điều Khiển Hiển Thị */}
        <div className="p-4 bg-slate-50/80 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600">
          {/* Bên trái: Chọn số dòng trên mỗi trang & Số lượng bản ghi */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5">
              <span>Hiển thị</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="bg-white border border-slate-200 rounded-lg px-2 py-1 font-semibold text-slate-700 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 cursor-pointer"
              >
                <option value={5}>5 giao dịch</option>
                <option value={10}>10 giao dịch</option>
                <option value={20}>20 giao dịch</option>
                <option value={50}>50 giao dịch</option>
              </select>
              <span>/ trang</span>
            </div>

            <span className="text-slate-300">|</span>

            <span>
              Đang xem <strong className="font-bold text-slate-800">{filteredTransactions.length === 0 ? 0 : startIndex + 1}</strong> - <strong className="font-bold text-slate-800">{Math.min(startIndex + pageSize, filteredTransactions.length)}</strong> trên tổng số <strong className="font-bold text-blue-600">{filteredTransactions.length}</strong> giao dịch
            </span>
          </div>

          {/* Bên phải: Nút lùi/tiến và các số trang */}
          <div className="flex items-center gap-1 self-end sm:self-auto">
            {/* Nút Trước */}
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium transition-all disabled:opacity-40 disabled:hover:bg-white flex items-center gap-1 shadow-2xs cursor-pointer disabled:cursor-not-allowed"
              title="Trang trước"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Trước</span>
            </button>

            {/* Các nút số trang */}
            <div className="flex items-center gap-1">
              {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((pageNum) => {
                if (
                  totalPages > 7 &&
                  pageNum !== 1 &&
                  pageNum !== totalPages &&
                  Math.abs(pageNum - currentPage) > 1
                ) {
                  if (pageNum === 2 || pageNum === totalPages - 1) {
                    return <span key={pageNum} className="px-1 text-slate-400">...</span>;
                  }
                  return null;
                }

                const isActive = pageNum === currentPage;
                return (
                  <button
                    key={pageNum}
                    onClick={() => setCurrentPage(pageNum)}
                    className={`w-7 h-7 rounded-lg text-xs font-bold transition-all flex items-center justify-center cursor-pointer ${
                      isActive
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {pageNum}
                  </button>
                );
              })}
            </div>

            {/* Nút Sau */}
            <button
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages || totalPages === 0}
              className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium transition-all disabled:opacity-40 disabled:hover:bg-white flex items-center gap-1 shadow-2xs cursor-pointer disabled:cursor-not-allowed"
              title="Trang sau"
            >
              <span>Sau</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* ================= MODAL RÚT TIỀN ================= */}
      {showPayoutModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl max-w-lg w-full border border-slate-200 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-blue-50/50 to-white">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-sm">
                  <ArrowUpRight className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-800 text-base">Rút Tiền Về Tài Khoản Ngân Hàng</h3>
                  <p className="text-xs text-slate-500">Số dư khả dụng từ doanh thu bán hàng đã quyết toán</p>
                </div>
              </div>
              <button
                onClick={() => setShowPayoutModal(false)}
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleRequestPayout} noValidate className="p-6 space-y-4">
              {/* Box hiển thị số dư hiện có */}
              <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-100 space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold text-blue-900">Số Dư Khả Dụng Hiện Có (Có Thể Rút)</div>
                    <div className="text-xl font-black text-blue-700 mt-0.5">
                      {wallet ? formatVND(wallet.soDuKhaDung) : '0đ'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPayoutAmount(String(wallet?.soDuKhaDung || 0))}
                    disabled={!wallet || Number(wallet.soDuKhaDung) < 20000}
                    className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition-all shadow-sm disabled:opacity-40 cursor-pointer"
                  >
                    Rút toàn bộ
                  </button>
                </div>
              </div>

              {/* Nhập số tiền rút */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-slate-700">
                    Số tiền muốn rút (VNĐ) <span className="text-rose-500">*</span>
                  </label>
                  {wallet && Number(wallet.soDuKhaDung) > 0 && (
                    <button
                      type="button"
                      onClick={() => setPayoutAmount(String(wallet.soDuKhaDung))}
                      className="text-[11px] font-bold text-blue-600 hover:text-blue-800 hover:underline cursor-pointer"
                    >
                      Rút tất cả ({formatVND(wallet.soDuKhaDung)})
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    type="number"
                    min="1"
                    step="any"
                    max={wallet ? Number(wallet.soDuKhaDung) : undefined}
                    value={payoutAmount}
                    onChange={(e) => setPayoutAmount(e.target.value)}
                    placeholder="Nhập số tiền muốn rút..."
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-slate-800 font-bold focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    required
                  />
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                    VNĐ
                  </span>
                </div>

                {/* Chọn nhanh số tiền */}
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {[20000, 50000, 100000, 200000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setQuickAmount(amt)}
                      className="px-2.5 py-1 text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition-all cursor-pointer"
                    >
                      {amt >= 1000000 ? `${amt / 1000000} Triệu` : `${amt / 1000}k`}
                    </button>
                  ))}
                  {wallet && Number(wallet.soDuKhaDung) > 0 && (
                    <button
                      type="button"
                      onClick={() => setPayoutAmount(String(wallet.soDuKhaDung))}
                      className="px-2.5 py-1 text-[11px] font-bold bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg transition-all cursor-pointer border border-blue-200"
                    >
                      Toàn bộ số dư ({formatVND(wallet.soDuKhaDung)})
                    </button>
                  )}
                </div>
              </div>

              {/* Thông tin ngân hàng nhận tiền */}
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700">Thông tin tài khoản nhận tiền</span>
                  <button
                    type="button"
                    onClick={() => {
                      setShowPayoutModal(false);
                      setShowBankModal(true);
                    }}
                    className="text-xs text-blue-600 hover:underline font-semibold"
                  >
                    Thay đổi thông tin
                  </button>
                </div>

                <div className="space-y-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Ngân Hàng
                    </label>
                    <select
                      value={payoutBank}
                      onChange={(e) => setPayoutBank(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:border-blue-500"
                      required
                    >
                      <option value="">-- Chọn ngân hàng --</option>
                      {POPULAR_BANKS.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                        Số Tài Khoản
                      </label>
                      <input
                        type="text"
                        value={payoutAccount}
                        onChange={(e) => setPayoutAccount(e.target.value)}
                        placeholder="VD: 1903..."
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono font-bold text-slate-800 focus:outline-none focus:border-blue-500"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                        Tên Chủ Tài Khoản
                      </label>
                      <input
                        type="text"
                        value={payoutAccountName}
                        onChange={(e) => setPayoutAccountName(e.target.value.toUpperCase())}
                        placeholder="NGUYEN VAN A"
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800 uppercase focus:outline-none focus:border-blue-500"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Ghi chú rút tiền (Không bắt buộc)
                    </label>
                    <input
                      type="text"
                      value={payoutNote}
                      onChange={(e) => setPayoutNote(e.target.value)}
                      placeholder="VD: Rút doanh thu bán sách tháng..."
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>
              </div>

              {/* Tóm tắt phí */}
              <div className="p-3 rounded-xl bg-slate-50 text-xs text-slate-600 space-y-1">
                <div className="flex justify-between">
                  <span>Phí rút tiền Bookora:</span>
                  <span className="font-bold text-emerald-600">Miễn phí (0đ)</span>
                </div>
                <div className="flex justify-between font-bold text-slate-800 pt-1 border-t border-slate-200">
                  <span>Thực nhận về tài khoản:</span>
                  <span className="text-blue-600">
                    {payoutAmount ? formatVND(payoutAmount) : '0đ'}
                  </span>
                </div>
              </div>

              {/* Actions */}
              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowPayoutModal(false)}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={payoutLoading || !wallet || Number(wallet.soDuKhaDung) <= 0}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md shadow-blue-600/20 transition-all flex items-center gap-1.5 disabled:opacity-50"
                >
                  {payoutLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Xác Nhận Rút Tiền</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL CẬP NHẬT NGÂN HÀNG ================= */}
      {showBankModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-blue-50/50 to-white">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-sm">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-800 text-base">Cài Đặt Tài Khoản Ngân Hàng</h3>
                  <p className="text-xs text-slate-500">Tài khoản nhận tiền mặc định của gian hàng</p>
                </div>
              </div>
              <button
                onClick={() => setShowBankModal(false)}
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form noValidate onSubmit={handleUpdateBank} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Tên Ngân Hàng <span className="text-rose-500">*</span>
                </label>
                <select
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  required
                >
                  <option value="">-- Chọn ngân hàng --</option>
                  {POPULAR_BANKS.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Số Tài Khoản Ngân Hàng <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={bankAccount}
                  onChange={(e) => setBankAccount(e.target.value)}
                  placeholder="Nhập số tài khoản"
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-mono font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Tên Chủ Tài Khoản (Không dấu) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={bankAccountName}
                  onChange={(e) => setBankAccountName(e.target.value.toUpperCase())}
                  placeholder="VD: NGUYEN VAN A"
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800 uppercase focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  required
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Vui lòng nhập chính xác tên chủ tài khoản in hoa khớp với thẻ ngân hàng
                </p>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowBankModal(false)}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={bankLoading}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md shadow-blue-600/20 transition-all flex items-center gap-1.5 disabled:opacity-50"
                >
                  {bankLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Lưu Tài Khoản</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL NỘP TIỀN HOA HỒNG SÀN (THANH TOÁN CÔNG NỢ COD) ================= */}
      {showDepositModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-2xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white rounded-3xl max-w-lg w-full border border-slate-200 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center font-bold">
                  <Banknote className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-800">
                    Nộp Phí Hoa Hồng Sàn Bookora
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Thanh toán nợ hoa hồng từ các đơn COD bằng chuyển khoản VietQR
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowDepositModal(false)}
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 text-xs">
              {/* QR Code Container */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl text-center">
                <p className="text-xs font-bold text-slate-700 mb-2">
                  Quét mã VietQR chuyển khoản nhanh 24/7
                </p>
                <div className="p-3 bg-white border border-slate-200 rounded-xl inline-block shadow-sm">
                  <img
                    src={`https://img.vietqr.io/image/${wallet?.adminBankInfo?.bankBin || '970422'}-${wallet?.adminBankInfo?.soTaiKhoan || '0988888888'}-compact2.png?amount=${Math.max(0, Math.round(Number(depositAmount || wallet?.congNoSan || Math.abs(wallet?.soDuThucTe || 0))))}&addInfo=BOOKORA%20NOPTIEN%20SHOP${wallet?.cuaHangId || ''}&accountName=${encodeURIComponent(wallet?.adminBankInfo?.tenChuTaiKhoan || 'BOOKORA')}`}
                    alt="VietQR nộp tiền"
                    className="w-48 h-48 object-contain mx-auto"
                  />
                </div>
                <p className="text-[11px] text-slate-500 mt-2">
                  Mở ứng dụng Ngân hàng (App Banking) bất kỳ để quét mã tự động điền đúng số tiền và nội dung.
                </p>
              </div>

              {/* Thông tin tài khoản Admin */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">Ngân hàng thụ hưởng:</span>
                  <strong className="text-slate-800 font-bold">
                    {wallet?.adminBankInfo?.nganHang || 'MB Bank (Quân Đội)'}
                  </strong>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">Chủ tài khoản:</span>
                  <strong className="text-slate-800 font-bold uppercase">
                    {wallet?.adminBankInfo?.tenChuTaiKhoan || 'NGUYEN HOANG HOAI'}
                  </strong>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">Số tài khoản:</span>
                  <span className="flex items-center gap-1.5 font-bold font-mono text-slate-900 text-sm">
                    {wallet?.adminBankInfo?.soTaiKhoan || '0988888888'}
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(wallet?.adminBankInfo?.soTaiKhoan || '0988888888');
                        setCopiedAdminBank(true);
                        setTimeout(() => setCopiedAdminBank(false), 2000);
                      }}
                      className="p-1 hover:bg-slate-200 rounded cursor-pointer"
                      title="Sao chép số tài khoản"
                    >
                      {copiedAdminBank ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-slate-400" />
                      )}
                    </button>
                  </span>
                </div>
                <div className="flex justify-between items-center pt-1 border-t border-slate-200">
                  <span className="text-slate-500">Cú pháp chuyển khoản:</span>
                  <strong className="text-blue-700 font-mono font-bold">
                    BOOKORA NOPTIEN SHOP{wallet?.cuaHangId}
                  </strong>
                </div>
              </div>

              {/* Form gửi xác nhận */}
              <form noValidate onSubmit={handleRequestDeposit} className="space-y-3 pt-1">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-slate-700">
                      Số tiền cần nộp (VNĐ) <span className="text-rose-500">*</span>
                    </label>
                    {(Number(wallet?.congNoSan || 0) > 0 || Math.abs(Number(wallet?.soDuThucTe || 0)) > 0) && (
                      <button
                        type="button"
                        onClick={() => setDepositAmount(String(wallet?.congNoSan || Math.abs(wallet?.soDuThucTe || 0)))}
                        className="text-[11px] font-bold text-rose-600 hover:text-rose-800 hover:underline cursor-pointer"
                      >
                        Nộp đúng số nợ ({formatVND(wallet?.congNoSan || Math.abs(wallet?.soDuThucTe || 0))})
                      </button>
                    )}
                  </div>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    value={depositAmount}
                    onChange={(e) => setDepositAmount(e.target.value)}
                    placeholder="Nhập số tiền đã chuyển khoản (VD: 200, 15200...)"
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
                    required
                  />
                  <p className="text-[11px] text-slate-500 mt-1">
                    Đề xuất nộp đúng số tiền công nợ hiện tại: <strong className="text-rose-600">{formatVND(wallet?.congNoSan || Math.abs(wallet?.soDuThucTe || 0))}</strong>
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Ghi chú / Mã tham chiếu ngân hàng
                  </label>
                  <input
                    type="text"
                    value={depositNote}
                    onChange={(e) => setDepositNote(e.target.value)}
                    placeholder={`VD: BOOKORA NOPTIEN SHOP${wallet?.cuaHangId}`}
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
                  />
                </div>

                <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-amber-800 text-[11px] space-y-1">
                  <p className="font-bold flex items-center gap-1">
                    <Info className="w-3.5 h-3.5 shrink-0" />
                    Lưu ý đối soát tự động:
                  </p>
                  <p>
                    Sau khi bạn nhấn <strong>"Xác nhận đã chuyển khoản"</strong>, hệ thống sẽ gửi lệnh đối soát đến Admin. Ngay khi Admin kiểm tra sao kê ngân hàng và bấm duyệt, số dư khả dụng sẽ được hồi phục về bình thường.
                  </p>
                </div>

                <div className="pt-2 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowDepositModal(false)}
                    className="px-4 py-2 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={depositLoading}
                    className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shadow-md shadow-rose-600/20 transition-all flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    {depositLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Xác Nhận Đã Chuyển Khoản</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL BIÊN LAI ĐỐI SOÁT & PHIẾU CHI / THU ĐIỆN TỬ ================= */}
      <ReceiptModal
        show={receiptModal.show}
        onClose={() => setReceiptModal({ show: false, item: null })}
        item={receiptModal.item}
        isSeller={true}
      />
    </div>
  );
}
