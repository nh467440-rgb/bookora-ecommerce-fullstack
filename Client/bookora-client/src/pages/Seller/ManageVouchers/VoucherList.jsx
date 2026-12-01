import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../../../contexts/AuthContext.jsx';
import { useToast } from '../../../contexts/ToastContext.jsx';
import { useConfirm } from '../../../contexts/ModalContext.jsx';
import sellerApi from '../../../services/sellerApi.js';
import ShopVoucherFundCard from './ShopVoucherFundCard.jsx';
import { 
  Ticket, 
  Plus, 
  Trash2, 
  Power, 
  Percent, 
  Coins, 
  Calendar,
  AlertCircle,
  RefreshCw,
  Loader2,
  CheckCircle2,
  Edit3,
  X,
  Sparkles
} from 'lucide-react';

export default function VoucherList() {
  const { user } = useAuth();
  const userId = user?.NguoiDungId || 2;
  const formRef = useRef(null);

  const [shopId, setShopId] = useState(null);
  const [vouchers, setVouchers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingVoucher, setEditingVoucher] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const { showToast } = useToast();
  const { confirm } = useConfirm();
  const [errorMsg, setErrorMsg] = useState('');

  const [formData, setFormData] = useState({
    maCode: '',
    loaiGiamGia: 'PhanTram',
    giaTriGiam: 15,
    donHangToiThieu: 100000,
    giamToiDa: 30000,
    soLuotSuDung: 100,
  });

  const loadVouchers = async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const shop = await sellerApi.getShop(userId).catch(() => null);
      const sId = shop?.CuaHangId;
      if (sId) {
        setShopId(sId);
        const data = await sellerApi.getVouchers(sId);
        if (Array.isArray(data)) {
          setVouchers(data);
        }
      } else {
        setVouchers([]);
      }
    } catch (err) {
      console.error('Lỗi khi tải mã giảm giá:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadVouchers();
  }, [userId]);

  const formatCurrency = (val) => {
    return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(val || 0);
  };

  // Đổi loại giảm giá
  const handleTypeChange = (newType) => {
    setErrorMsg('');
    if (newType === 'PhanTram') {
      setFormData((prev) => ({
        ...prev,
        loaiGiamGia: 'PhanTram',
        giaTriGiam: Number(prev.giaTriGiam) > 100 ? 15 : (prev.giaTriGiam || 15),
        giamToiDa: prev.giamToiDa || 30000,
      }));
    } else {
      setFormData((prev) => ({
        ...prev,
        loaiGiamGia: 'SoTien',
        giaTriGiam: Number(prev.giaTriGiam) <= 100 ? 20000 : prev.giaTriGiam,
        giamToiDa: '',
      }));
    }
  };

  // Tính toán validation theo thời gian thực (Real-time form validation)
  const isPercent = formData.loaiGiamGia === 'PhanTram';
  const giaTriNum = formData.giaTriGiam !== '' ? Number(formData.giaTriGiam) : NaN;
  const minOrderNum = formData.donHangToiThieu !== '' ? Number(formData.donHangToiThieu) : NaN;
  const maxDiscNum = formData.giamToiDa !== '' && formData.giamToiDa !== null && formData.giamToiDa !== undefined
    ? Number(formData.giamToiDa)
    : null;
  const usesNum = formData.soLuotSuDung !== '' ? Number(formData.soLuotSuDung) : NaN;

  // Lỗi %: Phải từ 1 đến 100, không được <= 0 hoặc > 100 (như 6000%)
  const percentError = isPercent && (isNaN(giaTriNum) || giaTriNum < 1 || giaTriNum > 100)
    ? 'Giá trị giảm theo phần trăm phải nằm trong khoảng từ 1% đến 100%.'
    : '';

  // Lỗi Tiền cố định: Phải > 0 và nhỏ hơn đơn tối thiểu (nếu có đơn tối thiểu)
  const fixedError = !isPercent && (isNaN(giaTriNum) || giaTriNum <= 0)
    ? 'Số tiền giảm phải lớn hơn 0 VNĐ.'
    : (!isPercent && !isNaN(minOrderNum) && minOrderNum > 0 && !isNaN(giaTriNum) && giaTriNum >= minOrderNum)
    ? `Số tiền giảm (${formatCurrency(giaTriNum)}) phải nhỏ hơn Đơn hàng tối thiểu (${formatCurrency(minOrderNum)}).`
    : '';

  // Lỗi Đơn tối thiểu: >= 0
  const minOrderError = !isNaN(minOrderNum) && minOrderNum < 0
    ? 'Đơn hàng tối thiểu không được là số âm.'
    : '';

  // Lỗi Lượt sử dụng: >= 1
  const usesError = !isNaN(usesNum) && usesNum < 1
    ? 'Số lượt sử dụng tối đa phải từ 1 lượt trở lên.'
    : '';

  // Lỗi & cảnh báo Giảm tối đa
  const maxDiscError = isPercent && maxDiscNum !== null && maxDiscNum <= 0
    ? 'Mức giảm tối đa phải lớn hơn 0 VNĐ (hoặc để trống nếu không giới hạn).'
    : '';

  const maxDiscWarning = isPercent && maxDiscNum !== null && maxDiscNum > 0 && !isNaN(minOrderNum) && minOrderNum > 0 && maxDiscNum > minOrderNum
    ? `Cảnh báo: Giảm tối đa (${formatCurrency(maxDiscNum)}) đang lớn hơn Đơn hàng tối thiểu (${formatCurrency(minOrderNum)}).`
    : '';

  const hasFormError = Boolean(percentError || fixedError || minOrderError || usesError || maxDiscError);

  // Mở chế độ Chỉnh sửa voucher có sẵn
  const handleStartEdit = (v) => {
    setEditingVoucher(v);
    setErrorMsg('');
    setFormData({
      maCode: v.MaCode || '',
      loaiGiamGia: v.LoaiGiamGia || 'PhanTram',
      giaTriGiam: v.GiaTriGiam ?? 15,
      donHangToiThieu: v.DonHangToiThieu ?? 0,
      giamToiDa: v.LoaiGiamGia === 'PhanTram' && v.GiamToiDa ? v.GiamToiDa : '',
      soLuotSuDung: v.SoLuotSuDung ?? 100,
    });
    setShowCreateForm(true);
    setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  // Hủy chỉnh sửa
  const handleCancelEdit = () => {
    setEditingVoucher(null);
    setErrorMsg('');
    setFormData({
      maCode: '',
      loaiGiamGia: 'PhanTram',
      giaTriGiam: 15,
      donHangToiThieu: 100000,
      giamToiDa: 30000,
      soLuotSuDung: 100,
    });
    setShowCreateForm(false);
  };

  // Xử lý gửi Form (Tạo mới hoặc Cập nhật)
  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!formData.maCode.trim()) {
      setErrorMsg('Vui lòng nhập mã coupon (Ví dụ: COMIC15)');
      return;
    }

    if (hasFormError) {
      setErrorMsg(percentError || fixedError || minOrderError || usesError || maxDiscError);
      return;
    }

    setSubmitting(true);
    setErrorMsg('');

    try {
      const shop = await sellerApi.getShop(userId).catch(() => null);
      const shopId = shop?.CuaHangId;
      if (!shopId) {
        setErrorMsg('Không tìm thấy gian hàng của bạn để phát hành mã giảm giá. Vui lòng thiết lập hồ sơ gian hàng trước.');
        setSubmitting(false);
        return;
      }

      const val = Number(formData.giaTriGiam);
      const minOrder = Number(formData.donHangToiThieu) || 0;
      const uses = Number(formData.soLuotSuDung) || 100;
      const maxDisc = formData.loaiGiamGia === 'PhanTram' && formData.giamToiDa !== '' && formData.giamToiDa !== null
        ? Number(formData.giamToiDa)
        : null;

      const payload = {
        ShopId: shopId,
        UserId: userId,
        MaCode: formData.maCode.toUpperCase().trim(),
        MoTa: `Giảm ${formData.giaTriGiam}${formData.loaiGiamGia === 'PhanTram' ? '%' : 'đ'} cho đơn từ ${formatCurrency(minOrder)}`,
        LoaiGiamGia: formData.loaiGiamGia,
        GiaTriGiam: val,
        DonHangToiThieu: minOrder,
        GiamToiDa: maxDisc,
        SoLuotSuDung: uses,
      };

      if (editingVoucher) {
        await sellerApi.updateVoucher(editingVoucher.MaGiamGiaId, payload);
        showToast(`Đã cập nhật mã ${payload.MaCode} thành công!`);
        setEditingVoucher(null);
      } else {
        await sellerApi.createVoucher(payload);
        showToast(`Đã tạo mã ${payload.MaCode} thành công! Mã đang chờ Quản trị viên duyệt trước khi áp dụng.`);
      }

      setShowCreateForm(false);
      setFormData({
        maCode: '',
        loaiGiamGia: 'PhanTram',
        giaTriGiam: 15,
        donHangToiThieu: 100000,
        giamToiDa: 30000,
        soLuotSuDung: 100,
      });
      loadVouchers(true);
    } catch (err) {
      console.error('Lỗi khi lưu voucher:', err);
      const serverMsg = err.response?.data?.message || err.response?.data?.Message || err.message;
      setErrorMsg(serverMsg || 'Không thể lưu mã giảm giá trên máy chủ');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (id, currentStatus) => {
    try {
      await sellerApi.toggleVoucher(id);
      setVouchers((prev) =>
        prev.map((v) => (v.MaGiamGiaId === id ? { ...v, TrangThai: !v.TrangThai } : v))
      );
      showToast(currentStatus ? 'Đã tạm ngưng áp dụng mã giảm giá' : 'Đã kích hoạt mã giảm giá');
    } catch (err) {
      showToast(err.message || 'Lỗi thay đổi trạng thái', 'error');
    }
  };

  const handleDeleteVoucher = async (id, code) => {
    const isOk = await confirm({
      title: 'Xóa mã giảm giá',
      message: `Bạn có chắc chắn muốn xóa vĩnh viễn mã giảm giá "${code}" khỏi gian hàng?`,
      type: 'danger',
      confirmText: 'Xóa mã',
    });
    if (!isOk) return;

    try {
      await sellerApi.deleteVoucher(id);
      setVouchers((prev) => prev.filter((v) => v.MaGiamGiaId !== id));
      if (editingVoucher?.MaGiamGiaId === id) {
        handleCancelEdit();
      }
      showToast(`Đã xóa mã giảm giá "${code}" thành công`, 'success');
    } catch (err) {
      showToast(err.message || 'Lỗi khi xóa mã giảm giá', 'error');
    }
  };

  const getStatusInfo = (v) => {
    if (!v.TrangThai) {
      return {
        label: 'Tạm ngưng',
        className: 'bg-slate-100 text-slate-600 border-slate-200',
        dotColor: 'bg-slate-400'
      };
    }

    const maxUses = v.SoLuotSuDung ?? Infinity;
    const used = v.SoLuotDaSuDung ?? 0;
    if (maxUses > 0 && used >= maxUses) {
      return {
        label: 'Hết lượt',
        className: 'bg-slate-100 text-slate-600 border-slate-200',
        dotColor: 'bg-slate-400'
      };
    }

    const now = new Date();
    if (v.NgayKetThuc) {
      const endDate = new Date(v.NgayKetThuc);
      if (!isNaN(endDate) && endDate < now) {
        return {
          label: 'Đã kết thúc',
          className: 'bg-slate-100 text-slate-600 border-slate-200',
          dotColor: 'bg-slate-400'
        };
      }
    }

    if (v.NgayBatDau) {
      const startDate = new Date(v.NgayBatDau);
      if (!isNaN(startDate) && startDate > now) {
        return {
          label: 'Sắp diễn ra',
          className: 'bg-amber-50 text-amber-700 border-amber-200',
          dotColor: 'bg-amber-500'
        };
      }
    }

    return {
      label: 'Đang diễn ra',
      className: 'bg-blue-50 text-blue-700 border-blue-200',
      dotColor: 'bg-blue-600'
    };
  };

  const getDiscountDisplay = (v) => {
    const isP = v.LoaiGiamGia === 'PhanTram';
    const val = Number(v.GiaTriGiam) || 0;
    if (isP) {
      return `${val}%`;
    }
    return formatCurrency(val);
  };

  return (
    <div className="space-y-6">
      {/* Quỹ Trợ Giá Khuyến Mãi Gian Hàng */}
      <ShopVoucherFundCard shopId={shopId} onFundUpdated={() => {}} />

      {/* Unified Single Card */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {/* Header Section */}
        <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 tracking-tight flex items-center gap-2">
              <span>Mã Giảm Giá Toàn Shop</span>
              {vouchers.length > 0 && (
                <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-600 border border-blue-200">
                  {vouchers.length} mã
                </span>
              )}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tạo và quản lý các mã coupon ưu đãi giảm giá cho khách mua sách tại gian hàng của bạn
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => loadVouchers(true)}
              disabled={refreshing}
              className="flex items-center gap-1.5 px-3 py-2 border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-blue-600' : ''}`} />
              <span>Làm mới</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (editingVoucher) {
                  handleCancelEdit();
                } else {
                  setShowCreateForm(!showCreateForm);
                  setErrorMsg('');
                }
              }}
              className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 text-white rounded-lg text-xs font-bold hover:bg-blue-700 shadow-xs transition-colors cursor-pointer"
            >
              {showCreateForm ? (
                <>
                  <X className="w-4 h-4" />
                  <span>{editingVoucher ? 'Đóng Form Sửa' : 'Đóng Form'}</span>
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  <span>Tạo Coupon Mới</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Create / Edit Voucher Form Panel */}
        {showCreateForm && (
          <div ref={formRef} className="p-5 bg-slate-50/70 border-b border-slate-200">
            <form onSubmit={handleSubmit} noValidate className="bg-white p-5 rounded-xl border border-blue-200 shadow-xs space-y-4 animate-in fade-in slide-in-from-top-2">
              <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-slate-900">
                      {editingVoucher ? `Chỉnh Sửa Mã Giảm Giá: ${editingVoucher.MaCode}` : 'Thiết Lập Mã Giảm Giá Mới Cho Gian Hàng'}
                    </h3>
                    {editingVoucher && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-700 border border-blue-200 flex items-center gap-1">
                        <Edit3 className="w-3 h-3" /> Chế độ chỉnh sửa
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {editingVoucher
                      ? 'Cập nhật lại các thông số mã coupon để sửa sai dữ liệu. Dữ liệu sẽ lưu thẳng vào cơ sở dữ liệu.'
                      : 'Mã coupon chỉ áp dụng cho sản phẩm thuộc gian hàng của bạn và sẽ có hiệu lực sau khi Quản trị viên duyệt'}
                  </p>
                </div>
                <div className="p-2 bg-blue-50 text-blue-600 rounded-lg">
                  {editingVoucher ? <Edit3 className="w-5 h-5" /> : <Ticket className="w-5 h-5" />}
                </div>
              </div>

              {errorMsg && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-center gap-2 animate-in fade-in">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span className="font-semibold">{errorMsg}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                {/* 1. Mã Coupon */}
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Mã Coupon (Code) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="Ví dụ: COMIC15"
                    value={formData.maCode}
                    onChange={(e) => setFormData({ ...formData, maCode: e.target.value.toUpperCase() })}
                    required
                    className="w-full px-3 py-2 uppercase font-mono font-bold text-blue-600 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                  />
                  <p className="text-[10px] text-slate-400 mt-0.5">Viết liền, không dấu (ví dụ: BOOK10, VIP20)</p>
                </div>

                {/* 2. Loại giảm giá */}
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Loại giảm giá</label>
                  <select
                    value={formData.loaiGiamGia}
                    onChange={(e) => handleTypeChange(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 bg-white focus:outline-hidden text-slate-800 font-medium"
                  >
                    <option value="PhanTram">Theo Phần Trăm (%)</option>
                    <option value="SoTien">Theo Số Tiền Cố Định (VNĐ)</option>
                  </select>
                  <p className="text-[10px] text-slate-400 mt-0.5">Chọn giảm theo % đơn hàng hoặc tiền cố định</p>
                </div>

                {/* 3. Giá trị giảm */}
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Giá trị giảm ({isPercent ? '%' : 'VNĐ'}) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    min={isPercent ? "1" : "1000"}
                    max={isPercent ? "100" : undefined}
                    step={isPercent ? "1" : "1000"}
                    placeholder={isPercent ? "1 - 100" : "Ví dụ: 20000"}
                    value={formData.giaTriGiam}
                    onChange={(e) => {
                      const v = e.target.value;
                      setFormData({ ...formData, giaTriGiam: v === '' ? '' : Number(v) });
                    }}
                    required
                    className={`w-full px-3 py-2 font-mono font-bold border rounded-lg focus:ring-2 focus:outline-hidden text-slate-800 transition-colors ${
                      (percentError || fixedError)
                        ? 'border-red-400 focus:ring-red-400 bg-red-50/20'
                        : 'border-slate-200 focus:ring-blue-500'
                    }`}
                  />
                  {percentError && (
                    <p className="text-[11px] text-red-600 font-semibold mt-1 flex items-center gap-1 animate-in fade-in">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {percentError}
                    </p>
                  )}
                  {fixedError && (
                    <p className="text-[11px] text-red-600 font-semibold mt-1 flex items-center gap-1 animate-in fade-in">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {fixedError}
                    </p>
                  )}
                  {!percentError && !fixedError && isPercent && (
                    <p className="text-[10px] text-slate-400 mt-0.5">Nhập từ 1 đến 100%</p>
                  )}
                </div>

                {/* 4. Đơn hàng tối thiểu */}
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Đơn hàng tối thiểu (VNĐ)</label>
                  <input
                    type="number"
                    min="0"
                    step="10000"
                    placeholder="0"
                    value={formData.donHangToiThieu}
                    onChange={(e) => {
                      const v = e.target.value;
                      setFormData({ ...formData, donHangToiThieu: v === '' ? '' : Number(v) });
                    }}
                    className={`w-full px-3 py-2 font-mono border rounded-lg focus:ring-2 focus:outline-hidden text-slate-800 transition-colors ${
                      minOrderError ? 'border-red-400 focus:ring-red-400 bg-red-50/20' : 'border-slate-200 focus:ring-blue-500'
                    }`}
                  />
                  {minOrderError ? (
                    <p className="text-[11px] text-red-600 font-semibold mt-1 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {minOrderError}
                    </p>
                  ) : (
                    <p className="text-[10px] text-slate-400 mt-0.5">Đặt 0 nếu áp dụng cho mọi giá trị đơn</p>
                  )}
                </div>

                {/* 5. Giảm tối đa */}
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Giảm tối đa (VNĐ) {!isPercent && <span className="text-slate-400 font-normal">(Chỉ áp dụng cho %)</span>}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="5000"
                    value={isPercent ? (formData.giamToiDa ?? '') : ''}
                    onChange={(e) => {
                      const v = e.target.value;
                      setFormData({ ...formData, giamToiDa: v === '' ? '' : Number(v) });
                    }}
                    disabled={!isPercent}
                    placeholder={isPercent ? "Để trống nếu không giới hạn" : "Không áp dụng cho giảm cố định"}
                    className={`w-full px-3 py-2 font-mono border rounded-lg focus:ring-2 focus:outline-hidden text-slate-800 transition-colors ${
                      !isPercent
                        ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed select-none'
                        : maxDiscError
                        ? 'border-red-400 focus:ring-red-400 bg-red-50/20'
                        : 'border-slate-200 focus:ring-blue-500'
                    }`}
                  />
                  {maxDiscError && (
                    <p className="text-[11px] text-red-600 font-semibold mt-1 flex items-center gap-1 animate-in fade-in">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {maxDiscError}
                    </p>
                  )}
                  {maxDiscWarning && !maxDiscError && (
                    <p className="text-[11px] text-amber-600 font-medium mt-1 flex items-center gap-1 animate-in fade-in">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {maxDiscWarning}
                    </p>
                  )}
                  {!maxDiscError && !maxDiscWarning && isPercent && (
                    <p className="text-[10px] text-slate-400 mt-0.5">Trần tiền giảm tối đa khi mua đơn lớn</p>
                  )}
                </div>

                {/* 6. Số lượt sử dụng tối đa */}
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Số lượt sử dụng tối đa</label>
                  <input
                    type="number"
                    min="1"
                    placeholder="100"
                    value={formData.soLuotSuDung}
                    onChange={(e) => {
                      const v = e.target.value;
                      setFormData({ ...formData, soLuotSuDung: v === '' ? '' : Number(v) });
                    }}
                    className={`w-full px-3 py-2 font-mono border rounded-lg focus:ring-2 focus:outline-hidden text-slate-800 transition-colors ${
                      usesError ? 'border-red-400 focus:ring-red-400 bg-red-50/20' : 'border-slate-200 focus:ring-blue-500'
                    }`}
                  />
                  {usesError ? (
                    <p className="text-[11px] text-red-600 font-semibold mt-1 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {usesError}
                    </p>
                  ) : (
                    <p className="text-[10px] text-slate-400 mt-0.5">Tổng số lần mã này được sử dụng</p>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={editingVoucher ? handleCancelEdit : () => setShowCreateForm(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg text-slate-600 font-semibold hover:bg-slate-50 transition-colors text-xs cursor-pointer"
                >
                  {editingVoucher ? 'Hủy sửa' : 'Hủy bỏ'}
                </button>
                <button
                  type="submit"
                  disabled={submitting || hasFormError}
                  className={`px-5 py-2 text-white rounded-lg font-bold flex items-center gap-1.5 shadow-xs transition-colors text-xs cursor-pointer ${
                    hasFormError
                      ? 'bg-slate-400 cursor-not-allowed'
                      : editingVoucher
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-blue-600 hover:bg-blue-700'
                  }`}
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : editingVoucher ? (
                    <CheckCircle2 className="w-4 h-4" />
                  ) : (
                    <Plus className="w-4 h-4" />
                  )}
                  <span>{editingVoucher ? 'Cập Nhật Voucher' : 'Phát Hành Voucher Ngay'}</span>
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Vouchers Grid Section */}
        <div className="p-5">
          {loading ? (
            <div className="py-20 flex flex-col items-center justify-center space-y-2">
              <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
              <p className="text-xs text-slate-500 font-medium">Đang tải danh sách coupon từ máy chủ...</p>
            </div>
          ) : vouchers.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <Ticket className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="text-sm font-semibold text-slate-700">Chưa có mã giảm giá nào</p>
              <p className="text-xs text-slate-400">Hãy nhấn "Tạo Coupon Mới" để tạo ưu đãi cho độc giả mua sách</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {vouchers.map((v) => {
                const statusInfo = getStatusInfo(v);
                const discountDisplay = getDiscountDisplay(v);
                const isSelectedForEdit = editingVoucher?.MaGiamGiaId === v.MaGiamGiaId;
                const hasAbnormalPercent = v.LoaiGiamGia === 'PhanTram' && v.GiaTriGiam > 100;

                return (
                  <div
                    key={v.MaGiamGiaId}
                    className={`p-4 rounded-xl border bg-white transition-all flex flex-col justify-between space-y-3 relative overflow-hidden shadow-2xs ${
                      isSelectedForEdit
                        ? 'border-blue-500 ring-2 ring-blue-200 bg-blue-50/20'
                        : hasAbnormalPercent
                        ? 'border-red-300 border-dashed bg-red-50/15'
                        : 'border-slate-300 border-dashed hover:border-blue-400 hover:bg-blue-50/10'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <Ticket className="w-4 h-4 text-blue-600" />
                          <span className="font-mono font-bold text-sm text-slate-900 tracking-wider">
                            {v.MaCode}
                          </span>
                          {isSelectedForEdit && (
                            <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-blue-600 text-white">
                              Đang sửa
                            </span>
                          )}
                        </div>

                        <p className="text-xs font-bold text-slate-900 mt-1.5 flex items-center gap-1.5 flex-wrap">
                          <span>Giảm {discountDisplay}</span>
                          {hasAbnormalPercent && (
                            <span
                              className="text-[10px] font-bold text-red-600 bg-red-100 border border-red-300 px-1.5 py-0.2 rounded cursor-pointer"
                              title="Mã này có mức giảm % không hợp lệ (> 100%), vui lòng bấm 'Sửa' để chỉnh lại"
                              onClick={() => handleStartEdit(v)}
                            >
                              ⚠️ Cần sửa lại %
                            </span>
                          )}
                        </p>

                        <p className="text-[11px] text-slate-600 mt-0.5">
                          Đơn tối thiểu: <span className="font-semibold text-slate-800">{formatCurrency(v.DonHangToiThieu)}</span>
                        </p>
                        {v.GiamToiDa && (
                          <p className="text-[10px] text-slate-500">
                            Tối đa: <span className="font-semibold text-slate-700">{formatCurrency(v.GiamToiDa)}</span>
                          </p>
                        )}
                      </div>

                      {/* Status Badges */}
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span className={`px-2 py-0.5 font-bold text-[10px] rounded-md border flex items-center gap-1 ${statusInfo.className}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${statusInfo.dotColor}`} />
                          {statusInfo.label}
                        </span>
                        <span
                          className={`px-2 py-0.5 font-medium text-[10px] rounded-md border ${
                            v.TrangThai
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-amber-50 text-amber-700 border-amber-200'
                          }`}
                          title={v.TrangThai ? 'Mã đang có hiệu lực trên sàn' : 'Mã đang chờ Quản trị viên xét duyệt'}
                        >
                          {v.TrangThai ? '✓ Đã duyệt' : '⏳ Chờ duyệt'}
                        </span>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-dashed border-slate-200 flex items-center justify-between text-[11px] text-slate-500 font-mono">
                      <span>Đã dùng: <strong className="text-slate-800">{v.SoLuotDaSuDung ?? 0}</strong>/{v.SoLuotSuDung ?? 100}</span>
                      
                      <div className="flex items-center gap-1.5 font-sans">
                        {/* Nút Sửa rõ ràng */}
                        <button
                          type="button"
                          onClick={() => handleStartEdit(v)}
                          className="flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-blue-600 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors cursor-pointer"
                          title="Chỉnh sửa mã giảm giá này"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Sửa</span>
                        </button>

                        {/* Nút bật/tắt kích hoạt */}
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(v.MaGiamGiaId, v.TrangThai)}
                          className={`p-1.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                            v.TrangThai
                              ? 'text-slate-500 hover:text-amber-600 hover:bg-amber-50 border-slate-200 hover:border-amber-300'
                              : 'text-emerald-600 hover:bg-emerald-50 border-emerald-200'
                          }`}
                          title={v.TrangThai ? 'Tạm ngưng áp dụng mã này' : 'Kích hoạt lại mã này'}
                        >
                          <Power className="w-3.5 h-3.5" />
                        </button>

                        {/* Nút xóa */}
                        <button
                          type="button"
                          onClick={() => handleDeleteVoucher(v.MaGiamGiaId, v.MaCode)}
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 border border-slate-200 hover:border-red-300 rounded-lg transition-colors cursor-pointer"
                          title="Xóa mã giảm giá"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
