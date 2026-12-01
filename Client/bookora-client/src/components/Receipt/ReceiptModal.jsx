import React, { useRef } from 'react';
import {
  Printer,
  X,
  CheckCircle2,
  Building2,
  CreditCard,
  QrCode,
  ShieldCheck,
  Receipt,
  FileCheck,
  Sparkles,
  Award
} from 'lucide-react';

/**
 * Hàm chuyển đổi số tiền VNĐ thành chữ tiếng Việt chuẩn xác
 */
export function numberToVietnameseWords(num) {
  const n = Math.abs(Number(num) || 0);
  if (n === 0) return 'Không đồng';

  const defaultNumbers = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
  const units = ['', 'nghìn', 'triệu', 'tỷ', 'nghìn tỷ', 'triệu tỷ'];

  function readThreeDigits(threeDigits, isFirst) {
    let hundred = Math.floor(threeDigits / 100);
    let ten = Math.floor((threeDigits % 100) / 10);
    let unit = threeDigits % 10;
    let result = '';

    if (hundred > 0 || !isFirst) {
      result += defaultNumbers[hundred] + ' trăm ';
      if (ten === 0 && unit > 0) result += 'lẻ ';
    }

    if (ten > 0 && ten !== 1) {
      result += defaultNumbers[ten] + ' mươi ';
      if (ten > 0 && unit === 1) result += 'mốt ';
    } else if (ten === 1) {
      result += 'mười ';
      if (unit === 1) result += 'một ';
    }

    if (unit === 5 && ten >= 1) {
      result += 'lăm ';
    } else if (unit > 0 && (ten === 0 || (ten > 1 && unit !== 1) || (ten === 1 && unit !== 1))) {
      result += defaultNumbers[unit] + ' ';
    }

    return result;
  }

  let str = Math.floor(n).toString();
  let groups = [];
  while (str.length > 0) {
    groups.unshift(parseInt(str.slice(-3), 10));
    str = str.slice(0, -3);
  }

  let words = '';
  for (let i = 0; i < groups.length; i++) {
    let unitName = units[groups.length - 1 - i];
    let val = groups[i];
    if (val > 0) {
      words += readThreeDigits(val, i === 0) + unitName + ' ';
    }
  }

  words = words.trim();
  if (!words) return 'Không đồng';
  return words.charAt(0).toUpperCase() + words.slice(1) + ' đồng chẵn.';
}

export default function ReceiptModal({ show, onClose, item, isSeller = false }) {
  const printRef = useRef(null);

  if (!show || !item) return null;

  const transId = item.GiaoDichId || item.MaGiaoDich || item.id || '---';
  const amount = Math.abs(Number(item.SoTien || item.soTien || item.amount || 0));
  const shopName = item.TenCuaHang || item.tenCuaHang || 'Gian hàng Bookora';
  const shopOwner = item.TenChuShop || item.tenChuShop || item.TenChuTaiKhoan || item.tenChuTaiKhoan || 'Chủ gian hàng';
  const bankInfo = item.ThongTinNganHang || item.thongTinNganHang || `${item.NganHangShop || item.nganHang || 'Ngân hàng'} - ${item.SoTaiKhoanShop || item.soTaiKhoan || ''}`;
  const note = item.GhiChu || item.ghiChu || 'Giải ngân tiền doanh thu bán sách truyện thành công';
  const status = item.TrangThai || item.trangThai || 'ThanhCong';
  const createdDate = item.NgayTao || item.ngayTao || new Date();
  const type = item.LoaiGiaoDich || item.loaiGiaoDich || 'RutTien';
  const orderId = item.DonHangId || item.donHangId;

  const isIncome = type === 'TienVeDonHang';
  const isDeposit = type === 'NopTien' || type === 'NopTienVi' || type === 'ShopNopTien' || type === 'TraNoSan' || type === 'TraNo';
  const isPayout = type === 'RutTien';
  const isCompleted = status === 'ThanhCong';
  const isPending = status === 'DangXuLy';
  const isEscrow = status === 'DangChoBaoHanh';
  const isRejected = status === 'TuChoi';

  const formatVND = (val) => `${(Number(val) || 0).toLocaleString('vi-VN')} đ`;

  const formatDate = (dateStr) => {
    try {
      const d = new Date(dateStr);
      return d.toLocaleString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      });
    } catch {
      return String(dateStr);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200 print:p-0 print:bg-white print:static">
      {/* Print isolation style: đảm bảo chỉ in duy nhất nội dung chứng từ */}
      <style>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          #bookora-receipt-print, #bookora-receipt-print * {
            visibility: visible !important;
          }
          #bookora-receipt-print {
            position: fixed !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            margin: 0 !important;
            padding: 24px !important;
            background: white !important;
            border: none !important;
            box-shadow: none !important;
          }
        }
      `}</style>

      {/* Container in ấn */}
      <div className="bg-white rounded-2xl max-w-2xl w-full border border-slate-200 shadow-2xl overflow-hidden my-auto animate-in zoom-in-95 duration-200 print:shadow-none print:border-none print:max-w-none print:w-full">
        {/* Thanh tiêu đề thao tác phía trên (ẩn khi in) */}
        <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50 print:hidden">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-orange-100 text-orange-600 flex items-center justify-center font-bold">
              <Printer size={16} />
            </div>
            <div>
              <h3 className="font-bold text-slate-800 text-sm">
                {isDeposit
                  ? 'Biên Lai Đối Soát & Phiếu Thu Nộp Tiền Ví / Trả Nợ Sàn'
                  : isIncome
                  ? 'Biên Lai Đối Soát & Quyết Toán Đơn Hàng'
                  : 'Biên Lai Đối Soát & Phiếu Chi Giải Ngân'}
              </h3>
              <p className="text-[11px] text-slate-500">
                Mã chứng từ: #{isDeposit ? `BK-DEP-${transId}` : isIncome ? `BK-ORD-${transId}` : `BK-PAYOUT-${transId}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-orange-500 hover:bg-orange-600 text-white shadow-sm flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Printer size={14} />
              <span>In Phiếu / Xuất PDF</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-200/70 transition cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* NỘI DUNG CHỨNG TỪ CHUẨN IN ẤN (PRINTABLE AREA) */}
        <div id="bookora-receipt-print" ref={printRef} className="p-8 print:p-6 space-y-6 text-slate-800 bg-white">
          {/* Header Chứng Từ: Logo & Đơn Vị Phát Hành */}
          <div className="flex items-start justify-between border-b-2 border-slate-800 pb-5">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-2xl font-black text-[#e86328] tracking-tight">BOOKORA</span>
                <span className="px-2 py-0.5 rounded text-[10px] font-black bg-slate-900 text-white uppercase tracking-wider">
                  FINTECH
                </span>
              </div>
              <p className="text-xs font-bold text-slate-900 uppercase">
                CÔNG TY CỔ PHẦN CÔNG NGHỆ &amp; THƯƠNG MẠI SÁCH TRUYỆN BOOKORA
              </p>
              <p className="text-[11px] text-slate-500">
                Tầng 8, Tòa nhà Bookora Tower, TP. Hồ Chí Minh • MST: 0317894562
              </p>
              <p className="text-[11px] text-slate-500">
                Hotline: 1900 8888 • Email: support@bookora.vn • Website: bookora.vn
              </p>
            </div>

            <div className="text-right space-y-1">
              <div className="font-mono text-xs font-bold text-slate-500">
                MẪU SỐ: {isDeposit ? '03-TT/BK' : isIncome ? '01-TT/BK' : '02-TT/BK'}
              </div>
              <div className="font-mono text-xs font-bold text-orange-600">
                SỐ: BK-{isDeposit ? 'DEP' : isIncome ? 'ORD' : 'PAY'}-{String(transId).padStart(6, '0')}
              </div>
              <div className="text-[10px] text-slate-400">
                Mã GD Hệ Thống: #{transId}
              </div>
            </div>
          </div>

          {/* Tiêu Đề Chứng Từ */}
          <div className="text-center space-y-1 pt-2">
            <h1 className="text-xl font-black uppercase tracking-wider text-slate-900">
              {isDeposit
                ? 'PHIẾU THU NỘP TIỀN VÍ / TRẢ NỢ SÀN'
                : isIncome
                ? 'PHIẾU QUYẾT TOÁN DOANH THU ĐƠN HÀNG'
                : 'PHIẾU CHI GIẢI NGÂN DOANH THU & ĐỐI SOÁT'}
            </h1>
            <p className="text-xs font-serif italic text-slate-500">
              {isDeposit
                ? '(Electronic Wallet Deposit & Platform Debt Settlement Voucher)'
                : isIncome
                ? '(Electronic Order Settlement & Revenue Crediting Voucher)'
                : '(Electronic Disbursement & Settlement Receipt)'}
            </p>
            <p className="text-xs text-slate-600 pt-1">
              Ngày lập phiếu: <span className="font-semibold">{formatDate(createdDate)}</span>
            </p>
          </div>

          {/* Bảng Chi Tiết Đối Soát */}
          <div className="border border-slate-300 rounded-xl overflow-hidden text-xs">
            <div className="bg-slate-50 px-4 py-2.5 font-bold text-slate-700 border-b border-slate-300 uppercase tracking-wide text-[11px] flex justify-between items-center">
              <span>{isDeposit ? 'I. THÔNG TIN ĐƠN VỊ NỘP TIỀN (SELLER)' : 'I. THÔNG TIN ĐƠN VỊ THỤ HƯỞNG (SELLER)'}</span>
              <span className="text-[10px] font-mono text-slate-500 font-normal">
                Đối tác gian hàng chính thức
              </span>
            </div>

            <div className="p-4 space-y-2.5">
              <div className="grid grid-cols-3 gap-2">
                <span className="text-slate-500 font-medium">Tên gian hàng (Shop):</span>
                <span className="col-span-2 font-bold text-slate-900">{shopName}</span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <span className="text-slate-500 font-medium">Người đại diện / Chủ shop:</span>
                <span className="col-span-2 font-bold text-slate-900">{shopOwner}</span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <span className="text-slate-500 font-medium">{isDeposit ? 'Hình thức / Kênh nộp tiền:' : 'Tài khoản ngân hàng nhận:'}</span>
                <span className="col-span-2 font-mono font-bold text-blue-700 bg-blue-50/50 px-2 py-0.5 rounded border border-blue-100 inline-block w-fit">
                  {bankInfo}
                </span>
              </div>
            </div>

            <div className="bg-slate-50 px-4 py-2.5 font-bold text-slate-700 border-y border-slate-300 uppercase tracking-wide text-[11px] flex justify-between items-center">
              <span>{isDeposit ? 'II. CHI TIẾT KHOẢN TIỀN NỘP / TRẢ NỢ SÀN' : isIncome ? 'II. CHI TIẾT KHOẢN TIỀN QUYẾT TOÁN' : 'II. CHI TIẾT KHOẢN TIỀN THANH TOÁN'}</span>
              <span className="text-[10px] font-mono text-slate-500 font-normal">
                {isDeposit ? 'Nộp tiền hoàn nợ ví sàn' : isIncome ? 'Doanh thu bán sách truyện' : 'Quyết toán bán hàng'}
              </span>
            </div>

            <div className="p-4 space-y-3">
              <div className="grid grid-cols-3 gap-2 items-center">
                <span className="text-slate-500 font-medium">
                  {isDeposit ? 'Số tiền nộp (vào ví):' : isIncome ? 'Số tiền quyết toán (vào ví):' : 'Số tiền giải ngân:'}
                </span>
                <div className="col-span-2">
                  <span className={`text-lg font-black font-mono ${isDeposit ? 'text-blue-700' : 'text-emerald-600'}`}>
                    {formatVND(amount)}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <span className="text-slate-500 font-medium">Số tiền viết bằng chữ:</span>
                <span className="col-span-2 font-serif italic text-slate-800 font-bold">
                  {numberToVietnameseWords(amount)}
                </span>
              </div>

              {orderId && (
                <div className="grid grid-cols-3 gap-2">
                  <span className="text-slate-500 font-medium">Mã đơn hàng liên quan:</span>
                  <span className="col-span-2 font-mono font-bold text-blue-600">
                    Đơn hàng #{orderId}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-3 gap-2">
                <span className="text-slate-500 font-medium">Nội dung / Diễn giải:</span>
                <span className="col-span-2 font-mono font-bold text-slate-800">
                  {isDeposit ? (note?.includes('BOOKORA NOPTIEN') ? note.split('|')[0].trim() : `BOOKORA NOPTIEN SHOP${transId}`) : isIncome ? `BOOKORA THU DH${orderId || transId}` : `BOOKORA RUT DH${transId}`}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <span className="text-slate-500 font-medium">Ghi chú đối soát:</span>
                <span className="col-span-2 text-slate-600">{note}</span>
              </div>

              <div className="grid grid-cols-3 gap-2 items-center pt-1 border-t border-dashed border-slate-200">
                <span className="text-slate-500 font-medium">Trạng thái giao dịch:</span>
                <div className="col-span-2">
                  {isCompleted ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                      <CheckCircle2 size={13} />
                      <span>
                        {isDeposit
                          ? 'ĐÃ XÁC NHẬN NỘP TIỀN & CẤN TRỪ NỢ THÀNH CÔNG'
                          : isIncome
                          ? 'ĐÃ CỘNG VÀO SỐ DƯ KHẢ DỤNG THÀNH CÔNG'
                          : 'ĐÃ GIẢI NGÂN THÀNH CÔNG (CHUYỂN KHOẢN HOÀN TẤT)'}
                      </span>
                    </span>
                  ) : isEscrow ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-300">
                      <ShieldCheck size={13} />
                      <span>ĐANG TRONG THỜI HẠN BẢO HÀNH 3 NGÀY (KÝ QUỸ ESCROW)</span>
                    </span>
                  ) : isPending ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-300">
                      <ShieldCheck size={13} />
                      <span>ĐANG CHỜ ADMIN PHÊ DUYỆT GIẢI NGÂN</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-800 border border-rose-300">
                      <span>LỆNH RÚT BỊ TỪ CHỐI (ĐÃ HOÀN TRẢ VÍ)</span>
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Dấu Mộc & Chữ Ký Điện Tử Doanh Nghiệp */}
          <div className="pt-4 grid grid-cols-3 gap-4 text-center text-xs">
            <div className="space-y-1">
              <p className="font-bold text-slate-800 uppercase text-[11px]">Người Lập Phiếu</p>
              <p className="text-[10px] text-slate-400 italic">(Ký, ghi rõ họ tên)</p>
              <div className="h-16 flex items-center justify-center">
                <span className="font-serif italic font-bold text-blue-700 text-sm">
                  Nguyen Van Hoai
                </span>
              </div>
              <p className="font-semibold text-slate-700">Kế Toán Sàn Bookora</p>
            </div>

            <div className="space-y-1 relative">
              <p className="font-bold text-slate-800 uppercase text-[11px]">Kế Toán Trưởng</p>
              <p className="text-[10px] text-slate-400 italic">(Xác nhận đối soát)</p>

              {/* Dấu Mộc Đỏ Điện Tử Bookora */}
              <div className="h-16 flex items-center justify-center relative">
                {(isCompleted || isEscrow) && (
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <div className="w-24 h-24 rounded-full border-2 border-dashed border-rose-600 flex flex-col items-center justify-center text-rose-600 -rotate-12 opacity-85 select-none bg-rose-50/20">
                      <span className="text-[8px] font-black uppercase tracking-tight">
                        CÔNG TY CỔ PHẦN
                      </span>
                      <span className="text-[10px] font-black uppercase text-center px-1">
                        BOOKORA
                      </span>
                      <span className="text-[8px] font-bold text-emerald-700 border-t border-rose-400 pt-0.5 mt-0.5">
                        {isDeposit ? '✓ ĐÃ THU TIỀN' : isIncome ? '✓ ĐÃ ĐỐI SOÁT' : '✓ ĐÃ QUYẾT TOÁN'}
                      </span>
                    </div>
                  </div>
                )}
                <span className="font-serif italic font-bold text-slate-800 text-sm">
                  Tran Chi Bao
                </span>
              </div>
              <p className="font-semibold text-slate-700">Trưởng Bộ Phận Tài Chính</p>
            </div>

            <div className="space-y-1">
              <p className="font-bold text-slate-800 uppercase text-[11px]">{isDeposit ? 'Người Nộp Tiền' : 'Người Nhận Tiền'}</p>
              <p className="text-[10px] text-slate-400 italic">(Chủ gian hàng Seller)</p>
              <div className="h-16 flex items-center justify-center">
                <span className="font-serif italic font-bold text-slate-800 text-sm">
                  {shopOwner}
                </span>
              </div>
              <p className="font-semibold text-slate-700">{shopName}</p>
            </div>
          </div>

          {/* Footer Chứng Từ & Mã Xác Thực Barcode / QR */}
          <div className="pt-4 border-t border-slate-200 flex items-center justify-between text-[10px] text-slate-400">
            <div className="flex items-center gap-2">
              <QrCode size={24} className="text-slate-700" />
              <div>
                <p className="font-mono text-slate-600 font-bold">
                  AUTH CODE: BK-{transId}-{Math.round(amount / 1000)}
                </p>
                <p>Chứng từ điện tử hợp lệ có giá trị đối soát thanh toán trực tuyến</p>
              </div>
            </div>

            <div className="text-right font-mono">
              <p>BOOKORA FINTECH SYSTEM</p>
              <p>Trang 1 / 1</p>
            </div>
          </div>
        </div>

        {/* Footer Modal (ẩn khi in) */}
        <div className="p-4 border-t border-slate-100 flex items-center justify-end gap-2 bg-slate-50 print:hidden">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-200/60 transition cursor-pointer"
          >
            Đóng lại
          </button>
          <button
            onClick={handlePrint}
            className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-orange-500 hover:bg-orange-600 shadow-md shadow-orange-500/20 transition flex items-center gap-1.5 cursor-pointer"
          >
            <Printer size={14} />
            <span>In Biên Lai / Lưu PDF</span>
          </button>
        </div>
      </div>
    </div>
  );
}
