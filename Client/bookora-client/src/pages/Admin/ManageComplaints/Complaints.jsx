import React, { useState, useEffect } from 'react';
import { adminApi } from '../../../services/adminApi.js';
import ReviewsModeration from '../ManageReviews/ReviewsModeration.jsx';
import {
  MessageSquareWarning,
  RotateCcw,
  Star,
  CheckCircle,
  CheckCircle2,
  Trash2,
  Send,
  X,
  Scale,
} from 'lucide-react';

// Trang giải quyết khiếu nại, trọng tài đổi trả và kiểm duyệt đánh giá vi phạm
export const Complaints = () => {
  const [activeTab, setActiveTab] = useState('complaints');
  const [complaints, setComplaints] = useState([]);
  const [returns, setReturns] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);

  const [selectedComplaint, setSelectedComplaint] = useState(null);
  const [replyText, setReplyText] = useState('');

  const [selectedReturn, setSelectedReturn] = useState(null);
  const [returnDecision, setReturnDecision] = useState('ChapNhanHoanTien');
  const [returnNote, setReturnNote] = useState('');
  const [toast, setToast] = useState('');

  // Hiển thị thông báo kết quả xử lý của Quản trị viên
  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  // Tải danh sách phiếu khiếu nại, yêu cầu đổi trả và đánh giá bị báo cáo (chỉ hiện khung tải ở lần đầu)
  const loadAll = async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    try {
      const [compRes, retRes, revRes] = await Promise.all([
        adminApi.getComplaints(),
        adminApi.getReturns(),
        adminApi.getReportedReviews(),
      ]);
      const extract = (res) => {
        if (!res) return [];
        if (Array.isArray(res)) return res;
        if (Array.isArray(res.data)) return res.data;
        if (Array.isArray(res.Data)) return res.Data;
        return [];
      };
      const rawComplaints = extract(compRes);
      setComplaints(
        rawComplaints.filter(
          (c) =>
            !c.NoiDung?.includes('[Báo cáo vi phạm]') &&
            !c.TieuDe?.includes('[Báo cáo vi phạm]') &&
            !c.ChuDe?.includes('[Báo cáo vi phạm]')
        )
      );
      setReturns(extract(retRes));
      setReviews(extract(revRes));
    } catch (e) {
      console.error('Lỗi tải dữ liệu khiếu nại:', e);
    } finally {
      if (showSpinner) setLoading(false);
    }
  };

  useEffect(() => {
    loadAll(true);
  }, []);

  // Gửi phản hồi giải quyết khiếu nại cho khách hàng hoặc chủ Shop (giữ nguyên vị trí cuộn)
  const handleReplyComplaint = async (e) => {
    e.preventDefault();
    if (!selectedComplaint || !replyText.trim()) return;
    try {
      const targetId = selectedComplaint.KhieuNaiId;
      const res = await adminApi.replyComplaint(
        targetId,
        replyText,
        'DaXuLy'
      );
      if (res.success) {
        setComplaints((prev) =>
          prev.map((c) =>
            c.KhieuNaiId === targetId
              ? { ...c, TrangThai: 'DaXuLy', PhanHoiAdmin: replyText }
              : c
          )
        );
        showToast(res.message || 'Đã gửi phản hồi khiếu nại thành công!');
        setSelectedComplaint(null);
        setReplyText('');
        loadAll(false);
      } else {
        showToast(res.message || 'Lỗi gửi phản hồi', 'error');
      }
    } catch (err) {
      showToast(err.message || 'Lỗi gửi phản hồi');
    }
  };

  // Ban hành quyết định trọng tài cho yêu cầu đổi trả đơn hàng (giữ nguyên vị trí cuộn)
  const handleReturnArbitration = async (e) => {
    e.preventDefault();
    if (!selectedReturn) return;
    try {
      const targetId = selectedReturn.DoiTraId;
      const note = returnNote || 'Phán quyết trọng tài từ Ban Quản Trị Bookora.';
      const res = await adminApi.decideReturn(
        targetId,
        returnDecision,
        note
      );
      if (res.success) {
        const nextStatus = (returnDecision === 'ChapNhanHoanTien' || returnDecision === 'XacNhanDaNhanHang') 
          ? 'HoanTat' 
          : (returnDecision === 'ChoShopNhanHang' || returnDecision === 'approve')
          ? 'ChoShopNhanHang'
          : 'TuChoi';
        setReturns((prev) =>
          prev.map((r) =>
            r.DoiTraId === targetId
              ? {
                  ...r,
                  TrangThai: nextStatus,
                  PhanHoiAdmin: note,
                }
              : r
          )
        );
        showToast(res.message || 'Cập nhật quyết định đổi trả thành công!');
        setSelectedReturn(null);
        setReturnNote('');
        loadAll(false);
      } else {
        showToast(res.message || 'Lỗi xử lý đổi trả', 'error');
      }
    } catch (err) {
      showToast(err.message || 'Lỗi xử lý đổi trả', 'error');
    }
  };

  // Xóa vĩnh viễn bình luận đánh giá vi phạm quy chuẩn cộng đồng (giữ nguyên vị trí cuộn)
  const handleDeleteReview = async (id) => {
    try {
      const res = await adminApi.deleteReview(id);
      if (res.success) {
        setReviews((prev) => prev.filter((r) => r.DanhGiaId !== id));
        showToast(res.message);
        loadAll(false);
      }
    } catch (err) {
      showToast(err.message || 'Lỗi xóa đánh giá');
    }
  };

  // Bỏ qua cờ báo cáo và giữ lại đánh giá hợp lệ (giữ nguyên vị trí cuộn)
  const handleDismissReport = async (id) => {
    try {
      const res = await adminApi.dismissReviewReport(id);
      if (res.success) {
        setReviews((prev) => prev.filter((r) => r.DanhGiaId !== id));
        showToast(res.message);
        loadAll(false);
      }
    } catch (err) {
      showToast(err.message || 'Lỗi gỡ báo cáo');
    }
  };

  return (
    <div className="space-y-4 max-w-[1600px] mx-auto">
      {toast && (
        <div className="fixed bottom-6 right-6 bg-[#133146] text-white px-4 py-3 rounded-xl shadow-xl z-50 flex items-center gap-2 text-xs font-semibold border border-orange-400/40">
          <CheckCircle size={16} className="text-[#ef7a34]" />
          <span>{toast}</span>
        </div>
      )}

      {/* Hàng 3 thẻ thống kê số lượng phiếu khiếu nại, đổi trả và báo cáo đánh giá */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl p-4 border border-orange-200/80 shadow-2xs flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
            <MessageSquareWarning size={20} />
          </div>
          <div>
            <div className="text-[11px] font-semibold text-slate-500">
              Phiếu Khiếu Nại Chờ Giải Quyết
            </div>
            <div className="text-xl font-black text-rose-600">
              {complaints.filter((c) => c.TrangThai !== 'DaXuLy').length} /{' '}
              {complaints.length} phiếu
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-orange-200/80 shadow-2xs flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-orange-50 text-[#ef7a34] flex items-center justify-center">
            <Scale size={20} />
          </div>
          <div>
            <div className="text-[11px] font-semibold text-slate-500">
              Yêu Cầu Đổi Trả / Hoàn Tiền
            </div>
            <div className="text-xl font-black text-[#d96521]">
              {returns.length} yêu cầu
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-orange-200/80 shadow-2xs flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
            <Star size={20} />
          </div>
          <div>
            <div className="text-[11px] font-semibold text-slate-500">
              Đánh Giá Bị Báo Cáo Vi Phạm
            </div>
            <div className="text-xl font-black text-[#133146]">
              {reviews.filter((r) => r.BiBaoCao === 1).length} đánh giá
            </div>
          </div>
        </div>
      </div>

      {/* Thanh chuyển đổi giữa 3 phân mục xử lý vi phạm */}
      <div className="flex flex-wrap gap-2 bg-white p-2 rounded-2xl border border-orange-200/80 shadow-2xs">
        <button
          type="button"
          onClick={() => setActiveTab('complaints')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
            activeTab === 'complaints'
              ? 'bg-[#ef7a34] text-white shadow-xs'
              : 'text-slate-600 hover:bg-orange-50'
          }`}
        >
          Giải quyết khiếu nại
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('returns')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
            activeTab === 'returns'
              ? 'bg-[#ef7a34] text-white shadow-xs'
              : 'text-slate-600 hover:bg-orange-50'
          }`}
        >
          Trọng tài đổi trả &amp; hoàn tiền
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('reviews')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
            activeTab === 'reviews'
              ? 'bg-[#ef7a34] text-white shadow-xs'
              : 'text-slate-600 hover:bg-orange-50'
          }`}
        >
          Kiểm duyệt đánh giá sản phẩm
        </button>
      </div>

      {/* Nội dung bảng chi tiết tương ứng với từng tab */}
      {loading ? (
        <div className="bg-white rounded-2xl p-10 text-center text-xs text-slate-400 border border-orange-200/80">
          Đang tải danh sách hồ sơ...
        </div>
      ) : activeTab === 'complaints' ? (
        <div className="bg-white rounded-2xl border border-orange-200/80 shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#fff7f0] border-b border-orange-200/80 text-[#133146] font-bold">
                  <th className="py-3.5 px-4">Mã Phiếu</th>
                  <th className="py-3.5 px-4">Người Gửi</th>
                  <th className="py-3.5 px-4">Tiêu Đề &amp; Nội Dung</th>
                  <th className="py-3.5 px-4">Phản Hồi Của Admin</th>
                  <th className="py-3.5 px-4">Trạng Thái</th>
                  <th className="py-3.5 px-4 text-right">Thao Tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-orange-100">
                {complaints.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="py-12 text-center text-xs text-slate-400">
                      Chưa có khiếu nại nào từ khách hàng trên hệ thống.
                    </td>
                  </tr>
                ) : (
                  complaints.map((c) => (
                    <tr key={c.KhieuNaiId} className="hover:bg-orange-50/40">
                      <td className="py-3.5 px-4 font-mono font-bold text-slate-600">
                        #KN{c.KhieuNaiId}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-[#133146]">
                          {c.TenNguoiDung || c.HoTen || c.TenNguoiGui || 'Khách hàng Bookora'}
                        </div>
                        {c.Email && c.Email !== 'Chưa cập nhật' && (
                          <div className="text-[11px] text-slate-500">{c.Email}</div>
                        )}
                        {c.SoDienThoai && (
                          <div className="text-[11px] text-slate-500">{c.SoDienThoai}</div>
                        )}
                        <div className="text-[11px] text-slate-400">
                          {c.NgayTao ? new Date(c.NgayTao).toLocaleString('vi-VN') : ''}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 max-w-md">
                        <div className="font-bold text-[#133146]">{c.TieuDe}</div>
                        <div className="text-slate-600 mt-0.5 whitespace-pre-wrap">{c.NoiDung}</div>
                      </td>
                      <td className="py-3.5 px-4 max-w-xs text-[#d96521] font-medium">
                        {c.PhanHoiAdmin || (
                          <span className="text-slate-400 italic">Chưa có phản hồi</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                            c.TrangThai === 'DaXuLy'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {c.TrangThai === 'DaXuLy' ? 'Đã xử lý' : 'Chờ xử lý'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedComplaint(c);
                            setReplyText(c.PhanHoiAdmin || '');
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#ef7a34] hover:bg-[#d96521] text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Send size={12} />
                          <span>Phản hồi</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : activeTab === 'returns' ? (
        <div className="bg-white rounded-2xl border border-orange-200/80 shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#fff7f0] border-b border-orange-200/80 text-[#133146] font-bold">
                  <th className="py-3.5 px-4">Mã Đổi Trả</th>
                  <th className="py-3.5 px-4">Đơn Hàng &amp; Tiền Hoàn</th>
                  <th className="py-3.5 px-4">Khách Hàng</th>
                  <th className="py-3.5 px-4">Ấn Phẩm &amp; Lý Do</th>
                  <th className="py-3.5 px-4">Gian Hàng Nhận Hoàn</th>
                  <th className="py-3.5 px-4">Trạng Thái</th>
                  <th className="py-3.5 px-4 text-right">Phán Quyết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-orange-100">
                {returns.length === 0 ? (
                  <tr>
                    <td colSpan="7" className="py-12 text-center text-xs text-slate-400">
                      Chưa có yêu cầu đổi trả / hoàn tiền nào từ khách hàng.
                    </td>
                  </tr>
                ) : (
                  returns.map((r) => {
                    const orderTotal = Number(r.TongTienDonHang || r.ThanhTien || 0);
                    const returnShipFee = Number(r.PhiVanChuyen > 0 ? r.PhiVanChuyen : 32000);
                    const totalRefundToBuyer = orderTotal + returnShipFee;
                    const isPending = r.TrangThai === 'ChoDuyet' || r.TrangThai === 'ChoXuLy';
                    const isWaitingGoods = r.TrangThai === 'ChoShopNhanHang' || r.TrangThai === 'NguoiBanChapNhan';
                    const isShopReceived = r.TrangThai === 'DaNhanHang';
                    const isApproved = r.TrangThai === 'ChapNhanHoanTien' || r.TrangThai === 'HoanTat';
                    const isRejected = r.TrangThai === 'TuChoi' || r.TrangThai === 'TuChoiDoiTra';
                    const isCancelled = r.TrangThai === 'DaHuy';
                    const isSellerAccepted = r.TrangThai === 'NguoiBanChapNhan';
                    const isSellerRejected = r.TrangThai === 'NguoiBanTuChoi';

                    return (
                      <tr key={r.DoiTraId} className="hover:bg-orange-50/40">
                        <td className="py-3.5 px-4 font-mono font-bold text-slate-600">
                          <div>#DT{r.DoiTraId}</div>
                          <div className="text-[10px] text-slate-400 font-normal">
                            {r.NgayTao ? new Date(r.NgayTao).toLocaleString('vi-VN') : ''}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-1 font-mono font-bold text-[#d96521]">
                            <span>Đơn #{r.DonHangId}</span>
                            {r.PhuongThucThanhToan && (
                              <span className={`text-[9px] px-1.5 py-0.2 rounded font-sans font-bold ${
                                r.PhuongThucThanhToan === 'COD' ? 'bg-amber-100 text-amber-800' : 'bg-blue-100 text-blue-800'
                              }`}>
                                {r.PhuongThucThanhToan}
                              </span>
                            )}
                          </div>
                          <div className="font-extrabold text-[#133146] text-[13px] mt-0.5" title={`Admin chuyển khoản: ${totalRefundToBuyer.toLocaleString('vi-VN')}đ (Đơn ban đầu ${orderTotal.toLocaleString('vi-VN')}đ + Ship hoàn ${returnShipFee.toLocaleString('vi-VN')}đ)`}>
                            {totalRefundToBuyer.toLocaleString('vi-VN')} đ
                          </div>
                          <span className="inline-block mt-0.5 px-1.5 py-0.5 bg-emerald-50 text-emerald-700 font-bold rounded text-[10px]" title="Admin tự chuyển khoản cho người mua: tiền hàng & ship lúc đầu + ship lấy sách hoàn">
                            Gồm: {orderTotal.toLocaleString('vi-VN')}đ đơn + {returnShipFee.toLocaleString('vi-VN')}đ ship hoàn
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-[#133146]">
                            {r.HoTen || r.TenKhachHang || 'Khách hàng'}
                          </div>
                          {r.SoDienThoaiKhachHang && (
                            <div className="text-[11px] text-slate-500 font-mono">
                              {r.SoDienThoaiKhachHang}
                            </div>
                          )}
                          {r.SoTaiKhoanHoanTien ? (
                            <div className="text-[10px] text-blue-700 font-mono mt-0.5" title="Tài khoản nhận tiền hoàn">
                              STK: {r.NganHangHoanTien} - {r.SoTaiKhoanHoanTien} ({r.TenChuTaiKhoanHoanTien})
                            </div>
                          ) : (
                            <div className="text-[10px] text-amber-700 italic mt-0.5">
                              Chưa nhập STK hoàn
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4 max-w-xs">
                          <div className="font-bold text-slate-800 line-clamp-1">
                            {r.TenSanPham || 'Ấn phẩm theo đơn'}
                          </div>
                          <div className="text-[#d96521] font-semibold text-[11px] mt-0.5">
                            Lý do: {r.LyDo}
                          </div>
                          {r.MoTa && (
                            <div className="text-slate-500 text-[11px] line-clamp-2 mt-0.5">
                              {r.MoTa}
                            </div>
                          )}
                          {r.AnhMinhChung && (
                            <a
                              href={r.AnhMinhChung}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-block mt-1 text-[10px] text-blue-600 hover:underline font-semibold"
                            >
                              [Xem ảnh minh chứng]
                            </a>
                          )}
                        </td>
                        <td className="py-3.5 px-4 max-w-xs">
                          <div className="font-bold text-[#133146]">
                            {r.TenCuaHang || 'Gian hàng Bookora'}
                          </div>
                          {r.SoDienThoaiShop && (
                            <div className="text-[11px] text-slate-500">
                              SĐT: {r.SoDienThoaiShop}
                            </div>
                          )}
                          {r.DiaChiShop && (
                            <div className="text-[11px] text-slate-400 line-clamp-2">
                              Kho: {r.DiaChiShop}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`px-2.5 py-1 rounded-full font-bold text-[11px] inline-block ${
                              isApproved
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : isShopReceived
                                ? 'bg-blue-100 text-blue-800 border border-blue-300'
                                : isRejected
                                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                : isCancelled
                                ? 'bg-slate-100 text-slate-600 border border-slate-300'
                                : isWaitingGoods
                                ? 'bg-amber-100 text-amber-800 border border-amber-300'
                                : isSellerRejected
                                ? 'bg-purple-100 text-purple-800 border border-purple-300'
                                : 'bg-slate-100 text-slate-700 border border-slate-200'
                            }`}
                          >
                            {isApproved
                              ? 'Hoàn tất hoàn tiền 100%'
                              : isShopReceived
                              ? 'Shop đã nhận sách (Chờ Admin hoàn tiền)'
                              : isRejected
                              ? 'Từ chối đổi trả'
                              : isCancelled
                              ? 'Đã hủy / Đã đóng'
                              : isWaitingGoods
                              ? 'Chờ Shop nhận hàng hoàn'
                              : isSellerRejected
                              ? 'Shop từ chối (Cần Sàn phân xử)'
                              : 'Chờ Shop phản hồi'}
                          </span>
                          {r.PhanHoiNguoiBan && !isApproved && !isRejected && !isCancelled && (
                            <div className="text-[10px] text-purple-700 mt-1 italic max-w-[160px] line-clamp-1">
                              Shop: {r.PhanHoiNguoiBan}
                            </div>
                          )}
                          {r.PhanHoiAdmin && (
                            <div className="text-[10px] text-slate-500 mt-1 italic max-w-[160px] line-clamp-2">
                              BQT: {r.PhanHoiAdmin}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedReturn(r);
                              const defaultDecision = isShopReceived || isWaitingGoods ? 'ChapNhanHoanTien' : 'ChoShopNhanHang';
                              setReturnDecision(defaultDecision);
                              setReturnNote(r.PhanHoiAdmin || r.GhiChuAdmin || (defaultDecision === 'ChapNhanHoanTien'
                                ? `Ban Quản Trị duyệt tự chuyển khoản hoàn ${totalRefundToBuyer.toLocaleString('vi-VN')}đ (gồm tiền hàng & ship lúc đầu: ${orderTotal.toLocaleString('vi-VN')}đ + tiền ship lấy sách hoàn: ${returnShipFee.toLocaleString('vi-VN')}đ) cho người mua sau khi Shop đã nhận lại sách.`
                                : 'Ban Quản Trị chấp thuận cho đổi trả. Khách hàng vui lòng đóng gói gửi hàng về địa chỉ Shop.'));
                            }}
                            className={`px-3 py-1.5 rounded-lg font-bold inline-flex items-center gap-1 cursor-pointer transition shadow-xs text-white ${
                              isShopReceived 
                                ? 'bg-emerald-600 hover:bg-emerald-700' 
                                : isCancelled
                                ? 'bg-slate-500 hover:bg-slate-600'
                                : 'bg-[#ef7a34] hover:bg-[#d96521]'
                            }`}
                          >
                            {isShopReceived ? <CheckCircle2 size={12} /> : <RotateCcw size={12} />}
                            <span>{isShopReceived ? 'Duyệt hoàn tiền 100%' : isWaitingGoods ? 'Xác nhận nhận hàng' : (isPending || isSellerRejected) ? 'Trọng tài' : isCancelled ? 'Chi tiết' : 'Sửa phán quyết'}</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <ReviewsModeration embedded={true} />
      )}

      {/* Hộp thoại nhập nội dung phản hồi giải quyết khiếu nại */}
      {selectedComplaint && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-orange-200">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-sm font-bold text-[#133146]">
                Phản Hồi Khiếu Nại #KN{selectedComplaint.KhieuNaiId}
              </h3>
              <button
                onClick={() => setSelectedComplaint(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <form noValidate onSubmit={handleReplyComplaint} className="space-y-3 text-xs">
              <div className="p-3 bg-[#fff7f0] rounded-xl border border-orange-200">
                <div className="font-bold text-[#133146]">
                  {selectedComplaint.TieuDe}
                </div>
                <div className="text-slate-600 mt-1">{selectedComplaint.NoiDung}</div>
              </div>
              <div>
                <label className="block font-semibold text-[#133146] mb-1">
                  Nội dung phản hồi chính thức của Admin *
                </label>
                <textarea
                  rows={4}
                  required
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Nhập phương án giải quyết gửi tới người dùng..."
                  className="w-full px-3 py-2 border border-orange-200 rounded-lg outline-none focus:border-[#ef7a34]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedComplaint(null)}
                  className="px-4 py-2 border border-orange-200 rounded-lg font-semibold text-slate-600 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#ef7a34] hover:bg-[#d96521] text-white rounded-lg font-bold cursor-pointer"
                >
                  Gửi phản hồi &amp; Hoàn tất
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Hộp thoại ban hành quyết định trọng tài đổi trả đơn hàng */}
      {selectedReturn && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-orange-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-orange-100 pb-3">
              <div>
                <h3 className="text-sm font-extrabold text-[#133146] flex items-center gap-1.5">
                  <Scale size={18} className="text-[#ef7a34]" />
                  Trọng Tài Đổi Trả #DT{selectedReturn.DoiTraId}
                </h3>
                <p className="text-[11px] text-slate-500">Đơn hàng #{selectedReturn.DonHangId} • Khách: {selectedReturn.HoTen || 'Khách hàng'}</p>
              </div>
              <button
                onClick={() => setSelectedReturn(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer p-1 rounded-full hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>

            {/* Chi tiết yêu cầu hoàn tiền */}
            <div className="p-3.5 bg-[#fff7f0] rounded-2xl border border-orange-200/80 space-y-2 text-xs">
              <div className="flex justify-between items-center">
                <span className="text-slate-600">Ấn phẩm truyện:</span>
                <strong className="text-slate-900 font-bold">{selectedReturn.TenSanPham || 'Sách theo đơn'}</strong>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-600">Lý do khách gửi:</span>
                <span className="text-[#d96521] font-bold">{selectedReturn.LyDo}</span>
              </div>
              {selectedReturn.MoTa && (
                <div className="bg-white/80 p-2 rounded-xl text-slate-700 italic border border-orange-100">
                  "{selectedReturn.MoTa}"
                </div>
              )}
              {selectedReturn.AnhMinhChung && (
                <div>
                  <span className="text-slate-600 block mb-1 font-semibold">Ảnh / Video minh chứng từ khách:</span>
                  <div className="relative group w-28 h-28 rounded-xl overflow-hidden border border-orange-200 bg-white">
                    <img
                      src={selectedReturn.AnhMinhChung}
                      alt="Bằng chứng khiếu nại"
                      className="w-full h-full object-cover"
                    />
                    <a
                      href={selectedReturn.AnhMinhChung}
                      target="_blank"
                      rel="noreferrer"
                      className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white text-[10px] font-bold transition-opacity"
                    >
                      Xem ảnh gốc
                    </a>
                  </div>
                </div>
              )}
              <div className="pt-2 border-t border-orange-200/60 flex justify-between items-center">
                <span className="text-slate-700 font-semibold">Tổng tiền hoàn cho khách (Full 100%):</span>
                <span className="text-emerald-700 font-black text-sm">
                  {Number(selectedReturn.TongTienDonHang || selectedReturn.SoTienHoan || 0).toLocaleString('vi-VN')} đ
                </span>
              </div>
            </div>

            {/* Tài khoản hoàn tiền của khách */}
            <div className="p-3.5 bg-blue-50/70 rounded-2xl border border-blue-200/80 space-y-1.5 text-xs">
              <span className="font-bold text-blue-900 block">🏦 Tài khoản nhận tiền hoàn của Khách hàng:</span>
              {selectedReturn.SoTaiKhoanHoanTien ? (
                <div className="space-y-1 pl-2 text-slate-700">
                  <div>• <strong>Ngân hàng:</strong> {selectedReturn.NganHangHoanTien || 'N/A'}</div>
                  <div>• <strong>Số tài khoản:</strong> <span className="font-mono font-bold text-slate-900">{selectedReturn.SoTaiKhoanHoanTien}</span></div>
                  <div>• <strong>Chủ tài khoản:</strong> <span className="font-bold text-slate-900 uppercase">{selectedReturn.TenChuTaiKhoanHoanTien}</span></div>
                  <div>• <strong>Hình thức đơn hàng:</strong> <span className="font-bold text-slate-900">{selectedReturn.PhuongThucThanhToan || 'N/A'}</span></div>
                </div>
              ) : (
                <p className="text-amber-800 italic pl-2">
                  Khách hàng chưa cập nhật STK hoàn tiền (khách có thể cập nhật trực tiếp trong mục Đơn Mua của họ).
                </p>
              )}
            </div>

            {/* Cảnh báo đơn COD nếu có */}
            {selectedReturn.PhuongThucThanhToan === 'COD' && (
              <div className="p-3 bg-amber-50 rounded-2xl border border-amber-200 text-amber-900 text-xs space-y-1.5">
                <div className="font-bold flex items-center gap-1 text-amber-950">
                  ⚠️ Lưu ý tài chính đơn COD &amp; Nghĩa vụ chuyển khoản của Admin:
                </div>
                <p>
                  • <strong>Admin tự chuyển khoản cho người mua:</strong>{' '}
                  <strong className="text-emerald-800 text-sm">
                    {((Number(selectedReturn.TongTienDonHang || 0)) + (Number(selectedReturn.PhiVanChuyen > 0 ? selectedReturn.PhiVanChuyen : 32000))).toLocaleString('vi-VN')} đ
                  </strong>{' '}
                  (gồm {Number(selectedReturn.TongTienDonHang || 0).toLocaleString('vi-VN')}đ tiền hàng + tiền ship lúc đầu chưa trừ hoa hồng, và +{Number(selectedReturn.PhiVanChuyen > 0 ? selectedReturn.PhiVanChuyen : 32000).toLocaleString('vi-VN')}đ tiền ship lấy sách lại từ người mua).
                </p>
                <p>
                  • <strong>Số dư ví Shop sẽ bị trừ đúng:</strong>{' '}
                  <strong className="text-rose-700">
                    -{((Number(selectedReturn.TongTienDonHang || 0)) + (Number(selectedReturn.PhiVanChuyen > 0 ? selectedReturn.PhiVanChuyen : 32000))).toLocaleString('vi-VN')} đ
                  </strong>{' '}
                  (gồm thu hồi tiền COD ban đầu Shop đã thu -{Number(selectedReturn.TongTienDonHang || 0).toLocaleString('vi-VN')}đ và trừ phí ship hoàn hàng chiều về -{Number(selectedReturn.PhiVanChuyen > 0 ? selectedReturn.PhiVanChuyen : 32000).toLocaleString('vi-VN')}đ). Sàn miễn thu 100% hoa hồng trên đơn hoàn.
                </p>
              </div>
            )}

            {/* Phản hồi & Quan điểm của Người Bán (Shop) */}
            <div className="p-3.5 bg-purple-50/70 rounded-2xl border border-purple-200/80 space-y-1.5 text-xs">
              <div className="flex justify-between items-center">
                <span className="font-bold text-purple-900 flex items-center gap-1">
                  🏪 Phản Hồi Từ Người Bán ({selectedReturn.TenCuaHang || 'Gian hàng'}):
                </span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  selectedReturn.TrangThai === 'NguoiBanTuChoi'
                    ? 'bg-rose-100 text-rose-700 border border-rose-200'
                    : selectedReturn.TrangThai === 'NguoiBanChapNhan'
                    ? 'bg-blue-100 text-blue-700 border border-blue-200'
                    : 'bg-slate-100 text-slate-600'
                }`}>
                  {selectedReturn.TrangThai === 'NguoiBanTuChoi'
                    ? 'Shop đã từ chối'
                    : selectedReturn.TrangThai === 'NguoiBanChapNhan'
                    ? 'Shop đã chấp nhận'
                    : 'Chưa phản hồi'}
                </span>
              </div>
              {selectedReturn.PhanHoiNguoiBan ? (
                <div className="bg-white/90 p-2 rounded-xl text-slate-800 italic border border-purple-100">
                  "{selectedReturn.PhanHoiNguoiBan}"
                </div>
              ) : (
                <p className="text-slate-400 italic text-[11px]">
                  Người bán chưa gửi văn bản phản hồi (hoặc đã quá hạn 24h quy định).
                </p>
              )}
            </div>

            {/* Thông tin Shop để nhận hàng hoàn */}
            <div className="p-3.5 bg-blue-50/60 rounded-2xl border border-blue-200/80 space-y-1.5 text-xs">
              <div className="font-bold text-blue-900 flex items-center gap-1">
                📦 Địa Chỉ Kho Shop Nhận Hàng Hoàn:
              </div>
              <div>• <strong>Tên Shop:</strong> {selectedReturn.TenCuaHang || 'Gian hàng Bookora'}</div>
              <div>• <strong>Hotline Shop:</strong> {selectedReturn.SoDienThoaiShop || 'Chưa cập nhật'}</div>
              <div>• <strong>Địa chỉ nhận lại sách:</strong> {selectedReturn.DiaChiShop || 'Chưa cập nhật'}</div>
              <div className="mt-2 p-2 bg-amber-50 rounded-xl border border-amber-200 text-amber-900 text-[11px] font-semibold">
                🚚 <strong>Phí ship hoàn hàng do Shop chi trả:</strong> -{Number(selectedReturn.PhiVanChuyen || 18000).toLocaleString('vi-VN')}đ (Hệ thống sẽ tự động trừ vào Ví tiền Seller và ghi rõ vào Lịch sử giao dịch ví).
              </div>
            </div>

            <form noValidate onSubmit={handleReturnArbitration} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-[#133146] mb-1">
                  Quyết định của Ban Quản Trị Sàn *
                </label>
                <select
                  value={returnDecision}
                  onChange={(e) => setReturnDecision(e.target.value)}
                  className="w-full px-3 py-2 border border-orange-200 rounded-xl bg-white outline-none focus:border-[#ef7a34] font-semibold"
                >
                  <option value="ChoShopNhanHang">
                    📦 Bước 1: Chấp thuận cho đổi trả (Chờ khách gửi sách về Shop)
                  </option>
                  <option value="ChapNhanHoanTien">
                    💰 Duyệt hoàn tiền 100% cho khách (Sàn chuyển khoản & giải ngân hoàn tiền)
                  </option>
                  <option value="TuChoi">
                    ❌ Từ chối đổi trả & Bảo vệ doanh thu của Shop (Giải phóng tiền về Shop)
                  </option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-[#133146] mb-1">
                  Căn cứ phán quyết gửi tới Khách hàng và Shop *
                </label>
                <textarea
                  rows={3}
                  value={returnNote}
                  onChange={(e) => setReturnNote(e.target.value)}
                  placeholder="Nhập căn cứ xử lý trọng tài (sẽ được tự động gửi email và thông báo cho khách hàng)..."
                  className="w-full px-3 py-2 border border-orange-200 rounded-xl outline-none focus:border-[#ef7a34]"
                  required
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedReturn(null)}
                  className="px-4 py-2 border border-slate-300 rounded-xl font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#ef7a34] hover:bg-[#d96521] text-white rounded-xl font-bold cursor-pointer shadow-md shadow-orange-500/20"
                >
                  Ban hành phán quyết &amp; Gửi thông báo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Complaints;
