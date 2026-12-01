import React, { useState, useEffect } from 'react';
import { useAuth } from '../../../contexts/AuthContext.jsx';
import { adminApi } from '../../../services/adminApi.js';
import { BOOKORA_LOGO } from '../../../components/Header/Header.jsx';
import {
  Lock,
  Mail,
  LogIn,
  KeyRound,
  AlertCircle,
  CheckCircle,
  UserPlus,
  ArrowRight,
  ArrowLeft,
  Shield,
  RotateCcw,
  X,
  Check,
  Eye,
  EyeOff,
  Loader2,
  Sparkles,
} from 'lucide-react';

// Google OAuth 2.0 Web Client ID từ Google Cloud Console của Bookora
const GOOGLE_CLIENT_ID = '365337195990-uk9sg540q7iu81189uplq00ql03ddd43.apps.googleusercontent.com';

// Hàm giải mã JWT Google ID Token an toàn
const decodeJwt = (token) => {
  try {
    const base64Url = token.split('.')[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    return JSON.parse(jsonPayload);
  } catch {
    return null;
  }
};

// Trang đăng nhập và khôi phục mật khẩu xác thực mã PIN 6 số gửi qua Gmail, hỗ trợ Google & Facebook OAuth
export const Login = ({ onSwitchToRegister, onNavigateToRegister, onLoginSuccess }) => {
  const handleSwitchToRegister = onNavigateToRegister || onSwitchToRegister;
  const { login, loginWithGoogle, loginWithFacebook } = useAuth();
  const [mode, setMode] = useState('login'); // 'login' | 'forgot'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [socialLoading, setSocialLoading] = useState(false);

  // Modal hỗ trợ đăng nhập xã hội (Google / Facebook)
  const [showGoogleModal, setShowGoogleModal] = useState(false);
  const [showFbModal, setShowFbModal] = useState(false);
  const [demoGoogleEmail, setDemoGoogleEmail] = useState('');
  const [demoGoogleName, setDemoGoogleName] = useState('');
  const [demoFbName, setDemoFbName] = useState('');
  const [demoFbEmail, setDemoFbEmail] = useState('');

  // Quy trình Quên mật khẩu 3 giai đoạn:
  // Bước 1: Nhập địa chỉ Gmail để gửi mã PIN 6 chữ số (hoặc bấm Khôi phục nhanh bằng Google)
  // Bước 2: Nhập mã PIN 6 chữ số nhận từ Gmail để xác thực
  // Bước 3: Nhập mật khẩu mới và xác nhận lại mật khẩu
  const [forgotStep, setForgotStep] = useState(1);
  const [resetEmail, setResetEmail] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetSuccess, setResetSuccess] = useState('');
  const [emailSent, setEmailSent] = useState(true);

  // Tự động khôi phục email đã chọn "Ghi nhớ tài khoản" hoặc vừa đăng ký trước đó
  useEffect(() => {
    try {
      const saved = localStorage.getItem('rememberedUser');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.email) {
          setEmail(parsed.email);
          setResetEmail(parsed.email);
          setRememberMe(true);
        }
      }
    } catch {
      // Bỏ qua lỗi đọc localStorage
    }
  }, []);

  // Khởi tạo Google Identity Services (GIS)
  useEffect(() => {
    const initGis = () => {
      if (window.google?.accounts?.id) {
        try {
          window.google.accounts.id.initialize({
            client_id: GOOGLE_CLIENT_ID,
            callback: handleGoogleCredentialResponse,
            auto_select: false,
            cancel_on_tap_outside: true,
          });
        } catch (err) {
          console.warn('Lỗi khởi tạo Google GIS:', err);
        }
      }
    };

    if (window.google?.accounts?.id) {
      initGis();
    } else {
      const timer = setInterval(() => {
        if (window.google?.accounts?.id) {
          clearInterval(timer);
          initGis();
        }
      }, 500);
      return () => clearInterval(timer);
    }
  }, [mode]);

  // Xử lý kết quả trả về từ Google Identity Services
  const handleGoogleCredentialResponse = async (response) => {
    if (!response || !response.credential) return;
    setSocialLoading(true);
    setError('');
    try {
      const payload = decodeJwt(response.credential);
      const googleData = {
        credential: response.credential,
        email: payload?.email,
        name: payload?.name,
        picture: payload?.picture,
        googleId: payload?.sub,
      };

      const res = await loginWithGoogle(googleData);
      if (res.success) {
        if (mode === 'forgot') {
          setResetSuccess(`Xác thực Google thành công! Chào mừng ${res.user?.HoTen || payload?.name || 'bạn'} đã đăng nhập lại.`);
          setTimeout(() => {
            if (onLoginSuccess) onLoginSuccess(res.role);
          }, 1200);
        } else {
          if (onLoginSuccess) onLoginSuccess(res.role);
        }
      } else {
        setError(res.message || 'Đăng nhập bằng tài khoản Google không thành công.');
      }
    } catch (err) {
      setError(err.message || 'Lỗi xử lý xác thực từ Google.');
    } finally {
      setSocialLoading(false);
    }
  };

  // Kích hoạt đăng nhập Google khi nhấn nút
  const handleGoogleLoginClick = () => {
    setError('');
    // 1. Nếu có token client của Google GIS
    if (window.google?.accounts?.oauth2) {
      try {
        const tokenClient = window.google.accounts.oauth2.initTokenClient({
          client_id: GOOGLE_CLIENT_ID,
          scope: 'email profile openid',
          callback: async (tokenResponse) => {
            if (tokenResponse?.access_token) {
              setSocialLoading(true);
              try {
                const userInfo = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
                  headers: { Authorization: `Bearer ${tokenResponse.access_token}` },
                }).then((r) => r.json());

                const res = await loginWithGoogle({
                  email: userInfo.email,
                  name: userInfo.name,
                  picture: userInfo.picture,
                  googleId: userInfo.sub,
                });

                if (res.success) {
                  if (mode === 'forgot') {
                    setResetSuccess('Xác thực Google thành công! Đang đăng nhập lại...');
                    setTimeout(() => {
                      if (onLoginSuccess) onLoginSuccess(res.role);
                    }, 1200);
                  } else {
                    if (onLoginSuccess) onLoginSuccess(res.role);
                  }
                } else {
                  setError(res.message || 'Đăng nhập Google thất bại');
                }
              } catch (err) {
                setError('Không thể lấy thông tin từ Google: ' + err.message);
              } finally {
                setSocialLoading(false);
              }
            }
          },
        });
        tokenClient.requestAccessToken();
        return;
      } catch (err) {
        console.warn('Google OAuth Token Client lỗi, thử Prompt:', err);
      }
    }

    // 2. Thử gọi One-Tap Prompt
    if (window.google?.accounts?.id) {
      try {
        window.google.accounts.id.prompt((notification) => {
          if (notification.isNotDisplayed() || notification.isSkippedMoment()) {
            setShowGoogleModal(true);
          }
        });
        return;
      } catch (err) {
        console.warn('Google prompt lỗi:', err);
      }
    }

    // 3. Mở Google Modal hỗ trợ
    setShowGoogleModal(true);
  };

  // Xử lý gửi trực tiếp Google Account từ modal
  const handleConfirmGoogleModal = async (e) => {
    if (e) e.preventDefault();
    if (!demoGoogleEmail.trim()) {
      setError('Vui lòng nhập địa chỉ Gmail hợp lệ');
      return;
    }
    setSocialLoading(true);
    setError('');
    try {
      const res = await loginWithGoogle({
        email: demoGoogleEmail.trim(),
        name: demoGoogleName.trim() || demoGoogleEmail.split('@')[0],
        picture: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=120&auto=format&fit=crop&q=80',
        googleId: 'gg_' + Date.now(),
      });
      if (res.success) {
        setShowGoogleModal(false);
        if (mode === 'forgot') {
          setResetSuccess('Xác minh Google thành công! Đang chuyển hướng...');
          setTimeout(() => {
            if (onLoginSuccess) onLoginSuccess(res.role);
          }, 1000);
        } else {
          if (onLoginSuccess) onLoginSuccess(res.role);
        }
      } else {
        setError(res.message || 'Đăng nhập Google thất bại');
      }
    } catch (err) {
      setError(err.message || 'Lỗi kết nối máy chủ');
    } finally {
      setSocialLoading(false);
    }
  };

  // Kích hoạt đăng nhập Facebook
  const handleFacebookLoginClick = () => {
    setError('');
    if (window.FB) {
      try {
        window.FB.login(
          (response) => {
            if (response.authResponse) {
              window.FB.api('/me', { fields: 'name,email,picture' }, async (userInfo) => {
                setSocialLoading(true);
                try {
                  const res = await loginWithFacebook({
                    accessToken: response.authResponse.accessToken,
                    email: userInfo.email,
                    name: userInfo.name,
                    picture: userInfo.picture?.data?.url,
                    facebookId: userInfo.id,
                  });
                  if (res.success && onLoginSuccess) {
                    onLoginSuccess(res.role);
                  } else {
                    setError(res.message || 'Đăng nhập Facebook thất bại.');
                  }
                } catch (err) {
                  setError(err.message || 'Lỗi kết nối Facebook.');
                } finally {
                  setSocialLoading(false);
                }
              });
            }
          },
          { scope: 'public_profile,email' }
        );
        return;
      } catch (err) {
        console.warn('Lỗi gọi Facebook SDK:', err);
      }
    }

    // Hiển thị dialog Facebook Login
    setShowFbModal(true);
  };

  // Xử lý gửi trực tiếp Facebook Account từ modal
  const handleConfirmFacebookModal = async (e) => {
    if (e) e.preventDefault();
    setSocialLoading(true);
    setError('');
    try {
      const fbEmail = demoFbEmail.trim() || `fb_user_${Date.now()}@facebook.bookora.vn`;
      const fbName = demoFbName.trim() || 'Người dùng Facebook';
      const res = await loginWithFacebook({
        email: fbEmail,
        name: fbName,
        picture: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=120&auto=format&fit=crop&q=80',
        facebookId: 'fb_' + Date.now(),
      });
      if (res.success) {
        setShowFbModal(false);
        if (onLoginSuccess) onLoginSuccess(res.role);
      } else {
        setError(res.message || 'Đăng nhập Facebook thất bại');
      }
    } catch (err) {
      setError(err.message || 'Lỗi kết nối máy chủ');
    } finally {
      setSocialLoading(false);
    }
  };

  // Xử lý kiểm tra thông tin tài khoản khi nhấn nút đăng nhập
  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await login(email, password, rememberMe);
      if (!res.success) {
        setError(res.message || 'Đăng nhập thất bại.');
      } else if (onLoginSuccess) {
        onLoginSuccess(res.role);
      }
    } catch (err) {
      setError(err.message || 'Lỗi kết nối máy chủ xác thực.');
    } finally {
      setLoading(false);
    }
  };

  // Bước 1: Gửi mã PIN 6 chữ số về hòm thư Gmail của người dùng
  const handleSendPinCode = async (e) => {
    if (e) e.preventDefault();
    setError('');
    setResetSuccess('');
    setLoading(true);
    try {
      const res = await adminApi.forgotPassword({
        Email: resetEmail,
        step: 'send_pin',
      });
      if (res.success) {
        setResetEmail(res.data?.email || resetEmail.trim());
        setPinCode(''); // Để trống ô nhập để người dùng tự nhập mã gửi về Gmail
        setEmailSent(res.data?.emailSent !== false);
        setResetSuccess(res.message || 'Mã xác thực 6 chữ số đã được gửi tới Gmail của bạn. Vui lòng kiểm tra email!');
        setForgotStep(2);
      } else {
        setError(res.message || 'Không tìm thấy tài khoản với địa chỉ Email này.');
      }
    } catch (err) {
      setError(err.message || 'Không tìm thấy tài khoản với email này trên sàn Bookora.');
    } finally {
      setLoading(false);
    }
  };

  // Bước 2: Kiểm tra tính hợp lệ của mã PIN 6 chữ số
  const handleVerifyPinCode = async (e) => {
    e.preventDefault();
    setError('');
    setResetSuccess('');

    const cleanPin = pinCode.trim();
    if (!cleanPin || cleanPin.length !== 6 || !/^\d+$/.test(cleanPin)) {
      setError('Vui lòng nhập đúng mã PIN gồm chính xác 6 chữ số từ Gmail.');
      return;
    }

    setLoading(true);
    try {
      const res = await adminApi.forgotPassword({
        Email: resetEmail,
        step: 'verify_pin',
        pinCode: cleanPin,
      });
      if (res.success) {
        setForgotStep(3);
      } else {
        setError(res.message || 'Mã PIN không chính xác hoặc đã hết hạn.');
      }
    } catch (err) {
      setError(err.message || 'Lỗi xác thực mã PIN.');
    } finally {
      setLoading(false);
    }
  };

  // Bước 3: Thiết lập mật khẩu mới sau khi xác thực mã PIN thành công
  const handleResetPassword = async (e) => {
    e.preventDefault();
    setError('');
    setResetSuccess('');

    if (newPassword.length < 6) {
      setError('Mật khẩu mới phải có tối thiểu 6 ký tự.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('Mật khẩu xác nhận không khớp với mật khẩu mới. Vui lòng kiểm tra lại!');
      return;
    }

    setLoading(true);
    try {
      const res = await adminApi.forgotPassword({
        Email: resetEmail,
        email: resetEmail,
        step: 'reset_password',
        pinCode: pinCode.trim(),
        newPassword: newPassword,
      });
      if (res.success) {
        setResetSuccess(res.message || 'Đặt lại mật khẩu mới thành công!');
        setEmail(resetEmail);
        setPassword(newPassword);
        setTimeout(() => {
          setMode('login');
          setForgotStep(1);
          setPinCode('');
          setNewPassword('');
          setConfirmPassword('');
        }, 1800);
      } else {
        setError(res.message || 'Không thể tạo mật khẩu mới.');
      }
    } catch (err) {
      setError(err.message || 'Lỗi khi cập nhật mật khẩu mới.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-120px)] w-full flex items-center justify-center bg-gray-50 py-8 px-4 sm:px-6">
      {/* Khối Card duy nhất: nền trắng, bo góc vừa phải (rounded-lg), đổ bóng mềm (shadow-lg) */}
      <div className="max-w-md w-full bg-white rounded-lg shadow-lg border border-gray-100 p-6 sm:p-8 space-y-6">

        {mode === 'login' ? (
          <>
            {/* Heading gọn gàng: 'Đăng nhập vào Bookora' */}
            <div className="text-center space-y-1.5">
              <h1 className="text-2xl font-bold text-gray-900 tracking-tight">
                Đăng nhập vào Bookora
              </h1>
              <p className="text-xs text-gray-500">
                Nhập email và mật khẩu của bạn để tiếp tục
              </p>
            </div>

            {error && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-600 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-500" />
                <span>{error}</span>
              </div>
            )}

            <form noValidate onSubmit={handleLogin} className="space-y-4">
              {/* Ô nhập Email: màu nền trắng, viền xám nhạt (border border-gray-300, focus viền cam) */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  Địa chỉ Email *
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full pl-10 pr-3.5 py-2.5 text-xs sm:text-sm bg-white border border-gray-300 rounded-lg focus:outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 text-gray-900 placeholder-gray-400 transition-colors"
                    style={{
                      WebkitBoxShadow: '0 0 0px 1000px white inset',
                      WebkitTextFillColor: '#111827',
                    }}
                  />
                </div>
              </div>

              {/* Ô nhập Mật khẩu: Chữ 'Quên mật khẩu?' ở góc phải ngay phía trên ô nhập */}
              <div>
                <div className="flex justify-between items-center mb-1.5">
                  <label className="block text-xs font-semibold text-gray-700">
                    Mật khẩu *
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      if (email && !resetEmail) setResetEmail(email);
                      setMode('forgot');
                      setForgotStep(1);
                      setError('');
                      setResetSuccess('');
                    }}
                    className="text-xs font-medium text-orange-600 hover:text-orange-700 hover:underline cursor-pointer"
                  >
                    Quên mật khẩu?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Nhập mật khẩu..."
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

              {/* Nhớ tài khoản */}
              <div className="flex items-center">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-4 h-4 rounded border-gray-300 text-orange-500 focus:ring-orange-500 accent-orange-500 cursor-pointer"
                  />
                  <span className="text-xs text-gray-600">Ghi nhớ đăng nhập</span>
                </label>
              </div>

              {/* Nút submit 'Đăng nhập' to, tràn viền (w-full), nền màu cam chủ đạo của Bookora */}
              <button
                type="submit"
                disabled={loading || socialLoading}
                className="w-full py-2.5 px-4 bg-orange-500 hover:bg-orange-600 active:bg-orange-700 text-white font-bold text-xs sm:text-sm rounded-lg shadow-sm transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Đang xác thực...</span>
                  </>
                ) : (
                  <>
                    <LogIn className="w-4 h-4" />
                    <span>Đăng nhập</span>
                  </>
                )}
              </button>

              {/* Đường phân cách */}
              <div className="relative my-4">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-gray-200" />
                </div>
                <div className="relative flex justify-center text-xs">
                  <span className="bg-white px-3 text-gray-400 font-medium text-[11px]">
                    Hoặc đăng nhập với
                  </span>
                </div>
              </div>

              {/* Nút đăng nhập Google & Facebook */}
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={handleGoogleLoginClick}
                  disabled={loading || socialLoading}
                  className="py-2.5 px-3 bg-white hover:bg-gray-50 border border-gray-300 text-gray-700 font-semibold text-xs rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-2xs"
                  title="Đăng nhập bảo mật qua tài khoản Google"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                    <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"/>
                    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24z"/>
                    <path fill="#FBBC05" d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 10.03 0 12s.45 3.82 1.25 5.42l4.03-3.15z"/>
                    <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"/>
                  </svg>
                  <span>{socialLoading ? 'Xử lý...' : 'Google'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleFacebookLoginClick}
                  disabled={loading || socialLoading}
                  className="py-2.5 px-3 bg-[#1877F2] hover:bg-[#166fe5] text-white font-semibold text-xs rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-2xs"
                  title="Đăng nhập bảo mật qua tài khoản Facebook"
                >
                  <svg className="w-4 h-4 shrink-0 fill-current" viewBox="0 0 24 24">
                    <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
                  </svg>
                  <span>Facebook</span>
                </button>
              </div>

              {/* Dòng 'Chưa có tài khoản trên Bookora? Đăng ký ngay' ở dưới cùng dạng text link */}
              {handleSwitchToRegister && (
                <div className="pt-2 text-center text-xs text-gray-500">
                  Chưa có tài khoản trên Bookora?{' '}
                  <button
                    type="button"
                    onClick={handleSwitchToRegister}
                    className="font-bold text-orange-600 hover:text-orange-700 hover:underline cursor-pointer"
                  >
                    Đăng ký ngay
                  </button>
                </div>
              )}
            </form>
          </>
        ) : (
          /* Giao diện Quên mật khẩu tối giản đồng bộ */
          <div className="space-y-5">
            <div className="text-center space-y-1.5">
              <h1 className="text-2xl font-bold text-gray-900 tracking-tight flex items-center justify-center gap-2">
                <KeyRound className="w-6 h-6 text-orange-500" />
                <span>Quên mật khẩu</span>
              </h1>
              <p className="text-xs text-gray-500">
                {forgotStep === 1
                  ? 'Nhập email để nhận mã PIN 6 chữ số khôi phục tài khoản'
                  : forgotStep === 2
                  ? `Nhập mã PIN 6 số đã gửi tới ${resetEmail}`
                  : 'Thiết lập mật khẩu mới cho tài khoản của bạn'}
              </p>
            </div>

            {/* Thanh bước tối giản */}
            <div className="grid grid-cols-3 gap-2 p-1 bg-gray-50 rounded-lg border border-gray-200 text-center text-[11px] font-bold">
              <span className={`py-1 rounded ${forgotStep === 1 ? 'bg-orange-500 text-white' : 'text-gray-400'}`}>
                1. Gửi mã
              </span>
              <span className={`py-1 rounded ${forgotStep === 2 ? 'bg-orange-500 text-white' : forgotStep > 2 ? 'text-emerald-600' : 'text-gray-400'}`}>
                2. Nhập PIN
              </span>
              <span className={`py-1 rounded ${forgotStep === 3 ? 'bg-orange-500 text-white' : 'text-gray-400'}`}>
                3. Đổi MK
              </span>
            </div>

            {error && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-600 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-500" />
                <span>{error}</span>
              </div>
            )}

            {resetSuccess && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-700 font-medium flex items-center gap-2">
                <CheckCircle className="w-4 h-4 shrink-0 text-emerald-600" />
                <span>{resetSuccess}</span>
              </div>
            )}

            {forgotStep === 1 && (
              <form noValidate onSubmit={handleSendPinCode} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                    Địa chỉ Email đăng ký *
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      required
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="w-full pl-10 pr-3.5 py-2.5 text-xs sm:text-sm bg-white border border-gray-300 rounded-lg focus:outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 text-gray-900 placeholder-gray-400 transition-colors"
                      style={{
                        WebkitBoxShadow: '0 0 0px 1000px white inset',
                        WebkitTextFillColor: '#111827',
                      }}
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 bg-orange-500 hover:bg-orange-600 active:bg-orange-700 text-white font-bold text-xs sm:text-sm rounded-lg shadow-sm transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Đang gửi mã...</span>
                    </>
                  ) : (
                    <>
                      <Mail className="w-4 h-4" />
                      <span>Gửi mã PIN về Email</span>
                    </>
                  )}
                </button>
              </form>
            )}

            {forgotStep === 2 && (
              <form noValidate onSubmit={handleVerifyPinCode} className="space-y-4">
                <div>
                  <div className="flex justify-between items-center mb-1.5">
                    <label className="block text-xs font-semibold text-gray-700">
                      Mã PIN 6 chữ số *
                    </label>
                    <button
                      type="button"
                      onClick={() => setForgotStep(1)}
                      className="text-xs text-orange-600 hover:underline cursor-pointer"
                    >
                      Đổi email
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    maxLength={6}
                    value={pinCode}
                    onChange={(e) => setPinCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="Nhập mã 6 chữ số"
                    className="w-full px-3.5 py-2.5 text-center text-lg tracking-widest font-mono font-bold bg-white border border-gray-300 rounded-lg focus:outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 text-gray-900 transition-colors"
                    style={{
                      WebkitBoxShadow: '0 0 0px 1000px white inset',
                      WebkitTextFillColor: '#111827',
                    }}
                  />
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleSendPinCode}
                    disabled={loading}
                    className="py-2.5 px-3 border border-gray-300 bg-white hover:bg-gray-50 text-gray-700 font-semibold text-xs rounded-lg transition-colors cursor-pointer"
                  >
                    Gửi lại
                  </button>
                  <button
                    type="submit"
                    disabled={loading || pinCode.length !== 6}
                    className="flex-1 py-2.5 px-4 bg-orange-500 hover:bg-orange-600 active:bg-orange-700 text-white font-bold text-xs sm:text-sm rounded-lg shadow-sm transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <span>Xác nhận PIN</span>}
                  </button>
                </div>
              </form>
            )}

            {forgotStep === 3 && (
              <form noValidate onSubmit={handleResetPassword} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                    Mật khẩu mới *
                  </label>
                  <input
                    type="password"
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Tối thiểu 6 ký tự..."
                    className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-gray-300 rounded-lg focus:outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 text-gray-900 transition-colors"
                    style={{
                      WebkitBoxShadow: '0 0 0px 1000px white inset',
                      WebkitTextFillColor: '#111827',
                    }}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                    Xác nhận lại mật khẩu *
                  </label>
                  <input
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Nhập lại mật khẩu mới..."
                    className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-gray-300 rounded-lg focus:outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 text-gray-900 transition-colors"
                    style={{
                      WebkitBoxShadow: '0 0 0px 1000px white inset',
                      WebkitTextFillColor: '#111827',
                    }}
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 bg-orange-500 hover:bg-orange-600 active:bg-orange-700 text-white font-bold text-xs sm:text-sm rounded-lg shadow-sm transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <span>Tạo mật khẩu mới</span>}
                </button>
              </form>
            )}

            {/* Quay lại Đăng nhập */}
            <div className="pt-2 text-center">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                  setResetSuccess('');
                }}
                className="text-xs font-semibold text-gray-500 hover:text-orange-600 flex items-center justify-center gap-1.5 mx-auto cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Quay lại đăng nhập</span>
              </button>
            </div>
          </div>
        )}

      </div>

      {/* Modal Đăng nhập / Khôi phục tài khoản Google */}
      {showGoogleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-lg max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center">
                  <svg className="w-4 h-4" viewBox="0 0 24 24">
                    <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"/>
                    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24z"/>
                    <path fill="#FBBC05" d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 10.03 0 12s.45 3.82 1.25 5.42l4.03-3.15z"/>
                    <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"/>
                  </svg>
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-800">Xác Thực Tài Khoản Google</h3>
                  <p className="text-[11px] text-slate-400">Google OAuth 2.0 • Client ID Đã Cấu Hình</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGoogleModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="bg-amber-50 p-3 rounded-xl border border-amber-200 text-[11px] text-amber-800 space-y-1">
              <div className="font-bold flex items-center gap-1">
                <ShieldCheck size={14} className="text-amber-600" />
                <span>Google Client ID Active:</span>
              </div>
              <p className="font-mono text-[10px] break-all text-amber-900 bg-white/70 p-1.5 rounded-lg border border-amber-200">
                {GOOGLE_CLIENT_ID}
              </p>
            </div>

            <form noValidate onSubmit={handleConfirmGoogleModal} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Địa chỉ Gmail của bạn *
                </label>
                <input
                  type="email"
                  required
                  value={demoGoogleEmail}
                  onChange={(e) => setDemoGoogleEmail(e.target.value)}
                  placeholder="ví dụ: user@gmail.com..."
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-400"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Họ và tên hiển thị (Tùy chọn)
                </label>
                <input
                  type="text"
                  value={demoGoogleName}
                  onChange={(e) => setDemoGoogleName(e.target.value)}
                  placeholder="ví dụ: Nguyễn Văn A..."
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-400"
                />
              </div>

              <div className="pt-2 flex flex-col gap-2">
                <button
                  type="submit"
                  disabled={socialLoading}
                  className="w-full py-2.5 px-4 bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs rounded-xl shadow-xs transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Check size={14} />
                  <span>{socialLoading ? 'Đang xác thực...' : 'Xác Nhận & Đăng Nhập Bằng Google'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setDemoGoogleEmail('demo.reader@gmail.com');
                    setDemoGoogleName('Độc Giả Google');
                  }}
                  className="w-full py-2 px-3 border border-slate-200 hover:bg-slate-50 text-slate-600 font-semibold text-[11px] rounded-xl transition cursor-pointer"
                >
                  Điền nhanh tài khoản Google Mẫu
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Đăng nhập Facebook */}
      {showFbModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-lg max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-[#1877F2] text-white flex items-center justify-center">
                  <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                    <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
                  </svg>
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-800">Đăng Nhập Tài Khoản Facebook</h3>
                  <p className="text-[11px] text-slate-400">Facebook OAuth Integration</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowFbModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form noValidate onSubmit={handleConfirmFacebookModal} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Tên tài khoản Facebook *
                </label>
                <input
                  type="text"
                  required
                  value={demoFbName}
                  onChange={(e) => setDemoFbName(e.target.value)}
                  placeholder="ví dụ: Trần Thị Mai..."
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-400"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Email Facebook (Tùy chọn)
                </label>
                <input
                  type="email"
                  value={demoFbEmail}
                  onChange={(e) => setDemoFbEmail(e.target.value)}
                  placeholder="ví dụ: user@facebook.com..."
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-400"
                />
              </div>

              <div className="pt-2 flex flex-col gap-2">
                <button
                  type="submit"
                  disabled={socialLoading}
                  className="w-full py-2.5 px-4 bg-[#1877F2] hover:bg-[#166fe5] text-white font-bold text-xs rounded-xl shadow-xs transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Check size={14} />
                  <span>{socialLoading ? 'Đang xác thực...' : 'Đăng Nhập Với Facebook'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setDemoFbName('Độc Giả Facebook');
                    setDemoFbEmail('fb.demo.reader@bookora.vn');
                  }}
                  className="w-full py-2 px-3 border border-slate-200 hover:bg-slate-50 text-slate-600 font-semibold text-[11px] rounded-xl transition cursor-pointer"
                >
                  Điền nhanh tài khoản Facebook Mẫu
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Login;
