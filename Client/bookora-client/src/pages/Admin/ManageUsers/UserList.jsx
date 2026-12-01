import React, { useState, useEffect } from 'react';
import { adminApi } from '../../../services/adminApi.js';
import { useAuth } from '../../../contexts/AuthContext.jsx';
import {
  Search,
  Lock,
  Unlock,
  UserPlus,
  Edit3,
  KeyRound,
  RotateCcw,
  CheckCircle,
  X,
  Eye,
} from 'lucide-react';

// Chuyển đổi mã vai trò trong cơ sở dữ liệu sang nhãn tiếng Việt dễ hiểu
const getRoleLabel = (role) => {
  if (role === 'Admin') return 'Quản trị viên';
  if (role === 'NguoiBan' || role === 'Seller') return 'Chủ cửa hàng';
  return 'Khách hàng';
};

// Trang quản lý danh sách người dùng và phân quyền hệ thống
export const UserList = () => {
  const { currentUser, setCurrentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  // Các biến quản lý hiển thị hộp thoại thêm, sửa, xem chi tiết và khóa tài khoản
  const [showAddModal, setShowAddModal] = useState(false);
  const [newUser, setNewUser] = useState({
    HoTen: '',
    Email: '',
    SoDienThoai: '',
    MatKhau: '123456',
    VaiTro: 'KhachHang',
  });

  const [detailModalUser, setDetailModalUser] = useState(null);
  const [editModalUser, setEditModalUser] = useState(null);
  const [editForm, setEditForm] = useState({
    HoTen: '',
    Email: '',
    SoDienThoai: '',
    AnhDaiDien: '',
    VaiTro: 'KhachHang',
  });

  const [lockModalUser, setLockModalUser] = useState(null);
  const [lockReason, setLockReason] = useState('');
  const [toast, setToast] = useState('');

  // Hiển thị thông báo trạng thái ngắn ở góc màn hình
  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  // Tải danh sách tài khoản người dùng từ máy chủ theo điều kiện lọc (chỉ hiện khung tải ở lần đầu)
  const fetchUsers = async (
    overrideRole = roleFilter,
    overrideStatus = statusFilter,
    overrideSearch = search,
    showSpinner = false
  ) => {
    if (showSpinner) setLoading(true);
    try {
      const res = await adminApi.getUsers({
        role: overrideRole,
        status: overrideStatus,
        search: overrideSearch,
      });
      if (res.success && Array.isArray(res.data)) {
        let list = res.data.map((u) => ({
          ...u,
          TrangThai: (u.TrangThai === 1 || u.TrangThai === true || u.TrangThai === '1') ? 1 : 0
        }));
        if (overrideStatus && String(overrideStatus).toLowerCase() !== 'all') {
          list = list.filter((u) => String(u.TrangThai) === String(overrideStatus));
        }
        setUsers(list);
      }
    } catch (e) {
      console.error('Lỗi tải danh sách người dùng:', e);
    } finally {
      if (showSpinner) setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers(roleFilter, statusFilter, search, users.length === 0);
  }, [roleFilter, statusFilter]);

  // Xử lý tìm kiếm người dùng khi nhấn nút lọc (giữ nguyên vị trí cuộn)
  const handleSearch = (e) => {
    e.preventDefault();
    fetchUsers(roleFilter, statusFilter, search, false);
  };

  // Tạo tài khoản người dùng mới trên hệ thống (giữ nguyên vị trí cuộn)
  const handleCreateUser = async (e) => {
    e.preventDefault();
    try {
      const res = await adminApi.createUser(newUser);
      if (res.success) {
        if (res.data) {
          setUsers((prev) => [...prev, res.data]);
        }
        showToast(res.message);
        setShowAddModal(false);
        setNewUser({
          HoTen: '',
          Email: '',
          SoDienThoai: '',
          MatKhau: '123456',
          VaiTro: 'KhachHang',
        });
        fetchUsers(roleFilter, statusFilter, search, false);
      }
    } catch (err) {
      showToast(err.message || 'Lỗi tạo tài khoản');
    }
  };

  // Mở hộp thoại chỉnh sửa thông tin người dùng được chọn
  const openEditUserModal = (user) => {
    setEditModalUser(user);
    setEditForm({
      HoTen: user.HoTen || '',
      Email: user.Email || '',
      SoDienThoai: user.SoDienThoai || '',
      AnhDaiDien: user.AnhDaiDien || '',
      VaiTro:
        user.VaiTro === 'Seller'
          ? 'NguoiBan'
          : user.VaiTro === 'Customer'
          ? 'KhachHang'
          : user.VaiTro || 'KhachHang',
    });
  };

  // Lưu thay đổi thông tin hồ sơ và vai trò của người dùng (giữ nguyên vị trí cuộn)
  const handleSaveEditUser = async (e) => {
    e.preventDefault();
    if (!editModalUser) return;
    try {
      const targetId = editModalUser.NguoiDungId;
      const res = await adminApi.updateUser(targetId, editForm);
      if (res.success) {
        setUsers((prev) =>
          prev.map((u) =>
            u.NguoiDungId === targetId ? { ...u, ...(res.data || editForm) } : u
          )
        );
        showToast(res.message);
        if (currentUser && currentUser.NguoiDungId === targetId && res.data) {
          setCurrentUser(res.data);
        }
        setEditModalUser(null);
        fetchUsers(roleFilter, statusFilter, search, false);
      }
    } catch (err) {
      showToast(err.message || 'Lỗi cập nhật thông tin người dùng');
    }
  };

  // Cấp lại mật khẩu mặc định cho tài khoản người dùng
  const handleResetPassword = async (user) => {
    try {
      const res = await adminApi.resetUserPassword(user.NguoiDungId, '123456');
      if (res && (res.success || res.Success)) {
        showToast(res.message || `Đã cấp lại mật khẩu mặc định (123456) cho tài khoản [${user.HoTen}] thành công!`, 'success');
      } else {
        showToast(res?.message || 'Không thể cấp lại mật khẩu cho tài khoản này', 'error');
      }
    } catch (err) {
      showToast(err.message || 'Lỗi cấp lại mật khẩu', 'error');
    }
  };

  // Thực hiện khóa hoặc mở khóa trạng thái hoạt động của tài khoản (giữ nguyên vị trí cuộn)
  const handleConfirmToggleStatus = async () => {
    if (!lockModalUser) return;
    const targetId = lockModalUser.NguoiDungId;
    const nextStatus = lockModalUser.TrangThai === 1 ? 0 : 1;
    try {
      const res = await adminApi.toggleUserStatus(
        targetId,
        nextStatus,
        lockReason
      );
      if (res.success) {
        setUsers((prev) =>
          prev.map((u) =>
            u.NguoiDungId === targetId ? { ...u, TrangThai: nextStatus } : u
          )
        );
        showToast(res.message);
        setLockModalUser(null);
        setLockReason('');
        fetchUsers(roleFilter, statusFilter, search, false);
      }
    } catch (err) {
      showToast(err.message || 'Lỗi thao tác');
    }
  };

  return (
    <div className="space-y-5 max-w-[1600px] mx-auto">
      {toast && (
        <div className="fixed bottom-6 right-6 bg-slate-900 text-white px-4 py-3 rounded-xl shadow-xl z-50 flex items-center gap-2 text-xs font-semibold border border-slate-700 animate-in fade-in slide-in-from-bottom-2">
          <CheckCircle size={16} className="text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}

      {/* Thanh tiêu đề trang và nút thêm người dùng mới */}
      <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold text-slate-900 tracking-tight">
            Quản Lý Tài Khoản Người Dùng & Phân Quyền
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Xem thông tin chi tiết, chỉnh sửa hồ sơ, phân quyền vai trò, cấp lại mật khẩu và khóa tài khoản vi phạm
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="px-4 py-2.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold flex items-center gap-2 shadow-xs transition-colors cursor-pointer"
        >
          <UserPlus size={15} />
          <span>Thêm người dùng</span>
        </button>
      </div>

      {/* Khối Card lớn gộp Bộ lọc tìm kiếm & Bảng dữ liệu */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {/* Bộ lọc tìm kiếm theo từ khóa, vai trò và trạng thái */}
        <div className="p-5 border-b border-slate-200 bg-slate-50/40">
          <form
            noValidate
            onSubmit={handleSearch}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end"
          >
            <div className="lg:col-span-5">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Từ khóa tìm kiếm
              </label>
              <div className="relative">
                <Search
                  size={15}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="text"
                  placeholder="Tìm theo họ tên, email, SĐT..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 text-xs text-slate-800 placeholder-slate-400 bg-white outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 transition-colors"
                />
              </div>
            </div>

            <div className="lg:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Vai trò hệ thống
              </label>
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-800 bg-white outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 transition-colors"
              >
                <option value="all">Tất cả vai trò ({users.length})</option>
                <option value="Admin">Quản trị viên (Admin)</option>
                <option value="NguoiBan">Chủ cửa hàng (Người bán)</option>
                <option value="KhachHang">Khách mua sách (Khách hàng)</option>
              </select>
            </div>

            <div className="lg:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Trạng thái
              </label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-800 bg-white outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 transition-colors"
              >
                <option value="all">Tất cả</option>
                <option value="1">Đang hoạt động</option>
                <option value="0">Đang bị khóa</option>
              </select>
            </div>

            <div className="lg:col-span-2 flex items-center gap-2">
              <button
                type="submit"
                className="flex-1 py-2 px-3 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold transition-colors cursor-pointer shadow-xs flex items-center justify-center gap-1.5"
              >
                <span>Lọc</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setRoleFilter('all');
                  setStatusFilter('all');
                  fetchUsers('all', 'all', '');
                }}
                className="py-2 px-3 rounded-lg bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer border border-slate-300"
              >
                <RotateCcw size={13} />
                <span>Đặt lại</span>
              </button>
            </div>
          </form>
        </div>

        {/* Bảng hiển thị danh sách tài khoản người dùng */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold">
                <th className="py-3 px-4">ID</th>
                <th className="py-3 px-4">Họ Tên</th>
                <th className="py-3 px-4">Email</th>
                <th className="py-3 px-4">Số Điện Thoại</th>
                <th className="py-3 px-4">Vai Trò</th>
                <th className="py-3 px-4">Trạng Thái</th>
                <th className="py-3 px-4 text-right">Thao Tác Quản Trị</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    Đang tải danh sách người dùng...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    Không tìm thấy tài khoản người dùng phù hợp với bộ lọc.
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const isCurrentLogin =
                    currentUser && currentUser.NguoiDungId === u.NguoiDungId;
                  return (
                    <tr key={u.NguoiDungId} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4 font-mono font-bold text-slate-500">
                        #{u.NguoiDungId}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2.5">
                          <img
                            src={u.AnhDaiDien}
                            alt={u.HoTen}
                            className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
                          />
                          <div>
                            <div className="font-bold text-slate-900 flex items-center gap-1.5">
                              <span>{u.HoTen}</span>
                              {isCurrentLogin && (
                                <span className="px-1.5 py-0.5 rounded bg-orange-100 text-orange-700 text-[10px] font-bold">
                                  Bạn
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-slate-400 mt-0.5">
                              Tạo ngày: {u.NgayTao}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 font-medium">{u.Email}</td>
                      <td className="py-3.5 px-4 text-slate-600">
                        {u.SoDienThoai || '—'}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1 ${
                            u.VaiTro === 'Admin'
                              ? 'bg-rose-50 text-rose-700 border border-rose-200'
                              : u.VaiTro === 'NguoiBan' || u.VaiTro === 'Seller'
                              ? 'bg-blue-50 text-blue-700 border border-blue-200'
                              : 'bg-slate-100 text-slate-700 border border-slate-200'
                          }`}
                        >
                          {getRoleLabel(u.VaiTro)}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        {u.TrangThai === 1 ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            Hoạt động
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200 whitespace-nowrap">
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                            Đã khóa
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* Xem chi tiết */}
                          <button
                            type="button"
                            onClick={() => setDetailModalUser(u)}
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-blue-600 hover:bg-blue-50 hover:border-blue-200 transition-colors cursor-pointer"
                            title="Xem chi tiết thông tin tài khoản"
                          >
                            <Eye size={15} />
                          </button>

                          {/* Chỉnh sửa */}
                          <button
                            type="button"
                            onClick={() => openEditUserModal(u)}
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-orange-600 hover:bg-orange-50 hover:border-orange-200 transition-colors cursor-pointer"
                            title="Chỉnh sửa thông tin và phân quyền"
                          >
                            <Edit3 size={15} />
                          </button>

                          {/* Cấp lại mật khẩu */}
                          <button
                            type="button"
                            onClick={() => handleResetPassword(u)}
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-amber-600 hover:bg-amber-50 hover:border-amber-200 transition-colors cursor-pointer"
                            title="Cấp lại mật khẩu mặc định (123456)"
                          >
                            <KeyRound size={15} />
                          </button>

                          {/* Khóa / Mở khóa / Bảo vệ */}
                          {u.VaiTro !== 'Admin' ? (
                            <button
                              type="button"
                              onClick={() => setLockModalUser(u)}
                              className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                                u.TrangThai === 1
                                  ? 'border-slate-200 text-slate-500 hover:text-rose-600 hover:bg-rose-50 hover:border-rose-200'
                                  : 'border-emerald-200 text-emerald-600 hover:bg-emerald-50'
                              }`}
                              title={u.TrangThai === 1 ? 'Khóa tài khoản' : 'Mở khóa tài khoản'}
                            >
                              {u.TrangThai === 1 ? <Lock size={15} /> : <Unlock size={15} />}
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-300 bg-slate-50 cursor-not-allowed opacity-60"
                              title="Tài khoản Quản trị viên đồng cấp được bảo vệ, không thể khóa"
                            >
                              <Lock size={15} />
                            </button>
                          )}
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

      {/* Hộp thoại xem chi tiết thông tin người dùng */}
      {detailModalUser && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl border border-slate-200 text-xs space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex justify-between items-center pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">
                Thông Tin Chi Tiết Người Dùng #{detailModalUser.NguoiDungId}
              </h3>
              <button
                type="button"
                onClick={() => setDetailModalUser(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex items-center gap-4 p-3.5 bg-slate-50 rounded-xl border border-slate-200">
              <img
                src={detailModalUser.AnhDaiDien}
                alt={detailModalUser.HoTen}
                className="w-14 h-14 rounded-full object-cover border-2 border-slate-200 shrink-0"
              />
              <div className="space-y-1">
                <div className="text-sm font-bold text-slate-900">
                  {detailModalUser.HoTen}
                </div>
                <div className="text-slate-600 text-xs">{detailModalUser.Email}</div>
                <div className="flex items-center gap-2 pt-0.5">
                  <span className={`px-2 py-0.5 rounded-full font-semibold text-[10px] ${
                    detailModalUser.VaiTro === 'Admin'
                      ? 'bg-rose-50 text-rose-700 border border-rose-200'
                      : detailModalUser.VaiTro === 'NguoiBan' || detailModalUser.VaiTro === 'Seller'
                      ? 'bg-blue-50 text-blue-700 border border-blue-200'
                      : 'bg-slate-100 text-slate-700 border border-slate-200'
                  }`}>
                    {getRoleLabel(detailModalUser.VaiTro)}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full font-semibold text-[10px] ${
                      detailModalUser.TrangThai === 1
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-rose-50 text-rose-700 border border-rose-200'
                    }`}
                  >
                    {detailModalUser.TrangThai === 1 ? 'Đang hoạt động' : 'Đang bị khóa'}
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-2 bg-white border border-slate-100 rounded-xl p-3">
              <div className="flex justify-between py-1 border-b border-slate-50">
                <span className="text-slate-500">Mã định danh (ID):</span>
                <span className="font-mono font-bold text-slate-900">
                  #{detailModalUser.NguoiDungId}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-50">
                <span className="text-slate-500">Số điện thoại:</span>
                <span className="font-semibold text-slate-800">
                  {detailModalUser.SoDienThoai || 'Chưa cập nhật'}
                </span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-slate-500">Ngày đăng ký:</span>
                <span className="font-semibold text-slate-800">
                  {detailModalUser.NgayTao || '2026-01-15'}
                </span>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDetailModalUser(null)}
                className="px-4 py-2 border border-slate-300 rounded-lg font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={() => {
                  const u = detailModalUser;
                  setDetailModalUser(null);
                  openEditUserModal(u);
                }}
                className="px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white rounded-lg font-bold transition-colors cursor-pointer shadow-xs"
              >
                Chỉnh sửa thông tin
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hộp thoại chỉnh sửa hồ sơ và vai trò của người dùng */}
      {editModalUser && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl border border-slate-200 animate-in fade-in zoom-in-95">
            <div className="flex justify-between items-center mb-4 pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">
                Chỉnh Sửa Người Dùng #{editModalUser.NguoiDungId}
              </h3>
              <button
                type="button"
                onClick={() => setEditModalUser(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form noValidate onSubmit={handleSaveEditUser} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Họ và tên *
                </label>
                <input
                  type="text"
                  required
                  value={editForm.HoTen}
                  onChange={(e) => setEditForm({ ...editForm, HoTen: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 text-slate-800 transition-colors"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Địa chỉ Email *
                </label>
                <input
                  type="email"
                  required
                  value={editForm.Email}
                  onChange={(e) => setEditForm({ ...editForm, Email: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 text-slate-800 transition-colors"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Số điện thoại
                </label>
                <input
                  type="tel"
                  value={editForm.SoDienThoai}
                  onChange={(e) =>
                    setEditForm({ ...editForm, SoDienThoai: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 text-slate-800 transition-colors"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Đường dẫn ảnh đại diện (URL)
                </label>
                <input
                  type="url"
                  value={editForm.AnhDaiDien}
                  onChange={(e) =>
                    setEditForm({ ...editForm, AnhDaiDien: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 text-slate-800 transition-colors"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Phân quyền vai trò hệ thống
                </label>
                <select
                  value={editForm.VaiTro}
                  onChange={(e) => setEditForm({ ...editForm, VaiTro: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 font-semibold text-slate-800 transition-colors"
                >
                  <option value="KhachHang">Khách mua sách (Khách hàng)</option>
                  <option value="NguoiBan">Chủ cửa hàng (Người bán)</option>
                  <option value="Admin">Quản trị viên (Admin)</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditModalUser(null)}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white rounded-lg font-bold transition-colors cursor-pointer shadow-xs"
                >
                  Lưu thay đổi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Hộp thoại thêm tài khoản người dùng mới */}
      {showAddModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl border border-slate-200 animate-in fade-in zoom-in-95">
            <div className="flex justify-between items-center mb-4 pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">
                Tạo Tài Khoản Người Dùng Mới
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <form noValidate onSubmit={handleCreateUser} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Họ và tên *
                </label>
                <input
                  type="text"
                  required
                  value={newUser.HoTen}
                  onChange={(e) => setNewUser({ ...newUser, HoTen: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 text-slate-800 transition-colors"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Email *</label>
                <input
                  type="email"
                  required
                  value={newUser.Email}
                  onChange={(e) => setNewUser({ ...newUser, Email: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 text-slate-800 transition-colors"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Số điện thoại
                  </label>
                  <input
                    type="tel"
                    value={newUser.SoDienThoai}
                    onChange={(e) =>
                      setNewUser({ ...newUser, SoDienThoai: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 text-slate-800 transition-colors"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Vai trò
                  </label>
                  <select
                    value={newUser.VaiTro}
                    onChange={(e) => setNewUser({ ...newUser, VaiTro: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 font-semibold text-slate-800 transition-colors"
                  >
                    <option value="KhachHang">Khách hàng (Người mua)</option>
                    <option value="NguoiBan">Người bán (Chủ Shop)</option>
                    <option value="Admin">Admin (Quản trị viên)</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Mật khẩu khởi tạo
                </label>
                <input
                  type="text"
                  value={newUser.MatKhau}
                  onChange={(e) => setNewUser({ ...newUser, MatKhau: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 text-slate-800 transition-colors"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white rounded-lg font-bold transition-colors cursor-pointer shadow-xs"
                >
                  Tạo tài khoản
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Hộp thoại xác nhận khóa hoặc mở khóa tài khoản */}
      {lockModalUser && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl border border-slate-200 space-y-4 text-xs animate-in fade-in zoom-in-95">
            <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {lockModalUser.TrangThai === 1
                  ? 'Khóa Tài Khoản Vi Phạm'
                  : 'Mở Khóa Tài Khoản'}
              </h3>
              <button
                type="button"
                onClick={() => setLockModalUser(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <p className="text-slate-600">
              Bạn đang thực hiện thao tác với tài khoản:{' '}
              <strong className="text-slate-900">{lockModalUser.HoTen}</strong> ({lockModalUser.Email}).
            </p>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Lý do thực hiện (gửi thông báo cho người dùng):
              </label>
              <textarea
                rows={3}
                value={lockReason}
                onChange={(e) => setLockReason(e.target.value)}
                placeholder="Nhập lý do khóa hoặc mở khóa..."
                className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500 text-slate-800 transition-colors"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setLockModalUser(null)}
                className="px-4 py-2 border border-slate-300 rounded-lg font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleConfirmToggleStatus}
                className={`px-4 py-2 text-white rounded-lg font-bold transition-colors cursor-pointer shadow-xs ${
                  lockModalUser.TrangThai === 1
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                {lockModalUser.TrangThai === 1 ? 'Xác nhận khóa' : 'Xác nhận mở khóa'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default UserList;
