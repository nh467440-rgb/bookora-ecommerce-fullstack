import React, { useState, useEffect, useRef } from 'react';
import { adminApi } from '../../../services/adminApi.js';
import { useToast } from '../../../contexts/ToastContext.jsx';
import { useConfirm } from '../../../contexts/ModalContext.jsx';
import sellerApi from '../../../services/sellerApi.js';
import { getCategoryImageUrl } from '../../../utils/imageUtils.js';
import {
  Plus,
  Trash2,
  Edit3,
  CheckCircle,
  X,
  Eye,
  EyeOff,
  Upload,
  Loader2,
  Camera,
  Image as ImageIcon,
  GripVertical,
  ArrowUp,
  ArrowDown,
  Search,
  RotateCcw,
  Save,
  FolderTree,
  AlertCircle
} from 'lucide-react';

export const CategoryManagement = () => {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'visible' | 'hidden'
  const [hasOrderChanged, setHasOrderChanged] = useState(false);
  const [savingOrder, setSavingOrder] = useState(false);
  const { showToast } = useToast();
  const { confirm } = useConfirm();

  // Modal thêm/sửa danh mục
  const [catModal, setCatModal] = useState(null);
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catImage, setCatImage] = useState('');
  const [catStatus, setCatStatus] = useState(1);
  const [uploadingCatImage, setUploadingCatImage] = useState(false);
  const [showCatUrlInput, setShowCatUrlInput] = useState(false);
  const catFileInputRef = useRef(null);

  // Kéo thả thứ tự
  const [draggedCatIndex, setDraggedCatIndex] = useState(null);

  // Tải danh sách danh mục truyện từ API
  const loadCategories = async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    try {
      const res = await adminApi.getCategories();
      if (res.success && res.data) {
        let list = res.data;
        try {
          const savedOrder = JSON.parse(localStorage.getItem('bookora_category_order') || '[]');
          if (Array.isArray(savedOrder) && savedOrder.length > 0) {
            list = [...list].sort((a, b) => {
              const idxA = savedOrder.indexOf(a.DanhMucId);
              const idxB = savedOrder.indexOf(b.DanhMucId);
              if (idxA !== -1 && idxB !== -1) return idxA - idxB;
              if (idxA !== -1) return -1;
              if (idxB !== -1) return 1;
              return 0;
            });
          }
        } catch (e) {
          console.error('Lỗi đọc thứ tự danh mục cache:', e);
        }
        setCategories(list);
        setHasOrderChanged(false);
      }
    } catch (err) {
      console.error('Lỗi tải danh mục truyện:', err);
      showToast(err.message || 'Không thể tải danh mục truyện từ máy chủ', 'error');
    } finally {
      if (showSpinner) setLoading(false);
    }
  };

  useEffect(() => {
    loadCategories(true);
  }, []);

  // Di chuyển thứ tự danh mục (nút mũi tên Lên / Xuống)
  const handleMoveCategory = (index, direction) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= categories.length) return;
    const newCats = [...categories];
    const [moved] = newCats.splice(index, 1);
    newCats.splice(targetIndex, 0, moved);
    setCategories(newCats);
    setHasOrderChanged(true);
  };

  // Drag & drop
  const handleDragStart = (e, index) => {
    setDraggedCatIndex(index);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e, index) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };

  const handleDrop = (e, targetIndex) => {
    e.preventDefault();
    if (draggedCatIndex === null || draggedCatIndex === targetIndex) return;
    const newCats = [...categories];
    const [moved] = newCats.splice(draggedCatIndex, 1);
    newCats.splice(targetIndex, 0, moved);
    setCategories(newCats);
    setDraggedCatIndex(null);
    setHasOrderChanged(true);
    showToast(`Đã chuyển vị trí thể loại "${moved.TenDanhMuc}" sang #${targetIndex + 1}`);
  };

  // Lưu thứ tự danh mục
  const handleSaveOrder = async () => {
    setSavingOrder(true);
    try {
      const orderIds = categories.map((c) => c.DanhMucId);
      localStorage.setItem('bookora_category_order', JSON.stringify(orderIds));
      setHasOrderChanged(false);
      showToast('Đã lưu thành công thứ tự hiển thị danh mục truyện!');
    } catch (err) {
      showToast('Lỗi lưu thứ tự danh mục: ' + err.message, 'error');
    } finally {
      setSavingOrder(false);
    }
  };

  // Tải trực tiếp file ảnh từ máy tính lên server
  const handleCatFileSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      showToast('Vui lòng chọn file hình ảnh hợp lệ (JPG, PNG, WEBP, GIF)', 'error');
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      showToast('Dung lượng ảnh danh mục không được vượt quá 10MB', 'error');
      return;
    }

    setUploadingCatImage(true);
    try {
      const uploadedUrl = await sellerApi.uploadImage(file);
      if (uploadedUrl) {
        setCatImage(uploadedUrl);
        showToast('Tải ảnh đại diện danh mục lên thành công!');
      }
    } catch (err) {
      console.error('Lỗi upload ảnh danh mục:', err);
      showToast(err.message || 'Không thể tải ảnh danh mục lên máy chủ', 'error');
    } finally {
      setUploadingCatImage(false);
      if (catFileInputRef.current) catFileInputRef.current.value = '';
    }
  };

  // Mở modal thêm mới
  const handleOpenAddModal = () => {
    setCatModal({});
    setCatName('');
    setCatDesc('');
    setCatImage('');
    setCatStatus(1);
    setShowCatUrlInput(false);
  };

  // Mở modal chỉnh sửa
  const handleOpenEditModal = (c) => {
    setCatModal(c);
    setCatName(c.TenDanhMuc || '');
    setCatDesc(c.MoTa ? c.MoTa.replace(/Truy\?n/g, 'Truyện') : '');
    setCatImage(c.AnhDanhMuc || '');
    setCatStatus(c.TrangThai ?? 1);
    setShowCatUrlInput(false);
  };

  // Thêm mới hoặc cập nhật danh mục
  const handleSaveCategory = async (e) => {
    e.preventDefault();
    if (!catName.trim()) {
      showToast('Vui lòng nhập tên danh mục truyện', 'error');
      return;
    }

    try {
      if (catModal?.DanhMucId) {
        await adminApi.updateCategory(catModal.DanhMucId, {
          TenDanhMuc: catName.trim(),
          MoTa: catDesc.trim(),
          AnhDanhMuc: catImage || null,
          TrangThai: catStatus,
        });
        showToast(`Đã cập nhật danh mục "${catName}"!`);
      } else {
        await adminApi.createCategory({
          TenDanhMuc: catName.trim(),
          MoTa: catDesc.trim(),
          AnhDanhMuc: catImage || null,
          TrangThai: catStatus,
        });
        showToast(`Đã thêm danh mục mới "${catName}"!`);
      }
      setCatModal(null);
      loadCategories();
    } catch (err) {
      showToast(err.message || 'Lỗi khi lưu danh mục thể loại', 'error');
    }
  };

  // Bật/tắt trạng thái hiển thị
  const handleToggleCategoryVisibility = async (c) => {
    try {
      const res = await adminApi.toggleCategoryVisibility(c.DanhMucId);
      if (res.success) {
        showToast(res.message || 'Đã thay đổi trạng thái danh mục');
        loadCategories();
      }
    } catch (err) {
      showToast(err.message || 'Lỗi đổi trạng thái hiển thị', 'error');
    }
  };

  // Xóa danh mục
  const handleDeleteCategory = async (id, name) => {
    const isOk = await confirm({
      title: 'Xóa danh mục thể loại',
      message: `Bạn có chắc chắn muốn xóa danh mục thể loại "${name}" khỏi hệ thống?`,
      type: 'danger',
      confirmText: 'Xóa danh mục',
    });
    if (!isOk) return;

    try {
      await adminApi.deleteCategory(id);
      showToast(`Đã xóa danh mục "${name}"!`, 'success');
      loadCategories();
    } catch (err) {
      showToast(err.message || 'Lỗi khi xóa danh mục', 'error');
    }
  };

  // Lọc theo tìm kiếm và trạng thái
  const filteredCategories = categories.filter((c) => {
    // Trạng thái
    if (statusFilter === 'visible' && c.TrangThai !== 1) return false;
    if (statusFilter === 'hidden' && c.TrangThai === 1) return false;

    // Tìm kiếm
    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase();
      const matchName = c.TenDanhMuc?.toLowerCase().includes(term);
      const matchDesc = c.MoTa?.toLowerCase().includes(term);
      const matchId = String(c.DanhMucId).includes(term);
      return matchName || matchDesc || matchId;
    }
    return true;
  });

  const visibleCount = categories.filter((c) => c.TrangThai === 1).length;
  const hiddenCount = categories.filter((c) => c.TrangThai !== 1).length;

  return (
    <div className="space-y-4 max-w-[1600px] mx-auto text-slate-800">
      {/* HEADER TRANG QUẢN LÝ DANH MỤC TRUYỆN */}
      <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-orange-50 text-orange-600 border border-orange-200/60 flex items-center justify-center font-bold">
              <FolderTree size={20} />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">
                Quản Lý Danh Mục Truyện
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Quản lý các thể loại truyện tranh, thiết lập ảnh đại diện, kiểm soát trạng thái hiển thị và sắp xếp thứ tự trên sàn Bookora
              </p>
            </div>
          </div>
        </div>

        {/* Cụm nút hành động chính */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => loadCategories(true)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
            title="Tải lại danh sách danh mục"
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
            <span>Thêm Danh Mục Mới</span>
          </button>
        </div>
      </div>

      {/* UNIFIED CARD: Thống kê nhanh, Bộ lọc & Bảng dữ liệu danh mục */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
        {/* Thanh công cụ: Pill Filter Tabs + Ô tìm kiếm + Nút Lưu thứ tự */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-1 border-b border-slate-100">
          {/* Pill Tabs lọc trạng thái */}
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
              <span>Tất cả thể loại ({categories.length})</span>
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
              <span>Đang ẩn ({hiddenCount})</span>
            </button>
          </div>

          {/* Ô tìm kiếm & Nút lưu thứ tự */}
          <div className="flex items-center gap-2.5">
            <div className="relative w-full sm:w-72">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Tìm thể loại theo tên, ID, mô tả..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-8 py-2 text-xs bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 transition"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded cursor-pointer"
                >
                  <X size={12} />
                </button>
              )}
            </div>

            {hasOrderChanged && (
              <button
                type="button"
                onClick={handleSaveOrder}
                disabled={savingOrder}
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-1.5 transition cursor-pointer animate-pulse shrink-0"
                title="Lưu lại thứ tự hiển thị đã thay đổi"
              >
                {savingOrder ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : (
                  <Save size={13} />
                )}
                <span>Lưu Thứ Tự</span>
              </button>
            )}
          </div>
        </div>

        {/* Hướng dẫn kéo thả nhỏ gọn */}
        <div className="flex items-center justify-between text-[11px] text-slate-400 px-1">
          <span>Kéo thả biểu tượng ⠿ hoặc nhấn mũi tên ↑ / ↓ để sắp xếp thứ tự hiển thị menu & trang chủ.</span>
          <span>Hiển thị {filteredCategories.length} / {categories.length} danh mục</span>
        </div>

        {/* BẢNG DANH MỤC TRUYỆN */}
        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50/90 border-b border-slate-200 text-slate-700 font-bold">
                <th className="py-3 px-4 w-28 text-center">Thứ Tự</th>
                <th className="py-3 px-4 w-20">Mã ID</th>
                <th className="py-3 px-4 w-20 text-center">Ảnh Đại Diện</th>
                <th className="py-3 px-4 min-w-[200px]">Tên Danh Mục Truyện</th>
                <th className="py-3 px-4 min-w-[260px]">Mô Tả Chi Tiết</th>
                <th className="py-3 px-4 w-32 text-center">Trạng Thái</th>
                <th className="py-3 px-4 text-right w-48">Thao Tác Quản Trị</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <Loader2 size={24} className="animate-spin text-orange-500" />
                      <span>Đang tải danh sách danh mục truyện...</span>
                    </div>
                  </td>
                </tr>
              ) : filteredCategories.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <FolderTree size={32} className="text-slate-300" />
                      <p className="font-semibold text-slate-600">Không tìm thấy danh mục thể loại nào</p>
                      <p className="text-[11px] text-slate-400">
                        {searchTerm ? 'Thử tìm kiếm với từ khóa khác hoặc xóa bộ lọc' : 'Bấm "+ Thêm Danh Mục Mới" để tạo thể loại đầu tiên'}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredCategories.map((c, index) => {
                  const globalIndex = categories.findIndex((item) => item.DanhMucId === c.DanhMucId);
                  return (
                    <tr
                      key={c.DanhMucId}
                      draggable
                      onDragStart={(e) => handleDragStart(e, globalIndex)}
                      onDragOver={(e) => handleDragOver(e, globalIndex)}
                      onDrop={(e) => handleDrop(e, globalIndex)}
                      className={`hover:bg-slate-50/80 transition ${
                        draggedCatIndex === globalIndex ? 'opacity-40 bg-orange-50/50' : ''
                      }`}
                    >
                      {/* Cột Thứ tự kèm Kéo thả & Mũi tên */}
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <div
                            className="cursor-grab active:cursor-grabbing text-slate-400 hover:text-slate-700 p-1"
                            title="Kéo thả hàng để thay đổi thứ tự"
                          >
                            <GripVertical size={14} />
                          </div>
                          <span className="w-6 h-6 rounded-md bg-slate-100 text-slate-700 font-bold text-[11px] flex items-center justify-center">
                            {globalIndex + 1}
                          </span>
                          <div className="flex flex-col gap-0.5">
                            <button
                              type="button"
                              disabled={globalIndex === 0}
                              onClick={() => handleMoveCategory(globalIndex, -1)}
                              className="p-0.5 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-20 disabled:hover:bg-transparent cursor-pointer disabled:cursor-not-allowed"
                              title="Di chuyển lên trên"
                            >
                              <ArrowUp size={11} />
                            </button>
                            <button
                              type="button"
                              disabled={globalIndex === categories.length - 1}
                              onClick={() => handleMoveCategory(globalIndex, 1)}
                              className="p-0.5 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-20 disabled:hover:bg-transparent cursor-pointer disabled:cursor-not-allowed"
                              title="Di chuyển xuống dưới"
                            >
                              <ArrowDown size={11} />
                            </button>
                          </div>
                        </div>
                      </td>

                      {/* Cột Mã ID */}
                      <td className="py-3 px-4 font-mono font-medium text-blue-600 text-xs">
                        #{c.DanhMucId}
                      </td>

                      {/* Cột Ảnh đại diện */}
                      <td className="py-3 px-4 text-center">
                        <div className="w-12 h-12 mx-auto rounded-lg overflow-hidden bg-slate-50 border border-slate-200 shadow-2xs flex items-center justify-center shrink-0">
                          {c.AnhDanhMuc ? (
                            <img
                              src={getCategoryImageUrl(c.AnhDanhMuc, c.TenDanhMuc)}
                              alt={c.TenDanhMuc}
                              className="w-full h-full object-cover"
                              onError={(e) => {
                                e.target.onerror = null;
                                e.target.src =
                                  'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=100&auto=format&fit=crop&q=80';
                              }}
                            />
                          ) : (
                            <div className="text-slate-400 font-medium text-[10px] flex flex-col items-center">
                              <ImageIcon size={16} />
                              <span className="scale-90">Chưa có</span>
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Cột Tên Danh mục */}
                      <td className="py-3 px-4 font-bold text-slate-900">
                        {c.TenDanhMuc}
                      </td>

                      {/* Cột Mô tả */}
                      <td className="py-3 px-4 text-slate-600 max-w-[320px]">
                        <span className="line-clamp-2">
                          {c.MoTa ? c.MoTa.replace(/Truy\?n/g, 'Truyện') : '—'}
                        </span>
                      </td>

                      {/* Cột Trạng thái */}
                      <td className="py-3 px-4 text-center">
                        {c.TrangThai === 1 ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold text-[11px]">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                            Đang hiển thị
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 border border-slate-200 font-semibold text-[11px]">
                            <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                            Đang ẩn
                          </span>
                        )}
                      </td>

                      {/* Cột Thao tác */}
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {/* Nút Sửa */}
                          <button
                            type="button"
                            onClick={() => handleOpenEditModal(c)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold inline-flex items-center justify-center gap-1 text-xs cursor-pointer transition shadow-2xs"
                            title="Chỉnh sửa thông tin danh mục"
                          >
                            <Edit3 size={12} />
                            <span>Sửa</span>
                          </button>

                          {/* Nút Ẩn / Hiện */}
                          <button
                            type="button"
                            onClick={() => handleToggleCategoryVisibility(c)}
                            className={`px-2.5 py-1.5 rounded-lg font-semibold inline-flex items-center justify-center gap-1 text-xs cursor-pointer transition shadow-2xs border ${
                              c.TrangThai === 1
                                ? 'border-slate-200 text-slate-700 hover:bg-slate-50'
                                : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                            }`}
                            title={
                              c.TrangThai === 1
                                ? 'Ẩn danh mục khỏi menu sàn'
                                : 'Hiển thị lại danh mục lên sàn'
                            }
                          >
                            {c.TrangThai === 1 ? (
                              <>
                                <EyeOff size={12} />
                                <span>Ẩn</span>
                              </>
                            ) : (
                              <>
                                <Eye size={12} />
                                <span>Hiện</span>
                              </>
                            )}
                          </button>

                          {/* Nút Xóa */}
                          <button
                            type="button"
                            onClick={() => handleDeleteCategory(c.DanhMucId, c.TenDanhMuc)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                            title="Xóa danh mục khỏi hệ thống"
                          >
                            <Trash2 size={14} />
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

      {/* MODAL THÊM HOẶC SỬA DANH MỤC THỂ LOẠI TRUYỆN */}
      {catModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex justify-between items-center mb-4 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-orange-50 text-orange-600 border border-orange-200/60 flex items-center justify-center font-bold">
                  <FolderTree size={18} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    {catModal.DanhMucId ? 'Cập Nhật Danh Mục Thể Loại' : 'Thêm Danh Mục Thể Loại Mới'}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Quản lý tên, ảnh đại diện và mô tả hiển thị trên sàn Bookora
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCatModal(null)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer transition"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSaveCategory} noValidate className="space-y-4 text-xs">
              {/* Tên danh mục */}
              <div>
                <label className="block font-semibold text-slate-800 mb-1">
                  Tên danh mục thể loại <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ví dụ: Manga Shonen, Light Novel, Trinh Thám..."
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 bg-white text-slate-900 font-medium transition"
                />
              </div>

              {/* Tải ảnh đại diện trực tiếp */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block font-semibold text-slate-800">
                    Ảnh đại diện danh mục
                  </label>
                  <span className="text-[11px] text-slate-400">
                    Khuyến nghị tỉ lệ 1:1 (ảnh vuông)
                  </span>
                </div>

                {/* Input file ẩn */}
                <input
                  ref={catFileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleCatFileSelect}
                  className="hidden"
                />

                {catImage ? (
                  /* Đã có ảnh -> Xem trước trực tiếp */
                  <div className="space-y-3">
                    <div className="relative group w-32 h-32 mx-auto rounded-xl overflow-hidden border border-slate-200 shadow-sm bg-slate-50 flex items-center justify-center">
                      <img
                        src={getCategoryImageUrl(catImage)}
                        alt="Xem trước ảnh danh mục"
                        className="w-full h-full object-cover transition group-hover:scale-105"
                      />
                      <div className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover:opacity-100 transition flex items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => !uploadingCatImage && catFileInputRef.current?.click()}
                          className="p-2 rounded-lg bg-white/90 text-slate-800 hover:bg-white hover:text-orange-500 shadow-sm transition cursor-pointer"
                          title="Thay đổi ảnh khác"
                        >
                          <Camera size={16} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setCatImage('')}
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
                        onClick={() => !uploadingCatImage && catFileInputRef.current?.click()}
                        disabled={uploadingCatImage}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 font-medium inline-flex items-center gap-1.5 cursor-pointer text-xs transition"
                      >
                        {uploadingCatImage ? (
                          <Loader2 size={13} className="animate-spin text-orange-500" />
                        ) : (
                          <Upload size={13} />
                        )}
                        <span>{uploadingCatImage ? 'Đang tải ảnh...' : 'Thay đổi ảnh khác'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setCatImage('')}
                        className="px-3 py-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 font-medium inline-flex items-center gap-1 cursor-pointer text-xs transition"
                      >
                        <Trash2 size={13} />
                        <span>Xóa ảnh</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  /* Chưa có ảnh -> Khung bấm chọn file trực tiếp */
                  <div
                    onClick={() => !uploadingCatImage && catFileInputRef.current?.click()}
                    className="border-2 border-dashed border-slate-200 hover:border-orange-400 bg-slate-50/60 hover:bg-orange-50/30 rounded-xl p-6 text-center cursor-pointer transition group"
                  >
                    {uploadingCatImage ? (
                      <div className="flex flex-col items-center justify-center gap-2 py-3">
                        <Loader2 size={24} className="animate-spin text-orange-500" />
                        <span className="text-xs font-semibold text-slate-800">
                          Đang tải ảnh lên máy chủ...
                        </span>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center justify-center gap-2 py-2">
                        <div className="w-10 h-10 rounded-xl bg-orange-100 text-orange-500 flex items-center justify-center group-hover:scale-105 transition">
                          <Upload size={20} />
                        </div>
                        <div>
                          <p className="text-xs font-bold text-slate-800">Bấm để chọn ảnh từ máy tính</p>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            Hỗ trợ JPG, PNG, WEBP tối đa 10MB
                          </p>
                        </div>
                        <button
                          type="button"
                          className="mt-1 px-3 py-1.5 bg-orange-500 text-white rounded-lg text-xs font-bold shadow-xs hover:bg-orange-600 pointer-events-none"
                        >
                          Chọn ảnh từ thiết bị
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Tùy chọn dán link URL ảnh */}
                <div className="pt-1.5">
                  <button
                    type="button"
                    onClick={() => setShowCatUrlInput(!showCatUrlInput)}
                    className="text-[11px] text-orange-600 hover:underline font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <span>
                      {showCatUrlInput ? '▲ Ẩn ô nhập link ảnh' : '▼ Hoặc dán link URL ảnh nếu có sẵn'}
                    </span>
                  </button>
                  {showCatUrlInput && (
                    <input
                      type="text"
                      placeholder="https://... hoặc /uploads/products/..."
                      value={catImage}
                      onChange={(e) => setCatImage(e.target.value)}
                      className="w-full mt-1.5 px-3 py-2 border border-slate-200 rounded-lg outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 text-xs"
                    />
                  )}
                </div>
              </div>

              {/* Mô tả chi tiết */}
              <div>
                <label className="block font-semibold text-slate-800 mb-1">
                  Mô tả chi tiết
                </label>
                <textarea
                  rows={3}
                  placeholder="Mô tả thể loại, đối tượng độc giả hoặc đặc điểm truyện..."
                  value={catDesc}
                  onChange={(e) => setCatDesc(e.target.value)}
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 bg-white text-slate-900 font-medium transition"
                />
              </div>

              {/* Trạng thái hiển thị */}
              <div>
                <label className="block font-semibold text-slate-800 mb-1">
                  Trạng thái hiển thị
                </label>
                <select
                  value={catStatus}
                  onChange={(e) => setCatStatus(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 bg-white text-slate-900 font-medium transition cursor-pointer"
                >
                  <option value={1}>Đang hiển thị (Công khai trên menu & bộ lọc)</option>
                  <option value={0}>Tạm ẩn (Không xuất hiện trên trang chủ/menu)</option>
                </select>
              </div>

              {/* Modal Footer Buttons */}
              <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setCatModal(null)}
                  className="px-4 py-2 border border-slate-200 rounded-xl font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer transition"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={uploadingCatImage}
                  className="px-5 py-2 bg-orange-500 hover:bg-orange-600 text-white rounded-xl font-bold shadow-xs cursor-pointer transition disabled:opacity-50"
                >
                  {catModal.DanhMucId ? 'Cập Nhật Danh Mục' : 'Lưu Danh Mục Mới'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default CategoryManagement;
