import React, { useState, useEffect } from 'react';
import { adminApi } from '../../../services/adminApi.js';
import {
  ShieldCheck,
  Search,
  Filter,
  Calendar,
  RotateCcw,
  User,
  Activity,
  AlertTriangle,
  Clock,
  Eye,
  X,
  FileText,
  CheckCircle2,
  Lock,
  Unlock,
  Sliders,
  BellRing,
  Trash2,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  Database,
  Layers
} from 'lucide-react';

const ACTION_COLORS = {
  DUYET_SHOP: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  TU_CHOI_SHOP: 'bg-rose-50 text-rose-700 border-rose-200',
  KHOA_SHOP: 'bg-rose-50 text-rose-700 border-rose-200',
  MO_KHOA_SHOP: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  KHOA_TAI_KHOAN: 'bg-rose-50 text-rose-700 border-rose-200',
  MO_KHOA_TAI_KHOAN: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  DOI_VAI_TRO: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  DAT_LAI_MAT_KHAU: 'bg-amber-50 text-amber-700 border-amber-200',
  DUYET_SAN_PHAM: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  TU_CHOI_SAN_PHAM: 'bg-rose-50 text-rose-700 border-rose-200',
  AN_SAN_PHAM: 'bg-amber-50 text-amber-700 border-amber-200',
  CAP_NHAT_HOA_HONG: 'bg-orange-50 text-orange-700 border-orange-200',
  CAP_NHAT_CAU_HINH: 'bg-orange-50 text-orange-700 border-orange-200',
  CAP_NHAT_THANH_TOAN: 'bg-blue-50 text-blue-700 border-blue-200',
  PHAT_THONG_BAO: 'bg-blue-50 text-blue-700 border-blue-200',
  XU_LY_KHIEU_NAI: 'bg-purple-50 text-purple-700 border-purple-200',
  XOA_DANH_MUC: 'bg-rose-50 text-rose-700 border-rose-200',
  TAO_DANH_MUC: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  THUC_THI_SQL: 'bg-amber-50 text-amber-800 border-amber-200'
};

const ACTION_LABELS = {
  DUYET_SHOP: 'Duyệt Shop',
  TU_CHOI_SHOP: 'Từ chối Shop',
  KHOA_SHOP: 'Khóa gian hàng',
  MO_KHOA_SHOP: 'Mở khóa Shop',
  KHOA_TAI_KHOAN: 'Khóa tài khoản',
  MO_KHOA_TAI_KHOAN: 'Mở khóa tài khoản',
  DOI_VAI_TRO: 'Đổi vai trò',
  DAT_LAI_MAT_KHAU: 'Cấp lại mật khẩu',
  DUYET_SAN_PHAM: 'Duyệt truyện',
  TU_CHOI_SAN_PHAM: 'Từ chối truyện',
  AN_SAN_PHAM: 'Ẩn truyện',
  CAP_NHAT_HOA_HONG: 'Sửa hoa hồng sàn',
  CAP_NHAT_CAU_HINH: 'Sửa cấu hình',
  CAP_NHAT_THANH_TOAN: 'Cổng thanh toán',
  PHAT_THONG_BAO: 'Phát thông báo',
  XU_LY_KHIEU_NAI: 'Xử lý khiếu nại',
  XOA_DANH_MUC: 'Xóa thể loại',
  TAO_DANH_MUC: 'Tạo thể loại',
  THUC_THI_SQL: 'Chạy SQL Console'
};

export default function AuditLogs() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [actionsList, setActionsList] = useState([]);

  // Bộ lọc
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedAction, setSelectedAction] = useState('ALL');
  const [timeRange, setTimeRange] = useState('all'); // 'all' | 'today' | '7days' | '30days'
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [stats, setStats] = useState({
    totalLogs: 0,
    todayLogs: 0,
    sensitiveLogs: 0,
    activeAdmins: 1
  });

  // Modal xem chi tiết log
  const [selectedLog, setSelectedLog] = useState(null);

  const fetchLogs = async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      let fromDate = null;
      let toDate = null;
      const now = new Date();

      if (timeRange === 'today') {
        fromDate = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
      } else if (timeRange === '7days') {
        const d = new Date();
        d.setDate(d.getDate() - 7);
        fromDate = d.toISOString();
      } else if (timeRange === '30days') {
        const d = new Date();
        d.setDate(d.getDate() - 30);
        fromDate = d.toISOString();
      }

      const params = {
        search: searchTerm || undefined,
        action: selectedAction !== 'ALL' ? selectedAction : undefined,
        fromDate,
        toDate,
        page: currentPage,
        pageSize: 25
      };

      const res = await adminApi.getAuditLogs(params);
      if (res && res.success && res.data) {
        setLogs(Array.isArray(res.data.items) ? res.data.items : []);
        setTotalPages(res.data.totalPages || 1);
        if (res.data.stats) {
          setStats(res.data.stats);
        }
      }
    } catch (err) {
      console.error('Lỗi khi tải nhật ký hệ thống:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const fetchActions = async () => {
    try {
      const res = await adminApi.getAuditActions();
      if (res && res.success && Array.isArray(res.data)) {
        setActionsList(res.data);
      }
    } catch (err) {
      console.error('Lỗi tải danh mục hành động:', err);
    }
  };

  useEffect(() => {
    fetchActions();
  }, []);

  useEffect(() => {
    fetchLogs();
  }, [selectedAction, timeRange, currentPage]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setCurrentPage(1);
    fetchLogs();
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
        minute: '2-digit',
        second: '2-digit'
      });
    } catch {
      return dateStr;
    }
  };

  return (
    <div className="space-y-6 max-w-[1600px] mx-auto text-slate-800">
      {/* HEADER TRANG (Clean Design: Viền xám mỏng, không viền cam) */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-orange-50 text-orange-600 border border-orange-100 flex items-center justify-center font-bold shrink-0">
            <ShieldCheck size={20} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold text-slate-800">
                Nhật Ký Hoạt Động Hệ Thống (System Audit Logs)
              </h1>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                Bảo Mật &amp; Minh Bạch
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Ghi vết và giám sát toàn bộ các hành vi nhạy cảm của Quản trị viên (Khóa/Mở tài khoản, duyệt Shop, cấu hình sàn...)
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => fetchLogs(true)}
          disabled={refreshing}
          className="px-3.5 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer self-start md:self-auto shadow-2xs disabled:opacity-50"
        >
          <RotateCcw size={14} className={refreshing ? 'animate-spin text-orange-500' : 'text-slate-500'} />
          <span>Làm mới nhật ký</span>
        </button>
      </div>

      {/* 4 THẺ THỐNG KÊ HOẠT ĐỘNG */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* 1. Tổng nhật ký */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Tổng Nhật Ký Ghi Nhận
            </span>
            <div className="w-8 h-8 rounded-lg bg-orange-50 text-orange-600 flex items-center justify-center">
              <Activity size={16} />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black text-slate-800 tracking-tight">
              {stats.totalLogs.toLocaleString('vi-VN')}
            </div>
            <p className="mt-1 text-xs text-slate-500 flex items-center gap-1">
              <Clock size={13} className="text-blue-500" />
              Lưu trữ vĩnh viễn trên SQL Server
            </p>
          </div>
        </div>

        {/* 2. Thao tác hôm nay */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Thao Tác Hôm Nay
            </span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <Calendar size={16} />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black text-blue-600 tracking-tight">
              {stats.todayLogs}
            </div>
            <p className="mt-1 text-xs text-slate-500 flex items-center gap-1">
              <CheckCircle2 size={13} className="text-emerald-500" />
              Giao dịch / Thay đổi gần nhất
            </p>
          </div>
        </div>

        {/* 3. Hành động nhạy cảm (Khóa/Xóa) */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Hành Động Nhạy Cảm
            </span>
            <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
              <AlertTriangle size={16} />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black text-rose-600 tracking-tight">
              {stats.sensitiveLogs}
            </div>
            <p className="mt-1 text-xs text-slate-500 flex items-center gap-1">
              <Lock size={13} className="text-rose-500" />
              Khóa shop, khóa user, từ chối
            </p>
          </div>
        </div>

        {/* 4. Quản trị viên tham gia */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Quản Trị Viên Giám Sát
            </span>
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <User size={16} />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black text-slate-800 tracking-tight">
              {stats.activeAdmins} Admin
            </div>
            <p className="mt-1 text-xs text-slate-500 flex items-center gap-1">
              <ShieldCheck size={13} className="text-indigo-500" />
              Quyền hạn quản trị cao nhất
            </p>
          </div>
        </div>
      </div>

      {/* UNIFIED CARD: Bộ lọc & Bảng dữ liệu nhật ký */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-5">
        {/* THANH TÌM KIẾM & BỘ LỌC */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-slate-100">
          {/* Ô tìm kiếm từ khóa */}
          <form noValidate onSubmit={handleSearchSubmit} className="flex-1 max-w-md relative">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Tìm theo tên Admin, email, đối tượng, IP..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-orange-500 focus:bg-white transition"
            />
          </form>

          {/* Bộ lọc loại hành động & khoảng thời gian */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Lọc loại hành động */}
            <div className="flex items-center gap-1.5">
              <Filter size={14} className="text-slate-400" />
              <select
                value={selectedAction}
                onChange={(e) => {
                  setSelectedAction(e.target.value);
                  setCurrentPage(1);
                }}
                className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:border-orange-500 transition cursor-pointer"
              >
                <option value="ALL">-- Tất cả hành động --</option>
                {actionsList.map((act) => (
                  <option key={act.code} value={act.code}>
                    {act.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Lọc thời gian */}
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
              {[
                { id: 'all', label: 'Tất cả' },
                { id: 'today', label: 'Hôm nay' },
                { id: '7days', label: '7 ngày' },
                { id: '30days', label: '30 ngày' }
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setTimeRange(t.id);
                    setCurrentPage(1);
                  }}
                  className={`px-2.5 py-1 text-xs font-bold rounded-lg transition cursor-pointer ${
                    timeRange === t.id
                      ? 'bg-orange-500 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* BẢNG HIỂN THỊ DỮ LIỆU NHẬT KÝ (Audit Logs Table) */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                <th className="py-3 px-4">Mã Log</th>
                <th className="py-3 px-4">Thời Gian</th>
                <th className="py-3 px-4">Quản Trị Viên</th>
                <th className="py-3 px-4">Hành Động</th>
                <th className="py-3 px-4">Đối Tượng Tác Động</th>
                <th className="py-3 px-4">Địa Chỉ IP</th>
                <th className="py-3 px-4">Chi Tiết / Ghi Chú</th>
                <th className="py-3 px-4 text-center">Thao Tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan="8" className="py-12 text-center text-slate-400">
                    <Activity size={24} className="animate-spin mx-auto text-orange-500 mb-2" />
                    <span>Đang nạp nhật ký hệ thống...</span>
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan="8" className="py-12 text-center text-slate-400">
                    <FileText size={32} className="mx-auto text-slate-300 mb-2" />
                    <p className="font-semibold text-slate-600 text-sm">Chưa có bản ghi nhật ký phù hợp</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {searchTerm ? 'Không tìm thấy kết quả khớp với bộ lọc' : 'Mọi thao tác quản trị sẽ được tự động lưu vết tại đây'}
                    </p>
                  </td>
                </tr>
              ) : (
                logs.map((log) => {
                  const id = log.LogId || log.logId;
                  const adminName = log.AdminName || log.adminName || 'Admin Sàn';
                  const adminEmail = log.AdminEmail || log.adminEmail || 'admin@bookora.vn';
                  const actionCode = log.HanhDong || log.hanhDong || '';
                  const target = log.DoiTuongTacDong || log.doiTuongTacDong || '---';
                  const details = log.ChiTietThayDoi || log.chiTietThayDoi || '---';
                  const ip = log.IpAddress || log.ipAddress || '127.0.0.1';
                  const date = log.NgayTao || log.ngayTao;

                  const badgeCls = ACTION_COLORS[actionCode] || 'bg-slate-100 text-slate-700 border-slate-200';
                  const actionLabel = ACTION_LABELS[actionCode] || actionCode;

                  return (
                    <tr key={id} className="hover:bg-slate-50/60 transition-colors">
                      {/* 1. Mã Log */}
                      <td className="py-3 px-4 font-mono font-bold text-orange-600 whitespace-nowrap">
                        #LOG-{String(id).padStart(4, '0')}
                      </td>

                      {/* 2. Thời Gian */}
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                        {formatDate(date)}
                      </td>

                      {/* 3. Quản Trị Viên (Avatar + Tên) */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2 min-w-[150px]">
                          <div className="w-6 h-6 rounded-full bg-orange-100 text-orange-700 font-bold flex items-center justify-center text-[10px] shrink-0">
                            {adminName.charAt(0).toUpperCase()}
                          </div>
                          <div className="truncate">
                            <span className="font-bold text-slate-800 block truncate" title={adminName}>
                              {adminName}
                            </span>
                            <span className="text-[10px] text-slate-400 block truncate" title={adminEmail}>
                              {adminEmail}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* 4. Hành Động (Badge màu) */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${badgeCls}`}>
                          {actionLabel}
                        </span>
                      </td>

                      {/* 5. Đối Tượng Tác Động */}
                      <td className="py-3 px-4 max-w-[180px] truncate font-medium text-slate-700" title={target}>
                        {target}
                      </td>

                      {/* 6. Địa Chỉ IP */}
                      <td className="py-3 px-4 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                        {ip}
                      </td>

                      {/* 7. Chi Tiết / Ghi Chú */}
                      <td className="py-3 px-4 max-w-[240px] truncate text-slate-500" title={details}>
                        {details}
                      </td>

                      {/* 8. Thao tác xem chi tiết */}
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setSelectedLog(log)}
                          className="px-2.5 py-1 text-[11px] font-bold text-orange-600 bg-orange-50 hover:bg-orange-100 rounded-lg transition cursor-pointer"
                        >
                          Xem chi tiết
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* PHÂN TRANG (Pagination) */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between pt-4 border-t border-slate-100 text-xs">
            <span className="text-slate-500">
              Trang <strong className="text-slate-800">{currentPage}</strong> / {totalPages}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage <= 1}
                className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 transition cursor-pointer"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage >= totalPages}
                className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 transition cursor-pointer"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* MODAL XEM CHI TIẾT NHẬT KÝ */}
      {selectedLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl max-w-lg w-full border border-slate-200 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-orange-50 text-orange-600 border border-orange-100 flex items-center justify-center font-bold">
                  <ShieldCheck size={16} />
                </div>
                <div>
                  <h3 className="font-bold text-slate-800 text-sm">
                    Chi Tiết Nhật Ký Hoạt Động
                  </h3>
                  <p className="text-[11px] text-slate-400 font-mono">
                    #LOG-{String(selectedLog.LogId || selectedLog.logId).padStart(4, '0')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition"
              >
                <X size={15} />
              </button>
            </div>

            <div className="p-5 space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-xl border border-slate-100">
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Thời Gian</span>
                  <span className="font-bold text-slate-700">
                    {formatDate(selectedLog.NgayTao || selectedLog.ngayTao)}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Địa Chỉ IP</span>
                  <span className="font-mono font-bold text-slate-700">
                    {selectedLog.IpAddress || selectedLog.ipAddress || '127.0.0.1'}
                  </span>
                </div>
              </div>

              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Quản Trị Viên</span>
                <div className="p-2.5 rounded-lg border border-slate-200 bg-white flex items-center gap-2">
                  <div className="w-7 h-7 rounded-full bg-orange-100 text-orange-700 font-bold flex items-center justify-center text-xs">
                    {(selectedLog.AdminName || selectedLog.adminName || 'A').charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <div className="font-bold text-slate-800">
                      {selectedLog.AdminName || selectedLog.adminName || 'Admin Sàn'}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {selectedLog.AdminEmail || selectedLog.adminEmail || 'admin@bookora.vn'}
                    </div>
                  </div>
                </div>
              </div>

              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Hành Động &amp; Đối Tượng</span>
                <div className="p-3 rounded-lg border border-slate-200 bg-white space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className="text-slate-400 text-[11px]">Hành động:</span>
                    <span className="font-bold text-orange-600">
                      {ACTION_LABELS[selectedLog.HanhDong || selectedLog.hanhDong] || selectedLog.HanhDong || selectedLog.hanhDong}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-slate-400 text-[11px]">Đối tượng:</span>
                    <span className="font-bold text-slate-800">
                      {selectedLog.DoiTuongTacDong || selectedLog.doiTuongTacDong || '---'}
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Nội Dung Thay Đổi / Ghi Chú</span>
                <div className="p-3 rounded-lg border border-slate-200 bg-slate-50 font-mono text-[11px] text-slate-700 leading-relaxed whitespace-pre-wrap max-h-40 overflow-y-auto">
                  {selectedLog.ChiTietThayDoi || selectedLog.chiTietThayDoi || 'Không có mô tả chi tiết'}
                </div>
              </div>
            </div>

            <div className="p-4 border-t border-slate-100 flex justify-end bg-slate-50/50">
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-xl text-xs font-bold transition cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
