import React, { createContext, useContext, useState, useEffect } from 'react';
import api from '../services/api.js';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [userRole, setUserRole] = useState('Guest'); // Guest | Customer | Seller | Admin
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);

  // Khôi phục phiên đăng nhập từ localStorage khi reload trang
  useEffect(() => {
    async function restoreSession() {
      const savedToken = localStorage.getItem('accessToken');
      const savedRole = localStorage.getItem('userRole');
      const savedUserId = localStorage.getItem('userId');

      if (savedToken && savedUserId && savedRole !== 'Guest') {
        try {
          // Lấy thông tin tài khoản thật từ SQL Server
          const userData = await api.get(`/user/${savedUserId}`);
          if (userData) {
            setUser(userData);
            const roleMap = { KhachHang: 'Customer', NguoiBan: 'Seller', Admin: 'Admin' };
            const currentRole = roleMap[userData.VaiTro] || userData.VaiTro || savedRole || 'Customer';
            setUserRole(currentRole);
            setToken(savedToken);
            localStorage.setItem('userRole', currentRole);
          } else {
            // Không tìm thấy user -> xóa session rác
            logout();
          }
        } catch (err) {
          console.warn('Không thể khôi phục phiên đăng nhập:', err);
          logout();
        }
      } else {
        // Chưa đăng nhập -> chế độ Khách (Guest)
        logout();
      }
      setLoading(false);
    }

    restoreSession();
  }, []);

  // Đăng nhập kết nối SQL Server thật (U002)
  const login = async (email, password) => {
    setLoading(true);
    try {
      const data = await api.post('/auth/login', { Email: email.trim(), MatKhau: password });
      
      const userData = data.user || data.User || data;
      const rawRole = data.userRole || data.UserRole || userData?.VaiTro || 'Customer';
      const roleMap = { KhachHang: 'Customer', NguoiBan: 'Seller', Admin: 'Admin' };
      const standardRole = roleMap[rawRole] || rawRole || 'Customer';
      const tokenVal = data.accessToken || data.AccessToken || 'jwt_' + Date.now();
      const userIdVal = data.userId || data.UserId || userData?.NguoiDungId || 1;

      setUser(userData);
      setUserRole(standardRole);
      setToken(tokenVal);

      localStorage.setItem('accessToken', tokenVal);
      localStorage.setItem('userRole', standardRole);
      localStorage.setItem('userId', String(userIdVal));

      return { success: true, role: standardRole };
    } catch (err) {
      return { success: false, message: err.message };
    } finally {
      setLoading(false);
    }
  };

  // Đăng ký tài khoản mới kết nối SQL Server thật (U001)
  const register = async (formData) => {
    setLoading(true);
    try {
      const data = await api.post('/auth/register', formData);
      
      const userData = data.user || data.User || data;
      const rawRole = data.userRole || data.UserRole || userData?.VaiTro || 'Customer';
      const roleMap = { KhachHang: 'Customer', NguoiBan: 'Seller', Admin: 'Admin' };
      const standardRole = roleMap[rawRole] || rawRole || 'Customer';
      const tokenVal = data.accessToken || data.AccessToken || 'jwt_' + Date.now();
      const userIdVal = data.userId || data.UserId || userData?.NguoiDungId || 1;

      setUser(userData);
      setUserRole(standardRole);
      setToken(tokenVal);

      localStorage.setItem('accessToken', tokenVal);
      localStorage.setItem('userRole', standardRole);
      localStorage.setItem('userId', String(userIdVal));

      return { success: true, role: standardRole };
    } catch (err) {
      return { success: false, message: err.message };
    } finally {
      setLoading(false);
    }
  };

  // Đăng nhập bằng Google OAuth (GIS / ID Token / Google User)
  const loginWithGoogle = async (googleData) => {
    setLoading(true);
    try {
      const data = await api.post('/auth/google', googleData);
      const userData = data.user || data.User || data;
      const rawRole = data.userRole || data.UserRole || userData?.VaiTro || 'Customer';
      const roleMap = { KhachHang: 'Customer', NguoiBan: 'Seller', Admin: 'Admin' };
      const standardRole = roleMap[rawRole] || rawRole || 'Customer';
      const tokenVal = data.accessToken || data.AccessToken || 'jwt_' + Date.now();
      const userIdVal = data.userId || data.UserId || userData?.NguoiDungId || 1;

      setUser(userData);
      setUserRole(standardRole);
      setToken(tokenVal);

      localStorage.setItem('accessToken', tokenVal);
      localStorage.setItem('userRole', standardRole);
      localStorage.setItem('userId', String(userIdVal));

      return { success: true, role: standardRole, user: userData };
    } catch (err) {
      return { success: false, message: err.message };
    } finally {
      setLoading(false);
    }
  };

  // Đăng nhập bằng Facebook OAuth
  const loginWithFacebook = async (facebookData) => {
    setLoading(true);
    try {
      const data = await api.post('/auth/facebook', facebookData);
      const userData = data.user || data.User || data;
      const rawRole = data.userRole || data.UserRole || userData?.VaiTro || 'Customer';
      const roleMap = { KhachHang: 'Customer', NguoiBan: 'Seller', Admin: 'Admin' };
      const standardRole = roleMap[rawRole] || rawRole || 'Customer';
      const tokenVal = data.accessToken || data.AccessToken || 'jwt_' + Date.now();
      const userIdVal = data.userId || data.UserId || userData?.NguoiDungId || 1;

      setUser(userData);
      setUserRole(standardRole);
      setToken(tokenVal);

      localStorage.setItem('accessToken', tokenVal);
      localStorage.setItem('userRole', standardRole);
      localStorage.setItem('userId', String(userIdVal));

      return { success: true, role: standardRole, user: userData };
    } catch (err) {
      return { success: false, message: err.message };
    } finally {
      setLoading(false);
    }
  };

  // Cập nhật thông tin người dùng ngay lập tức trong phiên (ảnh đại diện, họ tên, sđt)
  const updateUser = (updatedFields) => {
    setUser((prev) => {
      if (!prev) return updatedFields;
      return { ...prev, ...updatedFields };
    });
  };

  // Làm mới thông tin người dùng từ máy chủ SQL
  const refreshUser = async () => {
    const savedUserId = localStorage.getItem('userId') || user?.NguoiDungId;
    if (savedUserId) {
      try {
        const userData = await api.get(`/user/${savedUserId}`);
        if (userData) {
          setUser(userData);
          return userData;
        }
      } catch (err) {
        console.warn('Lỗi làm mới thông tin tài khoản:', err);
      }
    }
  };

  // Đăng xuất kết thúc phiên (U003)
  const logout = () => {
    setUser(null);
    setUserRole('Guest');
    setToken(null);
    localStorage.removeItem('accessToken');
    localStorage.removeItem('userRole');
    localStorage.removeItem('userId');
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        userRole,
        token,
        loading,
        login,
        register,
        loginWithGoogle,
        loginWithFacebook,
        logout,
        updateUser,
        refreshUser,
        isAuthenticated: !!token && !!user && userRole !== 'Guest',
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
