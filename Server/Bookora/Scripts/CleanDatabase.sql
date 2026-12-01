-- =========================================================================
-- SCRIPT LÀM SẠCH TOÀN BỘ DỮ LIỆU RÁC / MẪU TRÊN CƠ SỞ DỮ LIỆU BOOKORA
-- Chuẩn bị database sạch 100% để test đúng luồng sàn TMĐT:
-- 1. Admin: Đăng nhập admin@bookora.vn / 123456 -> Tạo các Danh Mục chuẩn
-- 2. Seller: Đăng ký / Đăng nhập -> Mở Gian Hàng -> Đăng Truyện mới (Pending)
-- 3. Admin: Duyệt truyện (Approved)
-- 4. Buyer: Xem truyện hiển thị trên trang chủ -> Đặt hàng
-- =========================================================================

USE BookoraDB;
GO

PRINT N'>> Bắt đầu quá trình làm sạch cơ sở dữ liệu BookoraDB...';

-- 1. Tạm thời vô hiệu hóa toàn bộ ràng buộc khóa ngoại (Foreign Keys)
EXEC sp_MSforeachtable "ALTER TABLE ? NOCHECK CONSTRAINT ALL";
PRINT N'>> Đã vô hiệu hóa toàn bộ ràng buộc khóa ngoại.';

-- 2. Xóa sạch dữ liệu các bảng giao dịch, hoạt động và dữ liệu mẫu
BEGIN TRY
    -- Xóa các bảng chi tiết / giao dịch con
    IF OBJECT_ID('ChiTietDonHang', 'U') IS NOT NULL DELETE FROM ChiTietDonHang;
    IF OBJECT_ID('LichSuDonHang', 'U') IS NOT NULL DELETE FROM LichSuDonHang;
    IF OBJECT_ID('SuDungMaGiamGia', 'U') IS NOT NULL DELETE FROM SuDungMaGiamGia;
    IF OBJECT_ID('ThanhToan', 'U') IS NOT NULL DELETE FROM ThanhToan;
    IF OBJECT_ID('KhieuNai', 'U') IS NOT NULL DELETE FROM KhieuNai;
    IF OBJECT_ID('DoiTra', 'U') IS NOT NULL DELETE FROM DoiTra;
    IF OBJECT_ID('DanhGia', 'U') IS NOT NULL DELETE FROM DanhGia;
    IF OBJECT_ID('ChiTietGioHang', 'U') IS NOT NULL DELETE FROM ChiTietGioHang;
    IF OBJECT_ID('GioHang', 'U') IS NOT NULL DELETE FROM GioHang;
    IF OBJECT_ID('HinhAnhSanPham', 'U') IS NOT NULL DELETE FROM HinhAnhSanPham;
    IF OBJECT_ID('YeuThich', 'U') IS NOT NULL DELETE FROM YeuThich;
    IF OBJECT_ID('BinhLuan', 'U') IS NOT NULL DELETE FROM BinhLuan;
    IF OBJECT_ID('TinNhanAI', 'U') IS NOT NULL DELETE FROM TinNhanAI;
    IF OBJECT_ID('CuocTroChuyenAI', 'U') IS NOT NULL DELETE FROM CuocTroChuyenAI;
    IF OBJECT_ID('ThongBao', 'U') IS NOT NULL DELETE FROM ThongBao;
    IF OBJECT_ID('DonHang', 'U') IS NOT NULL DELETE FROM DonHang;
    IF OBJECT_ID('MaGiamGia', 'U') IS NOT NULL DELETE FROM MaGiamGia;

    -- Xóa bảng sản phẩm, bộ truyện và danh mục nháp
    IF OBJECT_ID('SanPham', 'U') IS NOT NULL DELETE FROM SanPham;
    IF OBJECT_ID('BoTruyen', 'U') IS NOT NULL DELETE FROM BoTruyen;
    IF OBJECT_ID('Banner', 'U') IS NOT NULL DELETE FROM Banner;
    IF OBJECT_ID('DiaChi', 'U') IS NOT NULL DELETE FROM DiaChi;
    IF OBJECT_ID('CuaHang', 'U') IS NOT NULL DELETE FROM CuaHang;
    IF OBJECT_ID('DanhMuc', 'U') IS NOT NULL DELETE FROM DanhMuc;
    IF OBJECT_ID('PhiVanChuyen', 'U') IS NOT NULL DELETE FROM PhiVanChuyen;

    PRINT N'>> Đã xóa toàn bộ dữ liệu mẫu trong các bảng nghiệp vụ.';

    -- 3. Xóa người dùng thường, chỉ giữ lại tài khoản Quản trị viên (Admin)
    DELETE FROM NguoiDung WHERE VaiTro != 'Admin';
    PRINT N'>> Đã làm sạch bảng NguoiDung (giữ lại Admin).';

    -- Đảm bảo tài khoản Admin chuẩn luôn tồn tại
    IF NOT EXISTS (SELECT 1 FROM NguoiDung WHERE VaiTro = 'Admin')
    BEGIN
        INSERT INTO NguoiDung (HoTen, Email, MatKhau, SoDienThoai, AnhDaiDien, VaiTro, TrangThai, EmailDaXacThuc, NgayTao)
        VALUES (
            N'Quản Trị Viên Bookora',
            'admin@bookora.vn',
            '123456',
            '0988888888',
            'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80',
            'Admin',
            1,
            1,
            GETDATE()
        );
        PRINT N'>> Đã tạo tài khoản Admin mặc định: admin@bookora.vn / 123456';
    END
    ELSE
    BEGIN
        UPDATE NguoiDung
        SET MatKhau = '123456', TrangThai = 1, EmailDaXacThuc = 1
        WHERE VaiTro = 'Admin' AND Email = 'admin@bookora.vn';
        PRINT N'>> Tài khoản Admin (admin@bookora.vn) đã được kích hoạt và cập nhật mật khẩu 123456.';
    END

    -- 4. Reset bộ đếm tự tăng (Identity) về 0 để ID bắt đầu đẹp từ 1 khi tạo mới
    IF OBJECT_ID('DanhMuc', 'U') IS NOT NULL DBCC CHECKIDENT ('DanhMuc', RESEED, 0);
    IF OBJECT_ID('CuaHang', 'U') IS NOT NULL DBCC CHECKIDENT ('CuaHang', RESEED, 0);
    IF OBJECT_ID('BoTruyen', 'U') IS NOT NULL DBCC CHECKIDENT ('BoTruyen', RESEED, 0);
    IF OBJECT_ID('SanPham', 'U') IS NOT NULL DBCC CHECKIDENT ('SanPham', RESEED, 0);
    IF OBJECT_ID('HinhAnhSanPham', 'U') IS NOT NULL DBCC CHECKIDENT ('HinhAnhSanPham', RESEED, 0);
    IF OBJECT_ID('DonHang', 'U') IS NOT NULL DBCC CHECKIDENT ('DonHang', RESEED, 0);
    IF OBJECT_ID('ChiTietDonHang', 'U') IS NOT NULL DBCC CHECKIDENT ('ChiTietDonHang', RESEED, 0);
    IF OBJECT_ID('GioHang', 'U') IS NOT NULL DBCC CHECKIDENT ('GioHang', RESEED, 0);
    IF OBJECT_ID('ChiTietGioHang', 'U') IS NOT NULL DBCC CHECKIDENT ('ChiTietGioHang', RESEED, 0);
    IF OBJECT_ID('Banner', 'U') IS NOT NULL DBCC CHECKIDENT ('Banner', RESEED, 0);
    PRINT N'>> Đã reset ID tự tăng cho các bảng chính.';

    -- 5. Cập nhật CHECK constraint trên SanPham.TrangThai hỗ trợ 'Pending', 'Approved', 'Rejected', 'Draft'
    DECLARE @dropSql NVARCHAR(MAX) = N'';
    SELECT @dropSql += N'ALTER TABLE SanPham DROP CONSTRAINT [' + cc.name + N'];' + CHAR(13)
    FROM sys.check_constraints cc
    JOIN sys.columns c ON cc.parent_object_id = c.object_id AND cc.parent_column_id = c.column_id
    JOIN sys.tables t ON cc.parent_object_id = t.object_id
    WHERE t.name = 'SanPham' AND c.name = 'TrangThai';

    IF LEN(@dropSql) > 0
    BEGIN
        EXEC sp_executesql @dropSql;
        PRINT N'>> Đã gỡ bỏ CHECK constraint cũ trên cột SanPham.TrangThai.';
    END

    IF NOT EXISTS (SELECT * FROM sys.check_constraints WHERE name = 'CK_SanPham_TrangThai')
    BEGIN
        ALTER TABLE SanPham ADD CONSTRAINT CK_SanPham_TrangThai 
        CHECK (TrangThai IN ('ChoDuyet', 'DaDuyet', 'TuChoi', 'An', 'Pending', 'Approved', 'Rejected', 'Draft', 'DangBan'));
        PRINT N'>> Đã tạo CHECK constraint mới hỗ trợ đầy đủ các trạng thái sàn (Pending, Approved, Rejected...).';
    END

END TRY
BEGIN CATCH
    PRINT N'Lỗi trong quá trình xóa dữ liệu: ' + ERROR_MESSAGE();
END CATCH;

-- 5. Kích hoạt lại toàn bộ ràng buộc khóa ngoại
EXEC sp_MSforeachtable "ALTER TABLE ? WITH CHECK CHECK CONSTRAINT ALL";
PRINT N'>> Đã bật lại toàn bộ ràng buộc khóa ngoại.';
PRINT N'>> HOÀN TẤT DỌN DẸP DATABASE! Bạn có thể bắt đầu tạo Danh Mục từ trang Admin.';
GO
