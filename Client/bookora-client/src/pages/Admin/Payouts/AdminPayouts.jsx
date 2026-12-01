import React, { useState, useEffect } from 'react';
import { adminApi } from '../../../services/adminApi.js';
import ReceiptModal from '../../../components/Receipt/ReceiptModal.jsx';
import {
  Banknote,
  Clock,
  CheckCircle2,
  XCircle,
  TrendingUp,
  Search,
  Filter,
  RefreshCw,
  Building2,
  CreditCard,
  User,
  Phone,
  Mail,
  AlertCircle,
  Eye,
  Check,
  X,
  ExternalLink,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  Receipt,
  QrCode,
  Download,
  FileSpreadsheet,
  Layers,
  ListChecks,
  CheckCheck,
  Printer,
  Wallet,
  ArrowDownLeft,
  ArrowUpRight,
  ShieldAlert,
  Store
} from 'lucide-react';

export default function AdminPayouts() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [payouts, setPayouts] = useState([]);
  const [activeViewTab, setActiveViewTab] = useState('payouts'); // payouts | deposits | shops_balance
  const [stats, setStats] = useState({
    totalRequests: 0,
    pendingCount: 0,
    pendingAmount: 0,
    completedCount: 0,
    completedAmount: 0,
    rejectedCount: 0,
    undisbursedAmount: 0,
    totalAvailable: 0,
    totalEscrow: 0,
    totalDebtAmount: 0,
    debtShopsCount: 0,
    depositPendingCount: 0,
    depositPendingAmount: 0,
    depositCompletedCount: 0,
    depositCompletedAmount: 0
  });

  // State cho Tab Quản lý & Đối soát Số dư ví tất cả Shop
  const [shopsList, setShopsList] = useState([]);
  const [shopsLoading, setShopsLoading] = useState(false);
  const [shopsStats, setShopsStats] = useState({
    totalShops: 0,
    debtShopsCount: 0,
    totalDebtAmount: 0,
    positiveShopsCount: 0,
    totalPositiveAmount: 0
  });
  const [shopsSearch, setShopsSearch] = useState('');
  const [shopsDebtFilter, setShopsDebtFilter] = useState('all'); // all | debt | positive | zero
  const [shopsPage, setShopsPage] = useState(1);
  const [shopsTotalPages, setShopsTotalPages] = useState(1);
  const [shopsTotalCount, setShopsTotalCount] = useState(0);

  // Modal Duyệt / Từ chối Shop Nộp tiền
  const [approveDepositModal, setApproveDepositModal] = useState({ show: false, item: null, note: '' });
  const [rejectDepositModal, setRejectDepositModal] = useState({ show: false, item: null, reason: '' });

  // Filter & Pagination State cho Payouts / Deposits
  const [statusFilter, setStatusFilter] = useState('all'); // all | DangXuLy | ThanhCong | TuChoi
  const [searchTerm, setSearchTerm] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize] = useState(15);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Bulk Selection State
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkApproveModal, setBulkApproveModal] = useState({ show: false, note: '' });

  // Modal State
  const [approveModal, setApproveModal] = useState({ show: false, item: null, note: '' });
  const [rejectModal, setRejectModal] = useState({ show: false, item: null, reason: '' });
  const [detailModal, setDetailModal] = useState({ show: false, item: null });
  const [receiptModal, setReceiptModal] = useState({ show: false, item: null });
  const [actionLoading, setActionLoading] = useState(false);

  // Toast State
  const [toast, setToast] = useState({ show: false, message: '', type: 'success' });

  const showToast = (message, type = 'success') => {
    setToast({ show: true, message, type });
    setTimeout(() => setToast({ show: false, message: '', type: 'success' }), 4000);
  };

  const loadPayouts = async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const params = {
        status: statusFilter,
        search: searchTerm.trim() || undefined,
        type: activeViewTab === 'deposits' ? 'NopTien' : (activeViewTab === 'payouts' ? 'RutTien' : 'all'),
        page,
        pageSize
      };
      const res = await adminApi.getPayouts(params);
      if (res && res.success && res.data) {
        const d = res.data;
        const items = Array.isArray(d.items) ? d.items : (Array.isArray(d) ? d : []);
        setPayouts(items);
        setTotalPages(d.totalPages || 1);
        setTotalCount(d.total || items.length || 0);
        const s = d.stats || (d.data && d.data.stats);
        if (s) {
          setStats({
            totalRequests: Number(s.totalRequests) || 0,
            pendingCount: Number(s.pendingCount) || 0,
            pendingAmount: Number(s.pendingAmount) || 0,
            completedCount: Number(s.completedCount) || 0,
            completedAmount: Number(s.completedAmount) || 0,
            rejectedCount: Number(s.rejectedCount) || 0,
            undisbursedAmount: Number(s.undisbursedAmount) || 0,
            totalAvailable: Number(s.totalAvailable) || 0,
            totalEscrow: Number(s.totalEscrow) || 0,
            totalDebtAmount: Number(s.totalDebtAmount) || 0,
            debtShopsCount: Number(s.debtShopsCount) || 0,
            depositPendingCount: Number(s.depositPendingCount) || 0,
            depositPendingAmount: Number(s.depositPendingAmount) || 0,
            depositCompletedCount: Number(s.depositCompletedCount) || 0,
            depositCompletedAmount: Number(s.depositCompletedAmount) || 0
          });
        }
      } else if (res && !res.success) {
        console.warn('getPayouts API response:', res);
        showToast(res.message || 'Không thể tải danh sách giao dịch từ máy chủ', 'error');
      }
    } catch (err) {
      console.error('Lỗi tải danh sách giao dịch ví:', err);
      showToast(err.message || 'Không thể tải danh sách giao dịch', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const loadShopsBalance = async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setShopsLoading(true);

    try {
      const params = {
        search: shopsSearch.trim() || undefined,
        debtStatus: shopsDebtFilter !== 'all' ? shopsDebtFilter : undefined,
        page: shopsPage,
        pageSize: 15
      };
      const res = await adminApi.getShopsBalance(params);
      if (res && res.success && res.data) {
        const d = res.data;
        const items = Array.isArray(d.items) ? d.items : [];
        setShopsList(items);
        setShopsTotalPages(d.totalPages || 1);
        setShopsTotalCount(d.total || items.length || 0);
        if (d.stats) {
          setShopsStats({
            totalShops: Number(d.stats.totalShops) || 0,
            debtShopsCount: Number(d.stats.debtShopsCount) || 0,
            totalDebtAmount: Number(d.stats.totalDebtAmount) || 0,
            positiveShopsCount: Number(d.stats.positiveShopsCount) || 0,
            totalPositiveAmount: Number(d.stats.totalPositiveAmount) || 0
          });
        }
      } else {
        showToast(res?.message || 'Không thể tải danh sách số dư Shop', 'error');
      }
    } catch (err) {
      console.error('Lỗi tải số dư ví các Shop:', err);
      showToast(err.message || 'Lỗi khi tải số dư các Shop', 'error');
    } finally {
      setShopsLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (activeViewTab === 'shops_balance') {
      loadShopsBalance();
    } else {
      loadPayouts();
    }
  }, [activeViewTab, statusFilter, page, shopsDebtFilter, shopsPage]);

  // Tự động đồng bộ số liệu thời gian thực (real-time auto sync) mà không bắt Admin bấm nút Làm mới thủ công
  useEffect(() => {
    const hasPending = (stats.pendingCount > 0 || stats.depositPendingCount > 0);
    const intervalMs = hasPending ? 4000 : 12000;

    const timer = setInterval(() => {
      // Chỉ tự refresh khi không mở bất kỳ modal nào và không đang submit
      if (
        !approveDepositModal.show &&
        !approveModal.show &&
        !rejectDepositModal.show &&
        !rejectModal.show &&
        !bulkApproveModal.show &&
        !detailModal.show &&
        !receiptModal.show &&
        !actionLoading
      ) {
        if (activeViewTab === 'shops_balance') {
          loadShopsBalance(true);
        } else {
          loadPayouts(true);
        }
      }
    }, intervalMs);

    return () => clearInterval(timer);
  }, [
    stats.pendingCount,
    stats.depositPendingCount,
    activeViewTab,
    statusFilter,
    page,
    shopsDebtFilter,
    shopsPage,
    approveDepositModal.show,
    approveModal.show,
    rejectDepositModal.show,
    rejectModal.show,
    bulkApproveModal.show,
    detailModal.show,
    receiptModal.show,
    actionLoading
  ]);

  const handleSearchSubmit = (e) => {
    e?.preventDefault();
    if (activeViewTab === 'shops_balance') {
      setShopsPage(1);
      loadShopsBalance();
    } else {
      setPage(1);
      loadPayouts();
    }
  };

  // Duyệt nộp tiền
  const handleApproveDepositConfirm = async () => {
    if (!approveDepositModal.item) return;
    const item = approveDepositModal.item;
    const depositAmt = Number(item.SoTien) || 0;
    const oldBal = Number(item.SoDuHienTaiShop) || 0;
    const newBal = oldBal + depositAmt;
    const noteText = approveDepositModal.note?.trim() || 'Admin đã nhận đủ tiền nộp từ Shop qua tài khoản ngân hàng';

    setActionLoading(true);
    try {
      const res = await adminApi.approveDeposit(item.GiaoDichId, noteText);
      if (res?.success) {
        showToast(res.message || 'Đã xác nhận nộp tiền cho Shop thành công!', 'success');

        // 1. Cập nhật state cục bộ ngay lập tức (Optimistic Update)
        setPayouts((prev) =>
          prev.map((p) =>
            p.GiaoDichId === item.GiaoDichId
              ? {
                  ...p,
                  TrangThai: 'ThanhCong',
                  SoDuHienTaiShop: newBal,
                  SoDuSauGiaoDich: newBal,
                  GhiChu: (p.GhiChu ? p.GhiChu + ' | ' : '') + `Admin duyệt: ${noteText}`
                }
              : p
          )
        );

        // 2. Cập nhật thẻ KPI ngay tức thì (giảm pending, tăng completed, xóa nợ nếu đã bù hết)
        setStats((prev) => {
          const decPending = Math.max(0, (prev.depositPendingCount || 0) - 1);
          const decPendingAmt = Math.max(0, (prev.depositPendingAmount || 0) - depositAmt);
          const newDebtAmt = Math.max(0, (prev.totalDebtAmount || 0) - depositAmt);
          const newDebtShops = (oldBal < 0 && newBal >= 0) ? Math.max(0, (prev.debtShopsCount || 0) - 1) : (prev.debtShopsCount || 0);

          return {
            ...prev,
            depositPendingCount: decPending,
            depositPendingAmount: decPendingAmt,
            depositCompletedCount: (prev.depositCompletedCount || 0) + 1,
            depositCompletedAmount: (prev.depositCompletedAmount || 0) + depositAmt,
            totalDebtAmount: newDebtAmt,
            debtShopsCount: newDebtShops
          };
        });

        setShopsStats((prev) => ({
          ...prev,
          totalDebtAmount: Math.max(0, (prev.totalDebtAmount || 0) - depositAmt),
          debtShopsCount: (oldBal < 0 && newBal >= 0) ? Math.max(0, (prev.debtShopsCount || 0) - 1) : (prev.debtShopsCount || 0),
          positiveShopsCount: (oldBal <= 0 && newBal > 0) ? (prev.positiveShopsCount || 0) + 1 : (prev.positiveShopsCount || 0)
        }));

        // 3. Nếu đang ở bộ lọc "Chờ duyệt nộp", tự động chuyển sang "Tất cả lệnh" để giao dịch vừa duyệt vẫn hiển thị ngay trước mắt với badge "Đã Nhận Đủ Tiền" và nút "Chi tiết"
        if (statusFilter === 'DangXuLy') {
          setStatusFilter('all');
        }

        setApproveDepositModal({ show: false, item: null, note: '' });

        // 4. Đồng bộ 2 chiều ngầm từ CSDL
        await Promise.all([loadPayouts(true), loadShopsBalance(true)]);
      } else {
        showToast(res?.message || 'Không thể duyệt nộp tiền', 'error');
      }
    } catch (err) {
      showToast(err.message || 'Lỗi khi duyệt nộp tiền', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  // Từ chối nộp tiền
  const handleRejectDepositConfirm = async () => {
    if (!rejectDepositModal.item) return;
    const item = rejectDepositModal.item;
    const depositAmt = Number(item.SoTien) || 0;
    const reasonText = rejectDepositModal.reason?.trim() || 'Chưa nhận được tiền vào tài khoản ngân hàng sàn';

    setActionLoading(true);
    try {
      const res = await adminApi.rejectDeposit(item.GiaoDichId, reasonText);
      if (res?.success) {
        showToast(res.message || 'Đã từ chối xác nhận nộp tiền!', 'success');

        // Optimistic update
        setPayouts((prev) =>
          prev.map((p) =>
            p.GiaoDichId === item.GiaoDichId
              ? {
                  ...p,
                  TrangThai: 'TuChoi',
                  GhiChu: (p.GhiChu ? p.GhiChu + ' | ' : '') + `Admin từ chối: ${reasonText}`
                }
              : p
          )
        );

        setStats((prev) => ({
          ...prev,
          depositPendingCount: Math.max(0, (prev.depositPendingCount || 0) - 1),
          depositPendingAmount: Math.max(0, (prev.depositPendingAmount || 0) - depositAmt),
          rejectedCount: (prev.rejectedCount || 0) + 1
        }));

        if (statusFilter === 'DangXuLy') {
          setStatusFilter('all');
        }

        setRejectDepositModal({ show: false, item: null, reason: '' });
        await Promise.all([loadPayouts(true), loadShopsBalance(true)]);
      } else {
        showToast(res?.message || 'Không thể từ chối nộp tiền', 'error');
      }
    } catch (err) {
      showToast(err.message || 'Lỗi khi từ chối nộp tiền', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  // Duyệt chuyển tiền đơn lẻ (Rút tiền)
  const handleApproveConfirm = async () => {
    if (!approveModal.item) return;
    const item = approveModal.item;
    const payoutAmt = Number(item.SoTien) || 0;
    const noteText = approveModal.note?.trim() || 'Quản trị viên đã kiểm tra sao kê ngân hàng và phê duyệt chuyển khoản thành công';

    setActionLoading(true);
    try {
      const res = await adminApi.approvePayout(item.GiaoDichId, noteText);
      if (res?.success) {
        showToast(res.message || 'Phê duyệt chuyển tiền thành công!', 'success');

        // Optimistic update
        setPayouts((prev) =>
          prev.map((p) =>
            p.GiaoDichId === item.GiaoDichId
              ? {
                  ...p,
                  TrangThai: 'ThanhCong',
                  GhiChu: (p.GhiChu ? p.GhiChu + ' | ' : '') + `Admin duyệt: ${noteText}`
                }
              : p
          )
        );

        setStats((prev) => ({
          ...prev,
          pendingCount: Math.max(0, (prev.pendingCount || 0) - 1),
          pendingAmount: Math.max(0, (prev.pendingAmount || 0) - payoutAmt),
          completedCount: (prev.completedCount || 0) + 1,
          completedAmount: (prev.completedAmount || 0) + payoutAmt
        }));

        if (statusFilter === 'DangXuLy') {
          setStatusFilter('all');
        }

        setApproveModal({ show: false, item: null, note: '' });
        setSelectedIds((prev) => prev.filter((id) => id !== item.GiaoDichId));
        await Promise.all([loadPayouts(true), loadShopsBalance(true)]);
      } else {
        showToast(res?.message || 'Không thể duyệt yêu cầu rút tiền', 'error');
      }
    } catch (err) {
      showToast(err.message || 'Lỗi hệ thống khi duyệt yêu cầu', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  // Phê duyệt giải ngân hàng loạt
  const handleBulkApproveConfirm = async () => {
    if (selectedIds.length === 0) return;
    setActionLoading(true);
    try {
      const res = await adminApi.bulkApprovePayouts({
        transactionIds: selectedIds,
        note: bulkApproveModal.note
      });
      if (res?.success) {
        showToast(
          res.message || `Đã phê duyệt giải ngân thành công ${selectedIds.length} lệnh rút tiền!`,
          'success'
        );

        // Optimistic update for all selected items
        setPayouts((prev) =>
          prev.map((p) =>
            selectedIds.includes(p.GiaoDichId)
              ? {
                  ...p,
                  TrangThai: 'ThanhCong',
                  GhiChu: (p.GhiChu ? p.GhiChu + ' | ' : '') + `Admin duyệt hàng loạt: ${bulkApproveModal.note || 'Duyệt Internet Banking'}`
                }
              : p
          )
        );

        setSelectedIds([]);
        setBulkApproveModal({ show: false, note: '' });

        if (statusFilter === 'DangXuLy') {
          setStatusFilter('all');
        }

        await Promise.all([loadPayouts(true), loadShopsBalance(true)]);
      } else {
        showToast(res?.message || 'Không thể phê duyệt hàng loạt các lệnh đã chọn', 'error');
      }
    } catch (err) {
      showToast(err.message || 'Lỗi hệ thống khi giải ngân hàng loạt', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  // Từ chối rút tiền & hoàn tiền vào ví
  const handleRejectConfirm = async () => {
    if (!rejectModal.item) return;
    if (!rejectModal.reason.trim()) {
      showToast('Vui lòng nhập lý do từ chối để thông báo cho Shop', 'error');
      return;
    }
    const item = rejectModal.item;
    const payoutAmt = Number(item.SoTien) || 0;
    const oldBal = Number(item.SoDuHienTaiShop) || 0;
    const newBal = oldBal + payoutAmt; // hoàn tiền lại vào ví Shop
    const reasonText = rejectModal.reason.trim();

    setActionLoading(true);
    try {
      const res = await adminApi.rejectPayout(item.GiaoDichId, reasonText);
      if (res?.success) {
        showToast(res.message || 'Đã từ chối và hoàn tiền về ví cho Shop thành công!', 'success');

        // Optimistic update
        setPayouts((prev) =>
          prev.map((p) =>
            p.GiaoDichId === item.GiaoDichId
              ? {
                  ...p,
                  TrangThai: 'TuChoi',
                  SoDuHienTaiShop: newBal,
                  GhiChu: (p.GhiChu ? p.GhiChu + ' | ' : '') + `Admin từ chối: ${reasonText}`
                }
              : p
          )
        );

        setStats((prev) => ({
          ...prev,
          pendingCount: Math.max(0, (prev.pendingCount || 0) - 1),
          pendingAmount: Math.max(0, (prev.pendingAmount || 0) - payoutAmt),
          rejectedCount: (prev.rejectedCount || 0) + 1
        }));

        if (statusFilter === 'DangXuLy') {
          setStatusFilter('all');
        }

        setRejectModal({ show: false, item: null, reason: '' });
        setSelectedIds((prev) => prev.filter((id) => id !== item.GiaoDichId));
        await Promise.all([loadPayouts(true), loadShopsBalance(true)]);
      } else {
        showToast(res?.message || 'Không thể từ chối yêu cầu rút tiền', 'error');
      }
    } catch (err) {
      showToast(err.message || 'Lỗi hệ thống khi từ chối yêu cầu', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  // Logic chọn checkbox hàng loạt (chỉ áp dụng cho Tab Rút Tiền)
  const pendingItemsOnPage = payouts.filter((p) => p.TrangThai === 'DangXuLy' && p.LoaiGiaoDich !== 'NopTien');
  const allPendingSelected =
    pendingItemsOnPage.length > 0 &&
    pendingItemsOnPage.every((p) => selectedIds.includes(p.GiaoDichId));

  const handleToggleSelectAll = () => {
    if (allPendingSelected) {
      const pendingIdsOnPage = pendingItemsOnPage.map((p) => p.GiaoDichId);
      setSelectedIds((prev) => prev.filter((id) => !pendingIdsOnPage.includes(id)));
    } else {
      const newIds = new Set([...selectedIds, ...pendingItemsOnPage.map((p) => p.GiaoDichId)]);
      setSelectedIds(Array.from(newIds));
    }
  };

  const handleToggleSelectItem = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Tính tổng tiền các lệnh được chọn
  const selectedItems = payouts.filter((p) => selectedIds.includes(p.GiaoDichId));
  const selectedTotalAmount = selectedItems.reduce(
    (sum, item) => sum + Number(item.SoTien || 0),
    0
  );

  const formatVND = (val) => {
    const num = Number(val) || 0;
    return `${num.toLocaleString('vi-VN')}đ`;
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '---';
    try {
      const d = new Date(dateStr);
      return d.toLocaleString('vi-VN', {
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

  // Xuất file đối soát ngân hàng (CSV UTF-8 BOM)
  const handleExportCsv = (onlyPendingOrSelected = false) => {
    let exportItems = payouts;
    if (onlyPendingOrSelected && selectedIds.length > 0) {
      exportItems = payouts.filter((p) => selectedIds.includes(p.GiaoDichId));
    } else if (onlyPendingOrSelected) {
      exportItems = payouts.filter((p) => p.TrangThai === 'DangXuLy');
    }

    if (exportItems.length === 0) {
      showToast('Không có dữ liệu giao dịch nào để xuất file đối soát!', 'error');
      return;
    }

    const headers = [
      'STT',
      'Mã Giao Dịch',
      'Loại Giao Dịch',
      'Thời Gian Yêu Cầu',
      'Tên Gian Hàng',
      'Tên Chủ Tài Khoản',
      'Số Điện Thoại Shop',
      'Ngân Hàng Thụ Hưởng',
      'Số Tài Khoản Nhận',
      'Số Dư Ví Hiện Tại Shop',
      'Số Tiền (VNĐ)',
      'Nội Dung Chuyển Khoản',
      'Trạng Thái',
      'Ghi Chú Đối Soát'
    ];

    const escapeCsv = (val) => {
      if (val === null || val === undefined) return '""';
      const str = String(val).replace(/"/g, '""');
      return `"${str}"`;
    };

    const rows = exportItems.map((item, idx) => {
      const isDeposit = item.LoaiGiaoDich === 'NopTien';
      const bankName =
        item.NganHangShop ||
        (item.ThongTinNganHang ? item.ThongTinNganHang.split('-')[0]?.trim() : '');
      const accNumber =
        item.SoTaiKhoanShop ||
        (item.ThongTinNganHang ? item.ThongTinNganHang.match(/\d+/)?.[0] || '' : '');
      const accHolder = item.TenChuTaiKhoanShop || item.TenChuShop || '';
      const statusText =
        item.TrangThai === 'DangXuLy'
          ? 'Chờ Duyệt'
          : item.TrangThai === 'ThanhCong'
          ? (isDeposit ? 'Đã Nhận Tiền' : 'Đã Giải Ngân')
          : 'Bị Từ Chối';

      return [
        idx + 1,
        `#${item.GiaoDichId}`,
        escapeCsv(isDeposit ? 'Shop Nộp Tiền COD' : 'Rút Tiền Về Ngân Hàng'),
        formatDate(item.NgayTao),
        escapeCsv(item.TenCuaHang),
        escapeCsv(accHolder),
        escapeCsv(item.SoDienThoaiChuShop || ''),
        escapeCsv(bankName),
        `'${accNumber}`,
        Number(item.SoDuHienTaiShop || 0),
        Number(item.SoTien || 0),
        isDeposit ? `BOOKORA NOP DH${item.GiaoDichId}` : `BOOKORA RUT DH${item.GiaoDichId}`,
        escapeCsv(statusText),
        escapeCsv(item.GhiChu || '')
      ].join(',');
    });

    const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const nowStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    link.href = url;
    link.setAttribute('download', `DoiSoat_TaiChinh_Bookora_${activeViewTab}_${nowStr}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    showToast(`Đã xuất file đối soát thành công (${exportItems.length} giao dịch)!`, 'success');
  };

  // Render Pill trạng thái
  const renderStatusBadge = (status, loaiGiaoDich = 'RutTien') => {
    const isDeposit = loaiGiaoDich === 'NopTien';
    switch (status) {
      case 'DangXuLy':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
            {isDeposit ? 'Chờ Xác Nhận Thu' : 'Chờ Quản Trị Duyệt'}
          </span>
        );
      case 'ThanhCong':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle2 size={13} className="text-emerald-600" />
            {isDeposit ? 'Đã Nhận Đủ Tiền' : 'Đã Chuyển Khoản'}
          </span>
        );
      case 'TuChoi':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
            <XCircle size={13} className="text-rose-600" />
            {isDeposit ? 'Từ Chối Nhận Tiền' : 'Bị Từ Chối (Đã hoàn tiền)'}
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">
            {status}
          </span>
        );
    }
  };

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

      {/* Header Trang - Clean Admin Design */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center font-bold">
              <Banknote className="w-5 h-5" />
            </div>
            <h1 className="text-xl font-bold text-slate-800 tracking-tight">
              Quản Lý & Duyệt Rút Tiền Seller
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-orange-100 text-orange-700">
              Quyết Toán Tài Chính & Công Nợ
            </span>
          </div>
          <p className="text-xs text-slate-500">
            Kiểm tra thông tin tài khoản ngân hàng, giám sát công nợ hoa hồng COD toàn sàn, đối soát và phê duyệt giải ngân cho các Shop.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto">
          {activeViewTab !== 'shops_balance' && (
            <button
              onClick={() => handleExportCsv(false)}
              className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl transition-all flex items-center gap-1.5 shadow-2xs hover:border-slate-300"
              title="Tải file CSV/Excel đối soát chuẩn ngân hàng (hỗ trợ tiếng Việt)"
            >
              <Download className="w-3.5 h-3.5 text-orange-500" />
              <span>Xuất file đối soát</span>
            </button>
          )}

          <button
            onClick={() => {
              if (activeViewTab === 'shops_balance') loadShopsBalance(true);
              else loadPayouts(true);
            }}
            disabled={refreshing}
            className="px-3.5 py-2 text-xs font-medium text-slate-600 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl transition-all flex items-center gap-1.5"
            title="Làm mới dữ liệu hệ thống"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {/* 3 TAB ĐIỀU HƯỚNG VIEW CHÍNH */}
      <div className="flex items-center gap-2 bg-slate-100/80 p-1.5 rounded-2xl border border-slate-200/80">
        <button
          onClick={() => {
            setActiveViewTab('payouts');
            setPage(1);
          }}
          className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
            activeViewTab === 'payouts'
              ? 'bg-white text-orange-600 shadow-sm border border-slate-200/80'
              : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
          }`}
        >
          <ArrowUpRight className="w-4 h-4" />
          <span>Lệnh Rút Tiền Seller</span>
          {stats.pendingCount > 0 && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
              {stats.pendingCount} chờ duyệt
            </span>
          )}
        </button>

        <button
          onClick={() => {
            setActiveViewTab('deposits');
            setPage(1);
          }}
          className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
            activeViewTab === 'deposits'
              ? 'bg-white text-blue-600 shadow-sm border border-slate-200/80'
              : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
          }`}
        >
          <ArrowDownLeft className="w-4 h-4" />
          <span>Shop Nộp Tiền Hoa Hồng COD</span>
          {stats.depositPendingCount > 0 && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-300 animate-pulse">
              {stats.depositPendingCount} lệnh mới
            </span>
          )}
        </button>

        <button
          onClick={() => {
            setActiveViewTab('shops_balance');
            setShopsPage(1);
          }}
          className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
            activeViewTab === 'shops_balance'
              ? 'bg-white text-indigo-700 shadow-sm border border-slate-200/80'
              : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
          }`}
        >
          <Store className="w-4 h-4" />
          <span>Số Dư Ví & Công Nợ Toàn Bộ Shop</span>
          {(Number(stats.debtShopsCount ?? shopsStats.debtShopsCount ?? 0) > 0) && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-300">
              {Number(stats.debtShopsCount ?? shopsStats.debtShopsCount ?? 0)} shop nợ sàn
            </span>
          )}
        </button>
      </div>

      {/* 6 THẺ KPI TÀI CHÍNH QUYẾT TOÁN & CÔNG NỢ */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
        {/* 1. Tổng tiền chưa giải ngân */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm relative overflow-hidden group hover:border-indigo-300 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              Tiền Chưa Giải Ngân
            </span>
            <div className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Wallet className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-2.5">
            <div className="text-xl font-black text-indigo-600 tracking-tight">
              {loading ? '---' : formatVND(stats.undisbursedAmount)}
            </div>
            <p className="mt-1 text-[11px] text-slate-500 truncate" title="Gồm ví Shop & lệnh chờ duyệt">
              Ví khả dụng + ký quỹ
            </p>
          </div>
        </div>

        {/* 2. Chờ duyệt chuyển tiền (Rút) */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm relative overflow-hidden group hover:border-amber-300 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              Chờ Duyệt Rút Tiền
            </span>
            <div className="w-7 h-7 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <Clock className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-2.5">
            <div className="text-xl font-black text-amber-600 tracking-tight">
              {loading ? '---' : formatVND(stats.pendingAmount)}
            </div>
            <p className="mt-1 text-[11px] text-slate-500 flex items-center gap-1">
              <span className="font-bold text-amber-600">{stats.pendingCount}</span> lệnh chờ duyệt
            </p>
          </div>
        </div>

        {/* 3. Chờ duyệt nộp tiền (COD) */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm relative overflow-hidden group hover:border-blue-300 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              Shop Nộp Tiền Chờ Duyệt
            </span>
            <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <ArrowDownLeft className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-2.5">
            <div className="text-xl font-black text-blue-600 tracking-tight">
              {loading ? '---' : formatVND(stats.depositPendingAmount)}
            </div>
            <p className="mt-1 text-[11px] text-slate-500 flex items-center gap-1">
              <span className="font-bold text-blue-600">{stats.depositPendingCount}</span> lệnh Shop đã nộp
            </p>
          </div>
        </div>

        {/* 4. CÔNG NỢ HOA HỒNG COD TOÀN SÀN */}
        <div className="bg-white p-4 rounded-2xl border border-rose-200 shadow-sm relative overflow-hidden group hover:border-rose-400 transition-all bg-gradient-to-br from-white to-rose-50/30">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-rose-600 uppercase tracking-wider">
              Nợ Hoa Hồng COD
            </span>
            <div className="w-7 h-7 rounded-lg bg-rose-100 text-rose-600 flex items-center justify-center">
              <ShieldAlert className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-2.5">
            <div className="text-xl font-black text-rose-600 tracking-tight">
              {loading ? '---' : formatVND(stats.totalDebtAmount ?? shopsStats.totalDebtAmount ?? 0)}
            </div>
            <p className="mt-1 text-[11px] text-rose-700 font-semibold flex items-center gap-1">
              <span>{Number(stats.debtShopsCount ?? shopsStats.debtShopsCount ?? 0)}</span> Shop đang âm số dư ví
            </p>
          </div>
        </div>

        {/* 5. Đã giải ngân thành công */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm relative overflow-hidden group hover:border-emerald-300 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              Đã Giải Ngân Xong
            </span>
            <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-2.5">
            <div className="text-xl font-black text-emerald-600 tracking-tight">
              {loading ? '---' : formatVND(stats.completedAmount)}
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              <span className="font-bold text-emerald-600">{stats.completedCount}</span> giao dịch hoàn tất
            </p>
          </div>
        </div>

        {/* 6. Từ chối / Hoàn tiền */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm relative overflow-hidden group hover:border-slate-300 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              Bị Từ Chối
            </span>
            <div className="w-7 h-7 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center">
              <XCircle className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-2.5">
            <div className="text-xl font-black text-slate-700 tracking-tight">
              {loading ? '---' : `${stats.rejectedCount} lệnh`}
            </div>
            <p className="mt-1 text-[11px] text-slate-500 truncate">Sai STK hoặc từ chối nộp</p>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* NỘI DUNG CHÍNH: THEO TAB ĐANG CHỌN                                        */}
      {/* ========================================================================= */}

      {/* ----------------- TAB 3: QUẢN LÝ SỐ DƯ VÍ TOÀN BỘ SHOP (CSDL) ---------- */}
      {activeViewTab === 'shops_balance' ? (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          {/* Header Bảng CSDL Shop */}
          <div className="p-5 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
            {/* Bộ lọc tình trạng nợ */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
              {[
                { id: 'all', label: 'Tất cả Shop', count: shopsStats.totalShops },
                { id: 'debt', label: 'Đang nợ sàn (Âm ví)', count: shopsStats.debtShopsCount, isDebt: true },
                { id: 'positive', label: 'Số dư dương', count: shopsStats.positiveShopsCount },
                { id: 'zero', label: 'Số dư 0đ' }
              ].map((tab) => {
                const active = shopsDebtFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => {
                      setShopsDebtFilter(tab.id);
                      setShopsPage(1);
                    }}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer ${
                      active
                        ? (tab.isDebt ? 'bg-rose-600 text-white shadow-sm' : 'bg-indigo-600 text-white shadow-sm')
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    <span>{tab.label}</span>
                    {tab.count !== undefined && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          active
                            ? 'bg-white/20 text-white'
                            : tab.isDebt && tab.count > 0
                            ? 'bg-rose-100 text-rose-800 border border-rose-300'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {tab.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Ô tìm kiếm Shop */}
            <form noValidate onSubmit={handleSearchSubmit} className="relative w-full md:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Tìm tên Shop, chủ Shop, SĐT, Email..."
                value={shopsSearch}
                onChange={(e) => setShopsSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-slate-700"
              />
            </form>
          </div>

          {/* Banner Cảnh Báo Nợ Sàn nếu có Shop nợ */}
          {shopsStats.debtShopsCount > 0 && (
            <div className="mx-5 mt-4 p-3.5 bg-rose-50 border border-rose-200 rounded-xl flex items-center justify-between gap-3 text-xs text-rose-800">
              <div className="flex items-center gap-2.5">
                <AlertCircle className="w-5 h-5 text-rose-600 flex-shrink-0" />
                <div>
                  <span className="font-bold">Cảnh báo công nợ hoa hồng COD:</span> Có{' '}
                  <strong>{shopsStats.debtShopsCount}</strong> Shop đang nợ tổng cộng{' '}
                  <strong className="text-rose-700 text-sm">{formatVND(shopsStats.totalDebtAmount)}</strong> phí hoa hồng từ các đơn hàng COD (Shop đã tự cầm tiền mặt từ khách).
                </div>
              </div>
              <button
                onClick={() => setShopsDebtFilter('debt')}
                className="px-3 py-1.5 bg-rose-600 text-white font-bold rounded-lg hover:bg-rose-700 transition-colors whitespace-nowrap cursor-pointer"
              >
                Lọc danh sách nợ
              </button>
            </div>
          )}

          {/* Bảng CSDL Số Dư Toàn Bộ Shop */}
          <div className="overflow-x-auto mt-2">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[11px]">
                  <th className="py-3 px-4">Gian Hàng</th>
                  <th className="py-3 px-4">Chủ Gian Hàng</th>
                  <th className="py-3 px-4">Số Dư Khả Dụng</th>
                  <th className="py-3 px-4">Ký Quỹ Đang Chờ (3 ngày)</th>
                  <th className="py-3 px-4">Tổng Doanh Thu</th>
                  <th className="py-3 px-4">Tài Khoản Ngân Hàng</th>
                  <th className="py-3 px-4">Tình Trạng Ví</th>
                  <th className="py-3 px-4 text-right">Hành Động</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {shopsLoading ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400">
                      <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-indigo-600" />
                      <p className="text-xs">Đang tải dữ liệu số dư ví toàn sàn...</p>
                    </td>
                  </tr>
                ) : shopsList.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400">
                      <Store className="w-10 h-10 mx-auto mb-2 text-slate-300 stroke-[1.5]" />
                      <p className="text-sm font-semibold text-slate-600">Không tìm thấy gian hàng nào</p>
                      <p className="text-xs text-slate-400 mt-1">
                        Thử điều chỉnh bộ lọc hoặc từ khóa tìm kiếm.
                      </p>
                    </td>
                  </tr>
                ) : (
                  shopsList.map((shop) => {
                    const balance = Number(shop.SoDuKhaDung || 0);
                    const isDebt = balance < 0;
                    const isPositive = balance > 0;

                    return (
                      <tr
                        key={shop.CuaHangId}
                        className={`transition-colors hover:bg-slate-50/80 ${
                          isDebt ? 'bg-rose-50/20' : ''
                        }`}
                      >
                        {/* Cột 1: Gian Hàng */}
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-lg bg-orange-50 border border-orange-200 text-orange-600 flex items-center justify-center font-bold text-xs flex-shrink-0">
                              {shop.LogoUrl ? (
                                <img
                                  src={shop.LogoUrl}
                                  alt={shop.TenCuaHang}
                                  className="w-full h-full object-cover rounded-lg"
                                />
                              ) : (
                                shop.TenCuaHang?.charAt(0)?.toUpperCase() || 'S'
                              )}
                            </div>
                            <div>
                              <div className="font-bold text-slate-800">{shop.TenCuaHang}</div>
                              <div className="text-[11px] text-slate-400 font-mono">
                                Shop ID: #{shop.CuaHangId}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Cột 2: Chủ Gian Hàng */}
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-slate-800">{shop.TenChuShop}</div>
                          <div className="text-[11px] text-slate-500">
                            {shop.SoDienThoaiChuShop || 'Chưa cập nhật SĐT'}
                          </div>
                          <div className="text-[10px] text-slate-400">{shop.EmailChuShop}</div>
                        </td>

                        {/* Cột 3: Số Dư Khả Dụng (CSDL) - ÂM DƯƠNG HIỆN RÕ RÀNG */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {isDebt ? (
                            <div>
                              <div className="font-black text-sm text-rose-600 tracking-tight">
                                -{formatVND(Math.abs(balance))}
                              </div>
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-300 mt-0.5">
                                <AlertCircle size={10} className="text-rose-600" />
                                Đang nợ Sàn
                              </span>
                            </div>
                          ) : isPositive ? (
                            <div>
                              <div className="font-black text-sm text-emerald-600 tracking-tight">
                                +{formatVND(balance)}
                              </div>
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 mt-0.5">
                                Sẵn sàng rút
                              </span>
                            </div>
                          ) : (
                            <div>
                              <div className="font-bold text-sm text-slate-600">0đ</div>
                              <span className="text-[10px] text-slate-400">Cân bằng</span>
                            </div>
                          )}
                        </td>

                        {/* Cột 4: Ký Quỹ Đang Chờ (3 ngày) */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="font-semibold text-slate-700">
                            {formatVND(shop.SoDuDangCho)}
                          </div>
                          <div className="text-[10px] text-slate-400">Đang giữ bảo hành</div>
                        </td>

                        {/* Cột 5: Tổng Doanh Thu */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="font-bold text-slate-800">
                            {formatVND(shop.TongDoanhThu)}
                          </div>
                          <div className="text-[10px] text-slate-400">Lũy kế toàn thời gian</div>
                        </td>

                        {/* Cột 6: Tài Khoản Ngân Hàng */}
                        <td className="py-3.5 px-4 max-w-xs">
                          {shop.SoTaiKhoanShop ? (
                            <div>
                              <div className="font-semibold text-slate-800 flex items-center gap-1">
                                <Building2 size={12} className="text-slate-400 flex-shrink-0" />
                                <span className="truncate">{shop.NganHangShop}</span>
                              </div>
                              <div className="text-[11px] font-mono text-blue-700 font-semibold">
                                {shop.SoTaiKhoanShop}
                              </div>
                              <div className="text-[10px] text-slate-500">
                                {shop.TenChuTaiKhoanShop || shop.TenChuShop}
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-400 italic text-[11px]">Chưa liên kết</span>
                          )}
                        </td>

                        {/* Cột 7: Tình Trạng Ví */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {isDebt ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
                              <ShieldAlert size={12} className="text-rose-600" />
                              Cần thu hồi nợ
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <ShieldCheck size={12} className="text-emerald-600" />
                              Bình thường
                            </span>
                          )}
                        </td>

                        {/* Cột 8: Hành Động */}
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <button
                            onClick={() => {
                              setSearchTerm(shop.TenCuaHang);
                              setActiveViewTab('payouts');
                            }}
                            className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-orange-50 hover:text-orange-600 border border-slate-200 transition-all flex items-center gap-1 ml-auto cursor-pointer"
                            title="Xem lịch sử các lệnh rút/nộp tiền của Shop này"
                          >
                            <Eye size={12} />
                            <span>Lịch sử GD</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Phân Trang Shop */}
          {shopsTotalPages > 1 && (
            <div className="p-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <div>
                Hiển thị trang <span className="font-bold text-slate-700">{shopsPage}</span> / {shopsTotalPages} (Tổng{' '}
                <span className="font-bold text-slate-700">{shopsTotalCount}</span> gian hàng)
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setShopsPage((p) => Math.max(1, p - 1))}
                  disabled={shopsPage <= 1}
                  className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40"
                >
                  <ChevronLeft size={14} />
                </button>
                {Array.from({ length: shopsTotalPages }, (_, i) => i + 1)
                  .slice(Math.max(0, shopsPage - 3), shopsPage + 2)
                  .map((p) => (
                    <button
                      key={p}
                      onClick={() => setShopsPage(p)}
                      className={`w-7 h-7 rounded-lg font-semibold ${
                        p === shopsPage ? 'bg-indigo-600 text-white' : 'hover:bg-slate-100 text-slate-600'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                <button
                  onClick={() => setShopsPage((p) => Math.min(shopsTotalPages, p + 1))}
                  disabled={shopsPage >= shopsTotalPages}
                  className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* ----------------- TAB 1 & TAB 2: LỆNH RÚT TIỀN HOẶC SHOP NỘP TIỀN COD ---------- */
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          {/* Thanh công cụ: Tìm kiếm & Filter Pill Tabs */}
          <div className="p-5 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
            {/* Pill Tabs Trạng Thái */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
              {[
                { id: 'all', label: 'Tất cả lệnh' },
                {
                  id: 'DangXuLy',
                  label: activeViewTab === 'deposits' ? 'Chờ duyệt nộp' : 'Chờ duyệt giải ngân',
                  count: activeViewTab === 'deposits' ? stats.depositPendingCount : stats.pendingCount,
                  isPending: true
                },
                {
                  id: 'ThanhCong',
                  label: activeViewTab === 'deposits' ? 'Đã nhận tiền' : 'Đã chuyển tiền',
                  count: activeViewTab === 'deposits' ? stats.depositCompletedCount : stats.completedCount
                },
                { id: 'TuChoi', label: 'Bị từ chối' }
              ].map((tab) => {
                const active = statusFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => {
                      setStatusFilter(tab.id);
                      setPage(1);
                    }}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer ${
                      active
                        ? (activeViewTab === 'deposits' ? 'bg-blue-600 text-white shadow-sm' : 'bg-orange-500 text-white shadow-sm')
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    <span>{tab.label}</span>
                    {tab.count !== undefined && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          active
                            ? 'bg-white/20 text-white'
                            : tab.isPending && tab.count > 0
                            ? 'bg-amber-100 text-amber-800 border border-amber-200'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {tab.isPending && tab.count > 0 && (
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-500 inline-block mr-1 animate-pulse" />
                        )}
                        {tab.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Ô Tìm Kiếm */}
            <form noValidate onSubmit={handleSearchSubmit} className="relative w-full md:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Tìm theo Shop, STK, người nhận..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-all text-slate-700"
              />
            </form>
          </div>

          {/* BANNER THAO TÁC HÀNG LOẠT (CHỈ CHO TAB RÚT TIỀN) */}
          {activeViewTab === 'payouts' && selectedIds.length > 0 && (
            <div className="mx-5 mt-4 p-3.5 bg-gradient-to-r from-orange-50 via-amber-50 to-orange-50 rounded-xl border border-orange-200 flex flex-wrap items-center justify-between gap-3 animate-in fade-in slide-in-from-top-2">
              <div className="flex items-center gap-2.5 text-xs">
                <span className="w-7 h-7 rounded-lg bg-orange-500 text-white flex items-center justify-center font-bold text-xs shadow-xs">
                  {selectedIds.length}
                </span>
                <div>
                  <p className="font-bold text-slate-800">
                    Đã chọn {selectedIds.length} lệnh chờ duyệt giải ngân
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Tổng số tiền giải ngân: <strong className="text-emerald-700 font-bold">{formatVND(selectedTotalAmount)}</strong>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 text-xs">
                <button
                  onClick={() => setSelectedIds([])}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 font-medium transition-colors cursor-pointer"
                >
                  Hủy chọn
                </button>
                <button
                  onClick={() => handleExportCsv(true)}
                  className="px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-100/70 hover:bg-amber-200 text-amber-900 font-bold flex items-center gap-1 transition-colors cursor-pointer"
                  title="Tải file đối soát chỉ cho các lệnh đang chọn"
                >
                  <Download size={13} />
                  <span>Xuất file đối soát ({selectedIds.length})</span>
                </button>
                <button
                  onClick={() =>
                    setBulkApproveModal({
                      show: true,
                      note: `Phê duyệt giải ngân hàng loạt ${selectedIds.length} lệnh qua Internet Banking`
                    })
                  }
                  className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1.5 shadow-sm shadow-emerald-600/20 transition-all cursor-pointer"
                >
                  <CheckCircle2 size={14} />
                  <span>Phê Duyệt Giải Ngân Hàng Loạt ({selectedIds.length})</span>
                </button>
              </div>
            </div>
          )}

          {/* Bảng Dữ Liệu Rút Tiền / Nộp Tiền */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[11px]">
                  {/* Checkbox Chỉ Hiện Ở Tab Rút Tiền */}
                  {activeViewTab === 'payouts' && (
                    <th className="py-3 px-3 w-10 text-center">
                      <input
                        type="checkbox"
                        checked={allPendingSelected}
                        onChange={handleToggleSelectAll}
                        disabled={pendingItemsOnPage.length === 0}
                        className="w-4 h-4 rounded border-slate-300 text-orange-500 focus:ring-orange-400 cursor-pointer disabled:opacity-40"
                        title={
                          pendingItemsOnPage.length === 0
                            ? 'Không có lệnh chờ duyệt nào trên trang này'
                            : 'Chọn tất cả lệnh chờ duyệt'
                        }
                      />
                    </th>
                  )}
                  <th className="py-3 px-3">Mã GD & Ngày tạo</th>
                  <th className="py-3 px-4">Gian Hàng (Seller)</th>
                  <th className="py-3 px-4">Số Dư Ví Hiện Tại Của Shop</th>
                  <th className="py-3 px-4">{activeViewTab === 'deposits' ? 'Số Tiền Shop Nộp' : 'Số Tiền Yêu Cầu Rút'}</th>
                  <th className="py-3 px-4">{activeViewTab === 'deposits' ? 'Hình Thức Nộp' : 'Tài Khoản Ngân Hàng Nhận'}</th>
                  <th className="py-3 px-4">Trạng Thái</th>
                  <th className="py-3 px-4 text-right">Thao Tác Quản Trị</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={activeViewTab === 'payouts' ? 8 : 7} className="py-12 text-center text-slate-400">
                      <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-orange-500" />
                      <p className="text-xs">Đang tải danh sách giao dịch ví...</p>
                    </td>
                  </tr>
                ) : payouts.length === 0 ? (
                  <tr>
                    <td colSpan={activeViewTab === 'payouts' ? 8 : 7} className="py-12 text-center text-slate-400">
                      <Banknote className="w-10 h-10 mx-auto mb-2 text-slate-300 stroke-[1.5]" />
                      <p className="text-sm font-semibold text-slate-600">
                        {activeViewTab === 'deposits'
                          ? 'Chưa có yêu cầu nộp tiền hoa hồng nào'
                          : 'Không tìm thấy yêu cầu rút tiền nào'}
                      </p>
                      <p className="text-xs text-slate-400 mt-1">
                        {statusFilter !== 'all'
                          ? 'Thử chuyển sang tab trạng thái khác hoặc xóa từ khóa tìm kiếm.'
                          : 'Các yêu cầu giao dịch tài chính từ Seller sẽ hiển thị tại đây.'}
                      </p>
                    </td>
                  </tr>
                ) : (
                  payouts.map((item) => {
                    const isPending = item.TrangThai === 'DangXuLy';
                    const isSelected = selectedIds.includes(item.GiaoDichId);
                    const isDeposit = item.LoaiGiaoDich === 'NopTien';
                    const shopBalance = Number(item.SoDuHienTaiShop || 0);
                    const isShopDebt = shopBalance < 0;

                    return (
                      <tr
                        key={item.GiaoDichId}
                        className={`transition-colors group ${
                          isSelected ? 'bg-orange-50/40' : 'hover:bg-slate-50/70'
                        } ${isDeposit ? 'bg-blue-50/15' : ''}`}
                      >
                        {/* Checkbox (Chỉ Tab Rút) */}
                        {activeViewTab === 'payouts' && (
                          <td className="py-3.5 px-3 text-center">
                            {isPending && !isDeposit ? (
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => handleToggleSelectItem(item.GiaoDichId)}
                                className="w-4 h-4 rounded border-slate-300 text-orange-500 focus:ring-orange-400 cursor-pointer"
                              />
                            ) : (
                              <span className="w-4 h-4 inline-block text-slate-300 text-center font-mono text-[10px]">
                                —
                              </span>
                            )}
                          </td>
                        )}

                        {/* Cột 1: Mã GD & Ngày tạo */}
                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <div className="flex items-center gap-1.5 font-mono font-bold text-slate-800">
                            <span>#{item.GiaoDichId}</span>
                            {isDeposit && (
                              <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-blue-100 text-blue-800 border border-blue-200">
                                Nộp Tiền
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {formatDate(item.NgayTao)}
                          </div>
                        </td>

                        {/* Cột 2: Gian Hàng */}
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-lg bg-orange-50 border border-orange-200 text-orange-600 flex items-center justify-center font-bold text-xs flex-shrink-0">
                              {item.LogoUrl ? (
                                <img
                                  src={item.LogoUrl}
                                  alt={item.TenCuaHang}
                                  className="w-full h-full object-cover rounded-lg"
                                />
                              ) : (
                                item.TenCuaHang?.charAt(0)?.toUpperCase() || 'S'
                              )}
                            </div>
                            <div>
                              <div className="font-bold text-slate-800 hover:text-orange-600 transition-colors">
                                {item.TenCuaHang}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                Chủ shop: <span className="text-slate-700">{item.TenChuShop}</span>
                                {item.SoDienThoaiChuShop ? ` • ${item.SoDienThoaiChuShop}` : ''}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Cột 3: SỐ DƯ VÍ HIỆN TẠI CỦA SHOP (CSDL THỰC TẾ) */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {isShopDebt ? (
                            <div>
                              <div className="font-bold text-xs text-rose-600 flex items-center gap-1">
                                <AlertCircle size={12} className="text-rose-500 flex-shrink-0" />
                                <span>Đang nợ: -{formatVND(Math.abs(shopBalance))}</span>
                              </div>
                              <div className="text-[10px] text-slate-400 mt-0.5">
                                Ký quỹ 3 ngày: {formatVND(item.SoDuDangChoShop || 0)}
                              </div>
                            </div>
                          ) : (
                            <div>
                              <div className="font-bold text-xs text-emerald-700">
                                +{formatVND(shopBalance)}
                              </div>
                              <div className="text-[10px] text-slate-400 mt-0.5">
                                Ký quỹ 3 ngày: {formatVND(item.SoDuDangChoShop || 0)}
                              </div>
                            </div>
                          )}
                        </td>

                        {/* Cột 4: Số Tiền */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {isDeposit ? (
                            <div>
                              <div className="font-black text-sm text-blue-700 tracking-tight">
                                +{formatVND(item.SoTien)}
                              </div>
                              <span className="text-[10px] font-semibold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200 inline-block mt-0.5">
                                Shop nộp hoa hồng
                              </span>
                            </div>
                          ) : (
                            <div>
                              <div className="font-black text-sm text-slate-900 tracking-tight">
                                {formatVND(item.SoTien)}
                              </div>
                              <div className="text-[10px] text-slate-500">
                                Dư ví sau GD: {formatVND(item.SoDuSauGiaoDich)}
                              </div>
                            </div>
                          )}
                        </td>

                        {/* Cột 5: Thông Tin Ngân Hàng / Phương Thức Nộp */}
                        <td className="py-3.5 px-4 max-w-xs">
                          {isDeposit ? (
                            <div>
                              <div className="font-semibold text-slate-800 flex items-center gap-1">
                                <QrCode size={13} className="text-blue-600 flex-shrink-0" />
                                <span className="truncate">Chuyển khoản VietQR vào TK Admin</span>
                              </div>
                              {item.GhiChu && (
                                <div className="text-[11px] text-slate-500 truncate mt-0.5" title={item.GhiChu}>
                                  Shop ghi chú: {item.GhiChu}
                                </div>
                              )}
                            </div>
                          ) : (
                            <div>
                              <div className="font-semibold text-slate-800 flex items-center gap-1">
                                <Building2 size={13} className="text-slate-400 flex-shrink-0" />
                                <span className="truncate">{item.ThongTinNganHang || 'Chưa cung cấp STK'}</span>
                              </div>
                              {item.GhiChu && (
                                <div className="text-[11px] text-slate-500 truncate mt-0.5" title={item.GhiChu}>
                                  Ghi chú: {item.GhiChu}
                                </div>
                              )}
                            </div>
                          )}
                        </td>

                        {/* Cột 6: Trạng Thái */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {renderStatusBadge(item.TrangThai, item.LoaiGiaoDich)}
                        </td>

                        {/* Cột 7: Thao Tác Quản Trị */}
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            {/* Nút In phiếu chi / biên lai */}
                            <button
                              onClick={() => setReceiptModal({ show: true, item })}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 border border-slate-200 transition-all cursor-pointer shadow-2xs"
                              title="In Biên lai đối soát / Phiếu điện tử"
                            >
                              <Printer size={13} className="text-orange-500" />
                            </button>

                            {/* Xử lý cho Shop Nộp tiền COD */}
                            {isDeposit ? (
                              isPending ? (
                                <>
                                  <button
                                    onClick={() =>
                                      setApproveDepositModal({
                                        show: true,
                                        item,
                                        note: 'Admin đã nhận đủ tiền nộp từ Shop qua tài khoản ngân hàng'
                                      })
                                    }
                                    className="px-3 py-1.5 rounded-lg text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white shadow-sm shadow-blue-600/20 transition-all flex items-center gap-1 cursor-pointer"
                                    title="Xác nhận đã nhận được tiền từ Shop"
                                  >
                                    <Check size={13} className="stroke-[2.5]" />
                                    <span>Duyệt nộp</span>
                                  </button>
                                  <button
                                    onClick={() =>
                                      setRejectDepositModal({
                                        show: true,
                                        item,
                                        reason: 'Chưa nhận được tiền vào tài khoản Admin hoặc sai nội dung chuyển khoản'
                                      })
                                    }
                                    className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-rose-300 text-rose-600 hover:bg-rose-50 transition-all flex items-center gap-1 cursor-pointer"
                                    title="Từ chối lệnh nộp tiền"
                                  >
                                    <X size={13} className="stroke-[2.5]" />
                                    <span>Từ chối</span>
                                  </button>
                                </>
                              ) : (
                                <button
                                  onClick={() => setDetailModal({ show: true, item })}
                                  className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-600 transition-all flex items-center gap-1 cursor-pointer"
                                  title="Xem chi tiết giao dịch"
                                >
                                  <Eye size={13} />
                                  <span>Chi tiết</span>
                                </button>
                              )
                            ) : (
                              /* Xử lý cho Lệnh Rút Tiền Seller */
                              isPending ? (
                                <>
                                  <button
                                    onClick={() =>
                                      setApproveModal({
                                        show: true,
                                        item,
                                        note: `Đã chuyển khoản ${formatVND(item.SoTien)} thành công`
                                      })
                                    }
                                    className="px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm shadow-emerald-600/20 transition-all flex items-center gap-1 cursor-pointer"
                                    title="Phê duyệt chuyển tiền"
                                  >
                                    <Check size={13} className="stroke-[2.5]" />
                                    <span>Phê duyệt</span>
                                  </button>

                                  <button
                                    onClick={() =>
                                      setRejectModal({
                                        show: true,
                                        item,
                                        reason: 'Thông tin số tài khoản hoặc ngân hàng nhận không chính xác'
                                      })
                                    }
                                    className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-rose-300 text-rose-600 hover:bg-rose-50 transition-all flex items-center gap-1 cursor-pointer"
                                    title="Từ chối yêu cầu và tự động hoàn tiền về ví Shop"
                                  >
                                    <X size={13} className="stroke-[2.5]" />
                                    <span>Từ chối</span>
                                  </button>
                                </>
                              ) : (
                                <button
                                  onClick={() => setDetailModal({ show: true, item })}
                                  className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-600 transition-all flex items-center gap-1 cursor-pointer"
                                  title="Xem chi tiết giao dịch"
                                >
                                  <Eye size={13} />
                                  <span>Chi tiết</span>
                                </button>
                              )
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Phân Trang Payouts / Deposits */}
          {totalPages > 1 && (
            <div className="p-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <div>
                Hiển thị trang <span className="font-bold text-slate-700">{page}</span> / {totalPages} (Tổng{' '}
                <span className="font-bold text-slate-700">{totalCount}</span> yêu cầu)
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page <= 1}
                  className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40 disabled:hover:bg-transparent"
                >
                  <ChevronLeft size={14} />
                </button>
                {Array.from({ length: totalPages }, (_, i) => i + 1)
                  .slice(Math.max(0, page - 3), page + 2)
                  .map((p) => (
                    <button
                      key={p}
                      onClick={() => setPage(p)}
                      className={`w-7 h-7 rounded-lg font-semibold ${
                        p === page
                          ? (activeViewTab === 'deposits' ? 'bg-blue-600 text-white' : 'bg-orange-500 text-white')
                          : 'hover:bg-slate-100 text-slate-600'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                <button
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page >= totalPages}
                  className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40 disabled:hover:bg-transparent"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL DUYỆT CHUYỂN TIỀN ĐƠN LẺ (RÚT TIỀN)                      */}
      {/* ============================================================== */}
      {approveModal.show && approveModal.item && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl max-w-lg w-full border border-slate-200 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-emerald-50/50">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
                  <CheckCircle2 size={18} />
                </div>
                <div>
                  <h3 className="font-bold text-slate-800 text-sm">Xác Nhận Duyệt Chuyển Tiền</h3>
                  <p className="text-[11px] text-slate-500">Mã giao dịch #{approveModal.item.GiaoDichId}</p>
                </div>
              </div>
              <button
                onClick={() => setApproveModal({ show: false, item: null, note: '' })}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 space-y-4 text-xs">
              <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-200/80 pb-2">
                  <span className="text-slate-500">Gian hàng nhận tiền:</span>
                  <span className="font-bold text-slate-800">{approveModal.item.TenCuaHang}</span>
                </div>
                <div className="flex items-center justify-between border-b border-slate-200/80 pb-2">
                  <span className="text-slate-500">Chủ tài khoản Shop:</span>
                  <span className="font-bold text-slate-800">{approveModal.item.TenChuShop}</span>
                </div>
                <div className="flex items-center justify-between border-b border-slate-200/80 pb-2">
                  <span className="text-slate-500">Thông tin tài khoản:</span>
                  <span className="font-mono font-bold text-blue-700">{approveModal.item.ThongTinNganHang}</span>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-slate-500 font-semibold">Số tiền cần chuyển:</span>
                  <span className="font-black text-base text-emerald-600">{formatVND(approveModal.item.SoTien)}</span>
                </div>
              </div>

              {/* Hướng dẫn chuyển khoản */}
              <div className="p-3.5 bg-blue-50/60 border border-blue-200/80 rounded-xl flex items-start gap-2.5">
                <QrCode className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
                <div className="text-[11px] text-blue-800 leading-relaxed">
                  <p className="font-bold">Hướng dẫn giải ngân:</p>
                  <p className="text-slate-600 mt-0.5">
                    Admin mở ứng dụng Ngân hàng, thực hiện chuyển đúng số tiền{' '}
                    <span className="font-bold text-emerald-700">{formatVND(approveModal.item.SoTien)}</span> tới số tài khoản trên với nội dung:{' '}
                    <span className="font-mono font-bold text-slate-800">BOOKORA RUT DH{approveModal.item.GiaoDichId}</span>.
                  </p>
                </div>
              </div>

              {/* Ghi chú đối soát */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Ghi chú đối soát / Mã tham chiếu sao kê:
                </label>
                <input
                  type="text"
                  value={approveModal.note}
                  onChange={(e) => setApproveModal({ ...approveModal, note: e.target.value })}
                  placeholder="Ví dụ: Đã CK qua Techcombank số FT26118001..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 text-slate-800"
                />
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-100 flex items-center justify-end gap-2 bg-slate-50/50">
              <button
                onClick={() => setApproveModal({ show: false, item: null, note: '' })}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-all cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                onClick={handleApproveConfirm}
                disabled={actionLoading}
                className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 shadow-md shadow-emerald-600/20 transition-all flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {actionLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check size={14} />}
                <span>Xác Nhận Đã Chuyển Tiền</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL DUYỆT SHOP NỘP TIỀN HOA HỒNG COD                         */}
      {/* ============================================================== */}
      {approveDepositModal.show && approveDepositModal.item && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl max-w-lg w-full border border-slate-200 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-blue-50/60">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center font-bold">
                  <ArrowDownLeft size={18} />
                </div>
                <div>
                  <h3 className="font-bold text-slate-800 text-sm">Xác Nhận Đã Nhận Tiền Shop Nộp</h3>
                  <p className="text-[11px] text-slate-500">Mã giao dịch #{approveDepositModal.item.GiaoDichId}</p>
                </div>
              </div>
              <button
                onClick={() => setApproveDepositModal({ show: false, item: null, note: '' })}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 space-y-4 text-xs">
              <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between border-b border-slate-200/80 pb-2">
                  <span className="text-slate-500">Gian hàng nộp tiền:</span>
                  <span className="font-bold text-slate-800">{approveDepositModal.item.TenCuaHang}</span>
                </div>
                <div className="flex items-center justify-between border-b border-slate-200/80 pb-2">
                  <span className="text-slate-500">Chủ Shop / SĐT:</span>
                  <span className="font-semibold text-slate-700">
                    {approveDepositModal.item.TenChuShop} ({approveDepositModal.item.SoDienThoaiChuShop || '---'})
                  </span>
                </div>
                <div className="flex items-center justify-between border-b border-slate-200/80 pb-2">
                  <span className="text-slate-500">Số dư ví Shop hiện tại:</span>
                  <span className={`font-bold ${Number(approveDepositModal.item.SoDuHienTaiShop) < 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                    {Number(approveDepositModal.item.SoDuHienTaiShop) < 0
                      ? `Đang nợ: -${formatVND(Math.abs(approveDepositModal.item.SoDuHienTaiShop))}`
                      : formatVND(approveDepositModal.item.SoDuHienTaiShop)}
                  </span>
                </div>
                <div className="flex items-center justify-between border-b border-slate-200/80 pb-2">
                  <span className="text-slate-500 font-semibold">Số tiền Shop nộp:</span>
                  <span className="font-black text-base text-blue-700">
                    +{formatVND(approveDepositModal.item.SoTien)}
                  </span>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-slate-500 font-semibold">Dự kiến số dư sau khi duyệt:</span>
                  <span className="font-black text-sm text-emerald-700">
                    {formatVND((Number(approveDepositModal.item.SoDuHienTaiShop) || 0) + Number(approveDepositModal.item.SoTien || 0))}
                  </span>
                </div>
              </div>

              {approveDepositModal.item.GhiChu && (
                <div className="p-3 bg-slate-100 rounded-xl text-slate-600 text-[11px]">
                  <span className="font-semibold text-slate-800">Ghi chú từ Shop:</span> {approveDepositModal.item.GhiChu}
                </div>
              )}

              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 text-[11px] flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                <span>
                  Admin hãy kiểm tra tài khoản ngân hàng của Sàn để xác nhận đã nhận được khoản chuyển khoản{' '}
                  <strong>{formatVND(approveDepositModal.item.SoTien)}</strong> trước khi bấm duyệt.
                </span>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Ghi chú xác nhận thu tiền (Lưu vết đối soát):
                </label>
                <input
                  type="text"
                  value={approveDepositModal.note}
                  onChange={(e) => setApproveDepositModal({ ...approveDepositModal, note: e.target.value })}
                  placeholder="Ví dụ: Đã nhận tiền qua Vietcombank lúc 14:30..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800"
                />
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-slate-100 flex items-center justify-end gap-2 bg-slate-50/50">
              <button
                onClick={() => setApproveDepositModal({ show: false, item: null, note: '' })}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-all cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                onClick={handleApproveDepositConfirm}
                disabled={actionLoading}
                className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 shadow-md shadow-blue-600/20 transition-all flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {actionLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check size={14} />}
                <span>Xác Nhận Đã Nhận Đủ Tiền</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL TỪ CHỐI SHOP NỘP TIỀN                                     */}
      {/* ============================================================== */}
      {rejectDepositModal.show && rejectDepositModal.item && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl max-w-lg w-full border border-slate-200 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-rose-50/50">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-rose-100 text-rose-700 flex items-center justify-center font-bold">
                  <XCircle size={18} />
                </div>
                <div>
                  <h3 className="font-bold text-slate-800 text-sm">Từ Chối Lệnh Nộp Tiền</h3>
                  <p className="text-[11px] text-slate-500">Mã giao dịch #{rejectDepositModal.item.GiaoDichId}</p>
                </div>
              </div>
              <button
                onClick={() => setRejectDepositModal({ show: false, item: null, reason: '' })}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 space-y-4 text-xs">
              <div className="bg-rose-50/60 p-3.5 rounded-xl border border-rose-200 text-rose-800 leading-relaxed">
                <div className="font-bold flex items-center gap-1.5">
                  <AlertCircle size={14} />
                  <span>Lưu ý khi từ chối:</span>
                </div>
                <p className="mt-1 text-slate-600">
                  Lệnh nộp tiền này sẽ chuyển sang trạng thái <strong>Bị từ chối</strong>. Số dư ví Shop{' '}
                  <span className="font-bold text-slate-800">'{rejectDepositModal.item.TenCuaHang}'</span> sẽ giữ nguyên (tiếp tục ghi nhận công nợ nếu Shop đang âm ví).
                </p>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Lý do từ chối (Gửi thông báo tới Shop) <span className="text-rose-500">*</span>:
                </label>
                <textarea
                  rows={3}
                  value={rejectDepositModal.reason}
                  onChange={(e) => setRejectDepositModal({ ...rejectDepositModal, reason: e.target.value })}
                  placeholder="Nhập lý do cụ thể..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 text-slate-800"
                />
              </div>

              <div className="text-[11px] text-slate-400">
                Gợi ý nhanh:
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {[
                    'Chưa nhận được tiền vào tài khoản ngân hàng sàn',
                    'Số tiền chuyển khoản không khớp với số tiền đã tạo lệnh',
                    'Sai nội dung chuyển khoản, không thể đối soát',
                    'Ảnh chụp hóa đơn/biên lai chuyển khoản không hợp lệ'
                  ].map((preset, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setRejectDepositModal({ ...rejectDepositModal, reason: preset })}
                      className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-[10px] cursor-pointer"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-slate-100 flex items-center justify-end gap-2 bg-slate-50/50">
              <button
                onClick={() => setRejectDepositModal({ show: false, item: null, reason: '' })}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-all cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                onClick={handleRejectDepositConfirm}
                disabled={actionLoading}
                className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 shadow-md shadow-rose-600/20 transition-all flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {actionLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <X size={14} />}
                <span>Xác Nhận Từ Chối</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL PHÊ DUYỆT GIẢI NGÂN HÀNG LOẠT (BULK APPROVE PAYOUTS)     */}
      {/* ============================================================== */}
      {bulkApproveModal.show && selectedIds.length > 0 && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl max-w-xl w-full border border-slate-200 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-emerald-50 via-teal-50 to-emerald-50">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-bold">
                  <CheckCheck size={20} />
                </div>
                <div>
                  <h3 className="font-bold text-slate-800 text-sm">
                    Phê Duyệt Giải Ngân Hàng Loạt
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Đang chọn <span className="font-bold text-emerald-700">{selectedIds.length}</span> lệnh rút tiền
                  </p>
                </div>
              </div>
              <button
                onClick={() => setBulkApproveModal({ show: false, note: '' })}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                <div>
                  <span className="text-slate-500 text-[11px]">Tổng số lệnh giải ngân:</span>
                  <div className="text-lg font-black text-slate-800 mt-0.5">
                    {selectedIds.length} yêu cầu
                  </div>
                </div>
                <div>
                  <span className="text-slate-500 text-[11px]">Tổng tiền giải ngân:</span>
                  <div className="text-lg font-black text-emerald-600 mt-0.5">
                    {formatVND(selectedTotalAmount)}
                  </div>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">
                  Chi tiết danh sách Shop nhận giải ngân:
                </label>
                <div className="max-h-48 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100 bg-white">
                  {selectedItems.map((it) => (
                    <div key={it.GiaoDichId} className="p-2.5 flex items-center justify-between text-xs">
                      <div>
                        <div className="font-bold text-slate-800 flex items-center gap-1.5">
                          <span className="font-mono text-blue-600">#{it.GiaoDichId}</span>
                          <span>•</span>
                          <span>{it.TenCuaHang}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {it.ThongTinNganHang}
                        </div>
                      </div>
                      <div className="text-right font-black text-emerald-600">
                        {formatVND(it.SoTien)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Ghi chú đối soát sao kê ngân hàng chung:
                </label>
                <input
                  type="text"
                  value={bulkApproveModal.note}
                  onChange={(e) => setBulkApproveModal({ ...bulkApproveModal, note: e.target.value })}
                  placeholder="Ví dụ: Phê duyệt giải ngân lô thanh toán MB Bank..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 text-slate-800"
                />
              </div>

              <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-amber-800 text-[11px] flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                <span>
                  Hệ thống sẽ cập nhật trạng thái của toàn bộ <strong>{selectedIds.length}</strong> lệnh trên sang <strong>"Đã chuyển tiền"</strong>, đồng thời tự động gửi thông báo xác nhận thành công tới từng Seller.
                </span>
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-slate-100 flex items-center justify-end gap-2 bg-slate-50/50">
              <button
                onClick={() => setBulkApproveModal({ show: false, note: '' })}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-all cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                onClick={handleBulkApproveConfirm}
                disabled={actionLoading}
                className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 shadow-md shadow-emerald-600/20 transition-all flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {actionLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CheckCheck size={16} />}
                <span>Xác Nhận Giải Ngân {selectedIds.length} Lệnh</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL TỪ CHỐI RÚT TIỀN (REJECT & REFUND)                        */}
      {/* ============================================================== */}
      {rejectModal.show && rejectModal.item && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl max-w-lg w-full border border-slate-200 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-rose-50/50">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-rose-100 text-rose-700 flex items-center justify-center font-bold">
                  <XCircle size={18} />
                </div>
                <div>
                  <h3 className="font-bold text-slate-800 text-sm">Từ Chối Yêu Cầu Rút Tiền</h3>
                  <p className="text-[11px] text-slate-500">Mã giao dịch #{rejectModal.item.GiaoDichId}</p>
                </div>
              </div>
              <button
                onClick={() => setRejectModal({ show: false, item: null, reason: '' })}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 space-y-4 text-xs">
              <div className="bg-rose-50/60 p-3.5 rounded-xl border border-rose-200 text-rose-800 leading-relaxed">
                <div className="font-bold flex items-center gap-1.5">
                  <AlertCircle size={14} />
                  <span>Cơ chế hoàn tiền tự động:</span>
                </div>
                <p className="mt-1 text-slate-600">
                  Khi bạn bấm xác nhận từ chối, hệ thống sẽ tự động hoàn trả số tiền{' '}
                  <span className="font-black text-rose-700">{formatVND(rejectModal.item.SoTien)}</span> về lại{' '}
                  <span className="font-bold text-slate-800">Số Dư Khả Dụng</span> trong ví của Shop{' '}
                  <span className="font-bold text-slate-800">'{rejectModal.item.TenCuaHang}'</span>.
                </p>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Lý do từ chối (Gửi thông báo tới người bán) <span className="text-rose-500">*</span>:
                </label>
                <textarea
                  rows={3}
                  value={rejectModal.reason}
                  onChange={(e) => setRejectModal({ ...rejectModal, reason: e.target.value })}
                  placeholder="Nhập lý do cụ thể..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 text-slate-800"
                />
              </div>

              <div className="text-[11px] text-slate-400">
                Gợi ý nhanh:
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {[
                    'Số tài khoản ngân hàng không hợp lệ',
                    'Tên chủ tài khoản không trùng khớp',
                    'Ngân hàng báo lỗi gián đoạn hệ thống',
                    'Shop cần cập nhật lại thông tin ngân hàng'
                  ].map((preset, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setRejectModal({ ...rejectModal, reason: preset })}
                      className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-[10px] cursor-pointer"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-slate-100 flex items-center justify-end gap-2 bg-slate-50/50">
              <button
                onClick={() => setRejectModal({ show: false, item: null, reason: '' })}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-all cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                onClick={handleRejectConfirm}
                disabled={actionLoading}
                className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 shadow-md shadow-rose-600/20 transition-all flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {actionLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <X size={14} />}
                <span>Xác Nhận Từ Chối & Hoàn Tiền</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL CHI TIẾT GIAO DỊCH                                       */}
      {/* ============================================================== */}
      {detailModal.show && detailModal.item && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl max-w-lg w-full border border-slate-200 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Receipt className="w-5 h-5 text-orange-500" />
                <h3 className="font-bold text-slate-800 text-sm">
                  {detailModal.item.LoaiGiaoDich === 'NopTien'
                    ? `Chi Tiết Lệnh Nộp Tiền #${detailModal.item.GiaoDichId}`
                    : `Chi Tiết Lệnh Rút #${detailModal.item.GiaoDichId}`}
                </h3>
              </div>
              <button
                onClick={() => setDetailModal({ show: false, item: null })}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div>
                  <span className="text-slate-400">Loại giao dịch:</span>
                  <div className="font-bold text-slate-800 mt-1">
                    {detailModal.item.LoaiGiaoDich === 'NopTien' ? 'Shop Nộp Tiền COD' : 'Rút Tiền Về Ngân Hàng'}
                  </div>
                </div>
                <div>
                  <span className="text-slate-400">Trạng thái:</span>
                  <div className="mt-1">{renderStatusBadge(detailModal.item.TrangThai, detailModal.item.LoaiGiaoDich)}</div>
                </div>
                <div>
                  <span className="text-slate-400">Thời gian tạo:</span>
                  <div className="font-medium text-slate-700 mt-1">{formatDate(detailModal.item.NgayTao)}</div>
                </div>
                <div>
                  <span className="text-slate-400">Số tiền:</span>
                  <div className={`font-black text-sm mt-0.5 ${detailModal.item.LoaiGiaoDich === 'NopTien' ? 'text-blue-700' : 'text-slate-900'}`}>
                    {detailModal.item.LoaiGiaoDich === 'NopTien' ? '+' : ''}{formatVND(detailModal.item.SoTien)}
                  </div>
                </div>
                <div>
                  <span className="text-slate-400">Số dư ví Shop hiện tại:</span>
                  <div className={`font-bold mt-0.5 ${Number(detailModal.item.SoDuHienTaiShop) < 0 ? 'text-rose-600' : 'text-slate-700'}`}>
                    {Number(detailModal.item.SoDuHienTaiShop) < 0
                      ? `Đang nợ: -${formatVND(Math.abs(detailModal.item.SoDuHienTaiShop))}`
                      : formatVND(detailModal.item.SoDuHienTaiShop)}
                  </div>
                </div>
                <div>
                  <span className="text-slate-400">Ký quỹ 3 ngày:</span>
                  <div className="font-bold text-slate-700 mt-0.5">{formatVND(detailModal.item.SoDuDangChoShop || 0)}</div>
                </div>
              </div>

              <div className="border border-slate-200 rounded-xl p-3.5 space-y-2">
                <div className="font-bold text-slate-700 flex items-center gap-1.5">
                  <Building2 size={13} className="text-slate-400" />
                  <span>{detailModal.item.LoaiGiaoDich === 'NopTien' ? 'Hình thức nộp tiền:' : 'Thông tin tài khoản nhận tiền:'}</span>
                </div>
                <div className="text-slate-800 font-mono font-semibold">
                  {detailModal.item.LoaiGiaoDich === 'NopTien'
                    ? 'Chuyển khoản VietQR đến tài khoản Admin Bookora'
                    : detailModal.item.ThongTinNganHang}
                </div>
                {detailModal.item.GhiChu && (
                  <div className="text-slate-600 text-[11px] pt-1 border-t border-slate-100">
                    <span className="font-semibold text-slate-700">Ghi chú giao dịch:</span> {detailModal.item.GhiChu}
                  </div>
                )}
              </div>
            </div>

            <div className="p-4 border-t border-slate-100 flex items-center justify-between bg-slate-50/50">
              <button
                onClick={() => {
                  const it = detailModal.item;
                  setDetailModal({ show: false, item: null });
                  setReceiptModal({ show: true, item: it });
                }}
                className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs"
              >
                <Printer size={14} className="text-orange-500" />
                <span>In Biên Lai / Phiếu Chi</span>
              </button>

              <button
                onClick={() => setDetailModal({ show: false, item: null })}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-all cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL BIÊN LAI ĐỐI SOÁT & PHIẾU CHI ĐIỆN TỬ */}
      <ReceiptModal
        show={receiptModal.show}
        onClose={() => setReceiptModal({ show: false, item: null })}
        item={receiptModal.item}
      />
    </div>
  );
}
