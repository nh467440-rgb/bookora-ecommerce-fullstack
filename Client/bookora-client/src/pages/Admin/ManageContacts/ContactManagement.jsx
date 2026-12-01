import React, { useState, useEffect, useMemo } from 'react';
import { adminApi } from '../../../services/adminApi.js';
import { useToast } from '../../../contexts/ToastContext.jsx';
import { useConfirm } from '../../../contexts/ModalContext.jsx';
import {
  MessageSquare,
  Search,
  Filter,
  RefreshCw,
  Trash2,
  CheckCircle2,
  Clock,
  Send,
  X,
  User,
  Mail,
  Phone,
  ShoppingBag,
  Tag,
  HelpCircle,
  RotateCcw,
  Store,
  Sparkles,
  AlertCircle,
  Loader2,
  Calendar,
  ChevronRight,
  XCircle,
  FileText
} from 'lucide-react';

const TOPIC_BADGES = {
  'don-hang': { label: 'Khiếu nại đơn hàng', color: 'bg-rose-50 text-rose-700 border-rose-200' },
  'doi-tra': { label: 'Hỗ trợ đổi trả', color: 'bg-amber-50 text-amber-700 border-amber-200' },
  'gop-y': { label: 'Góp ý hệ thống', color: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  'hop-tac': { label: 'Hợp tác mở Shop', color: 'bg-blue-50 text-blue-700 border-blue-200' },
  'mo-shop': { label: 'Hợp tác mở Shop', color: 'bg-blue-50 text-blue-700 border-blue-200' },
  'tu-van': { label: 'Tư vấn truyện tranh', color: 'bg-purple-50 text-purple-700 border-purple-200' },
  'khac': { label: 'Ý kiến đóng góp', color: 'bg-slate-50 text-slate-600 border-slate-200' }
};

const getTopicBadge = (topic) => {
  if (!topic) return { label: 'Hỗ trợ chung', color: 'bg-slate-50 text-slate-700 border-slate-200' };
  const t = topic.toLowerCase();
  if (t.includes('don-hang') || t.includes('đơn hàng')) {
    return { label: 'Khiếu nại đơn hàng', color: 'bg-rose-50 text-rose-700 border-rose-200' };
  }
  if (t.includes('doi-tra') || t.includes('đổi trả')) {
    return { label: 'Hỗ trợ đổi trả', color: 'bg-amber-50 text-amber-700 border-amber-200' };
  }
  if (t.includes('gop-y') || t.includes('góp ý')) {
    return { label: 'Góp ý hệ thống', color: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
  }
  if (t.includes('tu-van') || t.includes('tư vấn')) {
    return { label: 'Tư vấn truyện tranh', color: 'bg-purple-50 text-purple-700 border-purple-200' };
  }
  if (t.includes('hop-tac') || t.includes('hợp tác') || t.includes('mở shop') || t.includes('mo-shop')) {
    return { label: 'Hợp tác mở Shop', color: 'bg-blue-50 text-blue-700 border-blue-200' };
  }
  return { label: topic, color: 'bg-slate-50 text-slate-600 border-slate-200' };
};

export const ContactManagement = () => {
  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(null);

  // Filters
  const [statusTab, setStatusTab] = useState('all'); // 'all' | 'pending' | 'resolved'
  const [topicFilter, setTopicFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const { showToast } = useToast();
  const { confirm } = useConfirm();

  // Modal View & Reply
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [isReplying, setIsReplying] = useState(false);

  // Nạp danh sách thư liên hệ từ máy chủ SQL Server
  const loadContacts = async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    try {
      const res = await adminApi.getAdminContacts();
      const extractArray = (v) => {
        if (!v) return [];
        if (Array.isArray(v)) return v;
        if (Array.isArray(v.data)) return v.data;
        if (Array.isArray(v.Data)) return v.Data;
        if (v.data && Array.isArray(v.data.data)) return v.data.data;
        return [];
      };

      const rawData = extractArray(res);
      // Báo cáo vi phạm truyện đã được quản lý chuyên biệt tại trang "Quản lý & Hậu kiểm sản phẩm"
      const data = rawData.filter(
        (c) =>
          !c.NoiDung?.includes('[Báo cáo vi phạm]') &&
          !c.ChuDe?.includes('[Báo cáo vi phạm]')
      );
      setContacts(data);
    } catch (err) {
      console.error('Lỗi tải danh sách liên hệ:', err);
      showToast('Không thể kết nối máy chủ hộp thư liên hệ', 'error');
    } finally {
      if (showSpinner) setLoading(false);
    }
  };

  useEffect(() => {
    loadContacts(true);
  }, []);

  // Filtered contacts
  const filteredContacts = useMemo(() => {
    return contacts.filter((item) => {
      // Filter status
      const isResolved = item.TrangThai === 1;
      const matchStatus =
        statusTab === 'all' ||
        (statusTab === 'pending' && !isResolved) ||
        (statusTab === 'resolved' && isResolved);

      // Filter topic
      const matchTopic =
        topicFilter === 'all' ||
        item.ChuDe === topicFilter ||
        (topicFilter === 'hop-tac' && (item.ChuDe === 'mo-shop' || item.ChuDe === 'hop-tac')) ||
        (topicFilter === 'gop-y' && (item.ChuDe === 'khac' || item.ChuDe === 'gop-y'));

      // Filter search
      const kw = searchTerm.trim().toLowerCase();
      const matchSearch =
        !kw ||
        item.HoTen?.toLowerCase().includes(kw) ||
        item.Email?.toLowerCase().includes(kw) ||
        item.SoDienThoai?.toLowerCase().includes(kw) ||
        item.MaDonHang?.toLowerCase().includes(kw) ||
        item.NoiDung?.toLowerCase().includes(kw) ||
        String(item.LienHeId).includes(kw);

      return matchStatus && matchTopic && matchSearch;
    });
  }, [contacts, statusTab, topicFilter, searchTerm]);

  // KPI Calculations
  const stats = useMemo(() => {
    const total = contacts.length;
    const pending = contacts.filter((c) => c.TrangThai === 0).length;
    const resolved = total - pending;
    return { total, pending, resolved };
  }, [contacts]);

  // Mở modal phản hồi
  const handleOpenReplyModal = (ticket) => {
    setSelectedTicket(ticket);
    setReplyText(ticket.PhanHoiAdmin || '');
  };

  // Gửi phản hồi
  const handleSubmitReply = async (e) => {
    e.preventDefault();
    if (!replyText.trim()) {
      showToast('Vui lòng nhập nội dung giải đáp cho khách hàng', 'error');
      return;
    }

    setIsReplying(true);
    try {
      const res = await adminApi.replyContact(selectedTicket.LienHeId, {
        PhanHoiAdmin: replyText.trim()
      });

      if (res.success) {
        showToast('Đã gửi phản hồi thư liên hệ thành công!');
        setContacts((prev) =>
          prev.map((c) =>
            c.LienHeId === selectedTicket.LienHeId
              ? {
                  ...c,
                  PhanHoiAdmin: replyText.trim(),
                  TrangThai: 1,
                  NgayPhanHoi: new Date().toISOString()
                }
              : c
          )
        );
        setSelectedTicket(null);
      } else {
        showToast(res.message || 'Không thể gửi phản hồi', 'error');
      }
    } catch (err) {
      showToast('Lỗi gửi phản hồi: ' + err.message, 'error');
    } finally {
      setIsReplying(false);
    }
  };

  // Xóa thư liên hệ
  const handleDeleteTicket = async (id, name) => {
    const isOk = await confirm({
      title: 'Xóa thư liên hệ',
      message: `Bạn có chắc chắn muốn xóa thư liên hệ #${id} của "${name}" không?`,
      type: 'danger',
      confirmText: 'Xóa thư',
    });
    if (!isOk) return;

    setActionLoading(id);
    try {
      const res = await adminApi.deleteContact(id);
      if (res.success) {
        showToast('Đã xóa thư liên hệ thành công!', 'success');
        setContacts((prev) => prev.filter((c) => c.LienHeId !== id));
        if (selectedTicket?.LienHeId === id) setSelectedTicket(null);
      } else {
        showToast(res.message || 'Không thể xóa thư', 'error');
      }
    } catch (err) {
      showToast('Lỗi xóa thư: ' + err.message, 'error');
    } finally {
      setActionLoading(null);
    }
  };

  // Chọn câu trả lời nhanh mẫu
  const handleApplyQuickReply = (text) => {
    setReplyText((prev) => (prev ? prev + ' ' : '') + text);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header & Subtitle */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-orange-600">
            <MessageSquare size={15} />
            <span>Chăm Sóc Khách Hàng &amp; Hộp Thư Khiếu Nại</span>
          </div>
          <h1 className="text-lg sm:text-xl font-bold text-slate-900 mt-1">
            Hộp Thư CSKH &amp; Tiếp Nhận Khiếu Nại
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Tiếp nhận và giải quyết khiếu nại đơn hàng, yêu cầu đổi trả, góp ý dịch vụ và hồ sơ mở Shop từ độc giả.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => loadContacts(true)}
            className="p-2.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-200 rounded-lg transition cursor-pointer"
            title="Tải lại hộp thư"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* Khối Card duy nhất: Gộp Thống kê, Bộ lọc & Bảng dữ liệu */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-5">
        {/* KPI Stats Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div className="bg-slate-50/70 p-4 rounded-xl border border-slate-200/80 space-y-1">
            <div className="text-xs font-medium text-slate-500 flex items-center justify-between">
              <span>Tổng số phiếu</span>
              <FileText size={14} className="text-slate-400" />
            </div>
            <div className="text-2xl font-bold text-slate-800">{stats.total}</div>
            <div className="text-[11px] text-slate-400">Tất cả yêu cầu gửi về</div>
          </div>

          <div className="bg-slate-50/70 p-4 rounded-xl border border-slate-200/80 space-y-1">
            <div className="text-xs font-medium text-slate-500 flex items-center justify-between">
              <span>Chờ xử lý &amp; Trả lời</span>
              <Clock size={14} className="text-amber-500" />
            </div>
            <div className="text-2xl font-bold text-slate-800">{stats.pending}</div>
            <div className="text-[11px] text-slate-400">Cần Ban Quản Trị phản hồi</div>
          </div>

          <div className="bg-slate-50/70 p-4 rounded-xl border border-slate-200/80 space-y-1">
            <div className="text-xs font-medium text-slate-500 flex items-center justify-between">
              <span>Đã giải quyết</span>
              <CheckCircle2 size={14} className="text-emerald-500" />
            </div>
            <div className="text-2xl font-bold text-slate-800">{stats.resolved}</div>
            <div className="text-[11px] text-slate-400">Đã gửi câu trả lời</div>
          </div>
        </div>

        {/* Sub-tabs & Filter Controls */}
        <div className="flex flex-col md:flex-row items-center justify-between gap-3 pt-1">
          {/* Sub-tabs dạng Pill */}
          <div className="flex items-center gap-1.5 bg-slate-100/80 p-1.5 rounded-xl border border-slate-200/80 select-none w-full md:w-auto">
            <button
              type="button"
              onClick={() => setStatusTab('all')}
              className={`px-3.5 py-1.5 rounded-lg text-xs transition cursor-pointer ${
                statusTab === 'all'
                  ? 'bg-orange-500 text-white font-bold shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/80 font-medium'
              }`}
            >
              Tất cả ({stats.total})
            </button>
            <button
              type="button"
              onClick={() => setStatusTab('pending')}
              className={`px-3.5 py-1.5 rounded-lg text-xs transition cursor-pointer flex items-center gap-1.5 ${
                statusTab === 'pending'
                  ? 'bg-orange-500 text-white font-bold shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/80 font-medium'
              }`}
            >
              <Clock size={12} />
              <span>Chờ xử lý ({stats.pending})</span>
            </button>
            <button
              type="button"
              onClick={() => setStatusTab('resolved')}
              className={`px-3.5 py-1.5 rounded-lg text-xs transition cursor-pointer flex items-center gap-1.5 ${
                statusTab === 'resolved'
                  ? 'bg-orange-500 text-white font-bold shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/80 font-medium'
              }`}
            >
              <CheckCircle2 size={12} />
              <span>Đã phản hồi ({stats.resolved})</span>
            </button>
          </div>

          {/* Search & Topic Filter */}
          <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
            <div className="relative flex-1 md:w-64">
              <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Tìm theo mã phiếu, email, họ tên..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-orange-500 focus:bg-white text-slate-900 transition"
              />
            </div>

            <select
              value={topicFilter}
              onChange={(e) => setTopicFilter(e.target.value)}
              className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-orange-500 text-slate-700 transition"
            >
              <option value="all">Tất cả chủ đề</option>
              <option value="don-hang">Khiếu nại đơn hàng &amp; Vận chuyển</option>
              <option value="doi-tra">Hỗ trợ đổi trả &amp; Hoàn tiền</option>
              <option value="gop-y">Góp ý dịch vụ &amp; Hệ thống</option>
              <option value="hop-tac">Hợp tác mở Shop (Seller)</option>
              <option value="tu-van">Tư vấn truyện tranh &amp; Bản quyền</option>
            </select>
          </div>
        </div>

        {/* Table of Contact Tickets */}
        <div className="rounded-xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-700 font-bold uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="py-3.5 px-4 w-28">Mã Phiếu</th>
                  <th className="py-3.5 px-4 min-w-[200px]">Độc Giả / Người Gửi</th>
                  <th className="py-3.5 px-4">Chủ Đề</th>
                  <th className="py-3.5 px-4 min-w-[260px]">Nội Dung Yêu Cầu</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Thời Gian Gửi</th>
                  <th className="py-3.5 px-4 text-center">Trạng Thái</th>
                  <th className="py-3.5 px-4 text-right">Thao Tác</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      <Loader2 size={24} className="animate-spin mx-auto text-orange-500 mb-2" />
                      <span>Đang tải danh sách hộp thư liên hệ...</span>
                    </td>
                  </tr>
                ) : filteredContacts.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      <MessageSquare size={32} className="mx-auto text-slate-300 mb-2" />
                      <div className="font-bold text-slate-600">Không tìm thấy thư liên hệ nào</div>
                      <p className="text-[11px] text-slate-400">Thử thay đổi bộ lọc hoặc kiểm tra lại</p>
                    </td>
                  </tr>
                ) : (
                  filteredContacts.map((item) => {
                    const isResolved = item.TrangThai === 1;
                    const ticketNumber = `LH${String(item.LienHeId).padStart(6, '0')}`;
                    const topicMeta = getTopicBadge(item.ChuDe);

                    return (
                      <tr key={item.LienHeId} className="hover:bg-slate-50/70 transition">
                        {/* Mã Phiếu */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className="font-mono font-medium text-xs text-blue-600">
                            #{ticketNumber}
                          </span>
                        </td>

                        {/* Thông tin độc giả */}
                        <td className="py-3.5 px-4">
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-800 text-xs truncate">
                              {item.HoTen || 'Khách hàng'}
                            </div>
                            <div className="text-xs text-slate-500 flex items-center gap-2 mt-0.5 truncate">
                              <span className="truncate flex items-center gap-1">
                                <Mail size={11} className="text-slate-400 shrink-0" />
                                {item.Email}
                              </span>
                              {item.SoDienThoai && (
                                <span className="text-slate-400 shrink-0 flex items-center gap-1">
                                  <Phone size={10} />
                                  {item.SoDienThoai}
                                </span>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* Chủ đề & Mã đơn */}
                        <td className="py-3.5 px-4 whitespace-nowrap space-y-1">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-md text-[11px] font-medium border ${topicMeta.color}`}
                          >
                            {topicMeta.label}
                          </span>
                          {item.MaDonHang && (
                            <div className="text-[10px] font-mono text-slate-500 flex items-center gap-1">
                              <ShoppingBag size={10} className="text-slate-400" />
                              <span>Đơn #{item.MaDonHang}</span>
                            </div>
                          )}
                        </td>

                        {/* Nội dung thư & Phản hồi */}
                        <td className="py-3.5 px-4">
                          <p className="text-slate-700 line-clamp-2 leading-relaxed text-xs">
                            {item.NoiDung}
                          </p>
                          {item.PhanHoiAdmin && (
                            <div className="mt-1.5 p-1.5 rounded-lg bg-emerald-50/70 border border-emerald-200/80 text-[11px] text-emerald-800 space-y-0.5">
                              <div className="font-semibold text-emerald-900 flex items-center gap-1">
                                <CheckCircle2 size={11} className="text-emerald-600" />
                                <span>Đã trả lời:</span>
                              </div>
                              <p className="line-clamp-1 italic text-slate-600">{item.PhanHoiAdmin}</p>
                            </div>
                          )}
                        </td>

                        {/* Thời gian */}
                        <td className="py-3.5 px-4 whitespace-nowrap text-slate-500 text-xs">
                          <div className="font-medium text-slate-700 flex items-center gap-1">
                            <Calendar size={11} className="text-slate-400" />
                            <span>
                              {item.NgayTao
                                ? new Date(item.NgayTao).toLocaleDateString('vi-VN')
                                : 'Vừa xong'}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            {item.NgayTao
                              ? new Date(item.NgayTao).toLocaleTimeString('vi-VN', {
                                  hour: '2-digit',
                                  minute: '2-digit'
                                })
                              : ''}
                          </div>
                        </td>

                        {/* Trạng thái */}
                        <td className="py-3.5 px-4 text-center whitespace-nowrap">
                          {isResolved ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <CheckCircle2 size={11} />
                              <span>Đã phản hồi</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200">
                              <Clock size={11} />
                              <span>Chờ xử lý</span>
                            </span>
                          )}
                        </td>

                        {/* Thao tác */}
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenReplyModal(item)}
                              className="px-3 py-1.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer shadow-xs"
                            >
                              <Send size={12} />
                              <span>{isResolved ? 'Xem & Sửa' : 'Phản hồi'}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDeleteTicket(item.LienHeId, item.HoTen)}
                              disabled={actionLoading === item.LienHeId}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                              title="Xóa phiếu"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* MODAL XEM CHI TIẾT & GỬI PHẢN HỒI CHO ĐỘC GIẢ */}
      {selectedTicket && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden border border-slate-200">
            {/* Modal Header */}
            <div className="px-6 py-5 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-orange-50 text-orange-600 border border-orange-200/60 flex items-center justify-center font-bold">
                  <MessageSquare size={18} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
                    <span>Phiếu Hỗ Trợ</span>
                    <span className="font-mono text-blue-600 font-semibold text-sm">
                      #{`LH${String(selectedTicket.LienHeId).padStart(6, '0')}`}
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Xử lý khiếu nại và phản hồi yêu cầu của độc giả qua hệ thống CSKH
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedTicket(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
              {/* Thông báo gửi email tự động */}
              <div className="p-3.5 rounded-xl bg-blue-50/80 border border-blue-200 text-blue-900 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-7 h-7 rounded-lg bg-blue-100 flex items-center justify-center text-blue-600 shrink-0">
                    <Mail size={14} />
                  </div>
                  <div className="text-xs truncate">
                    <span>Hệ thống tự động gửi email thông báo phản hồi tới:</span>{' '}
                    <strong className="font-semibold text-blue-700 underline underline-offset-2">
                      {selectedTicket.Email}
                    </strong>
                  </div>
                </div>
                <span className="text-[10px] bg-blue-100 text-blue-700 px-2.5 py-1 rounded-full font-bold shrink-0 self-start sm:self-auto border border-blue-200/60">
                  Email CSKH Realtime
                </span>
              </div>

              {/* Thẻ tóm tắt thông tin người gửi */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-slate-50/80 border border-slate-200">
                <div>
                  <div className="text-[11px] text-slate-400 font-semibold uppercase tracking-wider">Thông tin người gửi</div>
                  <div className="text-sm font-bold text-slate-800 mt-1">
                    {selectedTicket.HoTen}
                  </div>
                  <div className="text-slate-500 mt-0.5">{selectedTicket.Email}</div>
                  {selectedTicket.SoDienThoai && (
                    <div className="text-slate-500 font-mono mt-0.5">
                      SĐT: {selectedTicket.SoDienThoai}
                    </div>
                  )}
                </div>

                <div className="sm:border-l sm:border-slate-200 sm:pl-4 space-y-1.5">
                  <div className="text-[11px] text-slate-400 font-semibold uppercase tracking-wider">Chủ đề & Thời gian</div>
                  <div>
                    {(() => {
                      const badge = getTopicBadge(selectedTicket.ChuDe);
                      return (
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-md text-[11px] font-semibold border ${badge.color}`}
                        >
                          {badge.label}
                        </span>
                      );
                    })()}
                  </div>
                  {selectedTicket.MaDonHang && (
                    <div className="font-mono text-slate-700 font-semibold pt-0.5">
                      Mã đơn hàng: <span className="text-blue-600">#{selectedTicket.MaDonHang}</span>
                    </div>
                  )}
                  <div className="text-[11px] text-slate-400">
                    Gửi lúc:{' '}
                    {selectedTicket.NgayTao
                      ? new Date(selectedTicket.NgayTao).toLocaleString('vi-VN')
                      : 'N/A'}
                  </div>
                </div>
              </div>

              {/* Khung nội dung câu hỏi của khách hàng */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
                  <FileText size={14} className="text-orange-500" />
                  <span>Nội dung yêu cầu từ độc giả:</span>
                </label>
                <div className="p-4 rounded-xl bg-amber-50/50 border border-amber-200 text-slate-800 leading-relaxed text-xs whitespace-pre-line">
                  {selectedTicket.NoiDung}
                </div>
              </div>

              {/* Khung phản hồi của Ban Quản Trị */}
              <form onSubmit={handleSubmitReply} noValidate className="space-y-3 pt-1">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <Send size={14} className="text-emerald-600" />
                    <span>Nội dung giải đáp của Ban Quản Trị *</span>
                  </label>

                  {selectedTicket.NgayPhanHoi && (
                    <span className="text-[11px] text-emerald-600 font-semibold">
                      Đã phản hồi ngày: {new Date(selectedTicket.NgayPhanHoi).toLocaleDateString('vi-VN')}
                    </span>
                  )}
                </div>

                {/* Các mẫu câu trả lời nhanh */}
                <div className="space-y-1.5">
                  <span className="text-[11px] text-slate-400 font-medium">Mẫu câu nhanh gợi ý:</span>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        handleApplyQuickReply(
                          'Bookora đã tiếp nhận yêu cầu và đang liên hệ bên vận chuyển để cập nhật lộ trình giao sách cho bạn sớm nhất.'
                        )
                      }
                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-orange-50 hover:text-orange-600 hover:border-orange-200 border border-slate-200 text-[11px] font-medium transition cursor-pointer"
                    >
                      + Hỗ trợ giao vận
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleApplyQuickReply(
                          'Về vấn đề sách lỗi in/cấn móp, bạn vui lòng giữ nguyên bọc xốp và nhấn "Yêu cầu đổi trả" tại mục Đơn mua để được đổi cuốn mới 100% miễn phí nhé.'
                        )
                      }
                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-orange-50 hover:text-orange-600 hover:border-orange-200 border border-slate-200 text-[11px] font-medium transition cursor-pointer"
                    >
                      + Hướng dẫn đổi trả
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleApplyQuickReply(
                          'Hồ sơ đăng ký gian hàng của bạn đã được chuyển cho bộ phận kiểm duyệt đối tác. Chuyên viên sẽ liên hệ duyệt shop trong vòng 2-4 giờ làm việc.'
                        )
                      }
                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-orange-50 hover:text-orange-600 hover:border-orange-200 border border-slate-200 text-[11px] font-medium transition cursor-pointer"
                    >
                      + Hợp tác mở Shop
                    </button>
                  </div>
                </div>

                <textarea
                  required
                  rows={5}
                  placeholder="Nhập nội dung giải đáp, giải quyết khiếu nại hoặc hướng dẫn gửi khách hàng qua email..."
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  className="w-full px-4 py-3 bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 transition text-xs leading-relaxed"
                />

                {/* Footer Buttons */}
                <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setSelectedTicket(null)}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs font-semibold transition cursor-pointer"
                  >
                    Đóng
                  </button>

                  <button
                    type="submit"
                    disabled={isReplying}
                    className="px-5 py-2.5 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs font-bold shadow-xs inline-flex items-center gap-2 transition cursor-pointer disabled:opacity-50"
                  >
                    {isReplying ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                    <span>{isReplying ? 'Đang gửi phản hồi...' : 'Lưu & Gửi Email Cho Độc Giả'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ContactManagement;
