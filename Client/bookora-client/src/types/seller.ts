export type TrangThaiShop = 'ChoDuyet' | 'DangHoatDong' | 'TamKhoa';

export interface CuaHang {
  id: string;
  tenShop: string;
  diaChi: string;
  soDienThoai: string;
  email: string;
  logo: string;
  banner: string;
  moTa: string;
  chinhSachDoiTra?: string;
  trangThai: TrangThaiShop;
  ngayTao: string;
  danhGiaTrungBinh: number;
  tongDonHang: number;
  doanhThuThang: number;
}

export type TrangThaiSanPham = 'ChoDuyet' | 'DangBan' | 'TamAn' | 'HetHang';

export interface HinhAnhSanPham {
  id: string;
  sanPhamId: string;
  url: string;
  laAnhChinh: boolean;
}

export interface SanPham {
  id: string;
  cuaHangId: string;
  tenSanPham: string;
  giaBan: number;
  giaGoc: number;
  soLuongKho: number;
  theLoai: string;
  tacGia: string;
  nhaXuatBan: string;
  namXuatBan: number;
  moTa: string;
  trangThai: TrangThaiSanPham;
  daBan: number;
  ngayTao: string;
  hinhAnh: string[]; // List of URLs, primary is index 0
}

export type TrangThaiDonHang = 
  | 'ChoXacNhan' 
  | 'DangXuLy' 
  | 'DangGiao' 
  | 'DaGiao' 
  | 'DaHuy' 
  | 'YeuCauDoiTra' 
  | 'DaDoiTra';

export interface ChiTietDonHang {
  id: string;
  donHangId: string;
  sanPhamId: string;
  tenSanPham: string;
  hinhAnh: string;
  soLuong: number;
  donGia: number;
  thanhTien: number;
}

export interface LichSuDonHang {
  id: string;
  donHangId: string;
  thoiGian: string;
  trangThai: string;
  moTa: string;
}

export interface DoiTra {
  id: string;
  donHangId: string;
  lyDo: string;
  chiTietLyDo: string;
  anhMinhChung: string[];
  trangThai: 'ChoXuLy' | 'ChapNhan' | 'TuChoi';
  phanHoiShop?: string;
  ngayYeuCau: string;
  ngayXuLy?: string;
}

export interface DonHang {
  id: string;
  maDonHang: string;
  cuaHangId: string;
  tenKhachHang: string;
  soDienThoai: string;
  diaChiGiaoHang: string;
  ngayDat: string;
  phuongThucThanhToan: 'COD' | 'ChuyenKhoan' | 'ViDienTu';
  tongTien: number;
  phiVanChuyen: number;
  giamGia: number;
  trangThai: TrangThaiDonHang;
  ghiChu?: string;
  chiTiet: ChiTietDonHang[];
  lichSu: LichSuDonHang[];
  doiTra?: DoiTra;
}

export interface MaGiamGia {
  id: string;
  cuaHangId: string;
  maCode: string;
  loaiGiam: 'PhanTram' | 'SoTien';
  giaTriGiam: number; // % (e.g. 15) or amount in VND (e.g. 30000)
  donHangToiThieu: number;
  giamToiDa?: number; // for PhanTram
  soLuong: number;
  daSuDung: number;
  ngayBatDau: string;
  ngayKetThuc: string;
  kichHoat: boolean;
}

export interface DanhGia {
  id: string;
  cuaHangId: string;
  sanPhamId: string;
  tenSanPham: string;
  hinhAnhSanPham: string;
  tenKhachHang: string;
  avatarKhachHang: string;
  soSao: number;
  noiDung: string;
  ngayDanhGia: string;
  phanHoiCuaShop?: string;
  ngayPhanHoi?: string;
}

export type SellerActiveTab = 
  | 'dashboard'
  | 'products'
  | 'add-product'
  | 'orders'
  | 'vouchers'
  | 'settings'
  | 'register-shop';
