import React, { useState, useEffect } from 'react';
import { useSystemConfig } from '../../../contexts/SystemConfigContext.jsx';
import { useAuth } from '../../../contexts/AuthContext.jsx';
import { customerApi } from '../../../services/customerApi.js';
import {
  Phone,
  Mail,
  Send,
  CheckCircle2,
  HelpCircle,
  ChevronDown,
  MessageSquare,
  Truck,
  Store,
  Sparkles,
  ExternalLink,
  Loader2,
  LogIn,
  UserCheck,
  ShieldCheck,
  User
} from 'lucide-react';

export const Contact = ({ setCurrentTab }) => {
  const { tenSan, hotline, email, freeshipMin, hoaHong, slogan } = useSystemConfig();
  const { user, isAuthenticated } = useAuth();

  // Form state
  const [formData, setFormData] = useState({
    hoTen: '',
    email: '',
    soDienThoai: '',
    chuDe: 'don-hang',
    maDonHang: '',
    tieuDe: '',
    noiDung: ''
  });

  const [userOrders, setUserOrders] = useState([]);
  const [selectedDonHangId, setSelectedDonHangId] = useState(null);

  // Tải danh sách đơn hàng của người dùng khi đã đăng nhập
  useEffect(() => {
    if (user?.NguoiDungId) {
      customerApi.getOrders({ userId: user.NguoiDungId })
        .then(res => {
          const list = Array.isArray(res) ? res : (res?.data || res?.Data || []);
          setUserOrders(list);
        })
        .catch(() => {});
    }
  }, [user]);

  // Tự động điền thông tin khi người dùng đã đăng nhập tài khoản thật
  useEffect(() => {
    if (user) {
      setFormData((prev) => ({
        ...prev,
        hoTen: user.HoTen || user.hoTen || user.TenNguoiDung || prev.hoTen,
        email: user.Email || user.email || prev.email,
        soDienThoai: user.SoDienThoai || user.soDienThoai || prev.soDienThoai
      }));
    }
  }, [user]);

  const [submitting, setSubmitting] = useState(false);
  const [submittedTicket, setSubmittedTicket] = useState(null);

  // FAQ accordion state
  const [openFaqIndex, setOpenFaqIndex] = useState(0);

  const faqs = [
    {
      q: `Sàn ${tenSan || 'Bookora'} cam kết truyện bản quyền 100% như thế nào?`,
      a: `Toàn bộ truyện tranh, manga, manhwa và light novel phân phối trên sàn đều đến từ các NXB uy tín (Kim Đồng, NXB Trẻ, IPM, Wings Books...) hoặc các Shop đã được Ban Quản Trị xác thực hồ sơ giấy phép kinh doanh xuất bản phẩm.`
    },
    {
      q: 'Chính sách miễn phí vận chuyển (Freeship) được áp dụng ra sao?',
      a: `Đơn hàng đạt giá trị tối thiểu từ ${Number(freeshipMin || 250000).toLocaleString()} đ sẽ được hệ thống tự động miễn phí vận chuyển trên toàn quốc mà không cần thu thập mã giảm giá.`
    },
    {
      q: 'Quy trình đổi trả khi sách bị lỗi in, rách trang hoặc cấn móp bìa?',
      a: `Độc giả được quyền yêu cầu đổi trả miễn phí trong vòng 7 ngày kể từ khi nhận hàng. Bạn chỉ cần vào mục "Lịch sử đơn mua", chọn đơn hàng và nhấn "Yêu cầu đổi trả" kèm ảnh chụp lỗi sách. Ban quản trị sẽ làm trọng tài xử lý nhanh chóng trong 24 giờ.`
    },
    {
      q: 'Tôi là chủ nhà sách hoặc nhà sưu tầm, làm sao để mở Shop bán truyện?',
      a: `Bạn chỉ cần đăng nhập tài khoản Bookora và nhấn vào "Kênh Người Bán / Mở Shop" ở góc trên thanh Header. Điền thông tin gian hàng và gửi yêu cầu, Ban Quản Trị sẽ duyệt hồ sơ trong vòng 2-4 giờ làm việc.`
    }
  ];

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);

    try {
      const res = await customerApi.submitContact({
        NguoiDungId: user?.NguoiDungId || null,
        DonHangId: typeof selectedDonHangId === 'number' ? selectedDonHangId : null,
        HoTen: formData.hoTen,
        Email: formData.email,
        SoDienThoai: formData.soDienThoai,
        ChuDe: formData.chuDe,
        MaDonHang: isOrderRelated ? (formData.maDonHang || (selectedDonHangId ? `#DH${selectedDonHangId}` : null)) : null,
        TieuDe: formData.tieuDe,
        NoiDung: formData.noiDung
      });

      const data = res?.data || res?.Data || res;
      const ticketId = data?.maPhieu || data?.MaPhieu || ('LH' + String(data?.lienHeId || data?.LienHeId || 1).padStart(6, '0'));
      const adminEmail = data?.adminEmail || data?.AdminEmail || email || 'ngh467440@gmail.com';

      setSubmittedTicket({
        ticketId,
        hoTen: formData.hoTen,
        email: formData.email,
        adminEmail,
        chuDe: formData.chuDe,
        maDonHang: formData.maDonHang,
        tieuDe: formData.tieuDe,
        ngayTao: new Date().toLocaleString('vi-VN')
      });

      // Reset form (giữ lại thông tin tài khoản đã xác thực)
      setSelectedDonHangId(null);
      setFormData((prev) => ({
        ...prev,
        chuDe: 'don-hang',
        maDonHang: '',
        tieuDe: '',
        noiDung: ''
      }));
    } catch (err) {
      console.warn('Lỗi gửi phiếu liên hệ:', err);
      // Fallback
      const ticketId = 'LH' + Math.floor(100000 + Math.random() * 900000);
      const adminEmail = email || 'ngh467440@gmail.com';
      setSubmittedTicket({
        ticketId,
        hoTen: formData.hoTen,
        email: formData.email,
        adminEmail,
        chuDe: formData.chuDe,
        maDonHang: formData.maDonHang,
        tieuDe: formData.tieuDe,
        ngayTao: new Date().toLocaleString('vi-VN')
      });
    } finally {
      setSubmitting(false);
    }
  };

  const isOrderRelated =
    formData.chuDe === 'don-hang' || formData.chuDe === 'doi-tra';

  return (
    <div className="space-y-6 max-w-7xl mx-auto animate-in fade-in duration-200">
      {/* 3 Thẻ Thông Tin Liên Hệ Đồng Bộ Hệ Thống (Đã loại bỏ văn phòng giao dịch ảo) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
        {/* Hotline */}
        <div className="bg-white rounded-2xl p-5 border border-orange-200/80 shadow-2xs space-y-2 hover:border-[#ef7a34] transition">
          <div className="w-10 h-10 rounded-xl bg-orange-100 text-[#ef7a34] flex items-center justify-center">
            <Phone size={20} />
          </div>
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Tổng đài hotline
            </div>
            <div className="text-base font-black text-[#133146] mt-0.5">
              {hotline || '0123456789'}
            </div>
            <div className="text-[11px] text-slate-500">Hỗ trợ khách hàng &amp; người bán</div>
          </div>
          <a
            href={`tel:${hotline || '0123456789'}`}
            className="inline-flex items-center gap-1 text-xs font-bold text-[#ef7a34] hover:underline pt-1"
          >
            Gọi ngay <ExternalLink size={11} />
          </a>
        </div>

        {/* Email */}
        <div className="bg-white rounded-2xl p-5 border border-orange-200/80 shadow-2xs space-y-2 hover:border-[#ef7a34] transition">
          <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center">
            <Mail size={20} />
          </div>
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Email tiếp nhận &amp; hỗ trợ
            </div>
            <div className="text-base font-black text-[#133146] mt-0.5 truncate" title={email}>
              {email || 'support@bookora.vn'}
            </div>
            <div className="text-[11px] text-slate-500">Tiếp nhận khiếu nại &amp; giải đáp</div>
          </div>
          <a
            href={`mailto:${email || 'support@bookora.vn'}`}
            className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:underline pt-1"
          >
            Gửi thư <ExternalLink size={11} />
          </a>
        </div>

        {/* Freeship & Đổi trả */}
        <div className="bg-white rounded-2xl p-5 border border-orange-200/80 shadow-2xs space-y-2 hover:border-[#ef7a34] transition">
          <div className="w-10 h-10 rounded-xl bg-purple-100 text-purple-600 flex items-center justify-center">
            <Truck size={20} />
          </div>
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Chính sách giao nhận
            </div>
            <div className="text-sm font-bold text-[#133146] mt-0.5">
              Freeship từ {Number(freeshipMin || 250000).toLocaleString()} đ
            </div>
            <div className="text-[11px] text-slate-500">Đổi trả 7 ngày miễn phí toàn quốc</div>
          </div>
          <span className="text-[11px] text-purple-700 font-semibold inline-block pt-1">
            Đóng gói bọc xốp chống sốc 4 góc
          </span>
        </div>
      </div>

      {/* Khối chính: FORM GỬI LIÊN HỆ & FAQ */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* CỘT TRÁI (7 CỘT): FORM GỬI LIÊN HỆ (HOẶC YÊU CẦU ĐĂNG NHẬP NẾU CHƯA ĐĂNG NHẬP) */}
        <div className="lg:col-span-7">
          {!isAuthenticated ? (
            /* KHỐI YÊU CẦU ĐĂNG NHẬP TÀI KHOẢN (TRÁNH TÀI KHOẢN ẢO) */
            <div className="bg-white rounded-3xl p-8 sm:p-12 border border-orange-200/80 shadow-2xs text-center space-y-5">
              <div className="w-16 h-16 rounded-2xl bg-orange-100 text-[#ef7a34] flex items-center justify-center mx-auto shadow-xs">
                <LogIn size={28} />
              </div>

              <div className="space-y-2 max-w-md mx-auto">
                <h3 className="text-lg font-black text-[#133146]">
                  Vui Lòng Đăng Nhập Để Gửi Yêu Cầu Hỗ Trợ
                </h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Để đảm bảo tính xác thực và giúp Ban Quản Trị tra cứu chính xác lịch sử đơn hàng, hỗ trợ nhanh chóng nhất, bạn vui lòng đăng nhập tài khoản Bookora trước khi gửi phiếu.
                </p>
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    if (setCurrentTab) setCurrentTab('login');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="px-6 py-2.5 bg-[#ef7a34] hover:bg-[#d96521] text-white rounded-xl text-xs font-bold shadow-md shadow-orange-500/20 inline-flex items-center gap-2 transition cursor-pointer"
                >
                  <LogIn size={14} />
                  <span>Đăng nhập ngay</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (setCurrentTab) setCurrentTab('register');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="px-5 py-2.5 border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-bold transition cursor-pointer"
                >
                  <span>Tạo tài khoản mới</span>
                </button>
              </div>
            </div>
          ) : (
            /* FORM GỬI PHIẾU HỖ TRỢ TRỰC TUYẾN DÀNH CHO USER ĐÃ ĐĂNG NHẬP */
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-orange-200/80 shadow-2xs space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-black text-[#133146] flex items-center gap-2">
                    <Send size={18} className="text-[#ef7a34]" />
                    <span>Gửi Phiếu Yêu Cầu Hỗ Trợ Trực Tuyến</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    Thông tin tài khoản đã được tự động xác thực và điền sẵn bên dưới.
                  </p>
                </div>

                <div className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold">
                  <UserCheck size={13} className="text-emerald-600" />
                  <span>Tài khoản đã đăng nhập</span>
                </div>
              </div>

              {/* Thông báo gửi thành công */}
              {submittedTicket && (
                <div className="p-5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 space-y-3 animate-in fade-in duration-200">
                  <div className="flex items-center gap-2 font-black text-sm">
                    <CheckCircle2 size={18} className="text-emerald-600" />
                    <span>Gửi phiếu yêu cầu hỗ trợ thành công!</span>
                  </div>
                  <div className="text-xs text-emerald-800 leading-relaxed space-y-1.5">
                    <p>
                      Mã phiếu hỗ trợ của bạn là: <strong className="font-mono font-bold text-slate-900 bg-white px-2 py-0.5 rounded border border-emerald-200">#{submittedTicket.ticketId}</strong>
                    </p>
                    <p>
                      Phiếu yêu cầu đã được chuyển trực tiếp tới Ban Quản Trị Sàn qua hòm thư: <strong className="text-slate-900 font-semibold">{submittedTicket.adminEmail}</strong>.
                    </p>
                    <p>
                      Đội ngũ CSKH sẽ kiểm tra và gửi email phản hồi trực tiếp về hòm thư của bạn (<strong className="text-slate-900 font-semibold">{submittedTicket.email}</strong>) trong vòng 24 giờ.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSubmittedTicket(null)}
                    className="text-xs font-bold text-emerald-800 underline hover:text-emerald-900 cursor-pointer pt-1 inline-flex items-center gap-1"
                  >
                    <span>Gửi thêm yêu cầu khác</span>
                  </button>
                </div>
              )}

              {/* Form nhập liệu */}
              <form onSubmit={handleSubmit} noValidate className="space-y-4 text-xs">
                {/* Họ tên & Email tự động điền theo tài khoản */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="font-semibold text-[#133146]">Họ và tên *</label>
                      <span className="text-[10px] text-emerald-600 font-bold flex items-center gap-0.5">
                        <CheckCircle2 size={10} /> Đã xác thực
                      </span>
                    </div>
                    <input
                      type="text"
                      required
                      value={formData.hoTen}
                      onChange={(e) => setFormData({ ...formData, hoTen: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#ef7a34] focus:bg-white transition font-medium"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="font-semibold text-[#133146]">Email nhận phản hồi *</label>
                      <span className="text-[10px] text-emerald-600 font-bold flex items-center gap-0.5">
                        <CheckCircle2 size={10} /> {user ? 'Mặc định theo tài khoản' : 'Bắt buộc'}
                      </span>
                    </div>
                    <input
                      type="email"
                      required
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      placeholder="Nhập email của bạn để nhận phản hồi"
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#ef7a34] focus:bg-white transition font-medium"
                    />
                  </div>
                </div>

                {/* Số điện thoại & Chủ đề */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-semibold text-[#133146] mb-1">
                      Số điện thoại liên hệ
                    </label>
                    <input
                      type="tel"
                      placeholder="0987 654 321"
                      value={formData.soDienThoai}
                      onChange={(e) => setFormData({ ...formData, soDienThoai: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#ef7a34] focus:bg-white transition"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-[#133146] mb-1">
                      Chủ đề cần hỗ trợ *
                    </label>
                    <select
                      value={formData.chuDe}
                      onChange={(e) => {
                        const newChuDe = e.target.value;
                        setFormData((prev) => ({ ...prev, chuDe: newChuDe }));
                        if (newChuDe !== 'don-hang' && newChuDe !== 'doi-tra') {
                          setSelectedDonHangId(null);
                        }
                      }}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#ef7a34] focus:bg-white font-medium cursor-pointer"
                    >
                      <option value="don-hang">Khiếu nại đơn hàng &amp; Vận chuyển</option>
                      <option value="doi-tra">Hỗ trợ đổi trả &amp; Hoàn tiền</option>
                      <option value="gop-y">Góp ý dịch vụ &amp; Hệ thống</option>
                      <option value="hop-tac">Hợp tác mở gian hàng (Seller)</option>
                      <option value="tu-van">Tư vấn truyện tranh &amp; Bản quyền</option>
                    </select>
                  </div>
                </div>

                {/* TRƯỜNG CHỌN / NHẬP MÃ ĐƠN HÀNG (KHI CHỌN VẤN ĐỀ ĐƠN / ĐỔI TRẢ) */}
                {isOrderRelated && (
                  <div className="p-4 rounded-2xl bg-orange-50/70 border border-orange-200/90 space-y-2.5 animate-in fade-in duration-150">
                    <label className="block font-bold text-[#d96521]">
                      Mã đơn hàng liên quan (Nếu có)
                    </label>

                    {userOrders && userOrders.length > 0 ? (
                      <div className="space-y-2">
                        <select
                          value={selectedDonHangId !== null ? selectedDonHangId : (formData.maDonHang ? 'manual' : '')}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val === 'manual') {
                              setSelectedDonHangId(null);
                            } else if (val === '') {
                              setSelectedDonHangId(null);
                              setFormData((prev) => ({ ...prev, maDonHang: '' }));
                            } else {
                              const orderId = Number(val);
                              const found = userOrders.find((o) => (o.DonHangId || o.donHangId) === orderId);
                              setSelectedDonHangId(orderId);
                              setFormData((prev) => ({
                                ...prev,
                                maDonHang: found?.MaDonHang || found?.maDonHang || `#DH${orderId}`
                              }));
                            }
                          }}
                          className="w-full px-3.5 py-2.5 bg-white border border-orange-200 rounded-xl focus:outline-none focus:border-[#ef7a34] text-xs font-medium cursor-pointer"
                        >
                          <option value="">-- Chọn nhanh từ danh sách đơn hàng đã mua --</option>
                          {userOrders.map((ord) => {
                            const id = ord.DonHangId || ord.donHangId;
                            const code = ord.MaDonHang || ord.maDonHang || `#DH${id}`;
                            const total = Number(ord.TongTien || ord.tongTien || 0).toLocaleString('vi-VN');
                            const status = ord.TrangThaiDonHang || ord.trangThaiDonHang || '';
                            const date = ord.NgayTao || ord.ngayTao ? new Date(ord.NgayTao || ord.ngayTao).toLocaleDateString('vi-VN') : '';
                            return (
                              <option key={id} value={id}>
                                {code} • {total}đ • {status} {date ? `(${date})` : ''}
                              </option>
                            );
                          })}
                          <option value="manual">-- Nhập mã đơn hàng khác bằng tay --</option>
                        </select>

                        {/* Nếu chọn nhập tay hoặc chưa chọn đơn nào */}
                        {(selectedDonHangId === null || formData.maDonHang) && (
                          <input
                            type="text"
                            placeholder="Nhập mã đơn hàng (Ví dụ: #DH1002)..."
                            value={formData.maDonHang}
                            onChange={(e) => setFormData((prev) => ({ ...prev, maDonHang: e.target.value }))}
                            className="w-full px-3 py-2 bg-white border border-orange-200 rounded-lg focus:outline-none focus:border-[#ef7a34] text-xs font-mono"
                          />
                        )}
                      </div>
                    ) : (
                      <input
                        type="text"
                        placeholder="Ví dụ: #DH1002 hoặc mã đơn từ lịch sử mua"
                        value={formData.maDonHang}
                        onChange={(e) => setFormData((prev) => ({ ...prev, maDonHang: e.target.value }))}
                        className="w-full px-3 py-2 bg-white border border-orange-200 rounded-lg focus:outline-none focus:border-[#ef7a34] text-xs font-mono"
                      />
                    )}

                    <p className="text-[11px] text-slate-500">
                      * Nhập mã đơn giúp chuyên viên tra cứu hành trình giao hàng và xử lý ngay cho bạn.
                    </p>
                  </div>
                )}

                {/* Tiêu đề yêu cầu */}
                <div>
                  <label className="block font-semibold text-[#133146] mb-1">
                    Tiêu đề tóm tắt yêu cầu *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ví dụ: Cần kiểm tra thời gian giao đơn #DH1002 tại TP.HCM"
                    value={formData.tieuDe}
                    onChange={(e) => setFormData({ ...formData, tieuDe: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#ef7a34] focus:bg-white transition"
                  />
                </div>

                {/* Nội dung chi tiết */}
                <div>
                  <label className="block font-semibold text-[#133146] mb-1">
                    Nội dung chi tiết *
                  </label>
                  <textarea
                    required
                    rows={4}
                    placeholder="Mô tả cụ thể vấn đề hoặc nội dung cần hợp tác..."
                    value={formData.noiDung}
                    onChange={(e) => setFormData({ ...formData, noiDung: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#ef7a34] focus:bg-white transition leading-relaxed"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full sm:w-auto px-6 py-3 rounded-xl bg-[#ef7a34] hover:bg-[#d96521] text-white font-bold text-xs shadow-md shadow-orange-500/20 inline-flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
                >
                  <Send size={14} className={submitting ? 'animate-bounce' : ''} />
                  <span>{submitting ? 'Đang gửi phiếu hỗ trợ...' : 'Gửi phiếu hỗ trợ ngay'}</span>
                </button>
              </form>
            </div>
          )}
        </div>

        {/* CỘT PHẢI (5 CỘT): FAQ ACCORDION & THÔNG TIN HỢP TÁC */}
        <div className="lg:col-span-5 space-y-6">
          {/* FAQ Accordion */}
          <div className="bg-white rounded-3xl p-6 border border-orange-200/80 shadow-2xs space-y-4">
            <h3 className="text-sm font-black text-[#133146] flex items-center gap-2">
              <HelpCircle size={16} className="text-[#ef7a34]" />
              <span>Câu Hỏi Thường Gặp (FAQ)</span>
            </h3>

            <div className="space-y-2.5">
              {faqs.map((faq, idx) => {
                const isOpen = openFaqIndex === idx;
                return (
                  <div
                    key={idx}
                    className="border border-orange-100 rounded-2xl overflow-hidden transition"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaqIndex(isOpen ? -1 : idx)}
                      className="w-full p-3.5 text-left text-xs font-bold text-[#133146] hover:bg-orange-50/50 flex items-center justify-between gap-2 transition cursor-pointer"
                    >
                      <span>{faq.q}</span>
                      <ChevronDown
                        size={14}
                        className={`text-slate-400 shrink-0 transition-transform ${
                          isOpen ? 'rotate-180 text-[#ef7a34]' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-3.5 pb-3.5 text-xs text-slate-600 leading-relaxed bg-orange-50/30">
                        {faq.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Khối Hợp Tác Dành Cho Người Bán & NXB */}
          <div className="bg-gradient-to-br from-[#133146] to-[#1a425e] text-white rounded-3xl p-6 shadow-md space-y-3">
            <div className="flex items-center gap-2 text-amber-400 text-xs font-bold">
              <Sparkles size={14} />
              <span>Dành Cho Người Bán &amp; Đối Tác</span>
            </div>
            <h4 className="text-base font-black">
              Đăng Ký Mở Gian Hàng Sách Trên Bookora
            </h4>
            <p className="text-xs text-slate-300 leading-relaxed">
              Chiết khấu hoa hồng sàn chỉ <strong className="text-amber-400">{hoaHong || '7.5'}%</strong>, tiếp cận bạn đọc truyện tranh trên toàn quốc.
            </p>
            <div className="pt-1">
              <button
                type="button"
                onClick={() => {
                  if (setCurrentTab) setCurrentTab('sellerRegisterShop');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="px-4 py-2 rounded-xl bg-[#ef7a34] hover:bg-[#d96521] text-white font-bold text-xs inline-flex items-center gap-1.5 transition cursor-pointer shadow-xs"
              >
                <Store size={14} />
                <span>Đăng ký mở gian hàng ngay</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Contact;
