import React, { useState, useEffect } from 'react';
import api from '../../../services/api.js';
import { useToast } from '../../../contexts/ToastContext.jsx';
import { useConfirm } from '../../../contexts/ModalContext.jsx';
import {
  Coins,
  ShieldCheck,
  AlertTriangle,
  AlertCircle,
  Plus,
  History,
  CheckCircle2,
  XCircle,
  Clock,
  X,
  Loader2,
  RefreshCw,
  Building2,
  RotateCcw,
  ArrowDownRight,
  ArrowUpRight,
  Search,
  Filter
} from 'lucide-react';

export default function AdminVoucherFundCard({ onFundUpdated }) {
  const { showToast } = useToast();
  const { confirm } = useConfirm();

  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Modal nạp ngân sách Sàn
  const [showDepositModal, setShowDepositModal] = useState(false);
  const [depositAmount, setDepositAmount] = useState('5000000');
  const [depositNote, setDepositNote] = useState('');
  const [submittingDeposit, setSubmittingDeposit] = useState(false);

  // Tab & Danh sách duyệt nạp tiền từ Shop
  const [showRequestsModal, setShowRequestsModal] = useState(false);
  const [requestsList, setRequestsList] = useState([]);
  const [loadingRequests, setLoadingRequests] = useState(false);
  const [filterStatus, setFilterStatus] = useState('ChoDuyet'); // 'ChoDuyet' | 'all' | 'DaDuyet' | 'TuChoi'

  // Modal lý do từ chối
  const [rejectingItem, setRejectingItem] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [submittingReject, setSubmittingReject] = useState(false);

  // Action duyệt
  const [approvingId, setApprovingId] = useState(null);

  // Modal lịch sử biến động quỹ sàn
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [historyList, setHistoryList] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Hồi tố hóa đơn cũ
  const [runningRetroactive, setRunningRetroactive] = useState(false);

  const fetchAdminFundSummary = async (isRef = false) => {
    if (isRef) setRefreshing(true);
    else setLoading(true);

    try {
      const res = await api.get('/voucher-fund/admin/summary');
      const data = res?.Data || res?.data || res;
      setSummary(data);
      if (onFundUpdated) onFundUpdated(data);
    } catch (err) {
      console.error('Lỗi tải Quỹ Khuyến Mãi Sàn:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const fetchShopRequests = async () => {
    setLoadingRequests(true);
    try {
      const res = await api.get(`/voucher-fund/admin/topup-requests?status=${filterStatus}`);
      const list = res?.Data || res?.data || res;
      setRequestsList(Array.isArray(list) ? list : []);
    } catch (err) {
      showToast('Lỗi khi tải danh sách yêu cầu nạp quỹ', 'error');
    } finally {
      setLoadingRequests(false);
    }
  };

  const fetchHistory = async () => {
    setLoadingHistory(true);
    try {
      const res = await api.get('/voucher-fund/admin/history?limit=50');
      const list = res?.Data || res?.data || res;
      setHistoryList(Array.isArray(list) ? list : []);
    } catch (err) {
      showToast('Lỗi tải lịch sử quỹ sàn', 'error');
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    fetchAdminFundSummary();
  }, []);

  useEffect(() => {
    if (showRequestsModal) {
      fetchShopRequests();
    }
  }, [showRequestsModal, filterStatus]);

  const handleAdminDeposit = async (e) => {
    e.preventDefault();
    const num = Number(depositAmount);
    if (!num || num < 10000) {
      showToast('Số tiền nạp ngân sách tối thiểu là 10.000 VNĐ', 'warning');
      return;
    }

    setSubmittingDeposit(true);
    try {
      const res = await api.post('/voucher-fund/admin/deposit', {
        soTien: num,
        ghiChu: depositNote || 'Admin nạp ngân sách Quỹ Khuyến Mãi Toàn Sàn'
      });
      showToast(res?.Message || res?.message || 'Đã nạp ngân sách thành công!', 'success');
      setShowDepositModal(false);
      setDepositNote('');
      fetchAdminFundSummary(true);
    } catch (err) {
      showToast(err.message || 'Lỗi khi nạp ngân sách', 'error');
    } finally {
      setSubmittingDeposit(false);
    }
  };

  const handleApproveShopTopUp = async (reqItem) => {
    const isOk = await confirm({
      title: 'Duyệt nạp Quỹ Trợ Giá Shop',
      message: `Bạn xác nhận đã nhận đủ ${formatVnd(reqItem.SoTien)} từ Shop "${reqItem.TenCuaHang}" qua tài khoản ngân hàng và muốn cộng tiền vào Quỹ Trợ Giá của Shop?`,
      type: 'info',
      confirmText: 'Xác nhận duyệt'
    });
    if (!isOk) return;

    setApprovingId(reqItem.YeuCauId);
    try {
      const res = await api.put(`/voucher-fund/admin/topup-requests/${reqItem.YeuCauId}/approve`, {
        ghiChuAdmin: 'Admin đã đối soát sao kê ngân hàng và xác nhận nhận đủ tiền'
      });
      showToast(res?.Message || res?.message || 'Đã duyệt nạp quỹ cho Shop thành công!', 'success');
      fetchShopRequests();
      fetchAdminFundSummary(true);
    } catch (err) {
      showToast(err.message || 'Lỗi khi duyệt nạp quỹ', 'error');
    } finally {
      setApprovingId(null);
    }
  };

  const handleConfirmReject = async (e) => {
    e.preventDefault();
    if (!rejectReason.trim()) {
      showToast('Vui lòng nhập lý do từ chối', 'warning');
      return;
    }

    setSubmittingReject(true);
    try {
      const res = await api.put(`/voucher-fund/admin/topup-requests/${rejectingItem.YeuCauId}/reject`, {
        lyDo: rejectReason.trim()
      });
      showToast(res?.Message || res?.message || 'Đã từ chối yêu cầu nạp quỹ', 'success');
      setRejectingItem(null);
      setRejectReason('');
      fetchShopRequests();
    } catch (err) {
      showToast(err.message || 'Lỗi khi từ chối yêu cầu', 'error');
    } finally {
      setSubmittingReject(false);
    }
  };

  const handleRunRetroactiveCompensation = async () => {
    const isOk = await confirm({
      title: 'Bù tiền trợ giá hóa đơn hiện hành',
      message: 'Hệ thống sẽ rà soát toàn bộ các đơn hàng cũ có áp dụng Voucher Toàn Sàn Bookora, tính toán phần tiền trợ giá và tự động cộng bù vào Quỹ Trợ Giá của Shop tương ứng để đảm bảo quyền lợi cho người bán. Bạn có muốn thực hiện không?',
      type: 'info',
      confirmText: 'Chạy đối soát & Bù tiền'
    });
    if (!isOk) return;

    setRunningRetroactive(true);
    try {
      const res = await api.post('/voucher-fund/admin/retroactive-compensate');
      showToast(res?.Message || res?.message || 'Đã hoàn tất rà soát và bù tiền trợ giá cho các đơn hàng!', 'success');
      fetchAdminFundSummary(true);
    } catch (err) {
      showToast(err.message || 'Lỗi khi chạy bù tiền trợ giá', 'error');
    } finally {
      setRunningRetroactive(false);
    }
  };

  const formatVnd = (val) => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(val || 0);

  if (loading && !summary) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-6 flex items-center justify-center gap-2 text-slate-500 text-xs mb-6">
        <Loader2 className="w-4 h-4 animate-spin text-orange-600" />
        <span>Đang tải thông tin Quỹ Khuyến Mãi Toàn Sàn...</span>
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

  const pendingRequestsCount = requestsList.filter(r => r.TrangThai === 'ChoDuyet').length;

  return (
    <>
      <div className={`rounded-xl border transition-all duration-200 shadow-sm overflow-hidden mb-6 ${
        isRed
          ? 'bg-rose-50/70 border-rose-300 ring-2 ring-rose-400/20'
          : isYellow
          ? 'bg-amber-50/70 border-amber-300'
          : 'bg-white border-slate-200'
      }`}>
        {/* Banner cảnh báo */}
        {isRed && (
          <div className="bg-rose-600 text-white px-4 py-2 text-xs flex items-center justify-between gap-3 animate-pulse">
            <div className="flex items-center gap-2 font-bold">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>CẢNH BÁO NGUY HIỂM: Quỹ Khuyến Mãi Toàn Sàn chỉ đạt {ratio.toFixed(1)}% (dưới ngưỡng 40%). Cần nạp thêm tối thiểu {formatVnd(need80)} ngay để đảm bảo chi trả trợ giá cho các Shop!</span>
            </div>
            <button
              onClick={() => {
                setDepositAmount(Math.max(10000, need80).toString());
                setShowDepositModal(true);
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
              <span>Cảnh báo định mức: Quỹ Khuyến Mãi Toàn Sàn đang ở mức {ratio.toFixed(1)}% (dưới định mức an toàn 80%). Cần nạp thêm {formatVnd(need80)} trước khi tạo thêm mã giảm giá toàn sàn mới.</span>
            </div>
            <button
              onClick={() => {
                setDepositAmount(Math.max(10000, need80).toString());
                setShowDepositModal(true);
              }}
              className="px-2.5 py-0.5 bg-white text-amber-800 font-bold rounded text-[11px] hover:bg-amber-50 shrink-0 shadow-xs cursor-pointer"
            >
              Nạp Thêm
            </button>
          </div>
        )}

        <div className="p-5">
          {/* Header row */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-4 border-b border-slate-100">
            <div className="flex items-start gap-3">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                isRed ? 'bg-rose-100 text-rose-600' : isYellow ? 'bg-amber-100 text-amber-600' : 'bg-orange-100 text-orange-600'
              }`}>
                <Coins className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-slate-900 tracking-tight">
                    Quỹ Khuyến Mãi & Trợ Giá Toàn Sàn Bookora
                  </h3>
                  <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                    isRed
                      ? 'bg-rose-100 text-rose-700 border-rose-300'
                      : isYellow
                      ? 'bg-amber-100 text-amber-800 border-amber-300'
                      : 'bg-emerald-100 text-emerald-800 border-emerald-300'
                  }`}>
                    Bảo chứng: {ratio.toFixed(1)}% {ratio >= 80 ? '(An toàn)' : '(Cần bổ sung)'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Ngân sách Sàn chi trả trợ giá Voucher Toàn Sàn bù cho các Shop & duyệt nạp quỹ từ Người bán
                </p>
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => fetchAdminFundSummary(true)}
                disabled={refreshing}
                title="Làm mới số dư"
                className="p-2 border border-slate-200 hover:bg-slate-50 text-slate-600 rounded-lg text-xs transition-colors cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-orange-600' : ''}`} />
              </button>

              <button
                type="button"
                onClick={handleRunRetroactiveCompensation}
                disabled={runningRetroactive}
                className="flex items-center gap-1.5 px-3 py-2 border border-blue-200 hover:bg-blue-50 text-blue-700 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                title="Rà soát các đơn cũ có voucher sàn và bù tiền cho Shop"
              >
                <RotateCcw className={`w-3.5 h-3.5 ${runningRetroactive ? 'animate-spin' : ''}`} />
                <span>Bù Trợ Giá Hóa Đơn Cũ</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowRequestsModal(true);
                  fetchShopRequests();
                }}
                className="flex items-center gap-1.5 px-3 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold transition-colors cursor-pointer relative"
              >
                <Clock className="w-3.5 h-3.5 text-slate-500" />
                <span>Duyệt Nạp Tiền Shop</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowHistoryModal(true);
                  fetchHistory();
                }}
                className="flex items-center gap-1.5 px-3 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
              >
                <History className="w-3.5 h-3.5 text-slate-500" />
                <span>Lịch Sử Quỹ</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setDepositAmount(need80 > 0 ? need80.toString() : '5000000');
                  setShowDepositModal(true);
                }}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-lg text-xs font-bold shadow-xs transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Nạp Ngân Sách Sàn</span>
              </button>
            </div>
          </div>

          {/* KPI Stats */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4">
            <div className="bg-slate-50/80 rounded-xl p-3 border border-slate-100">
              <span className="text-[11px] font-medium text-slate-500 block">Số Dư Quỹ Sàn Khả Dụng</span>
              <strong className={`text-base font-bold tracking-tight block mt-0.5 ${
                isRed ? 'text-rose-600' : isYellow ? 'text-amber-700' : 'text-slate-900'
              }`}>
                {formatVnd(currentBal)}
              </strong>
              <span className="text-[10px] text-slate-400 block mt-0.5">Sẵn sàng bù cho các Shop</span>
            </div>

            <div className="bg-slate-50/80 rounded-xl p-3 border border-slate-100">
              <span className="text-[11px] font-medium text-slate-500 block">Cam Kết Voucher Toàn Sàn</span>
              <strong className="text-base font-bold text-slate-800 tracking-tight block mt-0.5">
                {formatVnd(commitment)}
              </strong>
              <span className="text-[10px] text-slate-400 block mt-0.5">Nghĩa vụ chi trả dự kiến</span>
            </div>

            <div className="bg-slate-50/80 rounded-xl p-3 border border-slate-100">
              <span className="text-[11px] font-medium text-slate-500 block">Tổng Ngân Sách Đã Nạp</span>
              <strong className="text-base font-bold text-emerald-600 tracking-tight block mt-0.5">
                {formatVnd(summary.TongTienDaNap)}
              </strong>
              <span className="text-[10px] text-slate-400 block mt-0.5">Admin đã rót vào quỹ</span>
            </div>

            <div className="bg-slate-50/80 rounded-xl p-3 border border-slate-100">
              <span className="text-[11px] font-medium text-slate-500 block">Tổng Tiền Sàn Đã Bù Cho Shop</span>
              <strong className="text-base font-bold text-orange-600 tracking-tight block mt-0.5">
                {formatVnd(summary.TongTienDaChi)}
              </strong>
              <span className="text-[10px] text-slate-400 block mt-0.5">Đã giải ngân trợ giá</span>
            </div>
          </div>

          {/* Progress bar */}
          <div className="mt-3.5 pt-3 border-t border-slate-100">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="text-slate-500 text-[11px] flex items-center gap-1 font-medium">
                <ShieldCheck className="w-3.5 h-3.5 text-orange-600" />
                Tỷ lệ bảo chứng ngân sách (Yêu cầu &gt; 80% giá trị các mã toàn sàn):
              </span>
              <span className={`font-bold text-[11px] ${
                isRed ? 'text-rose-600' : isYellow ? 'text-amber-700' : 'text-emerald-700'
              }`}>
                {ratio.toFixed(1)}% {ratio >= 80 ? '✓ Đạt chuẩn an toàn' : `(Cần nạp thêm ${formatVnd(need80)})`}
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

      {/* MODAL ADMIN NẠP NGÂN SÁCH QUỸ SÀN */}
      {showDepositModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl overflow-hidden border border-slate-100">
            <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-orange-100 text-orange-700 flex items-center justify-center shrink-0">
                  <Coins className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Nạp Ngân Sách Quỹ Khuyến Mãi Sàn</h3>
                  <p className="text-[11px] text-slate-500">Cộng trực tiếp ngân sách trợ giá toàn sàn Bookora</p>
                </div>
              </div>
              <button
                onClick={() => setShowDepositModal(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAdminDeposit} className="p-4 sm:p-5 space-y-4 text-xs">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Số tiền nạp ngân sách (VNĐ) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  min="10000"
                  step="50000"
                  value={depositAmount}
                  onChange={(e) => setDepositAmount(e.target.value)}
                  placeholder="Nhập số tiền nạp ngân sách"
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500"
                />

                <div className="flex flex-wrap gap-1.5 mt-2">
                  {[1000000, 2000000, 5000000, 10000000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setDepositAmount(amt.toString())}
                      className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer"
                    >
                      +{amt.toLocaleString('vi-VN')}đ
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Ghi chú nguồn ngân sách / Chiến dịch
                </label>
                <input
                  type="text"
                  value={depositNote}
                  onChange={(e) => setDepositNote(e.target.value)}
                  placeholder="VD: Trích ngân sách Marketing Q4/2026 cho chiến dịch Siêu Sale"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500"
                />
              </div>

              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 text-[11px] space-y-1">
                <p className="font-bold flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-amber-600" />
                  Quy định kiểm soát tài chính:
                </p>
                <p>
                  Số tiền nạp sẽ được cộng trực tiếp vào số dư Quỹ Khuyến Mãi Sàn và sẵn sàng dùng để bù tiền trợ giá cho các Shop khi khách áp dụng mã giảm giá toàn sàn.
                </p>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowDepositModal(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 rounded-xl text-xs font-semibold hover:bg-slate-100 transition-colors"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={submittingDeposit || !Number(depositAmount) || Number(depositAmount) < 10000}
                  className="flex items-center gap-1.5 px-5 py-2 bg-orange-600 text-white rounded-xl text-xs font-bold hover:bg-orange-700 transition-colors disabled:opacity-50 shadow-xs cursor-pointer"
                >
                  {submittingDeposit ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Đang nạp ngân sách...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Xác Nhận Nạp Ngân Sách</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL DUYỆT YÊU CẦU NẠP TIỀN TỪ CÁC SHOP */}
      {showRequestsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-3xl w-full shadow-2xl overflow-hidden border border-slate-100 max-h-[90vh] flex flex-col">
            <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Duyệt Yêu Cầu Nạp Quỹ Trợ Giá Từ Shop</h3>
                  <p className="text-[11px] text-slate-500">Đối soát sao kê VietQR và phê duyệt cộng tiền vào Quỹ của gian hàng</p>
                </div>
              </div>
              <button
                onClick={() => setShowRequestsModal(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Filter bar */}
            <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between gap-3 bg-slate-50/30">
              <div className="flex items-center gap-1.5">
                {[
                  { key: 'ChoDuyet', label: 'Chờ duyệt' },
                  { key: 'all', label: 'Tất cả' },
                  { key: 'DaDuyet', label: 'Đã duyệt' },
                  { key: 'TuChoi', label: 'Từ chối' },
                ].map((f) => (
                  <button
                    key={f.key}
                    onClick={() => setFilterStatus(f.key)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      filterStatus === f.key
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <button
                onClick={fetchShopRequests}
                disabled={loadingRequests}
                className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 font-semibold"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingRequests ? 'animate-spin' : ''}`} />
                <span>Làm mới</span>
              </button>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto flex-1 text-xs">
              {loadingRequests ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-400">
                  <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
                  <span>Đang tải danh sách yêu cầu nạp...</span>
                </div>
              ) : requestsList.length === 0 ? (
                <div className="py-12 text-center text-slate-400">
                  <p className="text-sm font-medium">Không có yêu cầu nạp quỹ nào trong danh sách này.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {requestsList.map((r) => {
                    const isPending = r.TrangThai === 'ChoDuyet';
                    const isApproved = r.TrangThai === 'DaDuyet';
                    return (
                      <div key={r.YeuCauId} className="p-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50/50 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 transition-colors">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
                              <Building2 className="w-4 h-4 text-blue-600" />
                              {r.TenCuaHang}
                            </span>
                            <span className="font-mono text-xs text-slate-500 font-bold bg-slate-100 px-2 py-0.5 rounded">
                              {r.MaGiaoDich}
                            </span>
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              isPending
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : isApproved
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-rose-50 text-rose-700 border-rose-200'
                            }`}>
                              {isPending ? '⏳ Chờ duyệt' : isApproved ? '✓ Đã duyệt' : '✕ Từ chối'}
                            </span>
                          </div>

                          <p className="text-slate-600 text-xs">{r.GhiChu}</p>
                          {r.GhiChuAdmin && (
                            <p className="text-blue-700 text-xs font-medium">Phản hồi: {r.GhiChuAdmin}</p>
                          )}
                          <span className="text-[10px] text-slate-400 block">
                            Tạo ngày: {new Date(r.NgayTao).toLocaleString('vi-VN')}
                          </span>
                        </div>

                        <div className="flex items-center sm:flex-col sm:items-end justify-between gap-2 shrink-0">
                          <strong className="text-base font-bold text-emerald-700">
                            +{formatVnd(r.SoTien)}
                          </strong>

                          {isPending && (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setRejectingItem(r);
                                  setRejectReason('');
                                }}
                                className="px-3 py-1.5 border border-rose-200 text-rose-700 hover:bg-rose-50 rounded-lg text-xs font-bold transition-colors cursor-pointer"
                              >
                                Từ chối
                              </button>

                              <button
                                type="button"
                                disabled={approvingId === r.YeuCauId}
                                onClick={() => handleApproveShopTopUp(r)}
                                className="flex items-center gap-1 px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
                              >
                                {approvingId === r.YeuCauId ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                )}
                                <span>Duyệt & Cộng Quỹ</span>
                              </button>
                            </div>
                          )}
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

      {/* MODAL TỪ CHỐI DUYỆT */}
      {rejectingItem && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl overflow-hidden border border-slate-100">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-rose-50/50">
              <div className="flex items-center gap-2">
                <XCircle className="w-5 h-5 text-rose-600" />
                <h4 className="text-sm font-bold text-rose-900">Từ Chối Yêu Cầu Nạp Quỹ</h4>
              </div>
              <button onClick={() => setRejectingItem(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmReject} className="p-4 space-y-3 text-xs">
              <p className="text-slate-600">
                Bạn đang từ chối yêu cầu nạp <strong>{formatVnd(rejectingItem.SoTien)}</strong> của Shop <strong>{rejectingItem.TenCuaHang}</strong>. Vui lòng nhập lý do để gửi thông báo cho Shop:
              </p>
              <textarea
                rows={3}
                required
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="VD: Không tìm thấy giao dịch chuyển khoản trên sao kê ngân hàng MB Bank..."
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
              />

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRejectingItem(null)}
                  className="px-3.5 py-1.5 border border-slate-300 text-slate-700 rounded-lg font-semibold hover:bg-slate-100"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submittingReject || !rejectReason.trim()}
                  className="px-4 py-1.5 bg-rose-600 text-white rounded-lg font-bold hover:bg-rose-700 disabled:opacity-50"
                >
                  {submittingReject ? 'Đang từ chối...' : 'Xác Nhận Từ Chối'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL LỊCH SỬ BIẾN ĐỘNG QUỸ SÀN (+/-) */}
      {showHistoryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl overflow-hidden border border-slate-100 max-h-[90vh] flex flex-col">
            <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-orange-100 text-orange-700 flex items-center justify-center shrink-0">
                  <History className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Lịch Sử Biến Động Quỹ Khuyến Mãi Sàn</h3>
                  <p className="text-[11px] text-slate-500">Nhật ký nạp ngân sách và trừ tiền trợ giá đơn hàng của Sàn</p>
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
                  <Loader2 className="w-6 h-6 animate-spin text-orange-600" />
                  <span>Đang tải lịch sử giao dịch quỹ sàn...</span>
                </div>
              ) : historyList.length === 0 ? (
                <div className="py-12 text-center text-slate-400">
                  <p className="text-sm font-medium">Chưa có giao dịch biến động số dư nào trong quỹ sàn.</p>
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
                                {item.LoaiGiaoDich === 'NapQuyAdmin' && 'Admin nạp ngân sách Quỹ Sàn'}
                                {item.LoaiGiaoDich === 'TroGiaDonHang' && `Sàn chi trả trợ giá đơn hàng #${item.DonHangId || ''}`}
                                {item.LoaiGiaoDich === 'HoanTienDonHuy' && `Hoàn ngân sách Quỹ Sàn do đơn hàng #${item.DonHangId || ''} bị hủy`}
                                {item.LoaiGiaoDich === 'HoanTienDoiTra' && `Hoàn ngân sách Quỹ Sàn do đơn hàng #${item.DonHangId || ''} hoàn hàng`}
                                {!['NapQuyAdmin', 'TroGiaDonHang', 'HoanTienDonHuy', 'HoanTienDoiTra'].includes(item.LoaiGiaoDich) && item.LoaiGiaoDich}
                              </span>

                              {item.LoaiGiaoDich === 'TroGiaDonHang' && (
                                <span className="px-2 py-0.5 bg-orange-100 text-orange-800 border border-orange-300 rounded-full text-[10px] font-bold inline-flex items-center gap-1">
                                  <span>Trợ giá toàn sàn</span>
                                  {item.MaCode && <span className="font-mono">[{item.MaCode}]</span>}
                                </span>
                              )}

                              {item.LoaiGiaoDich === 'HoanTienDoiTra' && (
                                <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-full text-[10px] font-bold inline-flex items-center gap-1">
                                  <span>↩ Hoàn ngân sách đổi trả</span>
                                  {item.MaCode && <span className="font-mono">[{item.MaCode}]</span>}
                                </span>
                              )}

                              {item.LoaiGiaoDich === 'HoanTienDonHuy' && (
                                <span className="px-2 py-0.5 bg-amber-100 text-amber-800 border border-amber-300 rounded-full text-[10px] font-bold inline-flex items-center gap-1">
                                  <span>↩ Hoàn ngân sách đơn hủy</span>
                                  {item.MaCode && <span className="font-mono">[{item.MaCode}]</span>}
                                </span>
                              )}

                              {item.DonHangId && (
                                <span className="px-1.5 py-0.5 bg-slate-100 text-slate-700 border border-slate-200 rounded text-[10px] font-bold">
                                  #BK{item.DonHangId}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-600 font-medium mt-1">{item.GhiChu || 'Giao dịch trợ giá voucher sàn'}</p>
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
    </>
  );
}
