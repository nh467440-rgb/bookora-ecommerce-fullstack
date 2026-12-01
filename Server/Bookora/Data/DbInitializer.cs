using System;
using System.Linq;
using Microsoft.EntityFrameworkCore;
using Bookora.Models;

namespace Bookora.Data
{
    public static class DbInitializer
    {
        public static void Initialize(AppDbContext context)
        {
            // Đảm bảo Database đã được tạo
            context.Database.EnsureCreated();

            // Đảm bảo bảng BoTruyen và các cột thông tin mới của SanPham tồn tại (DDL Schema Migration)
            try
            {
                context.Database.ExecuteSqlRaw(@"
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_NAME = 'BoTruyen')
                    BEGIN
                        CREATE TABLE BoTruyen (
                            BoTruyenId INT IDENTITY(1,1) PRIMARY KEY,
                            TenBo NVARCHAR(250) NOT NULL,
                            TacGiaMacDinh NVARCHAR(150) NULL,
                            NhaXuatBanMacDinh NVARCHAR(150) NULL,
                            TongSoTap INT NULL,
                            TrangThaiPhatHanh NVARCHAR(50) DEFAULT N'Đang phát hành',
                            NgayTao DATETIME DEFAULT GETDATE()
                        );
                    END
                ");

                context.Database.ExecuteSqlRaw(@"
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SanPham' AND COLUMN_NAME = 'BoTruyenId')
                    BEGIN
                        ALTER TABLE SanPham ADD BoTruyenId INT NULL;
                    END
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SanPham' AND COLUMN_NAME = 'SoTrang')
                        ALTER TABLE SanPham ADD SoTrang INT NULL;
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SanPham' AND COLUMN_NAME = 'NamXuatBan')
                        ALTER TABLE SanPham ADD NamXuatBan INT NULL;
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SanPham' AND COLUMN_NAME = 'KhoiLuong')
                        ALTER TABLE SanPham ADD KhoiLuong INT NULL;
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SanPham' AND COLUMN_NAME = 'KichThuoc')
                        ALTER TABLE SanPham ADD KichThuoc NVARCHAR(50) NULL;
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SanPham' AND COLUMN_NAME = 'TinhTrang')
                        ALTER TABLE SanPham ADD TinhTrang NVARCHAR(500) NULL;
                    ELSE
                        ALTER TABLE SanPham ALTER COLUMN TinhTrang NVARCHAR(500) NULL;

                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SanPham' AND COLUMN_NAME = 'GhiChuTinhTrang')
                        ALTER TABLE SanPham ADD GhiChuTinhTrang NVARCHAR(500) NULL;

                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SanPham' AND COLUMN_NAME = 'PhienBan')
                        ALTER TABLE SanPham ADD PhienBan NVARCHAR(500) NULL;
                    ELSE
                        ALTER TABLE SanPham ALTER COLUMN PhienBan NVARCHAR(500) NULL;
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SanPham' AND COLUMN_NAME = 'NguongCanhBao')
                        ALTER TABLE SanPham ADD NguongCanhBao INT NULL;
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SanPham' AND COLUMN_NAME = 'LyDoTuChoi')
                        ALTER TABLE SanPham ADD LyDoTuChoi NVARCHAR(1000) NULL;
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SanPham' AND COLUMN_NAME = 'ChieuDai')
                        ALTER TABLE SanPham ADD ChieuDai INT NULL;
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SanPham' AND COLUMN_NAME = 'ChieuRong')
                        ALTER TABLE SanPham ADD ChieuRong INT NULL;
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SanPham' AND COLUMN_NAME = 'ChieuCao')
                        ALTER TABLE SanPham ADD ChieuCao INT NULL;
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SanPham' AND COLUMN_NAME = 'TenNhomPhanLoai1')
                        ALTER TABLE SanPham ADD TenNhomPhanLoai1 NVARCHAR(50) NULL;
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SanPham' AND COLUMN_NAME = 'TenNhomPhanLoai2')
                        ALTER TABLE SanPham ADD TenNhomPhanLoai2 NVARCHAR(50) NULL;

                    -- Bảng BienTheSanPham (Biến thể / SKU Shopee 2 tầng)
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_NAME = 'BienTheSanPham')
                    BEGIN
                        CREATE TABLE BienTheSanPham (
                            BienTheId INT IDENTITY(1,1) PRIMARY KEY,
                            SanPhamId INT NOT NULL,
                            TenNhom1 NVARCHAR(50) NULL,
                            GiaTri1 NVARCHAR(100) NOT NULL,
                            TenNhom2 NVARCHAR(50) NULL,
                            GiaTri2 NVARCHAR(100) NULL,
                            SKU VARCHAR(50) NULL,
                            ISBN VARCHAR(30) NULL,
                            Gia DECIMAL(18, 2) NOT NULL CHECK (Gia >= 0),
                            GiaKhuyenMai DECIMAL(18, 2) NULL,
                            SoLuongTon INT NOT NULL DEFAULT 0 CHECK (SoLuongTon >= 0),
                            SoLuongDaBan INT NOT NULL DEFAULT 0 CHECK (SoLuongDaBan >= 0),
                            HinhAnh NVARCHAR(500) NULL,
                            KhoiLuong INT NULL,
                            TrangThai BIT NOT NULL DEFAULT 1,
                            NgayTao DATETIME2(7) NOT NULL DEFAULT GETDATE(),
                            CONSTRAINT FK_BienThe_SanPham FOREIGN KEY (SanPhamId) REFERENCES SanPham(SanPhamId) ON DELETE CASCADE
                        );
                    END

                    -- Cập nhật cột BienTheId cho ChiTietGioHang
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'ChiTietGioHang' AND COLUMN_NAME = 'BienTheId')
                    BEGIN
                        ALTER TABLE ChiTietGioHang ADD BienTheId INT NULL;
                        IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE name = 'FK_CTGH_BienThe')
                        BEGIN
                            ALTER TABLE ChiTietGioHang ADD CONSTRAINT FK_CTGH_BienThe FOREIGN KEY (BienTheId) REFERENCES BienTheSanPham(BienTheId);
                        END
                    END

                    -- Cập nhật cột BienTheId & TenBienThe cho ChiTietDonHang
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'ChiTietDonHang' AND COLUMN_NAME = 'BienTheId')
                    BEGIN
                        ALTER TABLE ChiTietDonHang ADD BienTheId INT NULL;
                        IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE name = 'FK_CTDH_BienThe')
                        BEGIN
                            ALTER TABLE ChiTietDonHang ADD CONSTRAINT FK_CTDH_BienThe FOREIGN KEY (BienTheId) REFERENCES BienTheSanPham(BienTheId);
                        END
                    END
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'ChiTietDonHang' AND COLUMN_NAME = 'TenBienThe')
                    BEGIN
                        ALTER TABLE ChiTietDonHang ADD TenBienThe NVARCHAR(200) NULL;
                    END

                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'CuaHang' AND COLUMN_NAME = 'TinhThanh')
                        ALTER TABLE CuaHang ADD TinhThanh NVARCHAR(100) NULL;
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'CuaHang' AND COLUMN_NAME = 'QuanHuyen')
                        ALTER TABLE CuaHang ADD QuanHuyen NVARCHAR(100) NULL;
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'CuaHang' AND COLUMN_NAME = 'PhuongXa')
                        ALTER TABLE CuaHang ADD PhuongXa NVARCHAR(100) NULL;
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'CuaHang' AND COLUMN_NAME = 'DiaChiChiTiet')
                        ALTER TABLE CuaHang ADD DiaChiChiTiet NVARCHAR(300) NULL;
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'CuaHang' AND COLUMN_NAME = 'NganHang')
                        ALTER TABLE CuaHang ADD NganHang NVARCHAR(150) NULL;
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'CuaHang' AND COLUMN_NAME = 'SoTaiKhoan')
                        ALTER TABLE CuaHang ADD SoTaiKhoan NVARCHAR(100) NULL;
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'CuaHang' AND COLUMN_NAME = 'TenChuTaiKhoan')
                        ALTER TABLE CuaHang ADD TenChuTaiKhoan NVARCHAR(200) NULL;

                    -- Bổ sung cột Audit & Liên kết tài khoản cho SanPham, MaGiamGia
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SanPham' AND COLUMN_NAME = 'NguoiTaoId')
                        ALTER TABLE SanPham ADD NguoiTaoId INT NULL;
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SanPham' AND COLUMN_NAME = 'NguoiDuyetId')
                        ALTER TABLE SanPham ADD NguoiDuyetId INT NULL;
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SanPham' AND COLUMN_NAME = 'NgayDuyet')
                        ALTER TABLE SanPham ADD NgayDuyet DATETIME NULL;
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SanPham' AND COLUMN_NAME = 'BiBaoCao')
                        ALTER TABLE SanPham ADD BiBaoCao INT NOT NULL DEFAULT 0;
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SanPham' AND COLUMN_NAME = 'LyDoBaoCao')
                        ALTER TABLE SanPham ADD LyDoBaoCao NVARCHAR(500) NULL;
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SanPham' AND COLUMN_NAME = 'SoLanBaoCao')
                        ALTER TABLE SanPham ADD SoLanBaoCao INT NOT NULL DEFAULT 0;
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'SanPham' AND COLUMN_NAME = 'NgayBaoCao')
                        ALTER TABLE SanPham ADD NgayBaoCao DATETIME NULL;

                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'MaGiamGia' AND COLUMN_NAME = 'NguoiTaoId')
                        ALTER TABLE MaGiamGia ADD NguoiTaoId INT NULL;

                    -- Thiết lập ràng buộc Khóa Ngoại (Foreign Keys) bảo toàn toàn vẹn dữ liệu
                    IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE name = 'FK_CuaHang_NguoiDung')
                    BEGIN
                        IF EXISTS (SELECT * FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_NAME = 'CuaHang')
                            ALTER TABLE CuaHang ADD CONSTRAINT FK_CuaHang_NguoiDung FOREIGN KEY (NguoiBanId) REFERENCES NguoiDung(NguoiDungId);
                    END

                    IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE name = 'FK_SanPham_NguoiTao')
                    BEGIN
                        IF EXISTS (SELECT * FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_NAME = 'SanPham')
                            ALTER TABLE SanPham ADD CONSTRAINT FK_SanPham_NguoiTao FOREIGN KEY (NguoiTaoId) REFERENCES NguoiDung(NguoiDungId);
                    END

                    IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE name = 'FK_SanPham_NguoiDuyet')
                    BEGIN
                        IF EXISTS (SELECT * FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_NAME = 'SanPham')
                            ALTER TABLE SanPham ADD CONSTRAINT FK_SanPham_NguoiDuyet FOREIGN KEY (NguoiDuyetId) REFERENCES NguoiDung(NguoiDungId);
                    END

                    IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE name = 'FK_MaGiamGia_NguoiTao')
                    BEGIN
                        IF EXISTS (SELECT * FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_NAME = 'MaGiamGia')
                            ALTER TABLE MaGiamGia ADD CONSTRAINT FK_MaGiamGia_NguoiTao FOREIGN KEY (NguoiTaoId) REFERENCES NguoiDung(NguoiDungId);
                    END

                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_NAME = 'TheoDoiBoTruyen')
                    BEGIN
                        CREATE TABLE TheoDoiBoTruyen (
                            TheoDoiId INT IDENTITY(1,1) PRIMARY KEY,
                            NguoiDungId INT NOT NULL,
                            BoTruyenId INT NOT NULL,
                            NgayTao DATETIME DEFAULT GETDATE(),
                            CONSTRAINT UQ_NguoiDung_BoTruyen UNIQUE (NguoiDungId, BoTruyenId)
                        );
                    END

                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_NAME = 'CauHinhThanhToan')
                    BEGIN
                        CREATE TABLE CauHinhThanhToan (
                            CauHinhThanhToanId INT IDENTITY(1,1) PRIMARY KEY,
                            LoaiPhuongThuc NVARCHAR(50) NOT NULL,
                            TenPhuongThuc NVARCHAR(200) NOT NULL,
                            TenChuTaiKhoan NVARCHAR(200) NULL,
                            SoTaiKhoan NVARCHAR(100) NULL,
                            NganHangHoacVi NVARCHAR(150) NULL,
                            BankBin NVARCHAR(20) NULL,
                            HuongDan NVARCHAR(500) NULL,
                            TrangThai INT NOT NULL DEFAULT 1,
                            NgayTao DATETIME DEFAULT GETDATE(),
                            NgayCapNhat DATETIME NULL
                        );
                    END

                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'CauHinhThanhToan' AND COLUMN_NAME = 'BankBin')
                    BEGIN
                        ALTER TABLE CauHinhThanhToan ADD BankBin NVARCHAR(20) NULL;
                    END

                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'ThongBao' AND COLUMN_NAME = 'DuongDan')
                    BEGIN
                        ALTER TABLE ThongBao ADD DuongDan NVARCHAR(500) NULL;
                    END

                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_NAME = 'CauHinhHeThong')
                    BEGIN
                        CREATE TABLE CauHinhHeThong (
                            CauHinhId INT IDENTITY(1,1) PRIMARY KEY,
                            TenCauHinh NVARCHAR(100) NOT NULL UNIQUE,
                            GiaTri NVARCHAR(2000) NULL,
                            MoTa NVARCHAR(500) NULL,
                            NgayCapNhat DATETIME NOT NULL DEFAULT GETDATE()
                        );
                    END

                    IF NOT EXISTS (SELECT 1 FROM CauHinhHeThong WHERE TenCauHinh = 'TEN_SAN')
                        INSERT INTO CauHinhHeThong (TenCauHinh, GiaTri, MoTa) VALUES ('TEN_SAN', N'Sàn Truyện Tranh Bookora', N'Tên thương hiệu chính thức của sàn thương mại điện tử');
                    IF NOT EXISTS (SELECT 1 FROM CauHinhHeThong WHERE TenCauHinh = 'KHAU_HIEU_TRANG_CHU')
                        INSERT INTO CauHinhHeThong (TenCauHinh, GiaTri, MoTa) VALUES ('KHAU_HIEU_TRANG_CHU', N'Nền tảng mua bán & giao lưu truyện tranh bản quyền số 1 Việt Nam', N'Khẩu hiệu hiển thị trên thanh tiêu đề và đầu trang chủ');
                    IF NOT EXISTS (SELECT 1 FROM CauHinhHeThong WHERE TenCauHinh = 'HOTLINE')
                        INSERT INTO CauHinhHeThong (TenCauHinh, GiaTri, MoTa) VALUES ('HOTLINE', '1900 8888', N'Đường dây nóng hỗ trợ khách hàng và người bán');
                    IF NOT EXISTS (SELECT 1 FROM CauHinhHeThong WHERE TenCauHinh = 'EMAIL_LIEN_HE')
                        INSERT INTO CauHinhHeThong (TenCauHinh, GiaTri, MoTa) VALUES ('EMAIL_LIEN_HE', 'support@bookora.vn', N'Email liên hệ & tiếp nhận khiếu nại');
                    IF NOT EXISTS (SELECT 1 FROM CauHinhHeThong WHERE TenCauHinh = 'HOA_HONG_SAN')
                        INSERT INTO CauHinhHeThong (TenCauHinh, GiaTri, MoTa) VALUES ('HOA_HONG_SAN', '7.5', N'Tỷ lệ chiết khấu hoa hồng sàn (%) thu trên mỗi đơn hàng');
                    IF NOT EXISTS (SELECT 1 FROM CauHinhHeThong WHERE TenCauHinh = 'FREESHIP_MIN_TOTAL')
                        INSERT INTO CauHinhHeThong (TenCauHinh, GiaTri, MoTa) VALUES ('FREESHIP_MIN_TOTAL', '250000', N'Giá trị đơn tối thiểu miễn phí vận chuyển (VNĐ)');
                    IF NOT EXISTS (SELECT 1 FROM CauHinhHeThong WHERE TenCauHinh = 'TU_DONG_DUYET_TRUYEN')
                        INSERT INTO CauHinhHeThong (TenCauHinh, GiaTri, MoTa) VALUES ('TU_DONG_DUYET_TRUYEN', '1', N'Chế độ tự động duyệt truyện đăng tải (1: Bật, 0: Thủ công)');
                    ELSE
                        UPDATE CauHinhHeThong SET GiaTri = '1' WHERE TenCauHinh = 'TU_DONG_DUYET_TRUYEN';

                    -- Tự động kích hoạt mở bán các tác phẩm đang ở trạng thái Chờ duyệt / Pending
                    UPDATE SanPham SET TrangThai = 'DangBan', TrangThaiHoatDong = 1 WHERE TrangThai IN ('ChoDuyet', 'Pending');

                    -- Bổ sung các cột phục vụ Escrow và Quyết toán tiền đơn hàng cho Người Bán
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'DonHang' AND COLUMN_NAME = 'TrangThaiQuyetToan')
                        ALTER TABLE DonHang ADD TrangThaiQuyetToan NVARCHAR(50) NULL DEFAULT 'ChuaQuyetToan';
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'DonHang' AND COLUMN_NAME = 'NgayGiaoHang')
                        ALTER TABLE DonHang ADD NgayGiaoHang DATETIME NULL;
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'DonHang' AND COLUMN_NAME = 'NgayYeuCauQuyetToan')
                        ALTER TABLE DonHang ADD NgayYeuCauQuyetToan DATETIME NULL;
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'DonHang' AND COLUMN_NAME = 'NgayQuyetToan')
                        ALTER TABLE DonHang ADD NgayQuyetToan DATETIME NULL;
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'DonHang' AND COLUMN_NAME = 'SoTienQuyetToan')
                        ALTER TABLE DonHang ADD SoTienQuyetToan DECIMAL(18,2) NULL;
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'DonHang' AND COLUMN_NAME = 'TyLeHoaHong')
                        ALTER TABLE DonHang ADD TyLeHoaHong DECIMAL(5,2) NULL;
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'DonHang' AND COLUMN_NAME = 'TienHoaHong')
                        ALTER TABLE DonHang ADD TienHoaHong DECIMAL(18,2) NULL;

                    -- Bổ sung các cột kiểm duyệt đánh giá & bình luận
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'DanhGia' AND COLUMN_NAME = 'TrangThai')
                        ALTER TABLE DanhGia ADD TrangThai INT NOT NULL DEFAULT 1;
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'DanhGia' AND COLUMN_NAME = 'BiBaoCao')
                        ALTER TABLE DanhGia ADD BiBaoCao INT NOT NULL DEFAULT 0;
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'DanhGia' AND COLUMN_NAME = 'LyDoBaoCao')
                        ALTER TABLE DanhGia ADD LyDoBaoCao NVARCHAR(500) NULL;
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'DanhGia' AND COLUMN_NAME = 'PhanHoiNguoiBan')
                        ALTER TABLE DanhGia ADD PhanHoiNguoiBan NVARCHAR(1000) NULL;

                    -- Bảng TinNhanShop (Chat 1-1 với Shop phong cách Shopee)
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_NAME = 'TinNhanShop')
                    BEGIN
                        CREATE TABLE TinNhanShop (
                            TinNhanId INT IDENTITY(1,1) PRIMARY KEY,
                            NguoiDungId INT NOT NULL,
                            CuaHangId INT NOT NULL,
                            NguoiGui NVARCHAR(20) NOT NULL DEFAULT 'Customer',
                            NoiDung NVARCHAR(MAX) NOT NULL,
                            SanPhamId INT NULL,
                            DaDoc BIT NOT NULL DEFAULT 0,
                            NgayTao DATETIME NOT NULL DEFAULT GETDATE()
                        );
                    END

                    -- Xóa bỏ hoàn toàn bảng TinTuc (Không sử dụng tính năng tin tức)
                    IF EXISTS (SELECT * FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_NAME = 'TinTuc')
                    BEGIN
                        DROP TABLE TinTuc;
                    END

                    -- Bảng LienHe (Hộp thư tiếp nhận liên hệ, khiếu nại và hợp tác đối tác)
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_NAME = 'LienHe')
                    BEGIN
                        CREATE TABLE LienHe (
                            LienHeId INT IDENTITY(1,1) PRIMARY KEY,
                            NguoiDungId INT NULL,
                            DonHangId INT NULL,
                            HoTen NVARCHAR(150) NOT NULL,
                            Email NVARCHAR(150) NOT NULL,
                            SoDienThoai NVARCHAR(30) NULL,
                            ChuDe NVARCHAR(150) NOT NULL,
                            MaDonHang NVARCHAR(50) NULL,
                            NoiDung NVARCHAR(MAX) NOT NULL,
                            TrangThai INT DEFAULT 0, -- 0: Chờ xử lý, 1: Đã phản hồi
                            PhanHoiAdmin NVARCHAR(MAX) NULL,
                            NgayTao DATETIME DEFAULT GETDATE(),
                            NgayPhanHoi DATETIME NULL
                        );
                    END
                    ELSE
                    BEGIN
                        IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'LienHe' AND COLUMN_NAME = 'NguoiDungId')
                            ALTER TABLE LienHe ADD NguoiDungId INT NULL;
                        IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'LienHe' AND COLUMN_NAME = 'DonHangId')
                            ALTER TABLE LienHe ADD DonHangId INT NULL;
                    END

                    -- Bảng ViTienSeller (Quản lý ví tiền & số dư của Shop)
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_NAME = 'ViTienSeller')
                    BEGIN
                        CREATE TABLE ViTienSeller (
                            CuaHangId INT PRIMARY KEY,
                            SoDuKhaDung DECIMAL(18,2) NOT NULL DEFAULT 0,
                            SoDuDangCho DECIMAL(18,2) NOT NULL DEFAULT 0,
                            TongDoanhThu DECIMAL(18,2) NOT NULL DEFAULT 0,
                            NgayCapNhat DATETIME NOT NULL DEFAULT GETDATE()
                        );
                    END

                    -- Bảng LichSuGiaoDich (Lịch sử biến động số dư ví Seller)
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_NAME = 'LichSuGiaoDich')
                    BEGIN
                        CREATE TABLE LichSuGiaoDich (
                            GiaoDichId INT IDENTITY(1,1) PRIMARY KEY,
                            CuaHangId INT NOT NULL,
                            LoaiGiaoDich NVARCHAR(50) NOT NULL, -- TienVeDonHang | RutTien
                            SoTien DECIMAL(18,2) NOT NULL,
                            SoDuSauGiaoDich DECIMAL(18,2) NOT NULL,
                            DonHangId INT NULL,
                            TrangThai NVARCHAR(50) NOT NULL DEFAULT 'ThanhCong', -- ThanhCong | DangXuLy | TuChoi
                            ThongTinNganHang NVARCHAR(500) NULL,
                            GhiChu NVARCHAR(500) NULL,
                            NgayTao DATETIME NOT NULL DEFAULT GETDATE()
                        );
                    END

                    -- Bảng NhatKyHeThong (System Audit Logs - Nhật ký hoạt động hệ thống của Admin)
                    IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_NAME = 'NhatKyHeThong')
                    BEGIN
                        CREATE TABLE NhatKyHeThong (
                            LogId INT IDENTITY(1,1) PRIMARY KEY,
                            AdminId INT NULL,
                            AdminEmail NVARCHAR(100) NULL,
                            AdminName NVARCHAR(150) NULL,
                            HanhDong NVARCHAR(50) NOT NULL,
                            DoiTuongTacDong NVARCHAR(255) NULL,
                            ChiTietThayDoi NVARCHAR(MAX) NULL,
                            IpAddress VARCHAR(50) NULL,
                            NgayTao DATETIME NOT NULL DEFAULT GETDATE()
                        );
                    END
                ");

                // Cập nhật CHECK constraint trên SanPham.TrangThai để hỗ trợ đầy đủ 'Pending', 'Approved', 'Rejected', 'Draft', 'ChoDuyet', 'DaDuyet'
                context.Database.ExecuteSqlRaw(@"
                    DECLARE @dropSql NVARCHAR(MAX) = N'';
                    SELECT @dropSql += N'ALTER TABLE SanPham DROP CONSTRAINT [' + cc.name + N'];' + CHAR(13)
                    FROM sys.check_constraints cc
                    JOIN sys.columns c ON cc.parent_object_id = c.object_id AND cc.parent_column_id = c.column_id
                    JOIN sys.tables t ON cc.parent_object_id = t.object_id
                    WHERE t.name = 'SanPham' AND c.name = 'TrangThai';

                    IF LEN(@dropSql) > 0
                    BEGIN
                        EXEC sp_executesql @dropSql;
                    END

                    IF NOT EXISTS (SELECT * FROM sys.check_constraints WHERE name = 'CK_SanPham_TrangThai')
                    BEGIN
                        ALTER TABLE SanPham ADD CONSTRAINT CK_SanPham_TrangThai 
                        CHECK (TrangThai IN ('ChoDuyet', 'DaDuyet', 'TuChoi', 'An', 'Pending', 'Approved', 'Rejected', 'Draft', 'DangBan'));
                    END

                    -- Xóa bỏ các CHECK constraint khắt khe trên DonHang.TrangThaiThanhToan và DonHang.TrangThaiDonHang
                    DECLARE @dropDonHangCheckSql NVARCHAR(MAX) = N'';
                    SELECT @dropDonHangCheckSql += N'ALTER TABLE DonHang DROP CONSTRAINT [' + cc.name + N'];' + CHAR(13)
                    FROM sys.check_constraints cc
                    JOIN sys.columns c ON cc.parent_object_id = c.object_id AND cc.parent_column_id = c.column_id
                    JOIN sys.tables t ON cc.parent_object_id = t.object_id
                    WHERE t.name = 'DonHang' AND c.name IN ('TrangThaiThanhToan', 'TrangThaiDonHang');

                    IF LEN(@dropDonHangCheckSql) > 0
                    BEGIN
                        EXEC sp_executesql @dropDonHangCheckSql;
                    END

                    -- Đảm bảo các cột thông tin ngân hàng nhận tiền hoàn tồn tại trong bảng DoiTra
                    IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'DoiTra' AND COLUMN_NAME = 'NganHangHoanTien')
                    BEGIN
                        ALTER TABLE DoiTra ADD NganHangHoanTien NVARCHAR(100) NULL;
                    END
                    IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'DoiTra' AND COLUMN_NAME = 'SoTaiKhoanHoanTien')
                    BEGIN
                        ALTER TABLE DoiTra ADD SoTaiKhoanHoanTien NVARCHAR(50) NULL;
                    END
                    IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'DoiTra' AND COLUMN_NAME = 'TenChuTaiKhoanHoanTien')
                    BEGIN
                        ALTER TABLE DoiTra ADD TenChuTaiKhoanHoanTien NVARCHAR(100) NULL;
                    END

                    -- Đảm bảo CHECK constraint trên DoiTra.TrangThai hỗ trợ đầy đủ luồng 3 bên (NguoiBanChapNhan, NguoiBanTuChoi, ChoShopNhanHang, DangTraHang, DaNhanHang, ChapNhanHoanTien, HoanTat)
                    IF EXISTS (SELECT * FROM sys.check_constraints WHERE name = 'CK_DoiTra_TrangThai')
                    BEGIN
                        ALTER TABLE DoiTra DROP CONSTRAINT CK_DoiTra_TrangThai;
                    END
                    ALTER TABLE DoiTra ADD CONSTRAINT CK_DoiTra_TrangThai 
                    CHECK (TrangThai IN ('ChoDuyet', 'ChoXuLy', 'DangXuLy', 'DaDuyet', 'NguoiBanChapNhan', 'NguoiBanTuChoi', 'ChoShopNhanHang', 'DangTraHang', 'DaNhanHang', 'ChapNhanHoanTien', 'TuChoi', 'HoanTat', 'DaHuy'));
                ");
            }
            catch (Exception ex)
            {
                Console.WriteLine("[Schema Migration Note] BoTruyen/Columns check: " + ex.Message);
            }

            // =========================================================================
            // TUYỆT ĐỐI KHÔNG BƠM DỮ LIỆU MẪU (KHÔNG SEED SẢN PHẨM, DANH MỤC, GIAN HÀNG)
            // Toàn bộ dữ liệu sản phẩm, danh mục, đơn hàng phải đi qua đúng luồng API:
            // Admin (Tạo Danh Mục) -> Seller (Mở Gian Hàng & Thêm Truyện) -> Buyer (Mua)
            // =========================================================================

            // Chỉ đảm bảo tài khoản Quản trị viên (Admin) duy nhất tồn tại để đăng nhập hệ thống
            if (!context.NguoiDungs.Any(u => u.VaiTro == "Admin"))
            {
                context.NguoiDungs.Add(new NguoiDung
                {
                    HoTen = "Quản Trị Viên Bookora",
                    Email = "admin@bookora.vn",
                    MatKhau = "123456",
                    SoDienThoai = "0988888888",
                    AnhDaiDien = "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80",
                    VaiTro = "Admin",
                    TrangThai = true,
                    EmailDaXacThuc = true,
                    NgayTao = DateTime.Now
                });
                context.SaveChanges();
            }
        }
    }
}
