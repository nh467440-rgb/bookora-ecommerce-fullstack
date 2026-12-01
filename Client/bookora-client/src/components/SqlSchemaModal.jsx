import React, { useState } from 'react';
import { Database, Table, X, Check, Copy } from 'lucide-react';

export const SqlSchemaModal = ({ isOpen, onClose }) => {
  const [selectedTable, setSelectedTable] = useState('CuaHang');
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const tables = [
    {
      name: 'CuaHang',
      screen: 'RegisterShop/RegisterShop.jsx, Dashboard, ShopSettings',
      desc: 'Lưu thông tin hồ sơ cửa hàng, trạng thái duyệt và địa chỉ',
      columns: [
        { name: 'id', type: 'VARCHAR(50) PRIMARY KEY', note: 'Mã định danh shop' },
        { name: 'tenShop', type: 'NVARCHAR(150) NOT NULL', note: 'Tên thương hiệu shop' },
        { name: 'diaChi', type: 'NVARCHAR(255) NOT NULL', note: 'Địa chỉ kho/cửa hàng' },
        { name: 'soDienThoai', type: 'VARCHAR(20) NOT NULL', note: 'Số hotline liên hệ' },
        { name: 'email', type: 'VARCHAR(100) NOT NULL', note: 'Email người bán' },
        { name: 'logo', type: 'TEXT', note: 'URL ảnh logo đại diện' },
        { name: 'banner', type: 'TEXT', note: 'URL ảnh bìa shop storefront' },
        { name: 'moTa', type: 'NVARCHAR(500)', note: 'Giới thiệu shop' },
        { name: 'chinhSachDoiTra', type: 'NVARCHAR(MAX)', note: 'Chính sách đổi trả' },
        { name: 'trangThai', type: "ENUM('ChoDuyet', 'DangHoatDong', 'TamKhoa')", note: 'Trạng thái hoạt động' },
        { name: 'ngayTao', type: 'DATETIME DEFAULT NOW()', note: 'Thời điểm tạo shop' },
      ],
    },
    {
      name: 'SanPham',
      screen: 'ManageProducts/ProductList.jsx & AddProduct.jsx, Dashboard',
      desc: 'Thông tin truyện tranh, sách manga, giá tiền, tồn kho và trạng thái',
      columns: [
        { name: 'id', type: 'VARCHAR(50) PRIMARY KEY', note: 'Mã truyện (SKU)' },
        { name: 'cuaHangId', type: 'VARCHAR(50) FK -> CuaHang(id)', note: 'Thuộc shop nào' },
        { name: 'tenSanPham', type: 'NVARCHAR(255) NOT NULL', note: 'Tên tựa truyện' },
        { name: 'giaBan', type: 'DECIMAL(12,2) NOT NULL', note: 'Giá bán hiện tại' },
        { name: 'giaGoc', type: 'DECIMAL(12,2)', note: 'Giá bìa niêm yết' },
        { name: 'soLuongKho', type: 'INT DEFAULT 0', note: 'Số lượng tồn kho thực tế' },
        { name: 'theLoai', type: 'NVARCHAR(100)', note: 'Phân loại manga/comic' },
        { name: 'tacGia', type: 'NVARCHAR(150)', note: 'Họa sĩ / tác giả' },
        { name: 'nhaXuatBan', type: 'NVARCHAR(150)', note: 'NXB cấp phép' },
        { name: 'namXuatBan', type: 'INT', note: 'Năm ấn hành' },
        { name: 'trangThai', type: "ENUM('ChoDuyet', 'DangBan', 'TamAn', 'HetHang')", note: 'Trạng thái kiểm duyệt' },
        { name: 'daBan', type: 'INT DEFAULT 0', note: 'Số cuốn đã bán ra' },
      ],
    },
    {
      name: 'HinhAnhSanPham',
      screen: 'ManageProducts/ProductList.jsx & AddProduct.jsx',
      desc: 'Khu vực upload nhiều ảnh chi tiết của truyện (Bìa trước, sau, trang màu)',
      columns: [
        { name: 'id', type: 'VARCHAR(50) PRIMARY KEY', note: 'Mã hình ảnh' },
        { name: 'sanPhamId', type: 'VARCHAR(50) FK -> SanPham(id)', note: 'Liên kết tới truyện' },
        { name: 'url', type: 'TEXT NOT NULL', note: 'Đường dẫn tệp hình ảnh' },
        { name: 'laAnhChinh', type: 'BOOLEAN DEFAULT FALSE', note: 'Ảnh đại diện thumbnail' },
      ],
    },
    {
      name: 'DonHang',
      screen: 'ManageOrders/OrderList.jsx, Dashboard',
      desc: 'Bảng đơn hàng khách đặt, trạng thái đơn, quy trình xác nhận và giao hàng',
      columns: [
        { name: 'id', type: 'VARCHAR(50) PRIMARY KEY', note: 'ID nội bộ' },
        { name: 'maDonHang', type: 'VARCHAR(30) UNIQUE', note: 'Mã hiển thị khách thấy (BK-ORD-...)' },
        { name: 'cuaHangId', type: 'VARCHAR(50) FK -> CuaHang(id)', note: 'Shop bán hàng' },
        { name: 'tenKhachHang', type: 'NVARCHAR(150)', note: 'Người nhận hàng' },
        { name: 'soDienThoai', type: 'VARCHAR(20)', note: 'SĐT giao hàng' },
        { name: 'diaChiGiaoHang', type: 'NVARCHAR(255)', note: 'Địa chỉ ship' },
        { name: 'tongTien', type: 'DECIMAL(12,2)', note: 'Tổng giá trị thanh toán' },
        { name: 'phuongThucThanhToan', type: "ENUM('COD', 'ChuyenKhoan', 'ViDienTu')", note: 'Kênh thanh toán' },
        { name: 'trangThai', type: "ENUM('ChoXacNhan', 'DangXuLy', 'DangGiao', 'DaGiao', 'DaHuy', 'YeuCauDoiTra', 'DaDoiTra')", note: 'Tiến độ đơn' },
      ],
    },
    {
      name: 'ChiTietDonHang',
      screen: 'ManageOrders/OrderList.jsx, Dashboard',
      desc: 'Danh sách các cuốn truyện khách đã mua trong đơn hàng',
      columns: [
        { name: 'id', type: 'VARCHAR(50) PRIMARY KEY', note: 'ID chi tiết' },
        { name: 'donHangId', type: 'VARCHAR(50) FK -> DonHang(id)', note: 'Thuộc đơn hàng nào' },
        { name: 'sanPhamId', type: 'VARCHAR(50) FK -> SanPham(id)', note: 'Mã truyện' },
        { name: 'tenSanPham', type: 'NVARCHAR(255)', note: 'Tên truyện tại thời điểm mua' },
        { name: 'soLuong', type: 'INT NOT NULL', note: 'Số cuốn mua' },
        { name: 'donGia', type: 'DECIMAL(12,2)', note: 'Đơn giá lúc mua' },
        { name: 'thanhTien', type: 'DECIMAL(12,2)', note: 'Thành tiền = soLuong * donGia' },
      ],
    },
    {
      name: 'LichSuDonHang',
      screen: 'ManageOrders/OrderList.jsx',
      desc: 'Ghi log từng bước xử lý đơn hàng (Tạo đơn -> Shop xác nhận -> Bàn giao shipper)',
      columns: [
        { name: 'id', type: 'VARCHAR(50) PRIMARY KEY', note: 'ID log' },
        { name: 'donHangId', type: 'VARCHAR(50) FK -> DonHang(id)', note: 'Đơn hàng' },
        { name: 'thoiGian', type: 'DATETIME', note: 'Mốc thời gian phát sinh' },
        { name: 'trangThai', type: 'VARCHAR(50)', note: 'Trạng thái tại mốc này' },
        { name: 'moTa', type: 'NVARCHAR(255)', note: 'Chi tiết hành động của Shop/Shipper' },
      ],
    },
    {
      name: 'DoiTra',
      screen: 'ManageOrders/OrderList.jsx (Cửa sổ xử lý Đổi trả)',
      desc: 'Bảng theo dõi khiếu nại, yêu cầu đổi trả sách lỗi từ độc giả',
      columns: [
        { name: 'id', type: 'VARCHAR(50) PRIMARY KEY', note: 'ID yêu cầu đổi trả' },
        { name: 'donHangId', type: 'VARCHAR(50) FK -> DonHang(id)', note: 'Đơn hàng có sự cố' },
        { name: 'lyDo', type: 'NVARCHAR(255)', note: 'Lý do tóm tắt (Rách, in mờ, giao sai)' },
        { name: 'chiTietLyDo', type: 'NVARCHAR(MAX)', note: 'Mô tả cụ thể của khách' },
        { name: 'anhMinhChung', type: 'JSON / TEXT', note: 'Ảnh chụp bằng chứng lỗi' },
        { name: 'trangThai', type: "ENUM('ChoXuLy', 'ChapNhan', 'TuChoi')", note: 'Quyết định từ Shop' },
        { name: 'phanHoiShop', type: 'NVARCHAR(500)', note: 'Ghi chú phản hồi khách' },
      ],
    },
    {
      name: 'MaGiamGia',
      screen: 'ManageVouchers/VoucherList.jsx',
      desc: 'Quản lý mã Coupon khuyến mãi của Shop (theo % hoặc trừ tiền trực tiếp)',
      columns: [
        { name: 'id', type: 'VARCHAR(50) PRIMARY KEY', note: 'ID coupon' },
        { name: 'cuaHangId', type: 'VARCHAR(50) FK -> CuaHang(id)', note: 'Shop phát hành' },
        { name: 'maCode', type: 'VARCHAR(50) UNIQUE', note: 'Mã nhập (ví dụ BOOKORA20)' },
        { name: 'loaiGiam', type: "ENUM('PhanTram', 'SoTien')", note: 'Cách tính giảm giá' },
        { name: 'giaTriGiam', type: 'DECIMAL(10,2)', note: '% giảm hoặc số tiền VND' },
        { name: 'donHangToiThieu', type: 'DECIMAL(12,2)', note: 'Áp dụng cho đơn từ mức này' },
        { name: 'giamToiDa', type: 'DECIMAL(12,2)', note: 'Mức chặn trần giảm giá' },
        { name: 'soLuong', type: 'INT', note: 'Tổng số lượt phát' },
        { name: 'daSuDung', type: 'INT DEFAULT 0', note: 'Số lần đã dùng' },
        { name: 'kichHoat', type: 'BOOLEAN DEFAULT TRUE', note: 'Đang bật hay tắt' },
      ],
    },
    {
      name: 'DanhGia',
      screen: 'ShopSettings/Settings.jsx',
      desc: 'Đánh giá số sao, cảm nhận của người đọc về sách và phản hồi của người bán',
      columns: [
        { name: 'id', type: 'VARCHAR(50) PRIMARY KEY', note: 'ID đánh giá' },
        { name: 'cuaHangId', type: 'VARCHAR(50) FK -> CuaHang(id)', note: 'Shop nhận đánh giá' },
        { name: 'sanPhamId', type: 'VARCHAR(50) FK -> SanPham(id)', note: 'Truyện được đánh giá' },
        { name: 'tenKhachHang', type: 'NVARCHAR(150)', note: 'Tên độc giả' },
        { name: 'soSao', type: 'INT CHECK (1-5)', note: 'Số sao từ 1 tới 5' },
        { name: 'noiDung', type: 'NVARCHAR(MAX)', note: 'Lời nhận xét' },
        { name: 'phanHoiCuaShop', type: 'NVARCHAR(MAX)', note: 'Câu trả lời của Shop' },
        { name: 'ngayPhanHoi', type: 'DATETIME', note: 'Thời điểm shop reply' },
      ],
    },
  ];

  const currentTableData = tables.find((t) => t.name === selectedTable) || tables[0];

  const handleCopySchema = () => {
    const text = `-- Bảng ${currentTableData.name} (Giao diện: ${currentTableData.screen})
CREATE TABLE ${currentTableData.name} (
${currentTableData.columns.map((c) => `  ${c.name} ${c.type} -- ${c.note}`).join(',\n')}
);`;
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#f4e6df] bg-[#fffaf7]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-orange-100 flex items-center justify-center text-[#e86328]">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Mã Nguồn CSDL (CSDL_Bookora Seller - 9 Bảng SQL)
              </h2>
              <p className="text-xs text-slate-500">
                Khớp 100% tài liệu phân công Thành viên 2: Kênh Người bán
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content body */}
        <div className="flex-1 flex overflow-hidden">
          {/* Table list sidebar */}
          <div className="w-64 border-r border-[#f4e6df] p-3 bg-slate-50/50 overflow-y-auto">
            <p className="text-[10px] font-extrabold text-[#e86328] uppercase tracking-wider px-3 py-1">DANH SÁCH BẢNG ({tables.length})</p>
            <div className="space-y-1 mt-1">
              {tables.map((t) => (
                <button
                  key={t.name}
                  onClick={() => setSelectedTable(t.name)}
                  className={`w-full text-left px-3 py-2 rounded-xl text-xs font-semibold transition-colors flex items-center justify-between ${
                    selectedTable === t.name
                      ? 'bg-[#e86328] text-white shadow-xs'
                      : 'text-slate-700 hover:bg-orange-50 hover:text-[#e86328]'
                  }`}
                >
                  <div className="flex items-center gap-2 truncate">
                    <Table className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{t.name}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Table details */}
          <div className="flex-1 p-6 overflow-y-auto">
            <div className="flex items-start justify-between gap-4 mb-4">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-slate-900 font-mono">{currentTableData.name}</h3>
                  <span className="text-xs text-slate-500">· {currentTableData.columns.length} cột</span>
                </div>
                <p className="text-xs text-slate-600 mt-0.5">{currentTableData.desc}</p>
                <p className="text-xs text-[#e86328] mt-1 font-semibold">
                  Màn hình kết nối: <span className="font-mono text-slate-700">{currentTableData.screen}</span>
                </p>
              </div>

              <button
                onClick={handleCopySchema}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-200 rounded-xl text-slate-700 hover:bg-orange-50 transition-colors shrink-0"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Đã sao chép' : 'Sao chép DDL'}</span>
              </button>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#fff9f6] text-slate-700 font-semibold border-b border-[#f4e6df]">
                  <tr>
                    <th className="py-2.5 px-3">Tên Cột</th>
                    <th className="py-2.5 px-3 font-mono">Kiểu Dữ Liệu SQL</th>
                    <th className="py-2.5 px-3">Mô Tả Nghiệp Vụ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono">
                  {currentTableData.columns.map((col, idx) => (
                    <tr key={idx} className="hover:bg-slate-50">
                      <td className="py-2 px-3 font-bold text-[#e86328]">{col.name}</td>
                      <td className="py-2 px-3 text-slate-600">{col.type}</td>
                      <td className="py-2 px-3 font-sans text-slate-600">{col.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-[#f4e6df] bg-slate-50 flex items-center justify-between text-xs text-slate-500">
          <span>Bookora Seller Center Framework · Ráp API & Dữ liệu sẵn sàng</span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-[#18212f] text-white text-xs font-semibold rounded-xl hover:bg-black transition-colors"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};