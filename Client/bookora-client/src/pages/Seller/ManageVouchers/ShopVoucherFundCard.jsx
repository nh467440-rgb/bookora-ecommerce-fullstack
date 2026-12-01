import React, { useState, useEffect } from 'react';
import api from '../../../services/api.js';
import { useToast } from '../../../contexts/ToastContext.jsx';
import {
  Coins,
  ShieldCheck,
  AlertTriangle,
  AlertCircle,
  Plus,
  History,
  QrCode,
  Copy,
  CheckCircle2,
  Clock,
  X,
  Loader2,
  ArrowDownRight,
  ArrowUpRight,
  HelpCircle,
  RefreshCw,
  ExternalLink
} from 'lucide-react';

export default function ShopVoucherFundCard({ shopId, onFundUpdated }) {
  const { showToast } = useToast();
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Modal nạp quỹ
  const [showTopUpModal, setShowTopUpModal] = useState(false);
  const [topUpAmount, setTopUpAmount] = useState('200000');
  const [topUpNote, setTopUpNote] = useState('');
  const [submittingTopUp, setSubmittingTopUp] = useState(false);

  // Modal lịch sử giao dịch quỹ
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [historyList, setHistoryList] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Modal yêu cầu nạp chờ duyệt
  const [showRequestsModal, setShowRequestsModal] = useState(false);
  const [requestsList, setRequestsList] = useState([]);
  const [loadingRequests, setLoadingRequests] = useState(false);

  const [copiedField, setCopiedField] = useState(null);

  const fetchFundSummary = async (isRef = false) => {
    if (isRef) setRefreshing(true);
    else setLoading(true);

    try {
      const url = shopId ? `/voucher-fund/seller/summary?shopId=${shopId}` : '/voucher-fund/seller/summary';
      const res = await api.get(url);
      const data = res?.Data || res?.data || res;
      setSummary(data);
      if (onFundUpdated) onFundUpdated(data);
    } catch (err) {
      console.error('Lỗi khi tải thông tin Quỹ Trợ Giá Shop:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchFundSummary();
  }, [shopId]);

  const fetchHistory = async () => {
    setLoadingHistory(true);
    try {
      const url = shopId ? `/voucher-fund/seller/history?shopId=${shopId}&limit=50` : '/voucher-fund/seller/history?limit=50';
      const res = await api.get(url);
      const list = res?.Data || res?.data || res;
      setHistoryList(Array.isArray(list) ? list : []);
    } catch (err) {
      showToast('Lỗi khi tải lịch sử biến động quỹ', 'error');
    } finally {
      setLoadingHistory(false);
    }
  };

  const fetchRequests = async () => {
    setLoadingRequests(true);
    try {
      const url = shopId ? `/voucher-fund/seller/my-topup-requests?shopId=${shopId}` : '/voucher-fund/seller/my-topup-requests';
      const res = await api.get(url);
      const list = res?.Data || res?.data || res;
      setRequestsList(Array.isArray(list) ? list : []);
    } catch (err) {
      showToast('Lỗi khi tải danh sách yêu cầu nạp quỹ', 'error');
    } finally {
      setLoadingRequests(false);
    }
  };

  const handleOpenHistory = () => {
    setShowHistoryModal(true);
    fetchHistory();
  };

  const handleOpenRequests = () => {
    setShowRequestsModal(true);
    fetchRequests();
  };

  const handleCopy = (text, field) => {
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    showToast(`Đã sao chép: ${text}`);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const handleSendTopUpRequest = async (e) => {
    e.preventDefault();
    const num = Number(topUpAmount);
    if (!num || num < 10000) {
      showToast('Số tiền nạp tối thiểu là 10.000 VNĐ', 'warning');
      return;
    }

    setSubmittingTopUp(true);
    try {
      const res = await api.post('/voucher-fund/seller/topup-request', {
        soTien: num,
        thongTinNganHang: 'MB Bank - 0987654321 (BOOKORA)',
        ghiChu: topUpNote || `Nạp quỹ trợ giá Shop #${shopId || ''}`
      });

      showToast(res?.Message || res?.message || 'Đã gửi yêu cầu nạp quỹ thành công! Vui lòng chờ Admin duyệt sao kê.', 'success');
      setShowTopUpModal(false);
      setTopUpNote('');
      fetchFundSummary(true);
    } catch (err) {
      showToast(err.message || 'Lỗi khi gửi yêu cầu nạp quỹ', 'error');
    } finally {
      setSubmittingTopUp(false);
    }
  };

  const formatVnd = (val) => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(val || 0);

  if (loading && !summary) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-6 flex items-center justify-center gap-2 text-slate-500 text-xs">
        <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
        <span>Đang kiểm tra Quỹ Trợ Giá Khuyến Mãi...</span>
      </div>
    );
  }

  if (!summary) return null;

  const currentBal = Number(summary.SoDuHienTai || 0);
  const commitment = Number(summary.TongTienCamKetVoucher || 0);
  const ratio = Number(summary.TyleBaoChung || 100);
  const isRed = summary.CanhBaoDo;
  const isYellow = summary.CanhBaoVang;
  const need80 = Number(summary.TienCanNapToiThieu80 || 0);

  // Bank Info cho VietQR
  const adminBank = {
    bankName: 'MB Bank (Quân Đội)',
    accountNo: '0987654321',
    accountName: 'BOOKORA',
    transferSyntax: `BK VQ SHOP${shopId || summary.CuaHangId || '1'}`
  };

  const qrUrl = `https://img.vietqr.io/image/MB-${adminBank.accountNo}-compact2.png?amount=${Number(topUpAmount) || 0}&addInfo=${encodeURIComponent(adminBank.transferSyntax)}&accountName=${encodeURIComponent(adminBank.accountName)}`;

  return (
    <>
      <div className={`rounded-xl border transition-all duration-200 shadow-sm overflow-hidden ${
        isRed
          ? 'bg-rose-50/60 border-rose-300 ring-2 ring-rose-400/20'
          : isYellow
          ? 'bg-amber-50/60 border-amber-300'
          : 'bg-white border-slate-200'
      }`}>
        {/* Banner cảnh báo nếu dưới 40% hoặc dưới 80% */}
        {isRed && (
          <div className="bg-rose-600 text-white px-4 py-2.5 text-xs flex items-center justify-between gap-3 animate-pulse">
            <div className="flex items-center gap-2 font-bold">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>CẢNH BÁO NGUY HIỂM: Quỹ trợ giá chỉ đạt {ratio.toFixed(1)}% (dưới ngưỡng an toàn 40%). Cần nạp thêm tối thiểu {formatVnd(need80)} ngay để mã giảm giá không bị tạm dừng!</span>
            </div>
            <button
              onClick={() => {
                setTopUpAmount(Math.max(10000, need80).toString());
                setShowTopUpModal(true);
              }}
              className="px-3 py-1 bg-white text-rose-700 font-bold rounded-lg text-xs hover:bg-rose-50 shrink-0 shadow-xs cursor-pointer"
            >
              Nạp Ngay
            </button>
          </div>
        )}

        {isYellow && !isRed && (
          <div className="bg-amber-500 text-white px-4 py-2 text-xs flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 font-medium">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Cảnh báo định mức: Quỹ trợ giá đang ở mức {ratio.toFixed(1)}% (dưới mức khuyến nghị 80%). Cần nạp thêm {formatVnd(need80)} để đạt tỷ lệ bảo chứng an toàn khi tạo thêm mã mới.</span>
            </div>
            <button
              onClick={() => {
                setTopUpAmount(Math.max(10000, need80).toString());
                setShowTopUpModal(true);
              }}
              className="px-2.5 py-0.5 bg-white text-amber-800 font-bold rounded text-[11px] hover:bg-amber-50 shrink-0 shadow-xs cursor-pointer"
            >
              Nạp Thêm
            </button>
          </div>
        )}

        <div className="p-5">
          {/* Top row */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-4 border-b border-slate-100">
            <div className="flex items-start gap-3">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                isRed ? 'bg-rose-100 text-rose-600' : isYellow ? 'bg-amber-100 text-amber-600' : 'bg-blue-100 text-blue-600'
              }`}>
                <Coins className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-slate-900 tracking-tight">
                    Quỹ Trợ Giá Khuyến Mãi Gian Hàng
                  </h3>
                  <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                    isRed
                      ? 'bg-rose-100 text-rose-700 border-rose-300'
                      : isYellow
                      ? 'bg-amber-100 text-amber-800 border-amber-300'
                      : 'bg-emerald-100 text-emerald-800 border-emerald-300'
                  }`}>
                    Bảo chứng: {ratio.toFixed(1)}% {ratio >= 80 ? '(An toàn)' : '(Cần nạp)'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Quỹ bảo chứng chi trả tiền chiết khấu các mã giảm giá của Shop & nhận tiền Sàn hoàn trợ giá đơn hàng
                </p>
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => fetchFundSummary(true)}
                disabled={refreshing}
                title="Làm mới số dư quỹ"
                className="p-2 border border-slate-200 hover:bg-slate-50 text-slate-600 rounded-lg text-xs transition-colors cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-blue-600' : ''}`} />
              </button>

              <button
                type="button"
                onClick={handleOpenHistory}
                className="flex items-center gap-1.5 px-3 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
              >
                <History className="w-3.5 h-3.5 text-slate-500" />
                <span>Lịch sử +/- Quỹ</span>
              </button>

              <button
                type="button"
                onClick={handleOpenRequests}
                className="flex items-center gap-1.5 px-3 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
              >
                <Clock className="w-3.5 h-3.5 text-slate-500" />
                <span>Yêu cầu nạp</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setTopUpAmount(need80 > 0 ? need80.toString() : '200000');
                  setShowTopUpModal(true);
                }}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold text-white shadow-xs transition-all cursor-pointer ${
                  isRed
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Nạp Quỹ Trợ Giá</span>
              </button>
            </div>
          </div>

          {/* Stats Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4">
            <div className="bg-slate-50/80 rounded-xl p-3 border border-slate-100">
              <span className="text-[11px] font-medium text-slate-500 block">Số Dư Quỹ Khả Dụng</span>
              <strong className={`text-base font-bold tracking-tight block mt-0.5 ${
                isRed ? 'text-rose-600' : isYellow ? 'text-amber-700' : 'text-slate-900'
              }`}>
                {formatVnd(currentBal)}
              </strong>
              <span className="text-[10px] text-slate-400 block mt-0.5">Sẵn sàng chi trả voucher</span>
            </div>

            <div className="bg-slate-50/80 rounded-xl p-3 border border-slate-100">
              <span className="text-[11px] font-medium text-slate-500 block">Cam Kết Mã Đang Bán</span>
              <strong className="text-base font-bold text-slate-800 tracking-tight block mt-0.5">
                {formatVnd(commitment)}
              </strong>
              <span className="text-[10px] text-slate-400 block mt-0.5">Tổng trị giá mã kích hoạt</span>
            </div>

            <div className="bg-slate-50/80 rounded-xl p-3 border border-slate-100">
              <span className="text-[11px] font-medium text-slate-500 block">Tổng Tiền Đã Nạp / Bù</span>
              <strong className="text-base font-bold text-emerald-600 tracking-tight block mt-0.5">
                {formatVnd(summary.TongTienDaNap)}
              </strong>
              <span className="text-[10px] text-slate-400 block mt-0.5">Nạp tiền + Sàn bù trợ giá</span>
            </div>

            <div className="bg-slate-50/80 rounded-xl p-3 border border-slate-100">
              <span className="text-[11px] font-medium text-slate-500 block">Tổng Chi Trợ Giá Đơn</span>
              <strong className="text-base font-bold text-blue-600 tracking-tight block mt-0.5">
                {formatVnd(summary.TongTienDaChi)}
              </strong>
              <span className="text-[10px] text-slate-400 block mt-0.5">Đã trừ cho khách mua sách</span>
            </div>
          </div>

          {/* Progress bar ratio */}
          <div className="mt-3.5 pt-3 border-t border-slate-100">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="text-slate-500 text-[11px] flex items-center gap-1 font-medium">
                <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
                Mức độ an toàn quỹ (Quy định: Số dư quỹ nạp vào phải &gt; 80% cam kết mã):
              </span>
              <span className={`font-bold text-[11px] ${
                isRed ? 'text-rose-600' : isYellow ? 'text-amber-700' : 'text-emerald-700'
              }`}>
                {ratio.toFixed(1)}% {ratio >= 80 ? '✓ Đạt chuẩn' : `(Thiếu ${formatVnd(need80)})`}
              </span>
            </div>

            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden flex">
              <div
                className={`h-full transition-all duration-300 ${
                  isRed ? 'bg-rose-500' : isYellow ? 'bg-amber-500' : 'bg-emerald-500'
                }`}
                style={{ width: `${Math.min(100, ratio)}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* MODAL NẠP QUỸ TRỢ GIÁ VIETQR */}
      {showTopUpModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden border border-slate-100 max-h-[92vh] flex flex-col">
            <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <QrCode className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Nạp Quỹ Trợ Giá Khuyến Mãi</h3>
                  <p className="text-[11px] text-slate-500">Chuyển khoản VietQR bảo chứng mã coupon gian hàng</p>
                </div>
              </div>
              <button
                onClick={() => setShowTopUpModal(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto space-y-4 text-xs">
              {/* Cảnh báo định mức 80% */}
              <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-blue-900 text-[11px] space-y-1">
                <p className="font-bold flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-blue-600" />
                  Quy định ký quỹ khuyến mãi Bookora:
                </p>
                <p>
                  Số dư quỹ nạp vào phải đạt <strong>&gt; 80%</strong> tổng giá trị giảm giá cam kết từ các mã của Shop. Khi số dư quỹ xuống <strong>&lt; 40%</strong>, hệ thống sẽ cảnh báo đỏ và yêu cầu nạp thêm tiền.
                </p>
                {need80 > 0 && (
                  <p className="font-bold text-rose-700">
                    → Mức nạp khuyến nghị tối thiểu để đạt 80%: {formatVnd(need80)}
                  </p>
                )}
              </div>

              {/* Form nhập tiền */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Số tiền muốn nạp (VNĐ) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  min="10000"
                  step="10000"
                  value={topUpAmount}
                  onChange={(e) => setTopUpAmount(e.target.value)}
                  placeholder="Nhập số tiền nạp (tối thiểu 10.000đ)"
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                />

                {/* Quick amount chips */}
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {[50000, 100000, 200000, 500000, 1000000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setTopUpAmount(amt.toString())}
                      className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer"
                    >
                      +{amt.toLocaleString('vi-VN')}đ
                    </button>
                  ))}
                  {need80 > 0 && (
                    <button
                      type="button"
                      onClick={() => setTopUpAmount(Math.max(10000, need80).toString())}
                      className="px-2.5 py-1 bg-emerald-100 hover:bg-emerald-200 text-emerald-800 font-bold rounded-lg text-[11px] transition-colors cursor-pointer"
                    >
                      Đạt mức 80% ({need80.toLocaleString('vi-VN')}đ)
                    </button>
                  )}
                </div>
              </div>

              {/* VietQR Code Box */}
              <div className="border border-slate-200 rounded-xl p-3 bg-slate-50/50 flex flex-col sm:flex-row items-center gap-4">
                <div className="w-36 h-36 bg-white rounded-lg p-1.5 border border-slate-200 shadow-xs flex items-center justify-center shrink-0">
                  <img
                    src={qrUrl}
                    alt="VietQR nạp quỹ Bookora"
                    className="w-full h-full object-contain"
                  />
                </div>

                <div className="flex-1 space-y-1.5 text-xs w-full">
                  <div className="flex items-center justify-between pb-1 border-b border-slate-200">
                    <span className="text-slate-500">Ngân hàng:</span>
                    <strong className="text-slate-800 font-bold">{adminBank.bankName}</strong>
                  </div>

                  <div className="flex items-center justify-between pb-1 border-b border-slate-200">
                    <span className="text-slate-500">Số tài khoản:</span>
                    <div className="flex items-center gap-1.5">
                      <strong className="text-slate-900 font-mono font-bold">{adminBank.accountNo}</strong>
                      <button
                        type="button"
                        onClick={() => handleCopy(adminBank.accountNo, 'stk')}
                        className="text-blue-600 hover:text-blue-800"
                        title="Sao chép STK"
                      >
                        {copiedField === 'stk' ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pb-1 border-b border-slate-200">
                    <span className="text-slate-500">Chủ tài khoản:</span>
                    <strong className="text-slate-800 font-bold">{adminBank.accountName}</strong>
                  </div>

                  <div className="flex items-center justify-between pb-1 border-b border-slate-200">
                    <span className="text-slate-500">Số tiền nạp:</span>
                    <strong className="text-emerald-700 font-bold">{formatVnd(Number(topUpAmount) || 0)}</strong>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Cú pháp CK:</span>
                    <div className="flex items-center gap-1.5">
                      <strong className="text-blue-700 font-mono font-bold">{adminBank.transferSyntax}</strong>
                      <button
                        type="button"
                        onClick={() => handleCopy(adminBank.transferSyntax, 'syntax')}
                        className="text-blue-600 hover:text-blue-800"
                        title="Sao chép cú pháp"
                      >
                        {copiedField === 'syntax' ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Ghi chú chuyển khoản / Mã tham chiếu ngân hàng
                </label>
                <input
                  type="text"
                  value={topUpNote}
                  onChange={(e) => setTopUpNote(e.target.value)}
                  placeholder={`VD: ${adminBank.transferSyntax}`}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                />
              </div>
            </div>

            <div className="p-4 border-t border-slate-100 bg-slate-50 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowTopUpModal(false)}
                className="px-4 py-2 border border-slate-300 text-slate-700 rounded-xl text-xs font-semibold hover:bg-slate-100 transition-colors"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={handleSendTopUpRequest}
                disabled={submittingTopUp || !Number(topUpAmount) || Number(topUpAmount) < 10000}
                className="flex items-center gap-1.5 px-5 py-2 bg-emerald-600 text-white rounded-xl text-xs font-bold hover:bg-emerald-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-xs"
              >
                {submittingTopUp ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Đang gửi yêu cầu...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Tôi Đã Chuyển Khoản & Gửi Duyệt</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL LỊCH SỬ GIAO DỊCH QUỸ (+/-) */}
      {showHistoryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl overflow-hidden border border-slate-100 max-h-[90vh] flex flex-col">
            <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                  <History className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Lịch Sử Biến Động Quỹ Trợ Giá</h3>
                  <p className="text-[11px] text-slate-500">Ghi nhận chi tiết các khoản nạp, trừ đơn hàng & Sàn trợ giá</p>
                </div>
              </div>
              <button
                onClick={() => setShowHistoryModal(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto flex-1 text-xs">
              {loadingHistory ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-400">
                  <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
                  <span>Đang tải lịch sử giao dịch quỹ...</span>
                </div>
              ) : historyList.length === 0 ? (
                <div className="py-12 text-center text-slate-400">
                  <p className="text-sm font-medium">Chưa có biến động số dư nào trong quỹ trợ giá.</p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                  {historyList.map((item, idx) => {
                    const isPositive = Number(item.SoTien || 0) > 0;
                    return (
                      <div key={item.LichSuId || idx} className="p-3.5 hover:bg-slate-50 flex items-start justify-between gap-3 transition-colors">
                        <div className="flex items-start gap-3">
                          <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                            isPositive ? 'bg-emerald-100 text-emerald-600' : 'bg-rose-100 text-rose-600'
                          }`}>
                            {isPositive ? <ArrowDownRight className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-slate-800 text-xs">
                                {item.LoaiGiaoDich === 'DuyetNapQuyShop' && 'Nạp tiền Quỹ Trợ Giá (VietQR)'}
                                {item.LoaiGiaoDich === 'NhanTroGiaSan' && `Tiền giảm giá do Sàn trả đơn hàng #${item.DonHangId || ''}`}
                                {item.LoaiGiaoDich === 'TruTienVoucherDonHang' && `Giảm giá từ mã Shop đơn hàng #${item.DonHangId || ''}`}
                                {item.LoaiGiaoDich === 'HoanTienDonHuy' && `Hoàn tiền Quỹ do đơn hàng #${item.DonHangId || ''} bị hủy`}
                                {item.LoaiGiaoDich === 'HoanTienDoiTra' && `Hoàn tiền Quỹ do đơn hàng #${item.DonHangId || ''} hoàn hàng`}
                                {item.LoaiGiaoDich === 'ThuHoiTroGiaDonHuy' && `Thu hồi trợ giá đơn hàng #${item.DonHangId || ''} bị hủy`}
                                {item.LoaiGiaoDich === 'ThuHoiTroGiaDoiTra' && `Thu hồi trợ giá đơn hàng #${item.DonHangId || ''} hoàn hàng`}
                                {!['DuyetNapQuyShop', 'NhanTroGiaSan', 'TruTienVoucherDonHang', 'HoanTienDonHuy', 'HoanTienDoiTra', 'ThuHoiTroGiaDonHuy', 'ThuHoiTroGiaDoiTra'].includes(item.LoaiGiaoDich) && item.LoaiGiaoDich}
                              </span>

                              {item.LoaiGiaoDich === 'NhanTroGiaSan' && (
                                <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-full text-[10px] font-bold inline-flex items-center gap-1">
                                  <span>✓ Sàn trả tiền giảm giá</span>
                                  {item.MaCode && <span className="font-mono">[{item.MaCode}]</span>}
                                </span>
                              )}

                              {item.LoaiGiaoDich === 'TruTienVoucherDonHang' && (
                                <span className="px-2 py-0.5 bg-indigo-100 text-indigo-800 border border-indigo-300 rounded-full text-[10px] font-bold inline-flex items-center gap-1">
                                  <span>Mã giảm giá Shop</span>
                                  {item.MaCode && <span className="font-mono">[{item.MaCode}]</span>}
                                </span>
                              )}

                              {item.LoaiGiaoDich === 'HoanTienDoiTra' && (
                                <span className="px-2 py-0.5 bg-teal-100 text-teal-800 border border-teal-300 rounded-full text-[10px] font-bold inline-flex items-center gap-1">
                                  <span>↩ Hoàn quỹ đổi trả</span>
                                  {item.MaCode && <span className="font-mono">[{item.MaCode}]</span>}
                                </span>
                              )}

                              {item.LoaiGiaoDich === 'HoanTienDonHuy' && (
                                <span className="px-2 py-0.5 bg-amber-100 text-amber-800 border border-amber-300 rounded-full text-[10px] font-bold inline-flex items-center gap-1">
                                  <span>↩ Hoàn quỹ đơn hủy</span>
                                  {item.MaCode && <span className="font-mono">[{item.MaCode}]</span>}
                                </span>
                              )}

                              {item.LoaiGiaoDich === 'ThuHoiTroGiaDoiTra' && (
                                <span className="px-2 py-0.5 bg-rose-100 text-rose-800 border border-rose-300 rounded-full text-[10px] font-bold inline-flex items-center gap-1">
                                  <span>✕ Thu hồi trợ giá đổi trả</span>
                                  {item.MaCode && <span className="font-mono">[{item.MaCode}]</span>}
                                </span>
                              )}

                              {item.LoaiGiaoDich === 'ThuHoiTroGiaDonHuy' && (
                                <span className="px-2 py-0.5 bg-rose-100 text-rose-800 border border-rose-300 rounded-full text-[10px] font-bold inline-flex items-center gap-1">
                                  <span>✕ Thu hồi trợ giá đơn hủy</span>
                                  {item.MaCode && <span className="font-mono">[{item.MaCode}]</span>}
                                </span>
                              )}

                              {item.DonHangId && (
                                <span className="px-1.5 py-0.5 bg-slate-100 text-slate-700 border border-slate-200 rounded text-[10px] font-bold">
                                  #BK{item.DonHangId}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-600 font-medium mt-1">{item.GhiChu || 'Giao dịch trợ giá voucher'}</p>
                            <span className="text-[10px] text-slate-400 mt-1 block">
                              {new Date(item.NgayTao).toLocaleString('vi-VN')}
                            </span>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <strong className={`text-xs font-bold block ${
                            isPositive ? 'text-emerald-600' : 'text-rose-600'
                          }`}>
                            {isPositive ? '+' : ''}{formatVnd(item.SoTien)}
                          </strong>
                          <span className="text-[10px] text-slate-400 block mt-0.5">
                            Sau GD: {formatVnd(item.SoDuSauGiaoDich)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL YÊU CẦU NẠP TIỀN CHỜ DUYỆT */}
      {showRequestsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-xl w-full shadow-2xl overflow-hidden border border-slate-100 max-h-[90vh] flex flex-col">
            <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Yêu Cầu Nạp Quỹ Đã Gửi</h3>
                  <p className="text-[11px] text-slate-500">Tiến trình đối soát chuyển khoản ngân hàng của Sàn Bookora</p>
                </div>
              </div>
              <button
                onClick={() => setShowRequestsModal(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto flex-1 text-xs">
              {loadingRequests ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-400">
                  <Loader2 className="w-6 h-6 animate-spin text-amber-600" />
                  <span>Đang tải danh sách yêu cầu nạp...</span>
                </div>
              ) : requestsList.length === 0 ? (
                <div className="py-12 text-center text-slate-400">
                  <p className="text-sm font-medium">Bạn chưa tạo yêu cầu nạp quỹ nào.</p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {requestsList.map((r) => {
                    const isPending = r.TrangThai === 'ChoDuyet';
                    const isApproved = r.TrangThai === 'DaDuyet';
                    return (
                      <div key={r.YeuCauId} className="p-3.5 rounded-xl border border-slate-200 bg-white flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <strong className="text-sm font-bold text-slate-900 font-mono">{r.MaGiaoDich}</strong>
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              isPending
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : isApproved
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-rose-50 text-rose-700 border-rose-200'
                            }`}>
                              {isPending ? '⏳ Chờ Admin duyệt' : isApproved ? '✓ Đã cộng quỹ' : '✕ Từ chối'}
                            </span>
                          </div>
                          <p className="text-slate-500 text-[11px]">{r.GhiChu}</p>
                          {r.GhiChuAdmin && (
                            <p className="text-blue-700 text-[11px] font-medium">Phản hồi Admin: {r.GhiChuAdmin}</p>
                          )}
                          <span className="text-[10px] text-slate-400 block">
                            Tạo: {new Date(r.NgayTao).toLocaleString('vi-VN')}
                          </span>
                        </div>

                        <div className="text-right">
                          <strong className="text-sm font-bold text-emerald-700 block">
                            +{formatVnd(r.SoTien)}
                          </strong>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
