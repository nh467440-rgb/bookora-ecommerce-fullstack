import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext.jsx';

/**
 * Route Guard Component (U033, U044)
 * Bảo vệ các tuyến đường yêu cầu người dùng phải đăng nhập trước khi truy cập:
 * /checkout, /orders, /order-history, /profile
 */
export default function ProtectedRoute({ children, allowedRoles }) {
  const { user, isAuthenticated, loading, userRole } = useAuth();
  const location = useLocation();

  // Đang phục hồi phiên đăng nhập từ LocalStorage
  if (loading) {
    return (
      <div className="min-h-[50vh] flex flex-col items-center justify-center gap-3">
        <div className="w-8 h-8 border-3 border-amber-500 border-t-transparent rounded-full animate-spin"></div>
        <span className="text-xs text-slate-500 font-medium">Đang kiểm tra quyền truy cập tài khoản...</span>
      </div>
    );
  }

  // Nếu chưa đăng nhập hoặc không có phiên hợp lệ: Điều hướng sang trang Đăng nhập kèm đường dẫn cần quay lại
  if (!isAuthenticated || !user) {
    const redirectTarget = location.pathname + location.search;
    return (
      <Navigate 
        to={`/login?redirect=${encodeURIComponent(redirectTarget)}`} 
        replace 
        state={{ from: location }} 
      />
    );
  }

  // Nếu tuyến đường yêu cầu vai trò cụ thể
  if (allowedRoles && allowedRoles.length > 0 && !allowedRoles.includes(userRole)) {
    return <Navigate to="/" replace />;
  }

  return children;
}
