import React, { useState } from 'react';
import { useAuth } from '../../../contexts/AuthContext.jsx';
import {
  User,
  Phone,
  Mail,
  Lock,
  UserPlus,
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
} from 'lucide-react';

// Trang đăng ký tài khoản thành viên mới với phong cách tối giản, 1 cột đồng bộ với Đăng nhập
export const Register = ({ onSwitchToLogin, onNavigateToLogin, onRegisterSuccess }) => {
  const handleSwitchToLogin = onNavigateToLogin || onSwitchToLogin;
  const { register } = useAuth();
  const [formData, setFormData] = useState({
    HoTen: '',
    Email: '',
    SoDienThoai: '',
    MatKhau: '',
    VaiTro: 'KhachHang',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [successInfo, setSuccessInfo] = useState(null);
  const [loading, setLoading] = useState(false);

  // Xử lý gửi thông tin đăng ký tài khoản mới lên máy chủ
  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessInfo(null);

    const hoTenClean = formData.HoTen.trim();
    const emailClean = formData.Email.trim().toLowerCase();
    const sdtClean = formData.SoDienThoai.trim();

    if (!hoTenClean || hoTenClean.length < 2) {
      setError('Vui lòng nhập đầy đủ Họ và tên (tối thiểu 2 ký tự).');
      return;
    }

    if (!emailClean || !emailClean.includes('@')) {
      setError('Địa chỉ Email không hợp lệ. Vui lòng nhập đúng định dạng (ví dụ: tenban@gmail.com).');
      return;
    }

    if (sdtClean && !/^[0-9+\-\s]{8,15}$/.test(sdtClean)) {
      setError('Số điện thoại liên hệ không hợp lệ (vui lòng nhập từ 8 đến 15 chữ số).');
      return;
    }

    if (!formData.MatKhau || formData.MatKhau.length < 6) {
      setError('Mật khẩu bảo mật phải có tối thiểu 6 ký tự.');
      return;
    }

    setLoading(true);
    try {
      const payload = {
        ...formData,
        HoTen: hoTenClean,
        Email: emailClean,
        SoDienThoai: sdtClean,
      };
      const res = await register(payload, false);
      if (res && res.success) {
        // Lưu sẵn email vừa đăng ký
        localStorage.setItem(
          'rememberedUser',
          JSON.stringify({ email: emailClean, rememberMe: true })
        );

        // Tự động đăng nhập và chuyển thẳng về trang chủ với tài khoản mới
        if (typeof onRegisterSuccess === 'function') {
          onRegisterSuccess(res.role || 'Customer');
          return;
        } else if (typeof handleSwitchToLogin === 'function') {
          handleSwitchToLogin();
          return;
        }

        setSuccessInfo({
          HoTen: hoTenClean,
          Email: emailClean,
          VaiTro: 'Khách hàng / Thành viên (KhachHang)',
          message:
            res.message ||
            'Đăng ký tài khoản mới thành công! Đang chuyển hướng...',
        });
        setFormData({
          HoTen: '',
          Email: '',
          SoDienThoai: '',
          MatKhau: '',
          VaiTro: 'KhachHang',
        });
      } else {
        setError(
          res?.message ||
            'Đăng ký tài khoản không thành công. Email này có thể đã được đăng ký trước đó.'
        );
      }
    } catch (err) {
      setError(
        err?.message ||
          'Không thể kết nối đến máy chủ để đăng ký tài khoản. Vui lòng thử lại.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-120px)] w-full flex items-center justify-center bg-gray-50 py-8 px-4 sm:px-6">
      {/* Khối Card duy nhất (Single Card): nền trắng, bo góc (rounded-lg), đổ bóng mềm (shadow-lg), max-w-lg */}
      <div className="max-w-lg w-full bg-white rounded-lg shadow-lg border border-gray-100 p-6 sm:p-8 space-y-6">

        {/* Tiêu đề h1 'Đăng ký tài khoản' in đậm, căn giữa & Subtitle */}
        <div className="text-center space-y-1.5">
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">
            Đăng ký tài khoản
          </h1>
          <p className="text-xs text-gray-500">
            Điền thông tin bên dưới để tạo tài khoản Bookora
          </p>
        </div>

        {error && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-600 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-500" />
            <span>{error}</span>
          </div>
        )}

        {successInfo && (
          <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 space-y-2">
            <div className="flex items-center gap-2 font-bold text-emerald-900">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>{successInfo.message}</span>
            </div>
            {handleSwitchToLogin && (
              <button
                type="button"
                onClick={handleSwitchToLogin}
                className="w-full mt-2 py-2 px-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs transition cursor-pointer"
              >
                Chuyển sang trang Đăng nhập ngay
              </button>
            )}
          </div>
        )}

        <form noValidate onSubmit={handleSubmit} className="space-y-4">
          {/* Bố cục Input: Họ và tên & Số điện thoại ngang nhau trên Desktop, dọc trên Mobile */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                Họ và tên *
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  required
                  value={formData.HoTen}
                  onChange={(e) => setFormData({ ...formData, HoTen: e.target.value })}
                  placeholder="Nguyễn Văn A"
                  className="w-full pl-10 pr-3.5 py-2.5 text-xs sm:text-sm bg-white border border-gray-300 rounded-lg focus:outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 text-gray-900 placeholder-gray-400 transition-colors"
                  style={{
                    WebkitBoxShadow: '0 0 0px 1000px white inset',
                    WebkitTextFillColor: '#111827',
                  }}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                Số điện thoại
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="tel"
                  value={formData.SoDienThoai}
                  onChange={(e) => setFormData({ ...formData, SoDienThoai: e.target.value })}
                  placeholder="0901234567"
                  className="w-full pl-10 pr-3.5 py-2.5 text-xs sm:text-sm bg-white border border-gray-300 rounded-lg focus:outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 text-gray-900 placeholder-gray-400 transition-colors"
                  style={{
                    WebkitBoxShadow: '0 0 0px 1000px white inset',
                    WebkitTextFillColor: '#111827',
                  }}
                />
              </div>
            </div>
          </div>

          {/* Email: col-span-full (100% chiều rộng) */}
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              Địa chỉ Email đăng nhập *
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="email"
                required
                value={formData.Email}
                onChange={(e) => setFormData({ ...formData, Email: e.target.value })}
                placeholder="name@example.com"
                className="w-full pl-10 pr-3.5 py-2.5 text-xs sm:text-sm bg-white border border-gray-300 rounded-lg focus:outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 text-gray-900 placeholder-gray-400 transition-colors"
                style={{
                  WebkitBoxShadow: '0 0 0px 1000px white inset',
                  WebkitTextFillColor: '#111827',
                }}
              />
            </div>
          </div>

          {/* Mật khẩu: col-span-full (100% chiều rộng) */}
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              Mật khẩu bảo mật *
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={formData.MatKhau}
                onChange={(e) => setFormData({ ...formData, MatKhau: e.target.value })}
                placeholder="Tối thiểu 6 ký tự bảo mật..."
                className="w-full pl-10 pr-10 py-2.5 text-xs sm:text-sm bg-white border border-gray-300 rounded-lg focus:outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 text-gray-900 placeholder-gray-400 transition-colors"
                style={{
                  WebkitBoxShadow: '0 0 0px 1000px white inset',
                  WebkitTextFillColor: '#111827',
                }}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-0.5 cursor-pointer"
                title={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Nút Submit 'Hoàn Tất Đăng Ký Tài Khoản' rộng 100%, màu nền cam */}
          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 bg-orange-500 hover:bg-orange-600 active:bg-orange-700 text-white font-bold text-xs sm:text-sm rounded-lg shadow-sm transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 mt-2"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Đang khởi tạo tài khoản...</span>
              </>
            ) : (
              <>
                <UserPlus className="w-4 h-4" />
                <span>Hoàn Tất Đăng Ký Tài Khoản</span>
              </>
            )}
          </button>

          {/* Dòng text link ở dưới cùng: 'Đã có tài khoản trên Bookora? Đăng nhập ngay' */}
          {handleSwitchToLogin && (
            <div className="pt-2 text-center text-xs text-gray-500">
              Đã có tài khoản trên Bookora?{' '}
              <button
                type="button"
                onClick={handleSwitchToLogin}
                className="font-bold text-orange-600 hover:text-orange-700 hover:underline cursor-pointer"
              >
                Đăng nhập ngay
              </button>
            </div>
          )}
        </form>
      </div>
    </div>
  );
};

export default Register;
