import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useAuth } from '../../../contexts/AuthContext.jsx';
import { useSystemConfig } from '../../../contexts/SystemConfigContext.jsx';
import sellerApi from '../../../services/sellerApi.js';
import { VIETNAM_PROVINCES } from '../../Customer/Checkout/vietnamAddressData.js';
import { 
  Store, 
  Upload, 
  CheckCircle2, 
  ShieldCheck, 
  AlertCircle, 
  ArrowRight,
  Loader2,
  Image as ImageIcon,
  MapPin
} from 'lucide-react';

export default function RegisterShop({
  setCurrentTab,
  onRegisteredSuccess,
}) {
  const { user } = useAuth();
  const { hoaHong } = useSystemConfig();
  const userId = user?.NguoiDungId || 2;

  const [existingShop, setExistingShop] = useState(null);
  const [checking, setChecking] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [success, setSuccess] = useState(false);

  const fileInputRef = useRef(null);

  const sampleLogos = [
    'https://images.unsplash.com/photo-1568602471122-7832951cc4c5?w=200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?w=200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1534447677768-be436bb09401?w=200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=200&auto=format&fit=crop&q=80'
  ];

  const [formData, setFormData] = useState({
    tenCuaHang: '',
    soDienThoai: user?.SoDienThoai || '',
    diaChi: user?.DiaChi || '',
    tinhThanh: 'Hà Nội',
    quanHuyen: 'Quận Cầu Giấy',
    phuongXa: 'Phường Dịch Vọng',
    diaChiChiTiet: '',
    logo: sampleLogos[0],
    moTa: '',
  });

  useEffect(() => {
    async function checkCurrentShop() {
      try {
        const current = await sellerApi.getShop(userId);
        if (current && current.CuaHangId) {
          setExistingShop(current);

          // Nhận diện Tỉnh/Thành nếu shop cũ chưa có cột riêng
          let detectedProvince = current.TinhThanh || '';
          let detectedDistrict = current.QuanHuyen || '';
          let detectedWard = current.PhuongXa || '';
          let detectedDetail = current.DiaChiChiTiet || '';

          if (!detectedProvince && current.DiaChi) {
            const matchedProv = VIETNAM_PROVINCES.find((p) => current.DiaChi.toLowerCase().includes(p.name.toLowerCase()));
            if (matchedProv) {
              detectedProvince = matchedProv.name;
              const matchedDist = matchedProv.districts.find((d) => current.DiaChi.toLowerCase().includes(d.name.toLowerCase()));
              if (matchedDist) {
                detectedDistrict = matchedDist.name;
                const matchedW = matchedDist.wards.find((w) => current.DiaChi.toLowerCase().includes(w.toLowerCase()));
                if (matchedW) detectedWard = matchedW;
              }
            }
            if (!detectedDetail) {
              detectedDetail = current.DiaChi;
            }
          }

          setFormData({
            tenCuaHang: current.TenCuaHang || '',
            soDienThoai: current.SoDienThoai || user?.SoDienThoai || '',
            diaChi: current.DiaChi || user?.DiaChi || '',
            tinhThanh: detectedProvince || 'Hà Nội',
            quanHuyen: detectedDistrict || 'Quận Cầu Giấy',
            phuongXa: detectedWard || 'Phường Dịch Vọng',
            diaChiChiTiet: detectedDetail || '',
            logo: current.Logo || sampleLogos[0],
            moTa: current.MoTa || '',
          });
        }
      } catch (e) {
        // Chưa có shop -> cho phép tạo
      } finally {
        setChecking(false);
      }
    }
    checkCurrentShop();
  }, [userId, user]);

  // Danh sách Quận/Huyện dựa theo Tỉnh/Thành đã chọn
  const availableDistricts = useMemo(() => {
    if (!formData.tinhThanh) return [];
    const p = VIETNAM_PROVINCES.find((prov) => prov.name === formData.tinhThanh);
    return p ? p.districts : [];
  }, [formData.tinhThanh]);

  // Danh sách Phường/Xã dựa theo Quận/Huyện đã chọn
  const availableWards = useMemo(() => {
    if (!formData.quanHuyen || availableDistricts.length === 0) return [];
    const d = availableDistricts.find((dist) => dist.name === formData.quanHuyen);
    return d ? d.wards : [];
  }, [formData.quanHuyen, availableDistricts]);

  const handleProvinceChange = (e) => {
    const val = e.target.value;
    const p = VIETNAM_PROVINCES.find((prov) => prov.name === val);
    const firstDistrict = p && p.districts.length > 0 ? p.districts[0].name : '';
    const firstWard = p && p.districts.length > 0 && p.districts[0].wards.length > 0 ? p.districts[0].wards[0] : '';
    setFormData((prev) => ({
      ...prev,
      tinhThanh: val,
      quanHuyen: firstDistrict,
      phuongXa: firstWard,
    }));
  };

  const handleDistrictChange = (e) => {
    const val = e.target.value;
    const d = availableDistricts.find((dist) => dist.name === val);
    const firstWard = d && d.wards.length > 0 ? d.wards[0] : '';
    setFormData((prev) => ({
      ...prev,
      quanHuyen: val,
      phuongXa: firstWard,
    }));
  };

  // Tải ảnh logo từ máy tính lên máy chủ (đồng bộ cơ chế với Cài Đặt Gian Hàng U067, U068)
  const handleLogoFileSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setErrorMsg('Vui lòng chọn file hình ảnh hợp lệ (JPG, PNG, WEBP, GIF)');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg('Dung lượng ảnh logo không được vượt quá 5MB');
      return;
    }

    setUploadingLogo(true);
    setErrorMsg('');

    try {
      const uploadedUrl = await sellerApi.uploadImage(file);
      if (uploadedUrl) {
        setFormData((prev) => ({ ...prev, logo: uploadedUrl }));
      }
    } catch (err) {
      console.error('Lỗi upload logo:', err);
      setErrorMsg(err.message || 'Không thể tải ảnh logo lên máy chủ. Vui lòng thử lại hoặc dán URL.');
    } finally {
      setUploadingLogo(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.tenCuaHang.trim()) {
      setErrorMsg('Vui lòng nhập tên gian hàng sách của bạn');
      return;
    }
    if (!formData.soDienThoai.trim()) {
      setErrorMsg('Vui lòng nhập số điện thoại hotline liên hệ');
      return;
    }
    if (!formData.tinhThanh) {
      setErrorMsg('Vui lòng chọn Tỉnh / Thành phố kho gửi hàng');
      return;
    }
    if (!formData.quanHuyen) {
      setErrorMsg('Vui lòng chọn Quận / Huyện kho gửi hàng');
      return;
    }
    if (!formData.diaChiChiTiet.trim()) {
      setErrorMsg('Vui lòng nhập số nhà, tên đường cụ thể của kho gửi hàng');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');

    try {
      const fullDiaChi = [
        formData.diaChiChiTiet.trim(),
        formData.phuongXa,
        formData.quanHuyen,
        formData.tinhThanh
      ].filter(Boolean).join(', ');

      const payload = {
        UserId: userId,
        TenCuaHang: formData.tenCuaHang.trim(),
        SoDienThoai: formData.soDienThoai.trim(),
        DiaChi: fullDiaChi,
        TinhThanh: formData.tinhThanh,
        QuanHuyen: formData.quanHuyen,
        PhuongXa: formData.phuongXa,
        DiaChiChiTiet: formData.diaChiChiTiet.trim(),
        Logo: formData.logo.trim() || sampleLogos[0],
        MoTa: formData.moTa.trim(),
      };

      await sellerApi.registerShop(payload);
      setSuccess(true);
      setExistingShop({
        ...payload,
        TrangThai: false,
        TenCuaHang: formData.tenCuaHang.trim(),
      });
      setTimeout(() => {
        setSuccess(false);
      }, 4000);
    } catch (err) {
      console.error('Lỗi đăng ký shop:', err);
      setErrorMsg(err.message || 'Không thể đăng ký gian hàng trên SQL Server');
    } finally {
      setSubmitting(false);
    }
  };

  if (checking) {
    return (
      <div className="py-20 flex flex-col items-center justify-center space-y-2">
        <Loader2 className="w-8 h-8 text-[#e86328] animate-spin" />
        <p className="text-xs text-slate-500 font-medium">Đang kiểm tra quyền và gian hàng hiện có...</p>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      {/* Toast Save Success */}
      {success && (
        <div className="fixed top-4 right-4 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-xl shadow-lg text-xs font-semibold flex items-center gap-2 border border-slate-700 animate-in fade-in slide-in-from-top-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>Hồ sơ đăng ký gian hàng đã gửi thành công! Vui lòng chờ Admin phê duyệt.</span>
        </div>
      )}

      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-5 rounded-2xl border border-[#f4e6df] shadow-2xs">
        <div>
          <h2 className="text-base font-bold text-slate-900 tracking-tight mt-0.5">
            Đăng Ký Trở Thành Người Bán Sách
          </h2>
          <p className="text-xs text-slate-500">
            Mở gian hàng kinh doanh sách và truyện tranh cùng hệ sinh thái Bookora
          </p>
        </div>

        {existingShop && existingShop.TrangThai && (
          <button
            onClick={() => {
              if (onRegisteredSuccess) onRegisteredSuccess();
              else if (setCurrentTab) setCurrentTab('sellerDashboard');
            }}
            className="flex items-center gap-2 px-4 py-2 bg-[#e86328] text-white rounded-xl text-xs font-bold hover:bg-[#d2531d] shadow-2xs shrink-0 self-start sm:self-auto cursor-pointer"
          >
            <span>Vào Gian Hàng ({existingShop.TenCuaHang})</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Banner Chính Sách Chiết Khấu Hoa Hồng Mở Gian Hàng */}
      <div className="p-4 bg-gradient-to-r from-orange-50 via-amber-50/70 to-orange-50 rounded-2xl border border-orange-200/80 flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-orange-100 text-[#e86328] flex items-center justify-center shrink-0">
            <Store size={20} />
          </div>
          <div>
            <div className="text-xs font-bold text-slate-800 flex items-center gap-2">
              <span>Chính Sách Đối Tác &amp; Mở Gian Hàng Bookora</span>
              <span className="text-[10px] bg-orange-100 text-[#e86328] font-bold px-2 py-0.5 rounded-full border border-orange-200">
                Chính sách sàn
              </span>
            </div>
            <div className="text-[11px] text-slate-600 mt-0.5">
              Miễn phí 100% chi phí khởi tạo gian hàng • Chiết khấu hoa hồng sàn chỉ <strong className="text-[#e86328] font-black">{hoaHong || 7.5}%</strong> trên mỗi đơn hàng hoàn tất.
            </div>
          </div>
        </div>
        <div className="text-right self-start sm:self-auto">
          <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full shadow-2xs">
            Chiết khấu: {hoaHong || 7.5}%
          </span>
        </div>
      </div>

      {existingShop && !existingShop.TrangThai && (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl text-xs text-amber-900 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-sm">Hồ sơ gian hàng "{existingShop.TenCuaHang}" đang chờ Quản trị viên Bookora xét duyệt</p>
            <p className="text-amber-700 mt-1">
              Hệ thống đã tiếp nhận hồ sơ đăng ký mở gian hàng của bạn vào cơ sở dữ liệu. Vui lòng chờ Admin phê duyệt tài khoản người bán trước khi có thể truy cập trang quản lý Seller.
            </p>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Main Registration Form - Cấu trúc đồng bộ giống hệt Cài Đặt Gian Hàng (U067, U068) */}
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <div className="bg-white p-6 rounded-2xl border border-[#f4e6df] shadow-2xs space-y-5">
          {/* Logo Preview and Selection - Chọn ảnh trực tiếp từ máy tính */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5 border-b border-slate-100 pb-5">
            <div className="w-24 h-24 rounded-2xl overflow-hidden border-2 border-orange-300 bg-slate-50 shadow-sm shrink-0 flex items-center justify-center relative group">
              <img
                src={formData.logo || sampleLogos[0]}
                alt="Shop Logo"
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
                onError={(e) => {
                  e.currentTarget.src = sampleLogos[0];
                }}
              />
              {uploadingLogo && (
                <div className="absolute inset-0 bg-black/50 flex flex-col items-center justify-center text-white text-[10px] gap-1">
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>Đang tải...</span>
                </div>
              )}
            </div>

            <div className="space-y-2.5 flex-1 w-full">
              <div>
                <h4 className="text-xs font-bold text-slate-800">Ảnh Logo Đại Diện Gian Hàng</h4>
                <p className="text-[11px] text-slate-400">Chọn ảnh trực tiếp từ máy tính của bạn hoặc dán đường dẫn ảnh</p>
              </div>

              {/* Input file ẩn hỗ trợ chọn ảnh máy tính */}
              <input
                type="file"
                ref={fileInputRef}
                accept="image/*"
                className="hidden"
                onChange={handleLogoFileSelect}
              />

              <div className="flex flex-wrap items-center gap-2">
                {/* Nút chọn ảnh từ máy tính */}
                <button
                  type="button"
                  disabled={uploadingLogo}
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-2 bg-orange-100 hover:bg-orange-200 text-[#e86328] font-bold text-xs rounded-xl flex items-center gap-1.5 transition-colors disabled:opacity-50 shrink-0 cursor-pointer shadow-2xs"
                >
                  {uploadingLogo ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Đang tải ảnh lên...</span>
                    </>
                  ) : (
                    <>
                      <Upload className="w-4 h-4" />
                      <span>Chọn ảnh từ máy tính</span>
                    </>
                  )}
                </button>

                {/* Input link URL song song */}
                <div className="flex-1 min-w-[220px]">
                  <input
                    type="text"
                    placeholder="Hoặc dán URL ảnh đại diện..."
                    value={formData.logo}
                    onChange={(e) => setFormData({ ...formData, logo: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-orange-400 focus:outline-hidden"
                  />
                </div>
              </div>

              {/* Gợi ý logo mẫu */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-[11px] text-slate-400">Gợi ý logo mẫu:</span>
                {sampleLogos.map((url, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setFormData({ ...formData, logo: url })}
                    className="px-2.5 py-1 text-[11px] font-semibold bg-slate-100 hover:bg-orange-50 text-slate-600 hover:text-[#e86328] rounded-lg transition-colors cursor-pointer"
                  >
                    Mẫu {idx + 1}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Profile Fields - Cấu trúc giống hệt trang Cài Đặt Gian Hàng */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="md:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">
                Tên Cửa Hàng / Gian Hàng Sách <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={formData.tenCuaHang}
                onChange={(e) => setFormData({ ...formData, tenCuaHang: e.target.value })}
                placeholder="Nhập tên gian hàng truyện tranh của bạn..."
                required
                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl focus:ring-2 focus:ring-orange-400 focus:outline-hidden text-slate-900 font-bold bg-white"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Số điện thoại Hotline <span className="text-red-500">*</span>
              </label>
              <input
                type="tel"
                value={formData.soDienThoai}
                onChange={(e) => setFormData({ ...formData, soDienThoai: e.target.value })}
                placeholder="Ví dụ: 0988123456"
                required
                className="w-full px-3.5 py-2.5 font-mono border border-slate-200 rounded-xl focus:ring-2 focus:ring-orange-400 focus:outline-hidden bg-white"
              />
            </div>

            {/* Địa chỉ kho gửi hàng chuẩn hóa theo Tỉnh/Thành để tính phí ship */}
            <div className="md:col-span-2 space-y-3 pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-1.5 font-bold text-slate-800 text-xs">
                  <MapPin className="w-4 h-4 text-[#e86328]" />
                  <span>Địa Chỉ Kho Hàng Gửi Đi (Phục vụ tính phí vận chuyển)</span>
                  <span className="text-red-500">*</span>
                </label>
                <span className="text-[11px] text-slate-400">Đồng bộ chuẩn 63 Tỉnh/Thành Việt Nam</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {/* Tỉnh / Thành phố */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Tỉnh / Thành phố <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={formData.tinhThanh}
                    onChange={handleProvinceChange}
                    required
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-orange-400 focus:outline-hidden bg-white text-xs text-slate-800 font-medium cursor-pointer"
                  >
                    <option value="">-- Chọn Tỉnh / Thành phố --</option>
                    {VIETNAM_PROVINCES.map((p) => (
                      <option key={p.name} value={p.name}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Quận / Huyện */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Quận / Huyện <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={formData.quanHuyen}
                    onChange={handleDistrictChange}
                    required
                    disabled={!formData.tinhThanh}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-orange-400 focus:outline-hidden bg-white text-xs text-slate-800 font-medium disabled:bg-slate-50 disabled:text-slate-400 cursor-pointer"
                  >
                    <option value="">-- Chọn Quận / Huyện --</option>
                    {availableDistricts.map((d) => (
                      <option key={d.name} value={d.name}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Phường / Xã */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Phường / Xã
                  </label>
                  <select
                    value={formData.phuongXa}
                    onChange={(e) => setFormData((prev) => ({ ...prev, phuongXa: e.target.value }))}
                    disabled={!formData.quanHuyen || availableWards.length === 0}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-orange-400 focus:outline-hidden bg-white text-xs text-slate-800 font-medium disabled:bg-slate-50 disabled:text-slate-400 cursor-pointer"
                  >
                    <option value="">-- Chọn Phường / Xã --</option>
                    {availableWards.map((w) => (
                      <option key={w} value={w}>
                        {w}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Địa chỉ chi tiết kho */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Địa chỉ chi tiết (Số nhà, ngõ/ngách, tên đường, tòa nhà...) <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.diaChiChiTiet}
                  onChange={(e) => setFormData((prev) => ({ ...prev, diaChiChiTiet: e.target.value }))}
                  placeholder="Ví dụ: Số 25 Ngõ 180 Cầu Giấy..."
                  required
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl focus:ring-2 focus:ring-orange-400 focus:outline-hidden bg-white text-xs"
                />
              </div>

              {/* Preview địa chỉ hoàn chỉnh */}
              <div className="p-2.5 bg-orange-50/60 rounded-xl border border-orange-100 flex items-center justify-between text-[11px]">
                <div className="flex items-center gap-1.5 text-slate-700">
                  <span className="font-bold text-[#e86328]">Địa chỉ kho gửi:</span>
                  <span className="text-slate-800 font-medium">
                    {[formData.diaChiChiTiet, formData.phuongXa, formData.quanHuyen, formData.tinhThanh].filter(Boolean).join(', ') || 'Chưa thiết lập'}
                  </span>
                </div>
                <span className="font-semibold text-amber-700 bg-amber-100/70 px-2 py-0.5 rounded-md shrink-0">
                  Nội tỉnh: 18.000đ | Liên tỉnh: 32.000đ
                </span>
              </div>
            </div>

            <div className="md:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">Giới thiệu về gian hàng</label>
              <textarea
                rows="4"
                placeholder="Mô tả các dòng manga/light novel shop chuyên phân phối, cam kết đóng gói bọc xốp, thời gian giao hàng..."
                value={formData.moTa}
                onChange={(e) => setFormData({ ...formData, moTa: e.target.value })}
                className="w-full p-3.5 border border-slate-200 rounded-xl focus:ring-2 focus:ring-orange-400 focus:outline-hidden bg-white leading-relaxed"
              />
            </div>
          </div>

          <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-600 flex items-start gap-2.5">
            <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Bằng việc gửi biểu mẫu đăng ký mở gian hàng, bạn đồng ý tuân thủ Chính sách Người Bán Sách trên Bookora, bảo đảm tính xác thực của tác phẩm và chất lượng đóng gói theo tiêu chuẩn sàn.
            </p>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setCurrentTab && setCurrentTab('home')}
              className="px-4 py-2.5 border border-slate-200 text-slate-700 rounded-xl text-xs font-semibold hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Quay Về Trang Chủ
            </button>

            <button
              type="submit"
              disabled={submitting || (existingShop && !existingShop.TrangThai)}
              className="px-6 py-2.5 bg-[#e86328] hover:bg-[#d2531d] disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl text-xs font-bold shadow-md shadow-orange-500/20 transition-all flex items-center gap-2 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Đang ghi vào SQL Server...</span>
                </>
              ) : existingShop && !existingShop.TrangThai ? (
                <>
                  <Store className="w-4 h-4" />
                  <span>Đang Chờ Admin Phê Duyệt</span>
                </>
              ) : (
                <>
                  <Store className="w-4 h-4" />
                  <span>Hoàn Tất Đăng Ký Mở Shop</span>
                </>
              )}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
