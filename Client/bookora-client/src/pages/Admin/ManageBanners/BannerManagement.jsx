import React, { useState, useEffect, useRef } from 'react';
import { adminApi } from '../../../services/adminApi.js';
import { useToast } from '../../../contexts/ToastContext.jsx';
import { useConfirm } from '../../../contexts/ModalContext.jsx';
import sellerApi from '../../../services/sellerApi.js';
import {
  Plus,
  Trash2,
  Edit3,
  CheckCircle,
  X,
  Eye,
  EyeOff,
  RotateCcw,
  Image as ImageIcon,
  Upload,
  Camera,
  Loader2,
  ExternalLink,
  AlertCircle
} from 'lucide-react';

export const BannerManagement = () => {
  const [banners, setBanners] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'visible' | 'hidden'
  const { showToast } = useToast();
  const { confirm } = useConfirm();

  // Modal State
  const [bannerModal, setBannerModal] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [showUrlInput, setShowUrlInput] = useState(false);
  const bannerFileInputRef = useRef(null);

  const [bannerForm, setBannerForm] = useState({
    BannerId: null,
    TieuDe: '',
    HinhAnh: '',
    DuongDanLienKet: '/flash-sale',
    ThuTuHienThi: 1,
    TrangThai: 1,
  });

  // Tải danh sách Banner
  const loadBanners = async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    try {
      const res = await adminApi.getBanners();
      if (res.success && res.data) {
        // Sắp xếp theo thứ tự hiển thị
        const sorted = [...res.data].sort(
          (a, b) => Number(a.ThuTuHienThi || 1) - Number(b.ThuTuHienThi || 1)
        );
        setBanners(sorted);
      }
    } catch (err) {
      console.error('Lỗi tải banner:', err);
      showToast(err.message || 'Không thể tải danh sách banner', 'error');
    } finally {
      if (showSpinner) setLoading(false);
    }
  };

  useEffect(() => {
    loadBanners(true);
  }, []);

  // Upload ảnh banner
  const handleBannerFileSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      showToast('Vui lòng chọn file hình ảnh hợp lệ (JPG, PNG, WEBP, GIF)', 'error');
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      showToast('Dung lượng ảnh banner không được vượt quá 10MB', 'error');
      return;
    }

    setUploadingBanner(true);
    try {
      const uploadedUrl = await sellerApi.uploadImage(file);
      if (uploadedUrl) {
        setBannerForm((prev) => ({ ...prev, HinhAnh: uploadedUrl }));
        showToast('Tải ảnh banner lên máy chủ thành công!');
      }
    } catch (err) {
      console.error('Lỗi upload banner:', err);
      showToast(err.message || 'Không thể tải ảnh banner lên máy chủ', 'error');
    } finally {
      setUploadingBanner(false);
      if (bannerFileInputRef.current) bannerFileInputRef.current.value = '';
    }
  };

  // Mở modal thêm mới
  const handleOpenAddModal = () => {
    setBannerForm({
      BannerId: null,
      TieuDe: '',
      HinhAnh: '',
      DuongDanLienKet: '/flash-sale',
      ThuTuHienThi: banners.length + 1,
      TrangThai: 1,
    });
    setShowUrlInput(false);
    setBannerModal(true);
  };

  // Mở modal chỉnh sửa
  const handleOpenEditModal = (b) => {
    setBannerForm({
      BannerId: b.BannerId,
      TieuDe: b.TieuDe || '',
      HinhAnh: b.HinhAnh || '',
      DuongDanLienKet: b.DuongDanLienKet || b.LienKet || '/',
      ThuTuHienThi: b.ThuTuHienThi || 1,
      TrangThai: b.TrangThai ?? 1,
    });
    setShowUrlInput(false);
    setBannerModal(true);
  };

  // Lưu banner (thêm hoặc sửa)
  const handleSaveBanner = async (e) => {
    e.preventDefault();
    if (!bannerForm.TieuDe?.trim()) {
      showToast('Vui lòng nhập tiêu đề chiến dịch banner', 'error');
      return;
    }
    if (!bannerForm.HinhAnh?.trim()) {
      showToast('Vui lòng chọn hoặc tải ảnh cho banner sự kiện', 'error');
      return;
    }

    try {
      await adminApi.saveBanner({
        ...bannerForm,
        TieuDe: bannerForm.TieuDe.trim(),
        HinhAnh: bannerForm.HinhAnh.trim(),
        ThuTuHienThi: Number(bannerForm.ThuTuHienThi || 1),
        TrangThai: Number(bannerForm.TrangThai ?? 1),
      });

      showToast(
        bannerForm.BannerId
          ? 'Đã cập nhật banner sự kiện trang chủ!'
          : 'Đã thêm mới banner sự kiện thành công!'
      );
      setBannerModal(false);
      loadBanners();
    } catch (err) {
      showToast(err.message || 'Lỗi khi lưu banner', 'error');
    }
  };

  // Bật/tắt hiển thị banner
  const handleToggleBannerStatus = async (b) => {
    try {
      const nextStatus = b.TrangThai === 1 ? 0 : 1;
      await adminApi.saveBanner({
        ...b,
        TrangThai: nextStatus,
      });
      showToast(
        nextStatus === 1
          ? `Đã bật hiển thị banner "${b.TieuDe}"!`
          : `Đã tạm ẩn banner "${b.TieuDe}" khỏi trang chủ!`
      );
      loadBanners();
    } catch (err) {
      showToast(err.message || 'Lỗi khi đổi trạng thái banner', 'error');
    }
  };

  // Xóa banner
  const handleDeleteBanner = async (id, title) => {
    const isOk = await confirm({
      title: 'Xóa banner quảng cáo',
      message: `Bạn có chắc muốn xóa banner "${title}" khỏi hệ thống?`,
      type: 'danger',
      confirmText: 'Xóa banner',
    });
    if (!isOk) return;

    try {
      await adminApi.deleteBanner(id);
      showToast('Đã xóa banner khỏi hệ thống!', 'success');
      loadBanners();
    } catch (err) {
      showToast(err.message || 'Lỗi xóa banner', 'error');
    }
  };

  // Lọc theo trạng thái
  const filteredBanners = banners.filter((b) => {
    if (statusFilter === 'visible' && b.TrangThai !== 1) return false;
    if (statusFilter === 'hidden' && b.TrangThai === 1) return false;
    return true;
  });

  const visibleCount = banners.filter((b) => b.TrangThai === 1).length;
  const hiddenCount = banners.filter((b) => b.TrangThai !== 1).length;

  return (
    <div className="space-y-4 max-w-[1600px] mx-auto text-slate-800">
      {/* HEADER QUẢN LÝ BANNER & TRANG CHỦ */}
      <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-orange-50 text-orange-600 border border-orange-200/60 flex items-center justify-center font-bold">
              <ImageIcon size={20} />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">
                Quản Lý Banner & Trang Chủ
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Thiết lập băng rôn sự kiện, chiến dịch quảng bá và sắp xếp thứ tự hiển thị banner trên slider trang chủ Bookora
              </p>
            </div>
          </div>
        </div>

        {/* Cụm nút hành động */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => loadBanners(true)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
            title="Tải lại danh sách"
          >
            <RotateCcw size={14} className={loading ? 'animate-spin' : ''} />
            <span>Làm mới</span>
          </button>

          <button
            type="button"
            onClick={handleOpenAddModal}
            className="px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-1.5 transition cursor-pointer"
          >
            <Plus size={15} />
            <span>Thêm Banner Mới</span>
          </button>
        </div>
      </div>

      {/* UNIFIED CARD: Bộ lọc và Danh sách Banner */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
        {/* Thanh công cụ: Pill Filter Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-1 border-b border-slate-100">
          <div className="flex flex-wrap items-center gap-1.5 bg-slate-100/80 p-1.5 rounded-xl border border-slate-200/80 select-none">
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                statusFilter === 'all'
                  ? 'bg-orange-500 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/80 font-medium'
              }`}
            >
              <span>Tất cả banner ({banners.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter('visible')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                statusFilter === 'visible'
                  ? 'bg-orange-500 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/80 font-medium'
              }`}
            >
              <span>Đang hiển thị ({visibleCount})</span>
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter('hidden')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                statusFilter === 'hidden'
                  ? 'bg-orange-500 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/80 font-medium'
              }`}
            >
              <span>Đang tạm ẩn ({hiddenCount})</span>
            </button>
          </div>

          <span className="text-xs text-slate-400">
            Khuyến nghị tỉ lệ ảnh slider: <strong>16:9 hoặc 21:9</strong> (chuẩn 1200 x 500 px)
          </span>
        </div>

        {/* LƯỚI DANH SÁCH BANNER */}
        {loading ? (
          <div className="py-16 text-center text-slate-400 flex flex-col items-center justify-center gap-2">
            <Loader2 size={24} className="animate-spin text-orange-500" />
            <span className="text-xs">Đang tải danh sách banner trang chủ...</span>
          </div>
        ) : filteredBanners.length === 0 ? (
          <div className="py-16 text-center text-slate-400 flex flex-col items-center justify-center gap-2">
            <ImageIcon size={32} className="text-slate-300" />
            <p className="font-semibold text-slate-600 text-xs">Chưa có banner sự kiện nào</p>
            <p className="text-[11px] text-slate-400">Nhấn "+ Thêm Banner Mới" để tạo banner đầu tiên</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredBanners.map((b) => (
              <div
                key={b.BannerId}
                className="rounded-xl border border-slate-200 overflow-hidden bg-slate-50/50 flex flex-col justify-between hover:shadow-sm transition"
              >
                {/* Khung ảnh preview */}
                <div className="relative aspect-[21/9] bg-slate-100 overflow-hidden">
                  <img
                    src={b.HinhAnh}
                    alt={b.TieuDe}
                    className="w-full h-full object-cover transition hover:scale-105 duration-300"
                    onError={(e) => {
                      e.target.onerror = null;
                      e.target.src =
                        'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=800&auto=format&fit=crop&q=80';
                    }}
                  />
                  <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-900/80 text-white backdrop-blur-xs">
                      Thứ tự #{b.ThuTuHienThi || 1}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold shadow-xs ${
                        b.TrangThai === 1
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-600 text-white'
                      }`}
                    >
                      {b.TrangThai === 1 ? '✓ Đang hiển thị' : 'Tạm ẩn'}
                    </span>
                  </div>
                </div>

                {/* Thông tin & Nút thao tác */}
                <div className="p-4 flex items-center justify-between gap-3 bg-white border-t border-slate-100">
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-slate-900 truncate" title={b.TieuDe}>
                      {b.TieuDe}
                    </div>
                    <div className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5 truncate">
                      <ExternalLink size={11} className="shrink-0" />
                      <span className="truncate">{b.DuongDanLienKet || b.LienKet || '/'}</span>
                    </div>
                  </div>

                  <div className="inline-flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenEditModal(b)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition shadow-2xs"
                      title="Sửa banner"
                    >
                      <Edit3 size={12} />
                      <span>Sửa</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleBannerStatus(b)}
                      className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition shadow-2xs ${
                        b.TrangThai === 1
                          ? 'border-slate-200 text-slate-700 hover:bg-slate-50'
                          : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                      }`}
                      title={b.TrangThai === 1 ? 'Tạm ẩn banner' : 'Bật hiển thị lại'}
                    >
                      {b.TrangThai === 1 ? <EyeOff size={12} /> : <Eye size={12} />}
                      <span>{b.TrangThai === 1 ? 'Ẩn' : 'Hiện'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteBanner(b.BannerId, b.TieuDe)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                      title="Xóa banner"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* MODAL THÊM HOẶC CHỈNH SỬA BANNER */}
      {bannerModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex justify-between items-center mb-4 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-orange-50 text-orange-600 border border-orange-200/60 flex items-center justify-center font-bold">
                  <ImageIcon size={18} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    {bannerForm.BannerId ? 'Cập Nhật Banner Sự Kiện' : 'Thêm Banner Sự Kiện Mới'}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Tải ảnh trực tiếp từ thiết bị hoặc dán URL đường dẫn
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBannerModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer transition"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSaveBanner} noValidate className="space-y-4 text-xs">
              {/* Tiêu đề banner */}
              <div>
                <label className="block font-semibold text-slate-800 mb-1">
                  Tiêu đề chiến dịch banner <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ví dụ: Đại Tiệc Manga Mùa Hè 2026 - Giảm 50%..."
                  value={bannerForm.TieuDe}
                  onChange={(e) => setBannerForm({ ...bannerForm, TieuDe: e.target.value })}
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 text-slate-900 font-medium bg-white"
                />
              </div>

              {/* Tải ảnh banner */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block font-semibold text-slate-800">
                    Hình ảnh banner <span className="text-rose-500">*</span>
                  </label>
                  <span className="text-[11px] text-slate-400">Tối đa 10MB (JPG, PNG, WEBP)</span>
                </div>

                <input
                  ref={bannerFileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleBannerFileSelect}
                  className="hidden"
                />

                {bannerForm.HinhAnh ? (
                  <div className="space-y-2.5">
                    <div className="relative group aspect-[21/9] rounded-xl overflow-hidden border border-slate-200 shadow-sm bg-slate-100 flex items-center justify-center">
                      <img
                        src={bannerForm.HinhAnh}
                        alt="Xem trước banner"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover:opacity-100 transition flex items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => !uploadingBanner && bannerFileInputRef.current?.click()}
                          className="p-2 rounded-lg bg-white/90 text-slate-800 hover:bg-white hover:text-orange-500 shadow-sm transition cursor-pointer"
                          title="Thay đổi ảnh khác"
                        >
                          <Camera size={16} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setBannerForm({ ...bannerForm, HinhAnh: '' })}
                          className="p-2 rounded-lg bg-rose-500/90 text-white hover:bg-rose-600 shadow-sm transition cursor-pointer"
                          title="Xóa ảnh này"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>

                    <div className="flex justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => !uploadingBanner && bannerFileInputRef.current?.click()}
                        disabled={uploadingBanner}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 font-medium inline-flex items-center gap-1.5 cursor-pointer text-xs transition"
                      >
                        {uploadingBanner ? (
                          <Loader2 size={13} className="animate-spin text-orange-500" />
                        ) : (
                          <Upload size={13} />
                        )}
                        <span>{uploadingBanner ? 'Đang tải ảnh...' : 'Chọn ảnh khác'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setBannerForm({ ...bannerForm, HinhAnh: '' })}
                        className="px-3 py-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 font-medium inline-flex items-center gap-1 cursor-pointer text-xs transition"
                      >
                        <Trash2 size={13} />
                        <span>Xóa ảnh</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div
                    onClick={() => !uploadingBanner && bannerFileInputRef.current?.click()}
                    className="border-2 border-dashed border-slate-200 hover:border-orange-400 bg-slate-50/60 hover:bg-orange-50/30 rounded-xl p-6 text-center cursor-pointer transition group"
                  >
                    {uploadingBanner ? (
                      <div className="flex flex-col items-center justify-center gap-2 py-3">
                        <Loader2 size={24} className="animate-spin text-orange-500" />
                        <span className="text-xs font-semibold text-slate-800">
                          Đang tải ảnh banner lên máy chủ...
                        </span>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center justify-center gap-2 py-2">
                        <div className="w-10 h-10 rounded-xl bg-orange-100 text-orange-500 flex items-center justify-center group-hover:scale-105 transition">
                          <Upload size={20} />
                        </div>
                        <div>
                          <p className="text-xs font-bold text-slate-800">Bấm để chọn file ảnh banner từ thiết bị</p>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            Tỉ lệ khuyến nghị 16:9 hoặc 21:9
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Tùy chọn URL */}
                <div className="pt-1.5">
                  <button
                    type="button"
                    onClick={() => setShowUrlInput(!showUrlInput)}
                    className="text-[11px] text-orange-600 hover:underline font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <span>{showUrlInput ? '▲ Ẩn ô nhập link ảnh' : '▼ Hoặc dán link URL ảnh nếu có sẵn'}</span>
                  </button>
                  {showUrlInput && (
                    <input
                      type="text"
                      placeholder="https://..."
                      value={bannerForm.HinhAnh}
                      onChange={(e) => setBannerForm({ ...bannerForm, HinhAnh: e.target.value })}
                      className="w-full mt-1.5 px-3 py-2 border border-slate-200 rounded-lg outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 text-xs bg-white"
                    />
                  )}
                </div>
              </div>

              {/* Đường dẫn liên kết */}
              <div>
                <label className="block font-semibold text-slate-800 mb-1">
                  Đường dẫn liên kết khi nhấn vào banner
                </label>
                <input
                  type="text"
                  placeholder="Ví dụ: /flash-sale, /deals hoặc https://..."
                  value={bannerForm.DuongDanLienKet}
                  onChange={(e) => setBannerForm({ ...bannerForm, DuongDanLienKet: e.target.value })}
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 text-slate-900 font-medium bg-white"
                />
              </div>

              {/* Thứ tự & Trạng thái */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">
                    Thứ tự hiển thị
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={bannerForm.ThuTuHienThi}
                    onChange={(e) => setBannerForm({ ...bannerForm, ThuTuHienThi: e.target.value })}
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 text-slate-900 font-medium bg-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">
                    Trạng thái hiển thị
                  </label>
                  <select
                    value={bannerForm.TrangThai}
                    onChange={(e) => setBannerForm({ ...bannerForm, TrangThai: Number(e.target.value) })}
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl bg-white outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 text-slate-900 font-medium cursor-pointer"
                  >
                    <option value={1}>Đang hiển thị trên slider</option>
                    <option value={0}>Tạm ẩn khỏi trang chủ</option>
                  </select>
                </div>
              </div>

              {/* Modal Footer Buttons */}
              <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setBannerModal(false)}
                  className="px-4 py-2 border border-slate-200 rounded-xl font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer transition"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={uploadingBanner}
                  className="px-5 py-2 bg-orange-500 hover:bg-orange-600 text-white rounded-xl font-bold shadow-xs cursor-pointer transition disabled:opacity-50"
                >
                  {bannerForm.BannerId ? 'Lưu Cập Nhật' : 'Thêm Banner Mới'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default BannerManagement;
