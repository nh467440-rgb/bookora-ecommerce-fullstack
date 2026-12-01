import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useAuth } from '../../../contexts/AuthContext.jsx';
import sellerApi from '../../../services/sellerApi.js';
import api from '../../../services/api.js';
import { VIETNAM_PROVINCES } from '../../Customer/Checkout/vietnamAddressData.js';
import { 
  Store, 
  Star, 
  MessageSquare, 
  CheckCircle2, 
  Image as ImageIcon,
  Loader2, 
  AlertCircle,
  Phone,
  MapPin,
  FileText,
  Upload,
  ExternalLink,
  Sparkles,
  BookOpen,
  Clock,
  ShieldCheck
} from 'lucide-react';

export default function Settings({ onViewShop }) {
  const { user } = useAuth();
  const userId = user?.NguoiDungId || 2;

  const [activeSubTab, setActiveSubTab] = useState('profile');
  const [shop, setShop] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const fileInputRef = useRef(null);

  const [formData, setFormData] = useState({
    tenCuaHang: '',
    soDienThoai: '',
    diaChi: '',
    tinhThanh: 'Hà Nội',
    quanHuyen: 'Quận Cầu Giấy',
    phuongXa: 'Phường Dịch Vọng',
    diaChiChiTiet: '',
    logo: '',
    moTa: '',
  });

  const [reviews, setReviews] = useState([]);

  const sampleLogos = [
    'https://images.unsplash.com/photo-1568602471122-7832951cc4c5?w=200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?w=200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1534447677768-be436bb09401?w=200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=200&auto=format&fit=crop&q=80'
  ];

  const loadShopData = async () => {
    setLoading(true);
    try {
      const data = await sellerApi.getShop(userId);
      if (data) {
        setShop(data);

        // Nhận diện Tỉnh/Thành nếu 2 gian hàng cũ chưa có cột riêng
        let detectedProvince = data.TinhThanh || '';
        let detectedDistrict = data.QuanHuyen || '';
        let detectedWard = data.PhuongXa || '';
        let detectedDetail = data.DiaChiChiTiet || '';

        if (!detectedProvince && data.DiaChi) {
          const matchedProv = VIETNAM_PROVINCES.find((p) => data.DiaChi.toLowerCase().includes(p.name.toLowerCase()));
          if (matchedProv) {
            detectedProvince = matchedProv.name;
            const matchedDist = matchedProv.districts.find((d) => data.DiaChi.toLowerCase().includes(d.name.toLowerCase()));
            if (matchedDist) {
              detectedDistrict = matchedDist.name;
              const matchedW = matchedDist.wards.find((w) => data.DiaChi.toLowerCase().includes(w.toLowerCase()));
              if (matchedW) detectedWard = matchedW;
            }
          }
          if (!detectedDetail) {
            detectedDetail = data.DiaChi;
          }
        }

        setFormData({
          tenCuaHang: data.TenCuaHang || '',
          soDienThoai: data.SoDienThoai || '',
          diaChi: data.DiaChi || '',
          tinhThanh: detectedProvince || 'Hà Nội',
          quanHuyen: detectedDistrict || 'Quận Cầu Giấy',
          phuongXa: detectedWard || 'Phường Dịch Vọng',
          diaChiChiTiet: detectedDetail || '',
          logo: data.Logo || sampleLogos[0],
          moTa: data.MoTa || '',
        });
      } else {
        setFormData({
          tenCuaHang: 'Gian Hàng Manga Bookora',
          soDienThoai: user?.SoDienThoai || '',
          diaChi: user?.DiaChi || '',
          tinhThanh: 'Hà Nội',
          quanHuyen: 'Quận Cầu Giấy',
          phuongXa: 'Phường Dịch Vọng',
          diaChiChiTiet: '',
          logo: sampleLogos[0],
          moTa: '',
        });
      }

      // Tải danh sách đánh giá đã duyệt từ SQL Server cho Shop
      try {
        const shopIdParam = data?.CuaHangId ? `?shopId=${data.CuaHangId}` : '';
        const revRes = await api.get(`/danhgia${shopIdParam}`);
        const list = Array.isArray(revRes) ? revRes : (Array.isArray(revRes?.data) ? revRes.data : []);
        setReviews(list);
      } catch (e) {
        console.warn('Không thể tải đánh giá:', e);
      }
    } catch (err) {
      console.error('Lỗi khi tải thông tin shop:', err);
      setErrorMsg(err.message || 'Không thể kết nối SQL Server để lấy thông tin gian hàng');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadShopData();
  }, [userId]);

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

  // Tải ảnh logo từ máy tính lên máy chủ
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

  // Lưu thông tin gian hàng
  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!formData.tenCuaHang.trim()) {
      setErrorMsg('Vui lòng nhập tên gian hàng');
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
      setErrorMsg('Vui lòng nhập địa chỉ chi tiết (số nhà, tên đường) của kho hàng');
      return;
    }

    setSaving(true);
    setErrorMsg('');

    try {
      const fullDiaChi = [
        formData.diaChiChiTiet.trim(),
        formData.phuongXa,
        formData.quanHuyen,
        formData.tinhThanh
      ].filter(Boolean).join(', ');

      const payload = {
        ShopId: shop?.CuaHangId || 1,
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

      const res = await sellerApi.updateShop(payload);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);

      // Cập nhật state trực tiếp và GIỮ NGUYÊN dữ liệu trong các ô input
      // để người bán có thể nhìn thấy ngay và tiếp tục sửa trực tiếp mà không bị mất/xóa trắng
      const updatedData = res?.Data || res?.data || res || payload;
      if (updatedData && typeof updatedData === 'object') {
        setShop((prev) => ({ ...prev, ...updatedData }));
        setFormData({
          tenCuaHang: updatedData.TenCuaHang || payload.TenCuaHang,
          soDienThoai: updatedData.SoDienThoai !== undefined ? updatedData.SoDienThoai : payload.SoDienThoai,
          diaChi: updatedData.DiaChi !== undefined ? updatedData.DiaChi : payload.DiaChi,
          tinhThanh: updatedData.TinhThanh !== undefined ? updatedData.TinhThanh : payload.TinhThanh,
          quanHuyen: updatedData.QuanHuyen !== undefined ? updatedData.QuanHuyen : payload.QuanHuyen,
          phuongXa: updatedData.PhuongXa !== undefined ? updatedData.PhuongXa : payload.PhuongXa,
          diaChiChiTiet: updatedData.DiaChiChiTiet !== undefined ? updatedData.DiaChiChiTiet : payload.DiaChiChiTiet,
          logo: updatedData.Logo || payload.Logo,
          moTa: updatedData.MoTa !== undefined ? updatedData.MoTa : payload.MoTa,
        });
      }
    } catch (err) {
      console.error('Lỗi khi cập nhật gian hàng:', err);
      setErrorMsg(err.message || 'Không thể lưu thông tin vào SQL Server');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="py-20 flex flex-col items-center justify-center space-y-2">
        <Loader2 className="w-8 h-8 text-[#e86328] animate-spin" />
        <p className="text-xs text-slate-500 font-medium">Đang tải hồ sơ gian hàng từ SQL Server...</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Toast Save Success */}
      {saveSuccess && (
        <div className="fixed top-4 right-4 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-xl shadow-lg text-xs font-semibold flex items-center gap-2 border border-slate-700 animate-in fade-in slide-in-from-top-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>Đã lưu thông tin gian hàng vào SQL Server thành công!</span>
        </div>
      )}

      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-5 rounded-2xl border border-[#f4e6df] shadow-2xs">
        <div>
          <h2 className="text-base font-bold text-slate-900 tracking-tight">
            Cài Đặt Gian Hàng
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Nút Xem Hồ Sơ Shop Trên Sàn Mua Sắm */}
          {shop?.CuaHangId && onViewShop && (
            <button
              type="button"
              onClick={() => onViewShop(shop.CuaHangId)}
              className="px-3.5 py-1.5 bg-white border border-[#e86328] text-[#e86328] hover:bg-orange-50 font-bold text-xs rounded-xl flex items-center gap-1.5 transition-colors shadow-2xs cursor-pointer"
              title="Xem trang hồ sơ công khai của gian hàng trên sàn Bookora"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Xem Hồ Sơ Shop</span>
            </button>
          )}

          <div className="flex items-center gap-1.5 p-1 bg-orange-50/70 border border-orange-200 rounded-xl">
            <button
              onClick={() => setActiveSubTab('profile')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                activeSubTab === 'profile' ? 'bg-[#e86328] text-white shadow-2xs' : 'text-slate-600 hover:text-[#e86328]'
              }`}
            >
              Hồ Sơ & Logo
            </button>
            <button
              onClick={() => setActiveSubTab('reviews')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                activeSubTab === 'reviews' ? 'bg-[#e86328] text-white shadow-2xs' : 'text-slate-600 hover:text-[#e86328]'
              }`}
            >
              Đánh Giá Độc Giả ({reviews.length})
            </button>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Tab 1: Profile and Logo */}
      {activeSubTab === 'profile' && (
        <form onSubmit={handleSaveProfile} noValidate className="space-y-5">
          <div className="bg-white p-6 rounded-2xl border border-[#f4e6df] shadow-2xs space-y-5">
            {/* Logo Preview and Selection */}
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

                {/* Hidden input for local file selection */}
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

                {/* Logo Suggestions */}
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

            {/* Profile Fields - Các ô nhập giữ nguyên dữ liệu hiện tại, nhấp vào là sửa được ngay */}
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
                <label className="block font-semibold text-slate-700 mb-1">Số điện thoại Hotline</label>
                <input
                  type="tel"
                  value={formData.soDienThoai}
                  onChange={(e) => setFormData({ ...formData, soDienThoai: e.target.value })}
                  placeholder="Ví dụ: 0988123456"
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
                  className="w-full p-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-orange-400 focus:outline-hidden leading-relaxed bg-white"
                />
              </div>
            </div>

            {/* Lưu Cài Đặt */}
            <div className="flex items-center justify-between pt-4 border-t border-slate-100">
              <span className="text-[11px] text-slate-400">
                Nhấp trực tiếp vào bất kỳ ô nào ở trên để chỉnh sửa và nhấn Lưu.
              </span>
              <button
                type="submit"
                disabled={saving}
                className="px-6 py-2.5 bg-[#e86328] hover:bg-[#d2531d] text-white rounded-xl text-xs font-bold shadow-md shadow-orange-500/20 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {saving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Đang lưu vào SQL Server...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Lưu Cài Đặt Hồ Sơ</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Tab 2: Reviews */}
      {activeSubTab === 'reviews' && (
        <div className="bg-white p-6 rounded-2xl border border-[#f4e6df] shadow-2xs space-y-5">
          {/* Header với điểm đánh giá thực tế từ SQL Server */}
          <div className="border-b border-slate-100 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <span>Đánh Giá &amp; Phản Hồi Từ Độc Giả</span>
                <span className="text-[11px] font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                  Đã kiểm duyệt bởi Admin
                </span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Xem nhận xét và phản hồi sau khi độc giả mua và nhận sách thành công trên gian hàng của bạn
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-600 font-bold text-sm shadow-2xs">
                <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                <span>
                  {reviews.length > 0
                    ? (reviews.reduce((sum, r) => sum + (Number(r.SoSao) || 5), 0) / reviews.length).toFixed(1)
                    : '0.0'} / 5.0
                </span>
                <span className="text-slate-400 font-normal text-xs">({reviews.length} đánh giá)</span>
              </div>
            </div>
          </div>

          {reviews.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-orange-50 text-orange-400 flex items-center justify-center mx-auto">
                <MessageSquare className="w-7 h-7" />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-700">Chưa có đánh giá nào được duyệt</p>
                <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
                  Khi độc giả nhận hàng và gửi đánh giá, Ban Quản Trị Bookora sẽ kiểm duyệt nội dung hợp lệ trước khi hiển thị tại đây.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {reviews.map((r, idx) => (
                <div
                  key={r.DanhGiaId || idx}
                  className="p-5 bg-white rounded-2xl border border-slate-200/90 shadow-2xs hover:border-orange-300 transition space-y-3.5"
                >
                  {/* Hàng 1: Thông tin người đánh giá & số sao */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <div className="flex items-center gap-3">
                      {r.AnhDaiDien ? (
                        <img
                          src={r.AnhDaiDien}
                          alt=""
                          className="w-10 h-10 rounded-full object-cover border border-slate-200 shadow-2xs"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-orange-100 text-[#e86328] font-black flex items-center justify-center text-xs">
                          {(r.HoTen || r.TenNguoiDung || 'ĐG').charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="font-bold text-slate-900 text-xs">
                            {r.HoTen || r.TenNguoiDung || r.tenKhachHang || 'Độc giả Bookora'}
                          </p>
                          <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <ShieldCheck size={10} /> Đã mua hàng
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5">
                          <Clock size={11} />
                          <span>{r.NgayTao ? new Date(r.NgayTao).toLocaleString('vi-VN') : 'Gần đây'}</span>
                        </div>
                      </div>
                    </div>

                    {/* Số sao đánh giá */}
                    <div className="flex items-center gap-1.5 self-start sm:self-auto bg-amber-50/70 px-2.5 py-1 rounded-lg border border-amber-100">
                      <div className="flex items-center gap-0.5 text-amber-500">
                        {[...Array(Number(r.SoSao) || 5)].map((_, i) => (
                          <Star key={i} className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                        ))}
                      </div>
                      <span className="text-xs font-bold text-amber-800">{r.SoSao || 5}.0</span>
                    </div>
                  </div>

                  {/* Hàng 2: Nội dung nhận xét của độc giả */}
                  <div className="text-xs text-slate-800 leading-relaxed font-medium bg-slate-50/80 p-3 rounded-xl border border-slate-100">
                    <p className="whitespace-pre-wrap">
                      {r.NoiDung || 'Độc giả không để lại bình luận chữ, chấm điểm chất lượng sản phẩm.'}
                    </p>
                  </div>

                  {/* Hàng 3: THÔNG TIN SẢN PHẨM ĐƯỢC ĐÁNH GIÁ (GIẢI QUYẾT TRIỆT ĐỂ YÊU CẦU CỦA USER) */}
                  <div className="flex items-center justify-between p-3 rounded-xl bg-orange-50/40 border border-orange-100 text-xs">
                    <div className="flex items-center gap-3 min-w-0">
                      {r.HinhAnh ? (
                        <img
                          src={r.HinhAnh}
                          alt=""
                          className="w-11 h-14 object-cover rounded-lg border border-orange-200 shadow-2xs shrink-0"
                        />
                      ) : (
                        <div className="w-11 h-14 rounded-lg bg-orange-100/70 text-[#e86328] flex items-center justify-center shrink-0 border border-orange-200">
                          <BookOpen size={16} />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="text-[10px] uppercase font-bold text-orange-600 tracking-wide">
                          Sản phẩm được đánh giá
                        </div>
                        <div className="font-bold text-slate-900 truncate mt-0.5 text-xs">
                          {r.TenSanPham || 'Tác phẩm truyện trong đơn hàng'}
                        </div>
                        {r.Gia && (
                          <div className="text-[11px] font-semibold text-slate-500 mt-0.5">
                            Đơn giá: {Number(r.Gia).toLocaleString()} đ
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0 ml-2">
                      <span className="px-2.5 py-1 rounded-lg bg-white border border-orange-200 text-[#e86328] font-bold text-[11px] shadow-2xs">
                        Đơn #{r.DanhGiaId || idx + 1}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
