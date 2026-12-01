-- ===============================================================
-- BOOKORA E-COMMERCE DATABASE SCHEMA (PostgreSQL / SQL Server)
-- 27 TABLES SPECIFIED IN BOOKORA ARCHITECTURE DOCUMENT
-- ===============================================================

-- 1. Bảng NguoiDung (Users)
CREATE TABLE IF NOT EXISTS NguoiDung (
    NguoiDungId SERIAL PRIMARY KEY,
    HoTen VARCHAR(100) NOT NULL,
    Email VARCHAR(150) NOT NULL UNIQUE,
    MatKhau VARCHAR(255) NOT NULL,
    SoDienThoai VARCHAR(20) UNIQUE,
    AnhDaiDien VARCHAR(500),
    VaiTro VARCHAR(30) NOT NULL CHECK (VaiTro IN ('KhachHang', 'NguoiBan', 'Admin')),
    TrangThai SMALLINT NOT NULL DEFAULT 1, -- 1: Hoạt động, 0: Khóa
    TrangThaiNguoiBan VARCHAR(30) DEFAULT 'ChoDuyet', -- ChoDuyet, DaDuyet, TuChoi
    EmailDaXacThuc SMALLINT NOT NULL DEFAULT 1,
    NgayTao TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    NgayCapNhat TIMESTAMP,
    RefreshToken VARCHAR(500),
    RefreshTokenExpiryTime TIMESTAMP,
    DaXoa SMALLINT NOT NULL DEFAULT 0
);

-- 2. Bảng DanhMuc (Categories)
CREATE TABLE IF NOT EXISTS DanhMuc (
    DanhMucId SERIAL PRIMARY KEY,
    TenDanhMuc VARCHAR(100) NOT NULL UNIQUE,
    MoTa VARCHAR(500),
    AnhDanhMuc VARCHAR(500),
    TrangThai SMALLINT NOT NULL DEFAULT 1, -- 1: Hiển thị, 0: Ẩn
    NgayTao TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 3. Bảng CuaHang (Shops)
CREATE TABLE IF NOT EXISTS CuaHang (
    CuaHangId SERIAL PRIMARY KEY,
    NguoiBanId INT NOT NULL UNIQUE REFERENCES NguoiDung(NguoiDungId),
    TenCuaHang VARCHAR(150) NOT NULL UNIQUE,
    MoTa VARCHAR(1000),
    Logo VARCHAR(500),
    SoDienThoai VARCHAR(20),
    DiaChi VARCHAR(300),
    TrangThai SMALLINT NOT NULL DEFAULT 1, -- 1: Hoạt động, 0: Khóa
    NgayTao TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    NgayCapNhat TIMESTAMP
);

-- 4. Bảng SanPham (Products / Comics / Books)
CREATE TABLE IF NOT EXISTS SanPham (
    SanPhamId SERIAL PRIMARY KEY,
    CuaHangId INT NOT NULL REFERENCES CuaHang(CuaHangId),
    DanhMucId INT NOT NULL REFERENCES DanhMuc(DanhMucId),
    TenSanPham VARCHAR(250) NOT NULL,
    TacGia VARCHAR(150),
    NhaXuatBan VARCHAR(150),
    ISBN VARCHAR(30),
    SoTap INT,
    MoTa TEXT,
    Gia DECIMAL(18, 2) NOT NULL CHECK (Gia >= 0),
    SoLuongTon INT NOT NULL DEFAULT 0 CHECK (SoLuongTon >= 0),
    SoLuongDaBan INT NOT NULL DEFAULT 0 CHECK (SoLuongDaBan >= 0),
    DoTuoi VARCHAR(50),
    NgonNgu VARCHAR(50) DEFAULT 'Tiếng Việt',
    HinhThuc VARCHAR(50) DEFAULT 'Bìa mềm',
    TrangThai VARCHAR(30) NOT NULL DEFAULT 'ChoDuyet' CHECK (TrangThai IN ('ChoDuyet', 'DaDuyet', 'TuChoi', 'An')),
    TrangThaiHoatDong SMALLINT NOT NULL DEFAULT 1, -- 1: Đang bán, 0: Ngừng bán
    NguoiTaoId INT REFERENCES NguoiDung(NguoiDungId),
    NguoiDuyetId INT REFERENCES NguoiDung(NguoiDungId),
    NgayDuyet TIMESTAMP,
    NgayTao TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    NgayCapNhat TIMESTAMP,
    GiaKhuyenMai DECIMAL(18, 2)
);

-- 5. Bảng HinhAnhSanPham (Product Images)
CREATE TABLE IF NOT EXISTS HinhAnhSanPham (
    HinhAnhId SERIAL PRIMARY KEY,
    SanPhamId INT NOT NULL REFERENCES SanPham(SanPhamId) ON DELETE CASCADE,
    DuongDanAnh VARCHAR(500) NOT NULL,
    LaAnhChinh SMALLINT NOT NULL DEFAULT 0,
    ThuTuHienThi INT NOT NULL DEFAULT 1,
    NgayTao TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 6. Bảng DiaChi (Addresses)
CREATE TABLE IF NOT EXISTS DiaChi (
    DiaChiId SERIAL PRIMARY KEY,
    NguoiDungId INT NOT NULL REFERENCES NguoiDung(NguoiDungId),
    TenNguoiNhan VARCHAR(100) NOT NULL,
    SoDienThoai VARCHAR(20) NOT NULL,
    TinhThanh VARCHAR(100) NOT NULL,
    QuanHuyen VARCHAR(100) NOT NULL,
    PhuongXa VARCHAR(100) NOT NULL,
    DiaChiChiTiet VARCHAR(300) NOT NULL,
    LaMacDinh SMALLINT NOT NULL DEFAULT 0,
    NgayTao TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 7. Bảng GioHang (Cart)
CREATE TABLE IF NOT EXISTS GioHang (
    GioHangId SERIAL PRIMARY KEY,
    NguoiDungId INT NOT NULL UNIQUE REFERENCES NguoiDung(NguoiDungId),
    NgayTao TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    NgayCapNhat TIMESTAMP
);

-- 8. Bảng ChiTietGioHang (Cart Items)
CREATE TABLE IF NOT EXISTS ChiTietGioHang (
    ChiTietGioHangId SERIAL PRIMARY KEY,
    GioHangId INT NOT NULL REFERENCES GioHang(GioHangId) ON DELETE CASCADE,
    SanPhamId INT NOT NULL REFERENCES SanPham(SanPhamId),
    SoLuong INT NOT NULL DEFAULT 1 CHECK (SoLuong > 0),
    NgayThem TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    NgayCapNhat TIMESTAMP
);

-- 9. Bảng MaGiamGia (Discount Vouchers)
CREATE TABLE IF NOT EXISTS MaGiamGia (
    MaGiamGiaId SERIAL PRIMARY KEY,
    CuaHangId INT REFERENCES CuaHang(CuaHangId), -- NULL if system-wide
    NguoiTaoId INT REFERENCES NguoiDung(NguoiDungId), -- Admin / Seller who created this voucher
    MaCode VARCHAR(50) NOT NULL UNIQUE,
    MoTa VARCHAR(500),
    LoaiGiamGia VARCHAR(20) NOT NULL CHECK (LoaiGiamGia IN ('PhanTram', 'SoTien')),
    GiaTriGiam DECIMAL(18, 2) NOT NULL,
    DonHangToiThieu DECIMAL(18, 2) NOT NULL DEFAULT 0,
    GiamToiDa DECIMAL(18, 2),
    SoLuotSuDung INT,
    SoLuotDaSuDung INT NOT NULL DEFAULT 0,
    NgayBatDau TIMESTAMP NOT NULL,
    NgayKetThuc TIMESTAMP NOT NULL,
    TrangThai SMALLINT NOT NULL DEFAULT 1,
    NgayTao TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 10. Bảng SuDungMaGiamGia (Voucher Usages)
CREATE TABLE IF NOT EXISTS SuDungMaGiamGia (
    SuDungMaGiamGiaId SERIAL PRIMARY KEY,
    MaGiamGiaId INT NOT NULL REFERENCES MaGiamGia(MaGiamGiaId),
    NguoiDungId INT NOT NULL REFERENCES NguoiDung(NguoiDungId),
    DonHangId INT,
    SoTienGiam DECIMAL(18, 2) NOT NULL,
    ThoiGianSuDung TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 11. Bảng DonHang (Orders)
CREATE TABLE IF NOT EXISTS DonHang (
    DonHangId SERIAL PRIMARY KEY,
    NguoiDungId INT NOT NULL REFERENCES NguoiDung(NguoiDungId),
    CuaHangId INT NOT NULL REFERENCES CuaHang(CuaHangId),
    DiaChiId INT REFERENCES DiaChi(DiaChiId),
    MaGiamGiaId INT REFERENCES MaGiamGia(MaGiamGiaId),
    TenNguoiNhan VARCHAR(100) NOT NULL,
    SoDienThoaiNhan VARCHAR(20) NOT NULL,
    DiaChiGiaoHang VARCHAR(500) NOT NULL,
    TienHang DECIMAL(18, 2) NOT NULL,
    PhiVanChuyen DECIMAL(18, 2) NOT NULL DEFAULT 0,
    TienGiam DECIMAL(18, 2) NOT NULL DEFAULT 0,
    TongTien DECIMAL(18, 2) NOT NULL,
    PhuongThucThanhToan VARCHAR(30) NOT NULL CHECK (PhuongThucThanhToan IN ('COD', 'ChuyenKhoan')),
    TrangThaiThanhToan VARCHAR(30) NOT NULL DEFAULT 'ChuaThanhToan',
    TrangThaiDonHang VARCHAR(30) NOT NULL DEFAULT 'ChoXacNhan' 
        CHECK (TrangThaiDonHang IN ('ChoXacNhan', 'DaXacNhan', 'DangChuanBi', 'DangGiao', 'DaGiao', 'HoanThanh', 'DaHuy', 'DaTra')),
    GhiChu VARCHAR(500),
    NgayDat TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    NgayCapNhat TIMESTAMP
);

-- 12. Bảng ChiTietDonHang (Order Items)
CREATE TABLE IF NOT EXISTS ChiTietDonHang (
    ChiTietDonHangId SERIAL PRIMARY KEY,
    DonHangId INT NOT NULL REFERENCES DonHang(DonHangId) ON DELETE CASCADE,
    SanPhamId INT NOT NULL REFERENCES SanPham(SanPhamId),
    TenSanPham VARCHAR(250) NOT NULL,
    DonGia DECIMAL(18, 2) NOT NULL,
    SoLuong INT NOT NULL CHECK (SoLuong > 0),
    ThanhTien DECIMAL(18, 2) NOT NULL
);

-- 13. Bảng ThanhToan (Payments)
CREATE TABLE IF NOT EXISTS ThanhToan (
    ThanhToanId SERIAL PRIMARY KEY,
    DonHangId INT NOT NULL UNIQUE REFERENCES DonHang(DonHangId),
    PhuongThuc VARCHAR(30) NOT NULL,
    SoTien DECIMAL(18, 2) NOT NULL,
    TrangThai VARCHAR(30) NOT NULL,
    MaGiaoDich VARCHAR(100),
    ThoiGianThanhToan TIMESTAMP,
    GhiChu VARCHAR(500)
);

-- 14. Bảng PhiVanChuyen (Shipping Rates)
CREATE TABLE IF NOT EXISTS PhiVanChuyen (
    PhiVanChuyenId SERIAL PRIMARY KEY,
    KhuVuc VARCHAR(100) NOT NULL,
    TinhThanh VARCHAR(100),
    PhiVanChuyen DECIMAL(18, 2) NOT NULL,
    TrangThai SMALLINT NOT NULL DEFAULT 1,
    NgayTao TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    NgayCapNhat TIMESTAMP
);

-- 15. Bảng LichSuDonHang (Order History Tracking)
CREATE TABLE IF NOT EXISTS LichSuDonHang (
    LichSuDonHangId SERIAL PRIMARY KEY,
    DonHangId INT NOT NULL REFERENCES DonHang(DonHangId) ON DELETE CASCADE,
    TrangThai VARCHAR(30) NOT NULL,
    GhiChu VARCHAR(500),
    NguoiCapNhatId INT REFERENCES NguoiDung(NguoiDungId),
    ThoiGianCapNhat TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 16. Bảng DanhGia (Reviews)
CREATE TABLE IF NOT EXISTS DanhGia (
    DanhGiaId SERIAL PRIMARY KEY,
    SanPhamId INT NOT NULL REFERENCES SanPham(SanPhamId),
    NguoiDungId INT NOT NULL REFERENCES NguoiDung(NguoiDungId),
    ChiTietDonHangId INT REFERENCES ChiTietDonHang(ChiTietDonHangId),
    SoSao INT NOT NULL CHECK (SoSao BETWEEN 1 AND 5),
    NoiDung VARCHAR(1000),
    NgayTao TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    NgayCapNhat TIMESTAMP
);

-- 17. Bảng BinhLuan (Comments / Q&A)
CREATE TABLE IF NOT EXISTS BinhLuan (
    BinhLuanId SERIAL PRIMARY KEY,
    SanPhamId INT NOT NULL REFERENCES SanPham(SanPhamId),
    NguoiDungId INT NOT NULL REFERENCES NguoiDung(NguoiDungId),
    BinhLuanChaId INT REFERENCES BinhLuan(BinhLuanId),
    NoiDung VARCHAR(1000) NOT NULL,
    BiAn SMALLINT NOT NULL DEFAULT 0,
    NgayTao TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    NgayCapNhat TIMESTAMP
);

-- 18. Bảng YeuThich (Wishlist)
CREATE TABLE IF NOT EXISTS YeuThich (
    YeuThichId SERIAL PRIMARY KEY,
    NguoiDungId INT NOT NULL REFERENCES NguoiDung(NguoiDungId),
    SanPhamId INT NOT NULL REFERENCES SanPham(SanPhamId),
    NgayThem TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (NguoiDungId, SanPhamId)
);

-- 19. Bảng ThongBao (Notifications)
CREATE TABLE IF NOT EXISTS ThongBao (
    ThongBaoId SERIAL PRIMARY KEY,
    NguoiDungId INT NOT NULL REFERENCES NguoiDung(NguoiDungId),
    TieuDe VARCHAR(200) NOT NULL,
    NoiDung VARCHAR(1000) NOT NULL,
    LoaiThongBao VARCHAR(50) NOT NULL, -- DonHang, KhuyenMai, HeThong
    MaThamChieu INT,
    DaDoc SMALLINT NOT NULL DEFAULT 0,
    NgayTao TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 20. Bảng KhieuNai (Complaints & Disputes)
CREATE TABLE IF NOT EXISTS KhieuNai (
    KhieuNaiId SERIAL PRIMARY KEY,
    NguoiDungId INT NOT NULL REFERENCES NguoiDung(NguoiDungId),
    DonHangId INT REFERENCES DonHang(DonHangId),
    TieuDe VARCHAR(200) NOT NULL,
    NoiDung VARCHAR(2000) NOT NULL,
    TrangThai VARCHAR(30) NOT NULL DEFAULT 'ChoXuLy' CHECK (TrangThai IN ('ChoXuLy', 'DangXuLy', 'DaXuLy', 'TuChoi')),
    PhanHoiAdmin VARCHAR(2000),
    NgayTao TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    NgayXuLy TIMESTAMP
);

-- 21. Bảng DoiTra (Returns & Refunds)
CREATE TABLE IF NOT EXISTS DoiTra (
    DoiTraId SERIAL PRIMARY KEY,
    DonHangId INT NOT NULL REFERENCES DonHang(DonHangId),
    ChiTietDonHangId INT REFERENCES ChiTietDonHang(ChiTietDonHangId),
    NguoiDungId INT NOT NULL REFERENCES NguoiDung(NguoiDungId),
    LyDo VARCHAR(500) NOT NULL,
    MoTa VARCHAR(2000),
    AnhMinhChung VARCHAR(500),
    TrangThai VARCHAR(30) NOT NULL DEFAULT 'ChoDuyet' CHECK (TrangThai IN ('ChoDuyet', 'DaDuyet', 'TuChoi', 'DangXuLy', 'HoanTat')),
    PhanHoiNguoiBan VARCHAR(2000),
    PhanHoiAdmin VARCHAR(2000),
    NgayTao TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    NgayCapNhat TIMESTAMP
);

-- 22. Bảng CuocTroChuyenAI (AI Chat Sessions)
CREATE TABLE IF NOT EXISTS CuocTroChuyenAI (
    CuocTroChuyenAIId SERIAL PRIMARY KEY,
    NguoiDungId INT REFERENCES NguoiDung(NguoiDungId),
    TieuDe VARCHAR(200),
    NgayTao TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    NgayCapNhat TIMESTAMP
);

-- 23. Bảng TinNhanAI (AI Chat Messages)
CREATE TABLE IF NOT EXISTS TinNhanAI (
    TinNhanAIId SERIAL PRIMARY KEY,
    CuocTroChuyenAIId INT NOT NULL REFERENCES CuocTroChuyenAI(CuocTroChuyenAIId) ON DELETE CASCADE,
    LoaiNguoiGui VARCHAR(20) NOT NULL CHECK (LoaiNguoiGui IN ('NguoiDung', 'AI')),
    NoiDung TEXT NOT NULL,
    ThoiGianGui TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 24. Bảng KhuyenMai (Promotions)
CREATE TABLE IF NOT EXISTS KhuyenMai (
    KhuyenMaiId SERIAL PRIMARY KEY,
    CuaHangId INT REFERENCES CuaHang(CuaHangId),
    NguoiTaoId INT REFERENCES NguoiDung(NguoiDungId),
    TenKhuyenMai VARCHAR(200) NOT NULL,
    MoTa VARCHAR(1000),
    LoaiGiamGia VARCHAR(20) NOT NULL CHECK (LoaiGiamGia IN ('PhanTram', 'SoTien')),
    GiaTriGiam DECIMAL(18, 2) NOT NULL,
    NgayBatDau TIMESTAMP NOT NULL,
    NgayKetThuc TIMESTAMP NOT NULL,
    TrangThai SMALLINT NOT NULL DEFAULT 1,
    NgayTao TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 25. Bảng ChiTietKhuyenMai (Promotion Items)
CREATE TABLE IF NOT EXISTS ChiTietKhuyenMai (
    ChiTietKhuyenMaiId SERIAL PRIMARY KEY,
    KhuyenMaiId INT NOT NULL REFERENCES KhuyenMai(KhuyenMaiId) ON DELETE CASCADE,
    SanPhamId INT NOT NULL REFERENCES SanPham(SanPhamId),
    NgayThem TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (KhuyenMaiId, SanPhamId)
);

-- 26. Bảng Banner (Homepage Banners)
CREATE TABLE IF NOT EXISTS Banner (
    BannerId SERIAL PRIMARY KEY,
    TieuDe VARCHAR(200) NOT NULL,
    HinhAnh VARCHAR(500) NOT NULL,
    DuongDanLienKet VARCHAR(500),
    ThuTuHienThi INT NOT NULL DEFAULT 1,
    NgayBatDau TIMESTAMP,
    NgayKetThuc TIMESTAMP,
    TrangThai SMALLINT NOT NULL DEFAULT 1,
    NgayTao TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 27. Bảng CauHinhHeThong (System Configuration)
CREATE TABLE IF NOT EXISTS CauHinhHeThong (
    CauHinhId SERIAL PRIMARY KEY,
    TenCauHinh VARCHAR(100) NOT NULL UNIQUE,
    GiaTri VARCHAR(2000),
    MoTa VARCHAR(500),
    NgayCapNhat TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
