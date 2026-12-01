import React, { useState, useEffect } from 'react';
import { adminApi } from '../../../services/adminApi.js';
import { useToast } from '../../../contexts/ToastContext.jsx';
import { useConfirm } from '../../../contexts/ModalContext.jsx';
import {
  Star,
  CheckCircle2,
  XCircle,
  Eye,
  EyeOff,
  Trash2,
  ShieldCheck,
  AlertTriangle,
  Search,
  Filter,
  RefreshCw,
  BookOpen,
  Clock,
  ExternalLink,
  X
} from 'lucide-react';

export const ReviewsModeration = ({ embedded = false }) => {
  // Filters: 'all', 'pending', 'approved', 'hidden', 'reported'
  const [reviewFilter, setReviewFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');

  // Data state
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(null);
  const { showToast } = useToast();
  const { confirm } = useConfirm();

  // Modal Chi Tiết Đánh Giá
  const [detailModalItem, setDetailModalItem] = useState(null);

  const loadData = async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    try {
      const revRes = await adminApi.getReviews();

      const extractArray = (res) => {
        if (!res) return [];
        const v = res.status === 'fulfilled' ? res.value : res;
        if (!v) return [];
        if (Array.isArray(v)) return v;
        if (Array.isArray(v.data)) return v.data;
        if (Array.isArray(v.Data)) return v.Data;
        if (v.data && Array.isArray(v.data.data)) return v.data.data;
        return [];
      };

      const loadedReviews = extractArray(revRes);
      setReviews(loadedReviews);
    } catch (err) {
      console.error('Lỗi tải dữ liệu kiểm duyệt đánh giá:', err);
    } finally {
      if (showSpinner) setLoading(false);
    }
  };

  useEffect(() => {
    loadData(true);
  }, []);

  // --- REVIEW ACTIONS ---
  const handleApproveReview = async (id) => {
    setActionLoading(`rev-app-${id}`);
    try {
      const res = await adminApi.approveReview(id);
      if (res.success || res.Success) {
        setReviews((prev) =>
          prev.map((r) => (r.DanhGiaId === id ? { ...r, TrangThai: 1 } : r))
        );
        showToast('Đã phê duyệt đánh giá! Đánh giá đã hiển thị công khai.');
      } else {
        showToast(res.message || 'Lỗi duyệt đánh giá', 'error');
      }
    } catch (err) {
      showToast(err.message || 'Lỗi duyệt đánh giá', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const handleHideReview = async (id) => {
    setActionLoading(`rev-hide-${id}`);
    try {
      const res = await adminApi.hideReview(id);
      if (res.success || res.Success) {
        setReviews((prev) =>
          prev.map((r) => (r.DanhGiaId === id ? { ...r, TrangThai: 2 } : r))
        );
        showToast('Đã tạm ẩn đánh giá khỏi sàn.');
      } else {
        showToast(res.message || 'Lỗi ẩn đánh giá', 'error');
      }
    } catch (err) {
      showToast(err.message || 'Lỗi ẩn đánh giá', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const handleDeleteReview = async (id) => {
    const isOk = await confirm({
      title: 'Xóa vĩnh viễn đánh giá',
      message: 'Bạn có chắc chắn muốn xóa vĩnh viễn đánh giá này khỏi hệ thống?',
      type: 'danger',
      confirmText: 'Xóa vĩnh viễn',
    });
    if (!isOk) return;

    setActionLoading(`rev-del-${id}`);
    try {
      const res = await adminApi.deleteReview(id);
      if (res.success || res.Success) {
        setReviews((prev) => prev.filter((r) => r.DanhGiaId !== id));
        if (detailModalItem?.DanhGiaId === id) setDetailModalItem(null);
        showToast('Đã xóa vĩnh viễn đánh giá thành công!', 'success');
      } else {
        showToast(res.message || 'Lỗi xóa đánh giá', 'error');
      }
    } catch (err) {
      showToast(err.message || 'Lỗi xóa đánh giá', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const handleDismissReviewReport = async (id) => {
    setActionLoading(`rev-dis-${id}`);
    try {
      const res = await adminApi.dismissReviewReport(id);
      if (res.success || res.Success) {
        setReviews((prev) =>
          prev.map((r) =>
            r.DanhGiaId === id ? { ...r, BiBaoCao: 0, LyDoBaoCao: null } : r
          )
        );
        showToast('Đã gỡ báo cáo vi phạm, giữ lại đánh giá!');
      } else {
        showToast(res.message || 'Lỗi gỡ báo cáo', 'error');
      }
    } catch (err) {
      showToast(err.message || 'Lỗi gỡ báo cáo', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  // Open detail modal helper
  const openDetailModal = (item) => {
    setDetailModalItem(item);
  };

  // Filter logic
  const filteredReviews = reviews.filter((r) => {
    if (reviewFilter === 'pending' && Number(r.TrangThai) !== 0) return false;
    if (reviewFilter === 'approved' && Number(r.TrangThai) !== 1) return false;
    if (reviewFilter === 'hidden' && Number(r.TrangThai) !== 2) return false;
    if (reviewFilter === 'reported' && Number(r.BiBaoCao) !== 1) return false;

    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      const matchProduct = (r.TenSanPham || '').toLowerCase().includes(q);
      const matchUser = (r.HoTen || r.TenNguoiDanhGia || '').toLowerCase().includes(q);
      const matchContent = (r.NoiDung || '').toLowerCase().includes(q);
      if (!matchProduct && !matchUser && !matchContent) return false;
    }
    return true;
  });

  // KPI counters
  const revPending = reviews.filter((r) => Number(r.TrangThai) === 0).length;
  const revApproved = reviews.filter((r) => Number(r.TrangThai) === 1).length;
  const revHidden = reviews.filter((r) => Number(r.TrangThai) === 2).length;
  const revReported = reviews.filter((r) => Number(r.BiBaoCao) === 1).length;

  return (
    <div className={`space-y-4 max-w-[1600px] mx-auto ${embedded ? '' : 'p-2'}`}>
      {/* Header bar (when standalone) */}
      {!embedded && (
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-orange-50 text-orange-600 border border-orange-100 flex items-center justify-center font-bold shrink-0">
              <ShieldCheck size={22} />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-800">
                Kiểm Duyệt Đánh Giá Sản Phẩm
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Phê duyệt đánh giá từ người mua trước khi công khai cho người bán &amp; sàn
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => loadData(true)}
            disabled={loading}
            className="px-3.5 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer self-start sm:self-auto shadow-2xs"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin text-orange-500' : 'text-slate-500'} />
            <span>Tải lại dữ liệu</span>
          </button>
        </div>
      )}

      {/* UNIFIED CARD: Thống kê, Bộ lọc và Bảng dữ liệu Đánh Giá */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-5">
        {/* 1. Thẻ Thống Kê (KPI Cards) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          {/* Card 1: Chờ duyệt */}
          <div className="bg-slate-50/70 rounded-xl p-3.5 border border-slate-200/80 flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center shrink-0">
              <Clock size={20} />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500 truncate">
                Đánh giá chờ Admin duyệt
              </div>
              <div className="text-2xl font-black text-slate-800">
                {revPending}
                <span className="text-xs font-semibold text-slate-400 ml-1">mục</span>
              </div>
            </div>
          </div>

          {/* Card 2: Đã duyệt */}
          <div className="bg-slate-50/70 rounded-xl p-3.5 border border-slate-200/80 flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center shrink-0">
              <CheckCircle2 size={20} />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500 truncate">
                Đánh giá đã duyệt (Hiện Shop)
              </div>
              <div className="text-2xl font-black text-slate-800">
                {revApproved}
                <span className="text-xs font-semibold text-slate-400 ml-1">
                  / {reviews.length}
                </span>
              </div>
            </div>
          </div>

          {/* Card 3: Đã ẩn */}
          <div className="bg-slate-50/70 rounded-xl p-3.5 border border-slate-200/80 flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-slate-100 border border-slate-300 text-slate-600 flex items-center justify-center shrink-0">
              <EyeOff size={20} />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500 truncate">
                Đánh giá đã tạm ẩn
              </div>
              <div className="text-2xl font-black text-slate-800">
                {revHidden}
                <span className="text-xs font-semibold text-slate-400 ml-1">mục</span>
              </div>
            </div>
          </div>

          {/* Card 4: Báo cáo vi phạm */}
          <div className="bg-slate-50/70 rounded-xl p-3.5 border border-slate-200/80 flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
              <AlertTriangle size={20} />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500 truncate">
                Báo cáo vi phạm cần xử lý
              </div>
              <div className="text-2xl font-black text-rose-600">
                {revReported}
                <span className="text-xs font-semibold text-slate-400 ml-1">báo cáo</span>
              </div>
            </div>
          </div>
        </div>

        {/* 2. Tiêu Đề Danh Sách & Tìm Kiếm */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="flex items-center gap-2">
            <div className="px-3.5 py-1.5 rounded-xl bg-orange-50 border border-orange-200 text-orange-700 text-xs font-bold flex items-center gap-2">
              <Star size={14} className="fill-orange-500 text-orange-500" />
              <span>Toàn bộ đánh giá ({reviews.length})</span>
            </div>
            {revPending > 0 && (
              <span className="px-2.5 py-1 rounded-full text-[11px] font-black bg-amber-100 text-amber-800 border border-amber-300">
                {revPending} chờ duyệt
              </span>
            )}
          </div>

          {/* Ô Tìm Kiếm Toàn Cục */}
          <div className="relative w-full md:w-80">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Tìm theo người mua, tên sách, nội dung..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-7 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-orange-500 focus:bg-white transition"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs cursor-pointer"
              >
                ✕
              </button>
            )}
          </div>
        </div>

        {/* 3. Thanh Lọc Trạng Thái */}
        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100">
          <span className="text-slate-400 font-semibold text-xs mr-1 flex items-center gap-1.5">
            <Filter size={13} /> Lọc trạng thái:
          </span>

          {/* Tất cả */}
          <button
            type="button"
            onClick={() => setReviewFilter('all')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition flex items-center gap-1.5 ${
              reviewFilter === 'all'
                ? 'bg-orange-500 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <span>Tất cả</span>
            <span
              className={`text-[11px] px-1.5 py-0.2 rounded-full ${
                reviewFilter === 'all' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-600'
              }`}
            >
              {reviews.length}
            </span>
          </button>

          {/* Chờ duyệt */}
          <button
            type="button"
            onClick={() => setReviewFilter('pending')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition flex items-center gap-1.5 ${
              reviewFilter === 'pending'
                ? 'bg-orange-500 text-white shadow-xs'
                : revPending > 0
                ? 'bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <span>Chờ duyệt</span>
            <span
              className={`text-[11px] px-1.5 py-0.2 rounded-full font-bold ${
                reviewFilter === 'pending'
                  ? 'bg-white/25 text-white'
                  : revPending > 0
                  ? 'bg-amber-200 text-amber-900'
                  : 'bg-slate-200 text-slate-600'
              }`}
            >
              {revPending}
            </span>
          </button>

          {/* Đã duyệt */}
          <button
            type="button"
            onClick={() => setReviewFilter('approved')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition flex items-center gap-1.5 ${
              reviewFilter === 'approved'
                ? 'bg-orange-500 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <span>Đã duyệt (Hiện Shop)</span>
            <span
              className={`text-[11px] px-1.5 py-0.2 rounded-full ${
                reviewFilter === 'approved' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-600'
              }`}
            >
              {revApproved}
            </span>
          </button>

          {/* Đã ẩn */}
          <button
            type="button"
            onClick={() => setReviewFilter('hidden')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition flex items-center gap-1.5 ${
              reviewFilter === 'hidden'
                ? 'bg-orange-500 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <span>Đã ẩn</span>
            <span
              className={`text-[11px] px-1.5 py-0.2 rounded-full ${
                reviewFilter === 'hidden' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-600'
              }`}
            >
              {revHidden}
            </span>
          </button>

          {/* Bị báo cáo */}
          <button
            type="button"
            onClick={() => setReviewFilter('reported')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition flex items-center gap-1.5 ${
              reviewFilter === 'reported'
                ? 'bg-orange-500 text-white shadow-xs'
                : revReported > 0
                ? 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <span>Bị báo cáo</span>
            <span
              className={`text-[11px] px-1.5 py-0.2 rounded-full font-bold ${
                reviewFilter === 'reported'
                  ? 'bg-white/25 text-white'
                  : revReported > 0
                  ? 'bg-rose-200 text-rose-900'
                  : 'bg-slate-200 text-slate-600'
              }`}
            >
              {revReported}
            </span>
          </button>
        </div>

        {/* 4. BẢNG DỮ LIỆU ĐÁNH GIÁ */}
        <div className="rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/90 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[11px]">
                  <th className="py-3 px-4 w-16">ID</th>
                  <th className="py-3 px-4 min-w-[200px]">Người Đánh Giá</th>
                  <th className="py-3 px-4 min-w-[220px]">Sách / Sản Phẩm</th>
                  <th className="py-3 px-4 w-28">Số Sao</th>
                  <th className="py-3 px-4 min-w-[260px]">Nội Dung Nhận Xét</th>
                  <th className="py-3 px-4 w-36">Trạng Thái</th>
                  <th className="py-3 px-4 text-right min-w-[170px]">Thao Tác Quản Trị</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan="7" className="py-12 text-center text-slate-400">
                      <RefreshCw size={20} className="animate-spin mx-auto mb-2 text-orange-500" />
                      Đang đồng bộ danh sách đánh giá từ SQL Server...
                    </td>
                  </tr>
                ) : filteredReviews.length === 0 ? (
                  <tr>
                    <td colSpan="7" className="py-12 text-center text-slate-400">
                      <Star size={24} className="mx-auto mb-2 text-slate-300" />
                      Không tìm thấy đánh giá nào phù hợp với bộ lọc hiện tại.
                    </td>
                  </tr>
                ) : (
                  filteredReviews.map((rev) => {
                    const isPending = Number(rev.TrangThai) === 0;
                    const isApproved = Number(rev.TrangThai) === 1;
                    const isHidden = Number(rev.TrangThai) === 2;
                    const isReported = Number(rev.BiBaoCao) === 1;

                    return (
                      <tr key={rev.DanhGiaId} className="hover:bg-slate-50/70 transition">
                        {/* ID */}
                        <td className="py-3.5 px-4 font-mono font-semibold text-slate-500">
                          #DG{rev.DanhGiaId}
                        </td>

                        {/* Người đánh giá */}
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2.5">
                            {rev.AnhDaiDien ? (
                              <img
                                src={rev.AnhDaiDien}
                                alt=""
                                className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
                              />
                            ) : (
                              <div className="w-8 h-8 rounded-full bg-orange-100 text-orange-600 font-bold flex items-center justify-center text-[11px] shrink-0 border border-orange-200/60">
                                {(rev.HoTen || rev.TenNguoiDanhGia || 'ĐG').charAt(0).toUpperCase()}
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="font-bold text-slate-800 text-xs truncate">
                                {rev.HoTen || rev.TenNguoiDanhGia || 'Độc giả Bookora'}
                              </div>
                              <div className="text-[11px] text-slate-500 flex items-center gap-1.5 flex-wrap mt-0.5">
                                {rev.Email && (
                                  <span className="truncate max-w-[130px]">{rev.Email}</span>
                                )}
                                {rev.Email && <span>•</span>}
                                <span className="flex items-center gap-0.5 text-slate-400">
                                  <Clock size={10} />
                                  {rev.NgayTao ? new Date(rev.NgayTao).toLocaleDateString('vi-VN') : ''}
                                </span>
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Sách / Sản phẩm */}
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2.5">
                            {rev.HinhAnh ? (
                              <img
                                src={rev.HinhAnh}
                                alt=""
                                className="w-10 h-14 object-cover rounded-lg border border-slate-200 shadow-2xs shrink-0"
                                onError={(e) => {
                                  e.target.onerror = null;
                                  e.target.src =
                                    'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=100&auto=format&fit=crop&q=80';
                                }}
                              />
                            ) : (
                              <div className="w-10 h-14 bg-slate-100 rounded-lg border border-slate-200 flex items-center justify-center text-slate-400 shrink-0">
                                <BookOpen size={16} />
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-800 text-xs line-clamp-2 hover:text-orange-600 transition">
                                {rev.TenSanPham || 'Sản phẩm Bookora'}
                              </div>
                              {rev.Gia && (
                                <div className="text-[11px] text-slate-500 font-medium mt-0.5">
                                  {Number(rev.Gia).toLocaleString('vi-VN')} đ
                                </div>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* Số sao */}
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-0.5 text-amber-500 font-bold">
                            {[...Array(Number(rev.SoSao) || 5)].map((_, i) => (
                              <Star key={i} size={12} className="fill-amber-400 text-amber-400" />
                            ))}
                          </div>
                          <div className="text-[11px] font-bold text-slate-700 mt-0.5">
                            {rev.SoSao || 5} / 5 sao
                          </div>
                        </td>

                        {/* Nội dung nhận xét */}
                        <td className="py-3.5 px-4">
                          <div
                            onClick={() => openDetailModal(rev)}
                            className="group/content cursor-pointer"
                            title="Nhấn để xem toàn bộ nội dung đánh giá chi tiết"
                          >
                            <p className="text-slate-700 font-normal leading-relaxed text-xs line-clamp-2 group-hover/content:text-orange-600 transition">
                              {rev.NoiDung || (
                                <span className="text-slate-400 italic">Không có nhận xét văn bản</span>
                              )}
                            </p>
                            {rev.NoiDung && rev.NoiDung.length > 70 && (
                              <span className="text-[10px] text-orange-500 font-medium hover:underline inline-flex items-center gap-0.5 mt-0.5">
                                Xem chi tiết <ExternalLink size={10} />
                              </span>
                            )}
                          </div>
                          {isReported && rev.LyDoBaoCao && (
                            <div className="mt-1.5 px-2 py-1 rounded-md bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-medium flex items-center gap-1.5">
                              <AlertTriangle size={12} className="shrink-0 text-rose-500" />
                              <span className="truncate">Báo cáo: {rev.LyDoBaoCao}</span>
                            </div>
                          )}
                        </td>

                        {/* Trạng thái duyệt */}
                        <td className="py-3.5 px-4">
                          {isPending && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                              <Clock size={11} /> Chờ Admin duyệt
                            </span>
                          )}
                          {isApproved && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <CheckCircle2 size={11} /> Đã duyệt (Hiện Shop)
                            </span>
                          )}
                          {isHidden && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-300">
                              <EyeOff size={11} /> Đã ẩn
                            </span>
                          )}
                          {isReported && (
                            <div className="mt-1">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700">
                                Bị báo cáo
                              </span>
                            </div>
                          )}
                        </td>

                        {/* Thao tác Quản trị */}
                        <td className="py-3.5 px-4 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                            {/* Xem chi tiết */}
                            <button
                              type="button"
                              onClick={() => openDetailModal(rev)}
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-orange-600 hover:bg-slate-50 transition cursor-pointer"
                              title="Xem toàn bộ nội dung chi tiết"
                            >
                              <Eye size={13} />
                            </button>

                            {/* Duyệt */}
                            {!isApproved && (
                              <button
                                type="button"
                                onClick={() => handleApproveReview(rev.DanhGiaId)}
                                disabled={actionLoading === `rev-app-${rev.DanhGiaId}`}
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs inline-flex items-center gap-1 cursor-pointer transition shadow-2xs"
                                title="Duyệt đánh giá để hiển thị cho Shop & Sàn"
                              >
                                <CheckCircle2 size={12} />
                                <span>Duyệt</span>
                              </button>
                            )}

                            {/* Ẩn */}
                            {isApproved && (
                              <button
                                type="button"
                                onClick={() => handleHideReview(rev.DanhGiaId)}
                                disabled={actionLoading === `rev-hide-${rev.DanhGiaId}`}
                                className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-50 text-xs font-medium inline-flex items-center gap-1 cursor-pointer transition"
                                title="Tạm ẩn đánh giá này khỏi sàn"
                              >
                                <EyeOff size={12} />
                                <span>Ẩn</span>
                              </button>
                            )}

                            {/* Bỏ cờ báo cáo */}
                            {isReported && (
                              <button
                                type="button"
                                onClick={() => handleDismissReviewReport(rev.DanhGiaId)}
                                disabled={actionLoading === `rev-dis-${rev.DanhGiaId}`}
                                className="px-2 py-1.5 rounded-lg border border-amber-300 bg-amber-50/60 hover:bg-amber-100 text-amber-800 text-xs font-medium inline-flex items-center gap-1 cursor-pointer transition"
                                title="Gỡ báo cáo, giữ lại đánh giá"
                              >
                                <ShieldCheck size={12} />
                                <span>Bỏ cờ</span>
                              </button>
                            )}

                            {/* Xóa */}
                            <button
                              type="button"
                              onClick={() => handleDeleteReview(rev.DanhGiaId)}
                              disabled={actionLoading === `rev-del-${rev.DanhGiaId}`}
                              className="px-2.5 py-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-xs font-medium inline-flex items-center gap-1 cursor-pointer transition"
                              title="Xóa vĩnh viễn đánh giá"
                            >
                              <Trash2 size={12} />
                              <span>Xóa</span>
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

      {/* 5. MODAL XEM CHI TIẾT ĐÁNH GIÁ NỘI DUNG DÀI */}
      {detailModalItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl max-w-xl w-full border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/80">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-orange-100 text-orange-600 flex items-center justify-center font-bold">
                  <Star size={16} />
                </div>
                <div>
                  <h3 className="font-bold text-slate-800 text-sm">
                    Chi Tiết Đánh Giá #DG{detailModalItem.DanhGiaId}
                  </h3>
                  <span className="text-[11px] text-slate-400">
                    {detailModalItem.NgayTao
                      ? new Date(detailModalItem.NgayTao).toLocaleString('vi-VN')
                      : ''}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailModalItem(null)}
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 flex items-center justify-center transition cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              {/* Thẻ Người Dùng & Sản Phẩm */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Người đánh giá */}
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1.5">
                    Người Đánh Giá
                  </span>
                  <div className="flex items-center gap-2.5">
                    {detailModalItem.AnhDaiDien ? (
                      <img
                        src={detailModalItem.AnhDaiDien}
                        alt=""
                        className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-full bg-orange-100 text-orange-600 font-bold flex items-center justify-center text-xs shrink-0">
                        {(detailModalItem.HoTen || detailModalItem.TenNguoiDanhGia || 'U')
                          .charAt(0)
                          .toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="font-bold text-slate-800 truncate">
                        {detailModalItem.HoTen ||
                          detailModalItem.TenNguoiDanhGia ||
                          'Độc giả Bookora'}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {detailModalItem.Email || 'Không có email'}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Sản phẩm */}
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1.5">
                    Sách / Sản Phẩm
                  </span>
                  <div className="flex items-center gap-2.5">
                    {detailModalItem.HinhAnh ? (
                      <img
                        src={detailModalItem.HinhAnh}
                        alt=""
                        className="w-8 h-11 object-cover rounded-md border border-slate-200 shrink-0"
                        onError={(e) => {
                          e.target.onerror = null;
                          e.target.src =
                            'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=100&auto=format&fit=crop&q=80';
                        }}
                      />
                    ) : (
                      <div className="w-8 h-11 bg-slate-200 rounded-md flex items-center justify-center text-slate-400 shrink-0">
                        <BookOpen size={14} />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="font-bold text-slate-800 line-clamp-1">
                        {detailModalItem.TenSanPham || 'Sản phẩm Bookora'}
                      </div>
                      {detailModalItem.Gia && (
                        <div className="text-[11px] text-slate-500 font-medium">
                          {Number(detailModalItem.Gia).toLocaleString('vi-VN')} đ
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Số Sao */}
              <div className="p-3 bg-amber-50/60 rounded-xl border border-amber-200/60 flex items-center justify-between">
                <span className="font-semibold text-slate-700">Điểm số đánh giá:</span>
                <div className="flex items-center gap-1.5">
                  <div className="flex items-center gap-0.5 text-amber-500">
                    {[...Array(Number(detailModalItem.SoSao) || 5)].map((_, i) => (
                      <Star key={i} size={15} className="fill-amber-400 text-amber-400" />
                    ))}
                  </div>
                  <span className="font-bold text-slate-800 text-sm">
                    ({detailModalItem.SoSao || 5}/5 sao)
                  </span>
                </div>
              </div>

              {/* Toàn bộ nội dung văn bản dài */}
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block mb-1.5">
                  Toàn bộ nội dung nhận xét:
                </label>
                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 text-slate-800 leading-relaxed whitespace-pre-wrap text-xs font-medium">
                  {detailModalItem.NoiDung || (
                    <span className="text-slate-400 italic">Không có nhận xét văn bản</span>
                  )}
                </div>
              </div>

              {/* Cảnh báo nếu bị báo cáo vi phạm */}
              {Number(detailModalItem.BiBaoCao) === 1 && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-start gap-2.5">
                  <AlertTriangle size={16} className="text-rose-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold">
                      Đánh giá này đang bị báo cáo vi phạm tiêu chuẩn cộng đồng!
                    </div>
                    <div className="text-[11px] text-rose-700 mt-0.5">
                      Lý do báo cáo:{' '}
                      <span className="font-semibold">
                        {detailModalItem.LyDoBaoCao || 'Vi phạm ngôn từ hoặc spam'}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Phản hồi từ Người Bán (nếu có) */}
              {detailModalItem.PhanHoiNguoiBan && (
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block mb-1">
                    Phản hồi từ Người Bán:
                  </label>
                  <div className="p-3 bg-blue-50/60 rounded-xl border border-blue-200/60 text-slate-800 leading-relaxed whitespace-pre-wrap text-xs">
                    {detailModalItem.PhanHoiNguoiBan}
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer with Actions */}
            <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/80 flex items-center justify-between gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setDetailModalItem(null)}
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-100 font-semibold text-xs cursor-pointer transition"
              >
                Đóng
              </button>

              <div className="flex items-center gap-2 flex-wrap">
                {Number(detailModalItem.TrangThai) !== 1 ? (
                  <button
                    type="button"
                    onClick={async () => {
                      await handleApproveReview(detailModalItem.DanhGiaId);
                      setDetailModalItem((prev) => ({ ...prev, TrangThai: 1 }));
                    }}
                    className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs inline-flex items-center gap-1 cursor-pointer transition shadow-2xs"
                  >
                    <CheckCircle2 size={13} /> Duyệt đánh giá
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={async () => {
                      await handleHideReview(detailModalItem.DanhGiaId);
                      setDetailModalItem((prev) => ({ ...prev, TrangThai: 2 }));
                    }}
                    className="px-3 py-2 rounded-xl border border-slate-300 text-slate-600 hover:bg-slate-100 font-semibold text-xs inline-flex items-center gap-1 cursor-pointer transition"
                  >
                    <EyeOff size={13} /> Ẩn đánh giá
                  </button>
                )}

                {Number(detailModalItem.BiBaoCao) === 1 && (
                  <button
                    type="button"
                    onClick={async () => {
                      await handleDismissReviewReport(detailModalItem.DanhGiaId);
                      setDetailModalItem((prev) => ({
                        ...prev,
                        BiBaoCao: 0,
                        LyDoBaoCao: null
                      }));
                    }}
                    className="px-3 py-2 rounded-xl border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 font-semibold text-xs inline-flex items-center gap-1 cursor-pointer transition"
                  >
                    <ShieldCheck size={13} /> Bỏ cờ báo cáo
                  </button>
                )}

                <button
                  type="button"
                  onClick={async () => {
                    await handleDeleteReview(detailModalItem.DanhGiaId);
                    setDetailModalItem(null);
                  }}
                  className="px-3 py-2 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 font-semibold text-xs inline-flex items-center gap-1 cursor-pointer transition"
                >
                  <Trash2 size={13} /> Xóa vĩnh viễn
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ReviewsModeration;
