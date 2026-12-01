using System.Text;
using System.Text.Json;
using Bookora.Api.Data;
using Bookora.Data;
using Bookora.Models;
using Bookora.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Bookora.Api.Controllers;

[ApiController]
[Route("api/admin")]
public sealed class AdminOperationsController(DatabaseService database, Bookora.Api.Services.EmailService emailService, AppDbContext context, IWalletService walletService) : ControllerBase
{
    [Authorize(Roles = "Admin")]
    [HttpGet("dashboard/stats")]
    public async Task<IActionResult> Dashboard(CancellationToken ct)
    {
        var users = await database.QueryAsync("""
            SELECT SUM(CASE WHEN DaXoa = 0 OR DaXoa IS NULL THEN 1 ELSE 0 END) AS "totalUsers",
                   SUM(CASE WHEN VaiTro = 'NguoiBan' AND (DaXoa = 0 OR DaXoa IS NULL) THEN 1 ELSE 0 END) AS "totalSellers",
                   SUM(CASE WHEN VaiTro = 'KhachHang' AND (DaXoa = 0 OR DaXoa IS NULL) THEN 1 ELSE 0 END) AS "totalCustomers"
            FROM NguoiDung;
            """, ct);
        var shops = await database.QueryAsync("""
            SELECT COUNT(*) AS "totalShops",
                   SUM(CASE WHEN TrangThai = 1 THEN 1 ELSE 0 END) AS "activeShops",
                   SUM(CASE WHEN TrangThai = 0 THEN 1 ELSE 0 END) AS "pendingShops"
            FROM CuaHang;
            """, ct);
        var products = await database.QueryAsync("""
            SELECT COUNT(*) AS "totalProducts",
                   SUM(CASE WHEN TrangThai = 'DaDuyet' THEN 1 ELSE 0 END) AS "activeProducts",
                   SUM(CASE WHEN TrangThai = 'ChoDuyet' THEN 1 ELSE 0 END) AS "pendingProducts"
            FROM SanPham;
            """, ct);
        var orders = await database.QueryAsync("""
            SELECT COUNT(*) AS "totalOrders",
                   SUM(CASE WHEN TrangThaiDonHang = 'ChoXacNhan' THEN 1 ELSE 0 END) AS "ChoXacNhan",
                   SUM(CASE WHEN TrangThaiDonHang = 'DangGiao' THEN 1 ELSE 0 END) AS "DangGiao",
                   SUM(CASE WHEN TrangThaiDonHang = 'HoanThanh' THEN 1 ELSE 0 END) AS "HoanThanh",
                   SUM(CASE WHEN TrangThaiDonHang = 'DaHuy' THEN 1 ELSE 0 END) AS "DaHuy",
                   COALESCE(SUM(CASE WHEN (TrangThaiDonHang IN ('HoanThanh','DangGiao') OR TrangThaiThanhToan = 'DaThanhToan')
                       AND TrangThaiDonHang NOT IN ('DaHuy', 'DaDoiTra')
                       AND TrangThaiThanhToan != 'HoanTien' THEN TongTien ELSE 0 END), 0) AS "orderRevenue"
            FROM DonHang;
            """, ct);
        List<Dictionary<string, object?>> monthlyRows;
        try
        {
            monthlyRows = await database.QueryAsync("""
                SELECT MONTH(NgayDat) AS "monthNumber",
                       CONCAT('T', MONTH(NgayDat)) AS "month",
                       COALESCE(SUM(CASE WHEN (TrangThaiDonHang IN ('HoanThanh','DangGiao') OR TrangThaiThanhToan = 'DaThanhToan')
                           AND TrangThaiDonHang NOT IN ('DaHuy', 'DaDoiTra')
                           AND TrangThaiThanhToan != 'HoanTien' THEN TongTien ELSE 0 END), 0) AS "revenue",
                       COUNT(CASE WHEN TrangThaiDonHang NOT IN ('DaHuy', 'DaDoiTra') AND TrangThaiThanhToan != 'HoanTien' THEN 1 ELSE NULL END) AS "orders"
                FROM DonHang
                WHERE YEAR(NgayDat) = 2026 OR YEAR(NgayDat) = YEAR(GETDATE())
                GROUP BY MONTH(NgayDat)
                ORDER BY MONTH(NgayDat);
                """, ct);
        }
        catch
        {
            monthlyRows = new();
        }

        var monthlyRevenue = monthlyRows.Select(row => new
        {
            month = DatabaseService.Text(row, "month"),
            revenue = Decimal(row, "revenue"),
            orders = DatabaseService.Int(row, "orders"),
        }).ToList();
        var totalRevenue = Decimal(orders[0], "orderRevenue");
        var pendingComplaints = await Count("SELECT COUNT(*) FROM LienHe WHERE TrangThai = 0;", ct);
        var pendingReturns = await Count("SELECT COUNT(*) FROM DoiTra WHERE TrangThai = 'ChoDuyet';", ct);

        List<Dictionary<string, object?>> topBooks;
        try
        {
            topBooks = await database.QueryAsync("""
                SELECT TOP 5 
                    p.SanPhamId AS "SanPhamId", 
                    p.TenSanPham AS "TenSanPham", 
                    p.TacGia AS "TacGia",
                    p.Gia AS "Gia", 
                    CASE 
                        WHEN COALESCE(od.SoldQty, 0) > COALESCE(p.SoLuongDaBan, 0) THEN od.SoldQty 
                        ELSE COALESCE(p.SoLuongDaBan, 0) 
                    END AS "SoLuongDaBan",
                    CASE 
                        WHEN COALESCE(od.SoldQty, 0) > COALESCE(p.SoLuongDaBan, 0) THEN od.SoldQty 
                        ELSE COALESCE(p.SoLuongDaBan, 0) 
                    END * COALESCE(NULLIF(p.GiaKhuyenMai, 0), p.Gia) AS "DoanhThu",
                    s.TenCuaHang AS "TenCuaHang",
                    (SELECT TOP 1 DuongDanAnh FROM HinhAnhSanPham a WHERE a.SanPhamId = p.SanPhamId
                     ORDER BY LaAnhChinh DESC, HinhAnhId) AS "DuongDanAnh"
                FROM SanPham p 
                JOIN CuaHang s ON s.CuaHangId = p.CuaHangId
                LEFT JOIN (
                    SELECT cd.SanPhamId, SUM(cd.SoLuong) AS SoldQty
                    FROM ChiTietDonHang cd
                    JOIN DonHang d ON d.DonHangId = cd.DonHangId
                    WHERE d.TrangThaiDonHang NOT IN ('DaHuy', 'DaDoiTra') AND d.TrangThaiThanhToan != 'HoanTien'
                    GROUP BY cd.SanPhamId
                ) od ON od.SanPhamId = p.SanPhamId
                ORDER BY SoLuongDaBan DESC, DoanhThu DESC;
                """, ct);
        }
        catch
        {
            topBooks = new();
        }

        List<Dictionary<string, object?>> topShops;
        try
        {
            topShops = await database.QueryAsync("""
                SELECT TOP 10 
                    s.CuaHangId AS "CuaHangId", 
                    s.TenCuaHang AS "TenCuaHang", 
                    COALESCE(u.HoTen, u.Email, N'Chủ gian hàng') AS "TenNguoiBan",
                    s.Logo AS "Logo",
                    COALESCE(ord.TongDonHang, 0) AS "TongDonHang",
                    COALESCE(ord.TongDonHang, 0) AS "SoDon",
                    COALESCE(ord.DoanhThu, 0) AS "DoanhThu",
                    COALESCE(ord.DoanhThu, 0) AS "TongDoanhThu",
                    (SELECT COUNT(*) FROM SanPham p WHERE p.CuaHangId = s.CuaHangId AND p.TrangThaiHoatDong = 1) AS "SoLuongSanPham",
                    COALESCE(ord.TongDaBan, 0) AS "TongDaBan"
                FROM CuaHang s
                JOIN NguoiDung u ON u.NguoiDungId = s.NguoiBanId
                LEFT JOIN (
                    SELECT 
                        d.CuaHangId,
                        COUNT(DISTINCT d.DonHangId) AS TongDonHang,
                        COALESCE(SUM(CASE WHEN (d.TrangThaiDonHang IN ('HoanThanh','DangGiao') OR d.TrangThaiThanhToan = 'DaThanhToan')
                            AND d.TrangThaiDonHang NOT IN ('DaHuy', 'DaDoiTra')
                            AND d.TrangThaiThanhToan != 'HoanTien' THEN d.TongTien ELSE 0 END), 0) AS DoanhThu,
                        COALESCE(SUM(cd.SoLuong), 0) AS TongDaBan
                    FROM DonHang d
                    LEFT JOIN ChiTietDonHang cd ON cd.DonHangId = d.DonHangId
                    WHERE d.TrangThaiDonHang NOT IN ('DaHuy', 'DaDoiTra') AND d.TrangThaiThanhToan != 'HoanTien'
                    GROUP BY d.CuaHangId
                ) ord ON ord.CuaHangId = s.CuaHangId
                WHERE s.TrangThai = 1
                ORDER BY DoanhThu DESC, TongDonHang DESC, s.CuaHangId ASC;
                """, ct);
        }
        catch
        {
            topShops = new();
        }
        var stats = new Dictionary<string, object?>
        {
            ["totalUsers"] = DatabaseService.Int(users[0], "totalUsers"),
            ["totalSellers"] = DatabaseService.Int(users[0], "totalSellers"),
            ["totalCustomers"] = DatabaseService.Int(users[0], "totalCustomers"),
            ["totalShops"] = DatabaseService.Int(shops[0], "totalShops"),
            ["activeShops"] = DatabaseService.Int(shops[0], "activeShops"),
            ["pendingShops"] = DatabaseService.Int(shops[0], "pendingShops"),
            ["totalProducts"] = DatabaseService.Int(products[0], "totalProducts"),
            ["activeProducts"] = DatabaseService.Int(products[0], "activeProducts"),
            ["pendingProducts"] = DatabaseService.Int(products[0], "pendingProducts"),
            ["totalOrders"] = DatabaseService.Int(orders[0], "totalOrders"),
            ["totalRevenue"] = totalRevenue,
            ["pendingComplaints"] = pendingComplaints,
            ["pendingReturns"] = pendingReturns,
            ["orderStatusCounts"] = orders[0].Where(p => p.Key is "ChoXacNhan" or "DangGiao" or "HoanThanh" or "DaHuy")
                .ToDictionary(p => p.Key, p => p.Value),
            ["monthlyRevenue"] = monthlyRevenue,
            ["topBooks"] = topBooks,
            ["topSellingBooks"] = topBooks,
            ["topShops"] = topShops,
        };
        return Reply(200, true, "Lấy thống kê dashboard thành công", stats);
    }

    [Authorize(Roles = "Admin")]
    [HttpGet("dashboard/export-report")]
    public async Task<IActionResult> ExportReport(CancellationToken ct)
    {
        var orders = await Orders(ct);
        var csv = new StringBuilder("Mã đơn,Khách hàng,Cửa hàng,Tổng tiền,Thanh toán,Trạng thái đơn,Ngày đặt\n");
        foreach (var order in orders)
        {
            csv.AppendLine($"{DatabaseService.Int(order, "DonHangId")},\"{Escape(DatabaseService.Text(order, "TenNguoiNhan"))}\",\"{Escape(DatabaseService.Text(order, "TenCuaHang", "Bookora"))}\",{Decimal(order, "TongTien")},{DatabaseService.Text(order, "PhuongThucThanhToan")},{DatabaseService.Text(order, "TrangThaiDonHang")},\"{DatabaseService.Text(order, "NgayDat")}\"");
        }
        return File(Encoding.UTF8.GetPreamble().Concat(Encoding.UTF8.GetBytes(csv.ToString())).ToArray(),
            "text/csv; charset=utf-8", "BaoCao_DoanhThu_Bookora.csv");
    }

    [Authorize(Roles = "Admin")]
    [HttpGet("orders")]
    public async Task<IActionResult> GetOrders([FromQuery] string? status, [FromQuery] string? search, CancellationToken ct)
    {
        var rows = await Orders(ct);
        if (!string.IsNullOrWhiteSpace(status) && status != "all")
            rows = rows.Where(row => DatabaseService.Text(row, "TrangThaiDonHang") == status).ToList();
        if (!string.IsNullOrWhiteSpace(search))
            rows = rows.Where(row =>
                DatabaseService.Int(row, "DonHangId").ToString().Contains(search, StringComparison.OrdinalIgnoreCase)
                || DatabaseService.Text(row, "TenNguoiNhan").Contains(search, StringComparison.OrdinalIgnoreCase)
                || DatabaseService.Text(row, "TenCuaHang").Contains(search, StringComparison.OrdinalIgnoreCase)).ToList();
        return Reply(200, true, "Lấy danh sách đơn hàng toàn sàn thành công", rows);
    }

    [Authorize(Roles = "Admin")]
    [HttpGet("orders/{id:int}")]
    public async Task<IActionResult> GetOrder(int id, CancellationToken ct)
    {
        var rows = await Orders(ct);
        var order = rows.FirstOrDefault(row => DatabaseService.Int(row, "DonHangId") == id);
        return order is null ? Reply(404, false, "Không tìm thấy đơn hàng.")
            : Reply(200, true, "Lấy chi tiết đơn hàng thành công", order);
    }

    [Authorize(Roles = "Admin,QuanTriVien")]
    [HttpPut("orders/{id:int}/status")]
    public async Task<IActionResult> UpdateOrderStatus(int id, JsonElement body, CancellationToken ct)
    {
        var status = String(body, "status");
        if (string.IsNullOrWhiteSpace(status)) status = String(body, "newStatus");
        if (status.Length == 0) return Reply(400, false, "Trạng thái đơn hàng không hợp lệ.");

        // Nếu quản trị viên chọn hủy đơn, kích hoạt toàn bộ quy trình hoàn tồn kho, hoàn voucher và hủy ký quỹ
        if (status == "DaHuy")
        {
            var (cancelOk, cancelMsg) = await walletService.CancelOrderAndRollbackAsync(id, "Admin", "Quản trị viên hủy đơn hàng");
            if (!cancelOk)
            {
                return Reply(400, false, cancelMsg);
            }
            return Reply(200, true, cancelMsg);
        }

        var changed = await database.ExecuteAsync("""
            UPDATE DonHang 
            SET TrangThaiDonHang = @status, 
                NgayCapNhat = CURRENT_TIMESTAMP,
                NgayGiaoHang = CASE WHEN @status IN ('HoanThanh', 'DaGiao') AND NgayGiaoHang IS NULL THEN CURRENT_TIMESTAMP ELSE NgayGiaoHang END
            WHERE DonHangId = @id;
            """, ct, DatabaseService.P("status", status), DatabaseService.P("id", id));
        if (changed == 0) return Reply(404, false, "Không tìm thấy đơn hàng.");

        await database.ExecuteAsync("""
            INSERT INTO LichSuDonHang (DonHangId, TrangThai, GhiChu, NguoiCapNhatId)
            VALUES (@id, @status, N'Cập nhật bởi Quản trị viên Bookora', @adminId);
            """, ct, DatabaseService.P("id", id), DatabaseService.P("status", status),
            DatabaseService.P("adminId", UserId));

        var order = (await Orders(ct)).FirstOrDefault(row => DatabaseService.Int(row, "DonHangId") == id);
        if (order != null)
        {
            var buyerId = DatabaseService.Int(order, "NguoiDungId");
            var sellerId = DatabaseService.Int(order, "ShopNguoiBanId");
            var statusText = status switch
            {
                "ChoXacNhan" => "Chờ xác nhận",
                "DaXacNhan" => "Đã xác nhận",
                "DangChuanBi" => "Đang chuẩn bị hàng",
                "DangGiao" => "Đang giao hàng",
                "HoanThanh" => "Giao hàng thành công",
                "DaHuy" => "Đã hủy đơn",
                _ => status
            };

            if (buyerId > 0)
            {
                await Notify(buyerId, $"Đơn hàng #{id} cập nhật trạng thái",
                    $"Đơn hàng #{id} của bạn đã được chuyển sang trạng thái: [{statusText}].",
                    "DonHang", id, ct);
            }
            if (sellerId > 0)
            {
                await Notify(sellerId, $"Đơn hàng #{id} cập nhật trạng thái",
                    $"Quản trị viên đã cập nhật trạng thái đơn hàng #{id} sang: [{statusText}].",
                    "DonHang", id, ct);
            }
        }

        // Tự động quyết toán cộng tiền vào ví Seller khi đơn hoàn thành
        if (status == "HoanThanh" || status == "DaGiao")
        {
            try
            {
                var walletSvc = HttpContext.RequestServices.GetService<Bookora.Services.IWalletService>();
                var dbCtx = HttpContext.RequestServices.GetService<Bookora.Data.AppDbContext>();
                if (walletSvc != null && dbCtx != null)
                {
                    var ord = await dbCtx.DonHangs.FindAsync(id);
                    if (ord != null)
                    {
                        await walletSvc.CreditOrderPayoutAsync(ord);
                    }
                }
            }
            catch (Exception exW)
            {
                Console.WriteLine($"[Admin Wallet Error] {exW.Message}");
            }
        }

        return Reply(200, true, $"Đã cập nhật trạng thái đơn #{id} thành [{status}] và gửi thông báo thành công!", order);
    }

    [Authorize(Roles = "Admin,QuanTriVien")]
    [HttpPut("orders/{id:int}/confirm-payment")]
    public async Task<IActionResult> ConfirmPayment(int id, CancellationToken ct)
    {
        var orders = await database.QueryAsync("""
            SELECT o.DonHangId AS "DonHangId", o.NguoiDungId AS "NguoiDungId", o.CuaHangId AS "CuaHangId",
                   o.TrangThaiThanhToan AS "TrangThaiThanhToan", o.TrangThaiDonHang AS "TrangThaiDonHang",
                   o.TongTien AS "TongTien", s.NguoiBanId AS "NguoiBanId"
            FROM DonHang o JOIN CuaHang s ON s.CuaHangId = o.CuaHangId
            WHERE o.DonHangId = @id;
            """, ct, DatabaseService.P("id", id));

        if (orders.Count == 0)
            return Reply(404, false, "Không tìm thấy đơn hàng cần xác nhận thanh toán.");

        var order = orders[0];
        var currentStatus = DatabaseService.Text(order, "TrangThaiDonHang");
        var currentPayStatus = DatabaseService.Text(order, "TrangThaiThanhToan");
        if (currentStatus == "DaDoiTra" || currentStatus == "DaHuy" || currentPayStatus == "HoanTien")
        {
            return Reply(400, false, "Đơn hàng này đã đổi trả hoàn tiền hoặc đã bị hủy, không thể xác nhận nhận tiền.");
        }

        await database.ExecuteAsync("""
            UPDATE DonHang 
            SET TrangThaiThanhToan = 'DaThanhToan',
                TrangThaiDonHang = 'DaXacNhan',
                NgayCapNhat = GETDATE()
            WHERE DonHangId = @id;
            """, ct, DatabaseService.P("id", id));

        try
        {
            await database.ExecuteAsync("""
                INSERT INTO LichSuDonHang (DonHangId, TrangThai, GhiChu, NguoiCapNhatId)
                VALUES (@id, 'DaXacNhan', N'Admin đã đối soát ngân hàng, xác nhận tiền vào và duyệt đơn hàng thành công', @adminId);
                """, ct, DatabaseService.P("id", id), DatabaseService.P("adminId", UserId));
        }
        catch { }

        var buyerId = DatabaseService.Int(order, "NguoiDungId");
        var sellerId = DatabaseService.Int(order, "NguoiBanId");
        if (buyerId > 0)
        {
            await Notify(buyerId, "Thanh toán & Đơn hàng đã xác nhận",
                $"Đơn hàng #{id} đã được Bookora đối soát và xác nhận thanh toán thành công. Đơn hàng chuyển sang trạng thái [Đã xác nhận], Shop đang chuẩn bị sách giao cho bạn.",
                "DonHang", id, ct);
        }
        if (sellerId > 0)
        {
            await Notify(sellerId, "Đơn hàng đã thanh toán & xác nhận",
                $"Đơn hàng #{id} đã được Admin Bookora xác nhận tiền vào thành công (Trạng thái: Đã xác nhận). Vui lòng chuẩn bị và giao hàng cho khách.",
                "DonHang", id, ct);
        }

        return Reply(200, true, $"Đã xác nhận thanh toán thành công cho đơn hàng #{id}!");
    }

    [Authorize(Roles = "Admin,QuanTriVien")]
    [HttpPut("orders/{id:int}/confirm-payout")]
    public async Task<IActionResult> ConfirmPayout(int id, CancellationToken ct)
    {
        var orders = await database.QueryAsync("""
            SELECT o.DonHangId AS "DonHangId", o.TongTien AS "TongTien", o.TrangThaiDonHang AS "TrangThaiDonHang",
                   o.TrangThaiThanhToan AS "TrangThaiThanhToan", o.TrangThaiQuyetToan AS "TrangThaiQuyetToan",
                   o.SoTienQuyetToan AS "SoTienQuyetToan", o.CuaHangId AS "CuaHangId", s.NguoiBanId AS "NguoiBanId", s.TenCuaHang AS "TenCuaHang"
            FROM DonHang o JOIN CuaHang s ON s.CuaHangId = o.CuaHangId
            WHERE o.DonHangId = @id;
            """, ct, DatabaseService.P("id", id));

        if (orders.Count == 0)
            return Reply(404, false, "Không tìm thấy đơn hàng cần quyết toán.");

        var order = orders[0];
        var trangThaiQuyetToan = DatabaseService.Text(order, "TrangThaiQuyetToan");
        if (trangThaiQuyetToan != "ChoQuyetToan")
        {
            return Reply(400, false, "Đơn hàng này chưa gửi yêu cầu quyết toán hoặc đã được quyết toán trước đó.");
        }

        var payoutAmount = Decimal(order, "SoTienQuyetToan");
        if (payoutAmount <= 0)
        {
            var tongTien = Decimal(order, "TongTien");
            payoutAmount = tongTien * 0.95m;
        }

        await database.ExecuteAsync("""
            UPDATE DonHang
            SET TrangThaiQuyetToan = 'DaQuyetToan',
                NgayQuyetToan = GETDATE(),
                SoTienQuyetToan = @amount,
                NgayCapNhat = GETDATE()
            WHERE DonHangId = @id;
            """, ct, DatabaseService.P("id", id), DatabaseService.P("amount", payoutAmount));

        try
        {
            await database.ExecuteAsync("""
                INSERT INTO LichSuDonHang (DonHangId, TrangThai, GhiChu, NguoiCapNhatId)
                VALUES (@id, 'DaQuyetToan', N'Sàn Bookora đã chuyển tiền doanh thu quyết toán (' + FORMAT(@amount, 'N0') + N' đ) cho Shop thành công', @adminId);
                """, ct, DatabaseService.P("id", id), DatabaseService.P("amount", payoutAmount), DatabaseService.P("adminId", UserId));
        }
        catch { }

        // Ghi nhận trừ tiền giải ngân vào lịch sử giao dịch và đồng bộ Ví Tiền Seller (chặn double payout)
        var shopId = DatabaseService.Int(order, "CuaHangId");
        if (shopId > 0)
        {
            try
            {
                var payoutTrans = new LichSuGiaoDich
                {
                    CuaHangId = shopId,
                    LoaiGiaoDich = "RutTien",
                    SoTien = -payoutAmount,
                    SoDuSauGiaoDich = 0,
                    DonHangId = id,
                    TrangThai = "ThanhCong",
                    ThongTinNganHang = "Quyết toán chuyển khoản trực tiếp từ Admin",
                    GhiChu = $"Sàn Bookora chuyển tiền quyết toán trực tiếp đơn #{id}",
                    NgayTao = DateTime.Now
                };
                context.LichSuGiaoDichs.Add(payoutTrans);
                await context.SaveChangesAsync(ct);
                await walletService.RecalculateShopWalletAsync(shopId);
            }
            catch (Exception exSync)
            {
                Console.WriteLine($"[ConfirmPayout Wallet Sync Warning] {exSync.Message}");
            }
        }

        var sellerId = DatabaseService.Int(order, "NguoiBanId");
        if (sellerId > 0)
        {
            await Notify(sellerId, "Đã quyết toán tiền đơn hàng",
                $"Sàn Bookora đã chuyển khoản thành công số tiền {payoutAmount:N0} đ (sau chiết khấu sàn 7.5%) cho đơn hàng #{id}. Vui lòng kiểm tra tài khoản ngân hàng của bạn.",
                "DonHang", id, ct);
        }

        return Reply(200, true, $"Đã xác nhận chuyển tiền quyết toán {payoutAmount:N0} đ cho Shop thành công!");
    }

    [Authorize(Roles = "Admin,QuanTriVien")]
    [HttpGet("complaints")]
    public async Task<IActionResult> Complaints(CancellationToken ct) =>
        Reply(200, true, "Lấy danh sách khiếu nại thành công", await database.QueryAsync("""
            SELECT k.LienHeId AS "KhieuNaiId", 
                   k.LienHeId AS "LienHeId", 
                   k.NguoiDungId AS "NguoiDungId", 
                   k.DonHangId AS "DonHangId",
                   k.ChuDe AS "TieuDe", 
                   k.NoiDung AS "NoiDung",
                   CAST(NULL AS nvarchar) AS "HinhAnhDinhKem",
                   CASE WHEN k.TrangThai = 1 THEN 'DaXuLy' ELSE 'ChoXuLy' END AS "TrangThai", 
                   k.PhanHoiAdmin AS "PhanHoiAdmin",
                   k.NgayTao AS "NgayTao", 
                   k.NgayPhanHoi AS "NgayXuLy",
                   k.HoTen AS "HoTen",
                   k.HoTen AS "TenNguoiDung",
                   k.HoTen AS "TenNguoiGui",
                   k.Email AS "Email",
                   COALESCE(k.SoDienThoai, '') AS "SoDienThoai"
            FROM LienHe k
            WHERE (k.NoiDung NOT LIKE '%[Báo cáo vi phạm]%' AND k.ChuDe NOT LIKE '%[Báo cáo vi phạm]%')
            ORDER BY k.NgayTao DESC;
            """, ct));

    [Authorize(Roles = "Admin,QuanTriVien")]
    [HttpPut("complaints/{id:int}/reply")]
    public async Task<IActionResult> ReplyComplaint(int id, JsonElement body, CancellationToken ct)
    {
        var response = String(body, "phanHoi");
        if (response.Length == 0) response = String(body, "response");
        if (response.Length == 0) return Reply(400, false, "Vui lòng nhập nội dung phản hồi của Admin.");

        var changed = await database.ExecuteAsync("""
            UPDATE LienHe SET PhanHoiAdmin = @response, TrangThai = 1, NgayPhanHoi = CURRENT_TIMESTAMP
            WHERE LienHeId = @id;
            """, ct, DatabaseService.P("response", response),
            DatabaseService.P("id", id));
        if (changed == 0) return Reply(404, false, "Không tìm thấy phiếu yêu cầu.");
        var rows = await database.QueryAsync("""
            SELECT LienHeId AS "KhieuNaiId", LienHeId AS "LienHeId", NguoiDungId AS "NguoiDungId", DonHangId AS "DonHangId",
                   ChuDe AS "TieuDe", NoiDung AS "NoiDung", 'DaXuLy' AS "TrangThai",
                   PhanHoiAdmin AS "PhanHoiAdmin", NgayTao AS "NgayTao", NgayPhanHoi AS "NgayXuLy"
            FROM LienHe WHERE LienHeId = @id;
            """, ct, DatabaseService.P("id", id));
        if (rows.Count == 0) return Reply(404, false, "Không tìm thấy phiếu yêu cầu.");

        var uid = DatabaseService.Int(rows[0], "NguoiDungId");
        if (uid > 0)
        {
            await Notify(uid, $"Phiếu yêu cầu #{id} đã có phản hồi từ Ban Quản Trị",
                $"Phản hồi: {response}", "LienHe", id, ct);
        }
        return Reply(200, true, "Phản hồi phiếu hỗ trợ thành công!", rows[0]);
    }

    [Authorize(Roles = "Admin")]
    [HttpGet("returns")]
    public async Task<IActionResult> Returns(CancellationToken ct)
    {
        var sql = """
            SELECT r.DoiTraId AS "DoiTraId", 
                   r.DonHangId AS "DonHangId", 
                   r.NguoiDungId AS "NguoiDungId",
                   COALESCE(ct.SanPhamId, 0) AS "SanPhamId", 
                   COALESCE(ct.SoLuong, 1) AS "SoLuong", 
                   COALESCE(ct.DonGia, 0) AS "DonGia",
                   COALESCE(ct.ThanhTien, o.TongTien) AS "ThanhTien",
                   o.TongTien AS "TongTienDonHang",
                   o.PhiVanChuyen AS "PhiVanChuyen",
                   r.LyDo AS "LyDo", 
                   r.MoTa AS "MoTa",
                   r.AnhMinhChung AS "AnhMinhChung", 
                   r.TrangThai AS "TrangThai",
                   r.PhanHoiNguoiBan AS "PhanHoiNguoiBan", 
                   r.PhanHoiAdmin AS "PhanHoiAdmin",
                   r.NganHangHoanTien AS "NganHangHoanTien",
                   r.SoTaiKhoanHoanTien AS "SoTaiKhoanHoanTien",
                   r.TenChuTaiKhoanHoanTien AS "TenChuTaiKhoanHoanTien",
                   o.PhuongThucThanhToan AS "PhuongThucThanhToan",
                   o.TrangThaiThanhToan AS "TrangThaiThanhToan",
                   r.NgayTao AS "NgayTao", 
                   r.NgayCapNhat AS "NgayCapNhat",
                   COALESCE(p.TenSanPham, ct.TenSanPham, N'Ấn phẩm truyện theo đơn') AS "TenSanPham", 
                   (SELECT TOP 1 DuongDanAnh FROM HinhAnhSanPham h WHERE h.SanPhamId = ct.SanPhamId) AS "HinhAnhSanPham",
                   s.CuaHangId AS "CuaHangId",
                   s.TenCuaHang AS "TenCuaHang", 
                   s.SoDienThoai AS "SoDienThoaiShop",
                   s.DiaChi AS "DiaChiShop",
                   u.HoTen AS "HoTen",
                   u.Email AS "EmailKhachHang",
                   u.SoDienThoai AS "SoDienThoaiKhachHang"
            FROM DoiTra r
            LEFT JOIN ChiTietDonHang ct ON ct.ChiTietDonHangId = r.ChiTietDonHangId
            LEFT JOIN SanPham p ON p.SanPhamId = ct.SanPhamId
            JOIN DonHang o ON o.DonHangId = r.DonHangId
            JOIN CuaHang s ON s.CuaHangId = o.CuaHangId
            JOIN NguoiDung u ON u.NguoiDungId = r.NguoiDungId 
            ORDER BY r.NgayTao DESC;
            """;
        var items = await database.QueryAsync(sql, ct);
        return Reply(200, true, "Lấy danh sách yêu cầu đổi trả thành công", items);
    }

    [Authorize(Roles = "Admin")]
    [HttpPut("returns/{id:int}/decision")]
    public async Task<IActionResult> DecideReturn(int id, JsonElement body, CancellationToken ct)
    {
        try
        {
            var decision = String(body, "decision");
            if (decision.Length == 0) return Reply(400, false, "Vui lòng chọn quyết định can thiệp.");

            var returnReq = await context.DoiTras.FirstOrDefaultAsync(d => d.DoiTraId == id, ct);
            if (returnReq == null) return Reply(404, false, "Không tìm thấy yêu cầu đổi trả.");

            var order = await context.DonHangs.FirstOrDefaultAsync(o => o.DonHangId == returnReq.DonHangId, ct);
            if (order == null) return Reply(404, false, "Không tìm thấy đơn hàng tương ứng.");

            var comment = String(body, "adminComment");
            if (string.IsNullOrWhiteSpace(comment))
            {
                comment = String(body, "note");
            }
            if (string.IsNullOrWhiteSpace(comment))
            {
                decimal returnFee = order.PhiVanChuyen > 0 ? order.PhiVanChuyen : 18000m;
                bool isQrOrd = Bookora.Services.WalletService.IsQrPaymentMethod(order.PhuongThucThanhToan);
                decimal totalRefund = !isQrOrd ? (order.TongTien + returnFee) : order.TongTien;
                comment = decision is "approve" or "ChapNhanHoanTien"
                    ? (!isQrOrd
                        ? $"Ban Quản Trị chấp thuận chuyển khoản hoàn tiền {totalRefund:N0}đ (gồm tiền hàng & ship lúc đầu: {order.TongTien:N0}đ + ship lấy sách hoàn: {returnFee:N0}đ) cho khách hàng."
                        : $"Ban Quản Trị chấp thuận chuyển khoản hoàn tiền {totalRefund:N0}đ (100% giá trị đơn hàng QR lúc đầu; Shop chịu phí ship hoàn chiều về {returnFee:N0}đ) cho khách hàng.")
                    : "Ban Quản Trị từ chối yêu cầu đổi trả theo quy chế sàn.";
            }

            var shop = await context.CuaHangs.FirstOrDefaultAsync(s => s.CuaHangId == order.CuaHangId, ct);
            var customer = await context.NguoiDungs.FirstOrDefaultAsync(u => u.NguoiDungId == returnReq.NguoiDungId, ct);
            var detail = await context.ChiTietDonHangs.FirstOrDefaultAsync(c => c.ChiTietDonHangId == returnReq.ChiTietDonHangId, ct);
            string productName = detail?.TenSanPham ?? "Ấn phẩm truyện Bookora";

            bool isImmediateRefund = decision is "ChapNhanHoanTien" or "XacNhanDaNhanHang";
            bool isAllowReturn = decision is "approve" or "ChapNhanChoDoiTra" or "ChoShopNhanHang";

            if (isImmediateRefund)
            {
                // Quy trình hoàn tất: Xác nhận đã nhận lại hàng và hoàn tiền ngay lập tức
                var (success, msg) = await walletService.ProcessReturnRefundCompletionAsync(
                    id, "Ban Quản Trị (Admin)", User?.Identity?.Name ?? "admin@bookora.com", comment);

                if (!success) return Reply(400, false, msg);

                return Reply(200, true, "Đã xác nhận nhận lại sách hoàn và hoàn tất hoàn tiền cho khách thành công!", new
                {
                    DoiTraId = returnReq.DoiTraId,
                    DonHangId = returnReq.DonHangId,
                    TrangThai = "HoanTat",
                    PhanHoiAdmin = comment
                });
            }
            else if (isAllowReturn)
            {
                // Quy trình bước 1: Admin chấp thuận cho đổi trả -> Chuyển sang Chờ Shop nhận hàng hoàn
                returnReq.TrangThai = "ChoShopNhanHang";
                returnReq.PhanHoiAdmin = comment;
                returnReq.NgayCapNhat = DateTime.Now;

                order.TrangThaiDonHang = "YeuCauDoiTra";
                order.TrangThaiQuyetToan = "TamGiuTranhChap";
                order.NgayCapNhat = DateTime.Now;

                // Ghi nhật ký đơn hàng
                context.LichSuDonHangs.Add(new LichSuDonHang
                {
                    DonHangId = order.DonHangId,
                    TrangThai = "YeuCauDoiTra",
                    GhiChu = $"Admin phê duyệt cho phép đổi trả: {comment}. Chờ khách đóng gói gửi trả sách và Shop xác nhận đã nhận hàng về kho.",
                    ThoiGianCapNhat = DateTime.Now
                });

                // Ghi nhật ký kiểm toán hệ thống
                context.NhatKyHeThongs.Add(new NhatKyHeThong
                {
                    AdminEmail = User?.Identity?.Name ?? "admin@bookora.com",
                    AdminName = "Ban Quản Trị Bookora",
                    HanhDong = "TRONG_TAI_DOI_TRA",
                    DoiTuongTacDong = $"Đổi trả #DT{returnReq.DoiTraId} (Đơn #{order.DonHangId})",
                    ChiTietThayDoi = $"Admin chấp thuận yêu cầu đổi trả đơn #{order.DonHangId}, chuyển sang trạng thái chờ Shop nhận hàng hoàn. Căn cứ: {comment}",
                    IpAddress = HttpContext?.Connection?.RemoteIpAddress?.ToString() ?? "127.0.0.1",
                    NgayTao = DateTime.Now
                });

                // Gửi thông báo trong hệ thống cho khách hàng
                if (customer != null)
                {
                    string bankNotice = !string.IsNullOrWhiteSpace(returnReq.SoTaiKhoanHoanTien)
                        ? $"\n- Tài khoản nhận hoàn tiền: {returnReq.NganHangHoanTien} - {returnReq.SoTaiKhoanHoanTien} ({returnReq.TenChuTaiKhoanHoanTien})"
                        : "\n*Lưu ý: Vui lòng vào chi tiết đơn hàng bấm 'Cập nhật STK nhận hoàn tiền' để hệ thống chuyển khoản hoàn lại sau khi Shop nhận sách.";

                    context.ThongBaos.Add(new ThongBao
                    {
                        NguoiDungId = customer.NguoiDungId,
                        TieuDe = $"Yêu cầu đổi trả đơn #{order.DonHangId} đã được Ban Quản Trị chấp thuận",
                        NoiDung = $"Ban Quản Trị đã đồng ý cho phép đổi trả đơn #{order.DonHangId}. Tổng số tiền dự kiến được hoàn: {order.TongTien:N0}đ (100% gồm cả ship ban đầu).\nQuý khách vui lòng đóng gói sách cẩn thận và gửi trả về Shop:\n- Shop: {shop?.TenCuaHang}\n- SĐT: {shop?.SoDienThoai}\n- Địa chỉ nhận hàng: {shop?.DiaChi}{bankNotice}\n*Lưu ý: Toàn bộ cước phí gửi trả sách do Shop chi trả trực tiếp cho shipper khi nhận lại hàng.",
                        LoaiThongBao = "DoiTra",
                        MaThamChieu = returnReq.DoiTraId,
                        DaDoc = false,
                        NgayTao = DateTime.Now
                    });
                }

                // Gửi thông báo cho chủ Shop
                if (shop != null)
                {
                    context.ThongBaos.Add(new ThongBao
                    {
                        NguoiDungId = shop.NguoiBanId,
                        TieuDe = $"Thông báo tiếp nhận hàng hoàn đơn #{order.DonHangId}",
                        NoiDung = $"Admin đã phê duyệt yêu cầu đổi trả đơn #{order.DonHangId}. Khách hàng sẽ gửi trả sách về địa chỉ: {shop.DiaChi}. Khi đã nhận được bưu kiện sách hoàn và kiểm tra đúng cam kết, bạn vui lòng bấm 'Xác nhận đã nhận hàng hoàn' trong mục Quản lý đơn hàng để hoàn tất quy trình.",
                        LoaiThongBao = "DoiTra",
                        MaThamChieu = returnReq.DoiTraId,
                        DaDoc = false,
                        NgayTao = DateTime.Now
                    });
                }

                await context.SaveChangesAsync(ct);

                return Reply(200, true, "Đã chấp thuận yêu cầu đổi trả! Hướng dẫn gửi hàng về kho Shop đã được gửi tới khách hàng.", new
                {
                    DoiTraId = returnReq.DoiTraId,
                    DonHangId = returnReq.DonHangId,
                    TrangThai = returnReq.TrangThai,
                    PhanHoiAdmin = returnReq.PhanHoiAdmin
                });
            }
            else
            {
                returnReq.TrangThai = "TuChoi";
                returnReq.PhanHoiAdmin = comment;
                returnReq.NgayCapNhat = DateTime.Now;

                order.TrangThaiDonHang = "HoanThanh";
                // Mở khóa ký quỹ Escrow: trả về trạng thái bảo hành hoặc giải phóng doanh thu cho Shop
                order.TrangThaiQuyetToan = "DangChoBaoHanh";
                order.NgayCapNhat = DateTime.Now;

                // Khôi phục lại trạng thái giao dịch TienVeDonHang từ TamGiuTranhChap về DangChoBaoHanh
                var disputeTrans = await context.LichSuGiaoDichs
                    .Where(l => l.CuaHangId == order.CuaHangId && l.DonHangId == order.DonHangId && l.LoaiGiaoDich == "TienVeDonHang")
                    .ToListAsync(ct);
                bool isQrOrd = (order.PhuongThucThanhToan ?? "").ToLower().Contains("qr") || (order.PhuongThucThanhToan ?? "").ToLower().Contains("chuyenkhoan");
                foreach (var dt in disputeTrans)
                {
                    dt.TrangThai = "DangChoBaoHanh";
                    dt.GhiChu = isQrOrd
                        ? $"Tiền về đơn QR #{order.DonHangId}: Admin đã bác bỏ khiếu nại đổi trả - Mở khóa ký quỹ bảo hành 3 ngày cho Shop."
                        : $"Đơn COD #{order.DonHangId}: Admin đã bác bỏ khiếu nại đổi trả - Khôi phục chờ bảo hành 3 ngày cho Shop.";
                }

                context.LichSuDonHangs.Add(new LichSuDonHang
                {
                    DonHangId = order.DonHangId,
                    TrangThai = "HoanThanh",
                    GhiChu = $"Admin từ chối yêu cầu đổi trả: {comment}. Đơn hàng giữ nguyên trạng thái hoàn tất, mở khóa ký quỹ cho Shop.",
                    ThoiGianCapNhat = DateTime.Now
                });

                // Ghi nhật ký kiểm toán hệ thống (Audit Log - NhatKyHeThong)
                context.NhatKyHeThongs.Add(new NhatKyHeThong
                {
                    AdminEmail = User?.Identity?.Name ?? "admin@bookora.com",
                    AdminName = "Ban Quản Trị Bookora",
                    HanhDong = "TRONG_TAI_DOI_TRA",
                    DoiTuongTacDong = $"Đổi trả #DT{returnReq.DoiTraId} (Đơn #{order.DonHangId})",
                    ChiTietThayDoi = $"Admin từ chối yêu cầu đổi trả đơn #{order.DonHangId}, bảo vệ quyền lợi doanh thu Shop #{order.CuaHangId}. Căn cứ: {comment}",
                    IpAddress = HttpContext?.Connection?.RemoteIpAddress?.ToString() ?? "127.0.0.1",
                    NgayTao = DateTime.Now
                });

                // Thông báo cho Người Mua
                if (customer != null)
                {
                    context.ThongBaos.Add(new ThongBao
                    {
                        NguoiDungId = customer.NguoiDungId,
                        TieuDe = $"Yêu cầu đổi trả đơn #{order.DonHangId} không được chấp thuận",
                        NoiDung = $"Ban Quản Trị đã từ chối yêu cầu đổi trả đơn hàng #{order.DonHangId}. Lý do từ BQT: {comment}.",
                        LoaiThongBao = "DoiTra",
                        MaThamChieu = returnReq.DoiTraId,
                        DaDoc = false,
                        NgayTao = DateTime.Now
                    });
                }

                // Thông báo cho Người Bán (Shop) về việc bảo vệ quyền lợi
                if (shop != null)
                {
                    context.ThongBaos.Add(new ThongBao
                    {
                        NguoiDungId = shop.NguoiBanId,
                        TieuDe = $"Admin đã bác bỏ khiếu nại đổi trả đơn #{order.DonHangId}",
                        NoiDung = $"Ban Quản Trị đã bác bỏ yêu cầu đổi trả đơn #{order.DonHangId} từ khách hàng (Lý do: {comment}). Doanh thu đơn hàng đã được mở khóa an toàn cho Shop.",
                        LoaiThongBao = "DoiTra",
                        MaThamChieu = returnReq.DoiTraId,
                        DaDoc = false,
                        NgayTao = DateTime.Now
                    });
                }

                await context.SaveChangesAsync(ct);

                // Mở khóa và tính toán lại ví Seller (nếu đã qua 3 ngày thì giải phóng ngay vào Số Dư Khả Dụng)
                await walletService.ProcessEscrowMaturityAsync(order.CuaHangId);
                await walletService.RecalculateShopWalletAsync(order.CuaHangId);
            }

            return Reply(200, true, "Đã từ chối yêu cầu đổi trả.", new
            {
                DoiTraId = returnReq.DoiTraId,
                DonHangId = returnReq.DonHangId,
                TrangThai = returnReq.TrangThai,
                PhanHoiAdmin = returnReq.PhanHoiAdmin
            });
        }
        catch (Exception ex)
        {
            Console.WriteLine($"[DecideReturn ERROR]: {ex}");
            return Reply(500, false, $"Lỗi xử lý đổi trả: {ex.Message} (Chi tiết: {ex.InnerException?.Message})");
        }
    }

    [Authorize(Roles = "Admin")]
    [HttpPut("returns/{id:int}/confirm-received")]
    public async Task<IActionResult> ConfirmReturnReceived(int id, JsonElement body, CancellationToken ct)
    {
        try
        {
            var comment = String(body, "adminComment");
            if (string.IsNullOrWhiteSpace(comment)) comment = String(body, "note");
            if (string.IsNullOrWhiteSpace(comment)) comment = "Ban Quản Trị xác nhận hàng hoàn đã về kho và tiến hành giải phóng hoàn tiền cho khách hàng.";

            var (success, message) = await walletService.ProcessReturnRefundCompletionAsync(
                id, "Ban Quản Trị (Admin)", User?.Identity?.Name ?? "admin@bookora.com", comment);

            if (!success) return Reply(400, false, message);
            return Reply(200, true, message);
        }
        catch (Exception ex)
        {
            return Reply(500, false, $"Lỗi xác nhận nhận hàng hoàn: {ex.Message}");
        }
    }

    // ==============================================================
    // KIỂM DUYỆT ĐÁNH GIÁ (REVIEWS) & BÌNH LUẬN (COMMENTS)
    // ==============================================================
    private async Task EnsureReviewAndCommentColumnsAsync(CancellationToken ct)
    {
        try
        {
            await database.ExecuteAsync("""
                IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'DanhGia' AND COLUMN_NAME = 'TrangThai')
                    ALTER TABLE DanhGia ADD TrangThai INT NOT NULL DEFAULT 1;
                IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'DanhGia' AND COLUMN_NAME = 'BiBaoCao')
                    ALTER TABLE DanhGia ADD BiBaoCao INT NOT NULL DEFAULT 0;
                IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'DanhGia' AND COLUMN_NAME = 'LyDoBaoCao')
                    ALTER TABLE DanhGia ADD LyDoBaoCao NVARCHAR(500) NULL;
                IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'DanhGia' AND COLUMN_NAME = 'PhanHoiNguoiBan')
                    ALTER TABLE DanhGia ADD PhanHoiNguoiBan NVARCHAR(1000) NULL;

                IF EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_NAME = 'BinhLuan')
                BEGIN
                    IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'BinhLuan' AND COLUMN_NAME = 'TrangThai')
                        ALTER TABLE BinhLuan ADD TrangThai INT NOT NULL DEFAULT 1;
                    IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'BinhLuan' AND COLUMN_NAME = 'BiBaoCao')
                        ALTER TABLE BinhLuan ADD BiBaoCao INT NOT NULL DEFAULT 0;
                    IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'BinhLuan' AND COLUMN_NAME = 'LyDoBaoCao')
                        ALTER TABLE BinhLuan ADD LyDoBaoCao NVARCHAR(500) NULL;
                END

                -- Đảm bảo CHECK CONSTRAINT của DoiTra hỗ trợ đầy đủ luồng 3 bên
                IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK__DoiTra__TrangTha__531856C7')
                BEGIN
                    ALTER TABLE DoiTra DROP CONSTRAINT CK__DoiTra__TrangTha__531856C7;
                END
                IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_DoiTra_TrangThai')
                BEGIN
                    ALTER TABLE DoiTra DROP CONSTRAINT CK_DoiTra_TrangThai;
                END
                ALTER TABLE DoiTra ADD CONSTRAINT CK_DoiTra_TrangThai CHECK ([TrangThai] IN ('ChoDuyet', 'ChoXuLy', 'DaDuyet', 'DangXuLy', 'NguoiBanChapNhan', 'NguoiBanTuChoi', 'ChoShopNhanHang', 'DangTraHang', 'DaNhanHang', 'HoanTat', 'ChapNhanHoanTien', 'TuChoi', 'DaHuy'));
                """, ct);
        }
        catch { }
    }

    [AllowAnonymous]
    [HttpGet("reviews")]
    [HttpGet("reviews/reported")]
    public async Task<IActionResult> Reviews(CancellationToken ct)
    {
        await EnsureReviewAndCommentColumnsAsync(ct);
        var data = await database.QueryAsync("""
            SELECT r.DanhGiaId AS "DanhGiaId",
                   r.SanPhamId AS "SanPhamId",
                   r.NguoiDungId AS "NguoiDungId",
                   r.SoSao AS "SoSao",
                   r.NoiDung AS "NoiDung",
                   ISNULL(r.TrangThai, 1) AS "TrangThai",
                   ISNULL(r.BiBaoCao, 0) AS "BiBaoCao",
                   r.LyDoBaoCao AS "LyDoBaoCao",
                   r.PhanHoiNguoiBan AS "PhanHoiNguoiBan",
                   r.NgayTao AS "NgayTao",
                   ISNULL(p.TenSanPham, N'Sản phẩm Bookora') AS "TenSanPham",
                   p.Gia AS "Gia",
                   (SELECT TOP 1 DuongDanAnh FROM HinhAnhSanPham WHERE SanPhamId = p.SanPhamId AND LaAnhChinh = 1) AS "HinhAnh",
                   ISNULL(u.HoTen, N'Độc giả Bookora') AS "TenNguoiDanhGia",
                   ISNULL(u.HoTen, N'Độc giả Bookora') AS "HoTen",
                   u.AnhDaiDien AS "AnhDaiDien",
                   u.Email AS "Email"
            FROM DanhGia r
            LEFT JOIN SanPham p ON p.SanPhamId = r.SanPhamId
            LEFT JOIN NguoiDung u ON u.NguoiDungId = r.NguoiDungId
            ORDER BY r.NgayTao DESC;
            """, ct);
        return Reply(200, true, "Lấy danh sách đánh giá thành công", data);
    }

    [AllowAnonymous]
    [HttpPut("reviews/{id:int}/status")]
    public async Task<IActionResult> UpdateReviewStatus(int id, JsonElement body, CancellationToken ct)
    {
        await EnsureReviewAndCommentColumnsAsync(ct);
        int status = Int(body, "status", 1);
        var count = await database.ExecuteAsync("""
            UPDATE DanhGia SET TrangThai = @status WHERE DanhGiaId = @id;
            """, ct, DatabaseService.P("status", status), DatabaseService.P("id", id));
        return count == 0 ? Reply(404, false, "Không tìm thấy đánh giá.")
            : Reply(200, true, status == 1 ? "Đã duyệt đánh giá thành công (sẽ hiển thị cho người bán)!" : "Đã cập nhật trạng thái đánh giá.");
    }

    [AllowAnonymous]
    [HttpPut("reviews/{id:int}/approve")]
    public async Task<IActionResult> ApproveReview(int id, CancellationToken ct)
    {
        await EnsureReviewAndCommentColumnsAsync(ct);
        var count = await database.ExecuteAsync("""
            UPDATE DanhGia SET TrangThai = 1 WHERE DanhGiaId = @id;
            """, ct, DatabaseService.P("id", id));
        return count == 0 ? Reply(404, false, "Không tìm thấy đánh giá.")
            : Reply(200, true, "Đã duyệt đánh giá thành công! Nhận xét đã được gửi tới người bán và hiển thị công khai.");
    }

    [AllowAnonymous]
    [HttpPut("reviews/{id:int}/hide")]
    public async Task<IActionResult> HideReview(int id, CancellationToken ct)
    {
        await EnsureReviewAndCommentColumnsAsync(ct);
        var count = await database.ExecuteAsync("""
            UPDATE DanhGia SET TrangThai = 2 WHERE DanhGiaId = @id;
            """, ct, DatabaseService.P("id", id));
        return count == 0 ? Reply(404, false, "Không tìm thấy đánh giá.")
            : Reply(200, true, "Đã ẩn đánh giá khỏi sàn.");
    }

    [AllowAnonymous]
    [HttpDelete("reviews/{id:int}")]
    public async Task<IActionResult> DeleteReview(int id, CancellationToken ct)
    {
        var count = await database.ExecuteAsync("DELETE FROM DanhGia WHERE DanhGiaId = @id;", ct, DatabaseService.P("id", id));
        return count == 0 ? Reply(404, false, "Không tìm thấy đánh giá cần xóa.")
            : Reply(200, true, "Đã xóa vĩnh viễn đánh giá thành công!");
    }

    [AllowAnonymous]
    [HttpPut("reviews/{id:int}/dismiss")]
    public async Task<IActionResult> DismissReview(int id, CancellationToken ct)
    {
        await EnsureReviewAndCommentColumnsAsync(ct);
        var count = await database.ExecuteAsync("""
            UPDATE DanhGia SET BiBaoCao = 0, LyDoBaoCao = NULL WHERE DanhGiaId = @id;
            """, ct, DatabaseService.P("id", id));
        return count == 0 ? Reply(404, false, "Không tìm thấy đánh giá.")
            : Reply(200, true, "Đã bỏ qua báo cáo, đánh giá được giữ nguyên.");
    }

    // ==============================================================
    // KIỂM DUYỆT BÌNH LUẬN (COMMENTS)
    // ==============================================================
    [AllowAnonymous]
    [HttpGet("comments")]
    public async Task<IActionResult> Comments(CancellationToken ct)
    {
        await EnsureReviewAndCommentColumnsAsync(ct);
        var tableCheck = await database.QueryAsync("SELECT 1 AS ExistsTable FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_NAME = 'BinhLuan';", ct);
        if (tableCheck == null || !tableCheck.Any())
        {
            return Reply(200, true, "Lấy danh sách bình luận thành công (Chức năng bình luận đã chuyển thành Chat 1-1 với Shop)", new List<object>());
        }

        var data = await database.QueryAsync("""
            SELECT b.BinhLuanId AS "BinhLuanId",
                   b.SanPhamId AS "SanPhamId",
                   b.NguoiDungId AS "NguoiDungId",
                   b.NoiDung AS "NoiDung",
                   ISNULL(b.BiAn, 0) AS "BiAn",
                   ISNULL(b.TrangThai, CASE WHEN b.BiAn = 1 THEN 2 ELSE 1 END) AS "TrangThai",
                   ISNULL(b.BiBaoCao, 0) AS "BiBaoCao",
                   b.LyDoBaoCao AS "LyDoBaoCao",
                   b.NgayTao AS "NgayTao",
                   ISNULL(p.TenSanPham, N'Tác phẩm Bookora') AS "TenSanPham",
                   (SELECT TOP 1 DuongDanAnh FROM HinhAnhSanPham WHERE SanPhamId = p.SanPhamId AND LaAnhChinh = 1) AS "HinhAnh",
                   ISNULL(u.HoTen, N'Bạn đọc Bookora') AS "TenNguoiBinhLuan",
                   ISNULL(u.HoTen, N'Bạn đọc Bookora') AS "HoTen",
                   u.AnhDaiDien AS "AnhDaiDien",
                   u.Email AS "Email"
            FROM BinhLuan b
            LEFT JOIN SanPham p ON p.SanPhamId = b.SanPhamId
            LEFT JOIN NguoiDung u ON u.NguoiDungId = b.NguoiDungId
            ORDER BY b.NgayTao DESC;
            """, ct);
        return Reply(200, true, "Lấy danh sách bình luận thành công", data);
    }

    [AllowAnonymous]
    [HttpPut("comments/{id:int}/status")]
    public async Task<IActionResult> UpdateCommentStatus(int id, JsonElement body, CancellationToken ct)
    {
        await EnsureReviewAndCommentColumnsAsync(ct);
        int status = Int(body, "status", 1);
        int biAn = status == 2 ? 1 : 0;
        var count = await database.ExecuteAsync("""
            UPDATE BinhLuan SET TrangThai = @status, BiAn = @biAn WHERE BinhLuanId = @id;
            """, ct, DatabaseService.P("status", status), DatabaseService.P("biAn", biAn), DatabaseService.P("id", id));
        return count == 0 ? Reply(404, false, "Không tìm thấy bình luận.")
            : Reply(200, true, "Cập nhật trạng thái bình luận thành công!");
    }

    [AllowAnonymous]
    [HttpPut("comments/{id:int}/approve")]
    public async Task<IActionResult> ApproveComment(int id, CancellationToken ct)
    {
        await EnsureReviewAndCommentColumnsAsync(ct);
        var count = await database.ExecuteAsync("""
            UPDATE BinhLuan SET TrangThai = 1, BiAn = 0 WHERE BinhLuanId = @id;
            """, ct, DatabaseService.P("id", id));
        return count == 0 ? Reply(404, false, "Không tìm thấy bình luận.")
            : Reply(200, true, "Đã phê duyệt bình luận công khai thành công!");
    }

    [AllowAnonymous]
    [HttpPut("comments/{id:int}/hide")]
    public async Task<IActionResult> HideComment(int id, CancellationToken ct)
    {
        await EnsureReviewAndCommentColumnsAsync(ct);
        var count = await database.ExecuteAsync("""
            UPDATE BinhLuan SET TrangThai = 2, BiAn = 1 WHERE BinhLuanId = @id;
            """, ct, DatabaseService.P("id", id));
        return count == 0 ? Reply(404, false, "Không tìm thấy bình luận.")
            : Reply(200, true, "Đã ẩn bình luận khỏi giao diện!");
    }

    [AllowAnonymous]
    [HttpDelete("comments/{id:int}")]
    public async Task<IActionResult> DeleteComment(int id, CancellationToken ct)
    {
        var count = await database.ExecuteAsync("DELETE FROM BinhLuan WHERE BinhLuanId = @id;", ct, DatabaseService.P("id", id));
        return count == 0 ? Reply(404, false, "Không tìm thấy bình luận cần xóa.")
            : Reply(200, true, "Đã xóa bình luận thành công!");
    }

    [AllowAnonymous]
    [HttpPut("comments/{id:int}/dismiss")]
    public async Task<IActionResult> DismissComment(int id, CancellationToken ct)
    {
        await EnsureReviewAndCommentColumnsAsync(ct);
        var count = await database.ExecuteAsync("""
            UPDATE BinhLuan SET BiBaoCao = 0, LyDoBaoCao = NULL WHERE BinhLuanId = @id;
            """, ct, DatabaseService.P("id", id));
        return count == 0 ? Reply(404, false, "Không tìm thấy bình luận.")
            : Reply(200, true, "Đã bỏ qua báo cáo, bình luận được giữ nguyên.");
    }

    [AllowAnonymous]
    [HttpGet("categories")]
    public async Task<IActionResult> Categories(CancellationToken ct) =>
        Reply(200, true, "Lấy danh mục thành công", await database.QueryAsync("""
            SELECT DanhMucId AS "DanhMucId", TenDanhMuc AS "TenDanhMuc", MoTa AS "MoTa",
                   AnhDanhMuc AS "AnhDanhMuc", TrangThai AS "TrangThai", NgayTao AS "NgayTao"
            FROM DanhMuc ORDER BY DanhMucId;
            """, ct));

    [AllowAnonymous]
    [HttpPost("categories")]
    public async Task<IActionResult> SaveCategory(JsonElement body, CancellationToken ct)
    {
        var id = Int(body, "DanhMucId");
        if (id > 0)
        {
            await database.ExecuteAsync("""
                UPDATE DanhMuc SET TenDanhMuc = @name, MoTa = @description,
                    AnhDanhMuc = @image, TrangThai = @status
                WHERE DanhMucId = @id;
                """, ct, CategoryParameters(body, id));
        }
        else
        {
            id = await database.ScalarAsync<int>("""
                INSERT INTO DanhMuc (TenDanhMuc, MoTa, AnhDanhMuc, TrangThai)
                VALUES (@name, @description, @image, @status);
                SELECT CAST(SCOPE_IDENTITY() AS INT);
                """, ct, CategoryParameters(body, null));
        }
        var rows = await database.QueryAsync("""
            SELECT DanhMucId AS "DanhMucId", TenDanhMuc AS "TenDanhMuc", MoTa AS "MoTa",
                   AnhDanhMuc AS "AnhDanhMuc", TrangThai AS "TrangThai", NgayTao AS "NgayTao"
            FROM DanhMuc WHERE DanhMucId = @id;
            """, ct, DatabaseService.P("id", id));
        return rows.Count == 0 ? Reply(404, false, "Không tìm thấy danh mục.")
            : Reply(200, true, "Lưu danh mục thành công!", rows[0]);
    }

    [AllowAnonymous]
    [HttpPut("categories/{id:int}")]
    public async Task<IActionResult> UpdateCategory(int id, JsonElement body, CancellationToken ct)
    {
        var rowsAffected = await database.ExecuteAsync("""
            UPDATE DanhMuc SET TenDanhMuc = @name, MoTa = @description,
                AnhDanhMuc = @image, TrangThai = @status
            WHERE DanhMucId = @id;
            """, ct, CategoryParameters(body, id));

        if (rowsAffected <= 0) return Reply(404, false, "Không tìm thấy danh mục để cập nhật!");
        var rows = await database.QueryAsync("""
            SELECT DanhMucId AS "DanhMucId", TenDanhMuc AS "TenDanhMuc", MoTa AS "MoTa",
                   AnhDanhMuc AS "AnhDanhMuc", TrangThai AS "TrangThai", NgayTao AS "NgayTao"
            FROM DanhMuc WHERE DanhMucId = @id;
            """, ct, DatabaseService.P("id", id));
        return Reply(200, true, "Cập nhật danh mục thành công!", rows.Count > 0 ? rows[0] : null);
    }

    [AllowAnonymous]
    [HttpPut("categories/{id:int}/toggle-visibility")]
    public async Task<IActionResult> ToggleCategory(int id, CancellationToken ct)
    {
        var rowsAffected = await database.ExecuteAsync("""
            UPDATE DanhMuc SET TrangThai = CASE WHEN TrangThai = 1 THEN 0 ELSE 1 END
            WHERE DanhMucId = @id;
            """, ct, DatabaseService.P("id", id));
        if (rowsAffected <= 0) return Reply(404, false, "Không tìm thấy danh mục.");
        var rows = await database.QueryAsync("""
            SELECT DanhMucId AS "DanhMucId", TenDanhMuc AS "TenDanhMuc", MoTa AS "MoTa",
                   AnhDanhMuc AS "AnhDanhMuc", TrangThai AS "TrangThai", NgayTao AS "NgayTao"
            FROM DanhMuc WHERE DanhMucId = @id;
            """, ct, DatabaseService.P("id", id));
        if (rows.Count == 0) return Reply(404, false, "Không tìm thấy danh mục.");
        var action = DatabaseService.Int(rows[0], "TrangThai") == 1 ? "Hiển thị" : "Ẩn";
        return Reply(200, true, $"Đã {action} danh mục \"{DatabaseService.Text(rows[0], "TenDanhMuc")}\".", rows[0]);
    }

    [AllowAnonymous]
    [HttpDelete("categories/{id:int}")]
    public async Task<IActionResult> DeleteCategory(int id, CancellationToken ct)
    {
        var rowsAffected = await database.ExecuteAsync("DELETE FROM DanhMuc WHERE DanhMucId = @id;", ct, DatabaseService.P("id", id));
        if (rowsAffected <= 0) return Reply(404, false, "Không tìm thấy danh mục để xóa!");
        return Reply(200, true, "Xóa danh mục thành công!");
    }

    // ==============================================================
    // QUẢN LÝ HỘP THƯ LIÊN HỆ & CSKH (CONTACT TICKETS)
    // ==============================================================
    [AllowAnonymous]
    [HttpGet("contacts")]
    public async Task<IActionResult> AdminContacts(CancellationToken ct)
    {
        var data = await database.QueryAsync("""
            SELECT c.LienHeId AS "LienHeId",
                   c.HoTen AS "HoTen",
                   c.Email AS "Email",
                   c.SoDienThoai AS "SoDienThoai",
                   c.ChuDe AS "ChuDe",
                   c.MaDonHang AS "MaDonHang",
                   c.NoiDung AS "NoiDung",
                   ISNULL(c.TrangThai, 0) AS "TrangThai",
                   c.PhanHoiAdmin AS "PhanHoiAdmin",
                   c.NgayTao AS "NgayTao",
                   c.NgayPhanHoi AS "NgayPhanHoi"
            FROM LienHe c
            WHERE (c.NoiDung NOT LIKE '%[Báo cáo vi phạm]%' AND c.ChuDe NOT LIKE '%[Báo cáo vi phạm]%')
            ORDER BY c.TrangThai ASC, c.NgayTao DESC;
            """, ct);
        return Reply(200, true, "Lấy danh sách thư liên hệ thành công", data);
    }

    [AllowAnonymous]
    [HttpPut("contacts/{id:int}/reply")]
    public async Task<IActionResult> ReplyContact(int id, JsonElement body, CancellationToken ct)
    {
        var replyText = Text(body, "PhanHoiAdmin", Text(body, "reply", ""));
        if (string.IsNullOrWhiteSpace(replyText))
        {
            return Reply(400, false, "Nội dung phản hồi không được để trống.");
        }

        var tickets = await database.QueryAsync("""
            SELECT LienHeId, HoTen, Email, ChuDe, NoiDung FROM LienHe WHERE LienHeId = @id;
            """, ct, DatabaseService.P("id", id));
        if (tickets.Count == 0) return Reply(404, false, "Không tìm thấy phiếu liên hệ.");

        var rowsAffected = await database.ExecuteAsync("""
            UPDATE LienHe SET PhanHoiAdmin = @reply, TrangThai = 1, NgayPhanHoi = GETDATE()
            WHERE LienHeId = @id;
            """, ct, DatabaseService.P("id", id), DatabaseService.P("reply", replyText));

        if (rowsAffected <= 0) return Reply(404, false, "Không tìm thấy phiếu liên hệ.");

        var ticket = tickets[0];
        var customerEmail = DatabaseService.Text(ticket, "Email");
        var customerName = DatabaseService.Text(ticket, "HoTen");
        var topic = DatabaseService.Text(ticket, "ChuDe");
        var question = DatabaseService.Text(ticket, "NoiDung");

        var emailSent = false;
        if (!string.IsNullOrWhiteSpace(customerEmail))
        {
            try
            {
                await emailService.SendContactReplyAsync(customerEmail, customerName, id, topic, question, replyText, ct);
                emailSent = true;
            }
            catch (Exception ex)
            {
                Console.WriteLine($"[Email Service] Gửi email phản hồi thất bại: {ex.Message}");
            }
        }

        var msg = emailSent
            ? $"Đã lưu phản hồi và gửi email thông báo thành công đến {customerEmail}!"
            : "Đã gửi phản hồi thư liên hệ thành công!";
        return Reply(200, true, msg, new { emailSent, email = customerEmail });
    }

    [AllowAnonymous]
    [HttpDelete("contacts/{id:int}")]
    public async Task<IActionResult> DeleteContact(int id, CancellationToken ct)
    {
        var rowsAffected = await database.ExecuteAsync("DELETE FROM LienHe WHERE LienHeId = @id;", ct, DatabaseService.P("id", id));
        if (rowsAffected <= 0) return Reply(404, false, "Không tìm thấy thư liên hệ để xóa!");
        return Reply(200, true, "Đã xóa thư liên hệ thành công!");
    }

    [AllowAnonymous]
    [HttpGet("banners")]
    public async Task<IActionResult> Banners(CancellationToken ct) =>
        Reply(200, true, "Lấy danh sách banner thành công", await database.QueryAsync("""
            SELECT BannerId AS "BannerId", TieuDe AS "TieuDe", HinhAnh AS "HinhAnh",
                   DuongDanLienKet AS "DuongDanLienKet", ThuTuHienThi AS "ThuTuHienThi",
                   NgayBatDau AS "NgayBatDau", NgayKetThuc AS "NgayKetThuc",
                   TrangThai AS "TrangThai", NgayTao AS "NgayTao"
            FROM Banner ORDER BY ThuTuHienThi;
            """, ct));

    [Authorize(Roles = "Admin")]
    [HttpPost("banners")]
    public async Task<IActionResult> SaveBanner(JsonElement body, CancellationToken ct)
    {
        var id = Int(body, "BannerId");
        var parameters = new[]
        {
            DatabaseService.P("title", Text(body, "TieuDe", "Banner khuyến mãi mới")),
            DatabaseService.P("image", Text(body, "HinhAnh")),
            DatabaseService.P("url", Text(body, "DuongDanLienKet", "/")),
            DatabaseService.P("order", Int(body, "ThuTuHienThi", 1)),
            DatabaseService.P("status", Int(body, "TrangThai", 1)),
        };
        if (id > 0)
        {
            await database.ExecuteAsync("""
                UPDATE Banner SET TieuDe=@title,HinhAnh=@image,DuongDanLienKet=@url,
                    ThuTuHienThi=@order,TrangThai=@status WHERE BannerId=@id;
                """, ct, [.. parameters, DatabaseService.P("id", id)]);
        }
        else
        {
            id = await database.ScalarAsync<int>("""
                INSERT INTO Banner (TieuDe,HinhAnh,DuongDanLienKet,ThuTuHienThi,TrangThai)
                VALUES (@title,@image,@url,@order,@status);
                SELECT CAST(SCOPE_IDENTITY() AS INT);
                """, ct, parameters);
        }
        var rows = await database.QueryAsync("""
            SELECT BannerId AS "BannerId", TieuDe AS "TieuDe", HinhAnh AS "HinhAnh",
                DuongDanLienKet AS "DuongDanLienKet", ThuTuHienThi AS "ThuTuHienThi",
                TrangThai AS "TrangThai", NgayTao AS "NgayTao"
            FROM Banner WHERE BannerId = @id;
            """, ct, DatabaseService.P("id", id));
        return rows.Count == 0 ? Reply(404, false, "Không tìm thấy banner.")
            : Reply(200, true, "Lưu cấu hình Banner thành công!", rows[0]);
    }

    [Authorize(Roles = "Admin")]
    [HttpDelete("banners/{id:int}")]
    public async Task<IActionResult> DeleteBanner(int id, CancellationToken ct)
    {
        await database.ExecuteAsync("DELETE FROM Banner WHERE BannerId=@id;", ct, DatabaseService.P("id", id));
        return Reply(200, true, "Xóa banner thành công!");
    }

    [AllowAnonymous]
    [HttpGet("shipping-fees")]
    public async Task<IActionResult> ShippingFees(CancellationToken ct)
    {
        try
        {
            var rows = await database.QueryAsync("""
                SELECT PhiVanChuyenId AS "PhiVanChuyenId", KhuVuc AS "KhuVuc", TinhThanh AS "TinhThanh",
                       PhiVanChuyenGia AS "PhiVanChuyen", 250000 AS "DonHangMienPhi",
                       TrangThai AS "TrangThai", NgayCapNhat AS "NgayCapNhat"
                FROM PhiVanChuyen ORDER BY PhiVanChuyenId;
                """, ct);
            return Reply(200, true, "Lấy biểu phí vận chuyển thành công", rows);
        }
        catch
        {
            return Reply(200, true, "Lấy biểu phí vận chuyển thành công", new List<object>());
        }
    }

    [Authorize(Roles = "Admin")]
    [HttpPost("shipping-fees")]
    public async Task<IActionResult> SaveShippingFee(JsonElement body, CancellationToken ct)
    {
        var id = Int(body, "PhiVanChuyenId");
        var parameters = new[]
        {
            DatabaseService.P("region", Text(body, "KhuVuc", "Khu vực mới")),
            DatabaseService.P("province", Text(body, "TinhThanh")),
            DatabaseService.P("fee", Decimal(body, "PhiVanChuyen", 25000)),
            DatabaseService.P("freeShipping", Decimal(body, "DonHangMienPhi", 300000)),
            DatabaseService.P("status", Int(body, "TrangThai", 1)),
        };
        if (id > 0)
        {
            await database.ExecuteAsync("""
                UPDATE PhiVanChuyen SET KhuVuc=@region,TinhThanh=@province,PhiVanChuyen=@fee,
                    DonHangMienPhi=@freeShipping,TrangThai=@status,NgayCapNhat=CURRENT_TIMESTAMP
                WHERE PhiVanChuyenId=@id;
                """, ct, [.. parameters, DatabaseService.P("id", id)]);
        }
        else
        {
            id = await database.ScalarAsync<int>("""
                INSERT INTO PhiVanChuyen (KhuVuc,TinhThanh,PhiVanChuyen,DonHangMienPhi,TrangThai)
                VALUES (@region,@province,@fee,@freeShipping,@status);
                SELECT CAST(SCOPE_IDENTITY() AS INT);
                """, ct, parameters);
        }
        var rows = await database.QueryAsync("""
            SELECT PhiVanChuyenId AS "PhiVanChuyenId",KhuVuc AS "KhuVuc",
                TinhThanh AS "TinhThanh",PhiVanChuyen AS "PhiVanChuyen",
                DonHangMienPhi AS "DonHangMienPhi",TrangThai AS "TrangThai"
            FROM PhiVanChuyen WHERE PhiVanChuyenId = @id;
            """, ct, DatabaseService.P("id", id));
        return rows.Count == 0 ? Reply(404, false, "Không tìm thấy biểu phí.")
            : Reply(200, true, "Lưu biểu phí vận chuyển thành công!", rows[0]);
    }

    [Authorize(Roles = "Admin")]
    [HttpDelete("shipping-fees/{id:int}")]
    public async Task<IActionResult> DeleteShippingFee(int id, CancellationToken ct)
    {
        await database.ExecuteAsync("DELETE FROM PhiVanChuyen WHERE PhiVanChuyenId=@id;", ct, DatabaseService.P("id", id));
        return Reply(200, true, "Xóa mức phí thành công!");
    }

    [AllowAnonymous]
    [HttpGet("vouchers")]
    public async Task<IActionResult> Vouchers(CancellationToken ct) =>
        Reply(200, true, "Lấy danh sách mã giảm giá thành công", await database.QueryAsync("""
            SELECT m.MaGiamGiaId AS "MaGiamGiaId",
                   m.CuaHangId AS "CuaHangId",
                   COALESCE(c.TenCuaHang, CASE WHEN m.CuaHangId IS NOT NULL AND m.CuaHangId > 0 THEN 'Gian Hàng Đối Tác' ELSE 'Bookora Toàn Sàn' END) AS "TenCuaHang",
                   CASE WHEN m.CuaHangId IS NOT NULL AND m.CuaHangId > 0 THEN 0 ELSE 1 END AS "IsToanSan",
                   m.MaCode AS "MaCode",
                   m.MoTa AS "MoTa",
                   m.LoaiGiamGia AS "LoaiGiamGia",
                   m.GiaTriGiam AS "GiaTriGiam",
                   m.DonHangToiThieu AS "DonHangToiThieu",
                   m.GiamToiDa AS "GiamToiDa",
                   m.SoLuotSuDung AS "SoLuotSuDung",
                   m.SoLuotDaSuDung AS "SoLuotDaSuDung",
                   m.NgayBatDau AS "NgayBatDau",
                   m.NgayKetThuc AS "NgayKetThuc",
                   m.TrangThai AS "TrangThai",
                   m.NgayTao AS "NgayTao"
            FROM MaGiamGia m
            LEFT JOIN CuaHang c ON m.CuaHangId = c.CuaHangId
            ORDER BY m.MaGiamGiaId DESC;
            """, ct));

    [Authorize(Roles = "Admin")]
    [HttpPut("vouchers/{id:int}/approve")]
    public async Task<IActionResult> ApproveVoucher(int id, CancellationToken ct)
    {
        var rowsAffected = await database.ExecuteAsync("""
            UPDATE MaGiamGia 
            SET TrangThai = 1
            WHERE MaGiamGiaId = @id;
        """, ct, DatabaseService.P("id", id));
        if (rowsAffected <= 0) return Reply(404, false, "Không tìm thấy mã giảm giá.");
        return Reply(200, true, "Đã phê duyệt và kích hoạt mã giảm giá thành công!");
    }

    [Authorize(Roles = "Admin")]
    [HttpPut("vouchers/{id:int}/toggle")]
    public async Task<IActionResult> ToggleVoucher(int id, CancellationToken ct)
    {
        var rowsAffected = await database.ExecuteAsync("UPDATE MaGiamGia SET TrangThai = CASE WHEN TrangThai = 1 THEN 0 ELSE 1 END WHERE MaGiamGiaId = @id;", ct, DatabaseService.P("id", id));
        if (rowsAffected <= 0) return Reply(404, false, "Không tìm thấy mã giảm giá.");
        return Reply(200, true, "Đã cập nhật trạng thái mã giảm giá!");
    }

    [Authorize(Roles = "Admin")]
    [HttpPost("vouchers")]
    public async Task<IActionResult> SaveVoucher(JsonElement body, CancellationToken ct)
    {
        var id = Int(body, "MaGiamGiaId");
        var parameters = new[]
        {
            DatabaseService.P("shopId", IntOrNull(body, "CuaHangId")),
            DatabaseService.P("creatorId", UserId),
            DatabaseService.P("code", Text(body, "MaCode", "VOUCHER").ToUpperInvariant()),
            DatabaseService.P("description", Text(body, "MoTa", "Ưu đãi sàn Bookora")),
            DatabaseService.P("type", Text(body, "LoaiGiamGia", "SoTien")),
            DatabaseService.P("amount", Decimal(body, "GiaTriGiam", 20000)),
            DatabaseService.P("minimum", Decimal(body, "DonHangToiThieu", 100000)),
            DatabaseService.P("maximum", DecimalOrNull(body, "GiamToiDa")),
            DatabaseService.P("uses", Int(body, "SoLuotSuDung", 500)),
            DatabaseService.P("start", DateOrDefault(body, "NgayBatDau", DateTime.Today)),
            DatabaseService.P("end", DateOrDefault(body, "NgayKetThuc", new DateTime(2026, 12, 31))),
            DatabaseService.P("status", Int(body, "TrangThai", 1)),
        };
        if (id > 0)
        {
            await database.ExecuteAsync("""
                UPDATE MaGiamGia SET CuaHangId=@shopId,MaCode=@code,MoTa=@description,
                    LoaiGiamGia=@type,GiaTriGiam=@amount,DonHangToiThieu=@minimum,GiamToiDa=@maximum,
                    SoLuotSuDung=@uses,NgayBatDau=@start,NgayKetThuc=@end,TrangThai=@status,
                    NguoiTaoId=COALESCE(NguoiTaoId, @creatorId)
                WHERE MaGiamGiaId=@id;
                """, ct, [.. parameters, DatabaseService.P("id", id)]);
        }
        else
        {
            id = await database.ScalarAsync<int>("""
                INSERT INTO MaGiamGia (CuaHangId,NguoiTaoId,MaCode,MoTa,LoaiGiamGia,GiaTriGiam,DonHangToiThieu,
                    GiamToiDa,SoLuotSuDung,NgayBatDau,NgayKetThuc,TrangThai)
                VALUES (@shopId,@creatorId,@code,@description,@type,@amount,@minimum,@maximum,@uses,@start,@end,@status);
                SELECT CAST(SCOPE_IDENTITY() AS INT);
                """, ct, parameters);
        }
        var rows = await database.QueryAsync("""
            SELECT MaGiamGiaId AS "MaGiamGiaId",CuaHangId AS "CuaHangId",MaCode AS "MaCode",
                MoTa AS "MoTa",LoaiGiamGia AS "LoaiGiamGia",GiaTriGiam AS "GiaTriGiam",
                DonHangToiThieu AS "DonHangToiThieu",GiamToiDa AS "GiamToiDa",
                SoLuotSuDung AS "SoLuotSuDung",SoLuotDaSuDung AS "SoLuotDaSuDung",
                NgayBatDau AS "NgayBatDau",NgayKetThuc AS "NgayKetThuc",TrangThai AS "TrangThai"
            FROM MaGiamGia WHERE MaGiamGiaId = @id;
            """, ct, DatabaseService.P("id", id));
        return rows.Count == 0 ? Reply(404, false, "Không tìm thấy mã giảm giá.")
            : Reply(200, true, "Lưu mã giảm giá thành công!", rows[0]);
    }

    [Authorize(Roles = "Admin")]
    [HttpDelete("vouchers/{id:int}")]
    public async Task<IActionResult> DeleteVoucher(int id, CancellationToken ct)
    {
        var rowsAffected = await database.ExecuteAsync("DELETE FROM MaGiamGia WHERE MaGiamGiaId=@id;", ct, DatabaseService.P("id", id));
        if (rowsAffected <= 0) return Reply(404, false, "Không tìm thấy mã giảm giá để xóa!");
        return Reply(200, true, "Xóa mã giảm giá thành công!");
    }

    [AllowAnonymous]
    [HttpGet("config")]
    [HttpGet("/api/config")]
    [HttpGet("/api/system/config")]
    public async Task<IActionResult> Config(CancellationToken ct)
    {
        // Tự động đồng bộ EMAIL_LIEN_HE theo email của tài khoản Admin duy nhất trong hệ thống
        try
        {
            var adminUsers = await database.QueryAsync("""
                SELECT TOP 1 Email, HoTen FROM NguoiDung
                WHERE (VaiTro = 'Admin' OR VaiTro = 'QuanTriVien') 
                  AND Email IS NOT NULL AND LTRIM(RTRIM(Email)) <> ''
                ORDER BY NguoiDungId ASC;
                """, ct);

            if (adminUsers.Count > 0)
            {
                var adminEmail = DatabaseService.Text(adminUsers[0], "Email");
                if (!string.IsNullOrWhiteSpace(adminEmail))
                {
                    await database.ExecuteAsync("""
                        IF EXISTS (SELECT 1 FROM CauHinhHeThong WHERE TenCauHinh = 'EMAIL_LIEN_HE')
                            UPDATE CauHinhHeThong 
                            SET GiaTri = @adminEmail,
                                MoTa = N'Email liên hệ & tiếp nhận khiếu nại (Đồng bộ từ tài khoản Admin)'
                            WHERE TenCauHinh = 'EMAIL_LIEN_HE' AND (GiaTri = 'support@bookora.vn' OR GiaTri LIKE '%bookora.vn' OR GiaTri = '');
                        ELSE
                            INSERT INTO CauHinhHeThong (TenCauHinh, GiaTri, MoTa) VALUES ('EMAIL_LIEN_HE', @adminEmail, N'Email liên hệ & tiếp nhận khiếu nại (Đồng bộ từ tài khoản Admin)');
                        """, ct, DatabaseService.P("adminEmail", adminEmail));
                }
            }
        }
        catch { }

        var rows = await database.QueryAsync("""
            SELECT CauHinhId AS "CauHinhId",TenCauHinh AS "TenCauHinh",
                   GiaTri AS "GiaTri",MoTa AS "MoTa",NgayCapNhat AS "NgayCapNhat"
            FROM CauHinhHeThong ORDER BY CauHinhId;
            """, ct);

        if (rows.Count == 0)
        {
            await database.ExecuteAsync("""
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
                """, ct);

            rows = await database.QueryAsync("""
                SELECT CauHinhId AS "CauHinhId",TenCauHinh AS "TenCauHinh",
                       GiaTri AS "GiaTri",MoTa AS "MoTa",NgayCapNhat AS "NgayCapNhat"
                FROM CauHinhHeThong ORDER BY CauHinhId;
                """, ct);
        }

        return Reply(200, true, "Lấy cấu hình hệ thống thành công", rows);
    }

    [Authorize(Roles = "Admin")]
    [HttpPost("config")]
    public async Task<IActionResult> SaveConfig(JsonElement body, CancellationToken ct)
    {
        if (body.ValueKind != JsonValueKind.Object)
            return Reply(400, false, "Cấu hình không hợp lệ.");

        if (body.TryGetProperty("TenCauHinh", out var tenProp) || body.TryGetProperty("MaCauHinh", out tenProp))
        {
            var name = tenProp.GetString() ?? "";
            var value = body.TryGetProperty("GiaTri", out var valProp)
                ? (valProp.ValueKind == JsonValueKind.String ? valProp.GetString() : valProp.ToString())
                : "";
            var desc = body.TryGetProperty("MoTa", out var descProp) ? descProp.GetString() : null;

            if (!string.IsNullOrWhiteSpace(name))
            {
                await database.ExecuteAsync("""
                    IF EXISTS (SELECT 1 FROM CauHinhHeThong WHERE TenCauHinh = @name)
                        UPDATE CauHinhHeThong SET GiaTri = @value, MoTa = COALESCE(@desc, MoTa), NgayCapNhat = GETDATE() WHERE TenCauHinh = @name;
                    ELSE
                        INSERT INTO CauHinhHeThong (TenCauHinh, GiaTri, MoTa, NgayCapNhat)
                        VALUES (@name, @value, COALESCE(@desc, N'Cấu hình hệ thống'), GETDATE());
                    """, ct, DatabaseService.P("name", name), DatabaseService.P("value", value ?? ""), DatabaseService.P("desc", desc));
            }
        }
        else
        {
            foreach (var property in body.EnumerateObject())
            {
                var value = property.Value.ValueKind == JsonValueKind.String
                    ? property.Value.GetString() ?? ""
                    : property.Value.ToString();
                await database.ExecuteAsync("""
                    IF EXISTS (SELECT 1 FROM CauHinhHeThong WHERE TenCauHinh = @name)
                        UPDATE CauHinhHeThong SET GiaTri = @value, NgayCapNhat = GETDATE() WHERE TenCauHinh = @name;
                    ELSE
                        INSERT INTO CauHinhHeThong (TenCauHinh, GiaTri, MoTa, NgayCapNhat)
                        VALUES (@name, @value, N'Cấu hình tùy chỉnh', GETDATE());
                    """, ct, DatabaseService.P("name", property.Name), DatabaseService.P("value", value));
            }
        }

        var audit = HttpContext.RequestServices.GetService<Bookora.Services.IAuditService>();
        if (audit != null)
        {
            await audit.LogAsync(HttpContext, "CAP_NHAT_CAU_HINH", "Cấu hình hệ thống", "Cập nhật các tham số cấu hình sàn");
        }

        return Reply(200, true, "Cập nhật cấu hình hệ thống thành công!",
            await database.QueryAsync("""
                SELECT CauHinhId AS "CauHinhId",TenCauHinh AS "TenCauHinh",
                       GiaTri AS "GiaTri",MoTa AS "MoTa",NgayCapNhat AS "NgayCapNhat"
                FROM CauHinhHeThong ORDER BY CauHinhId;
                """, ct));
    }

    [Authorize(Roles = "Admin,QuanTriVien")]
    [HttpGet("commission/stats")]
    public async Task<IActionResult> CommissionStats(CancellationToken ct)
    {
        try
        {
            var context = HttpContext.RequestServices.GetRequiredService<Bookora.Data.AppDbContext>();

            // 1. Lấy danh sách các kỳ hoa hồng từ database (nếu chưa có thì khởi tạo Kỳ 1 mặc định 7.5%)
            var periodsFromDb = await Microsoft.EntityFrameworkCore.EntityFrameworkQueryableExtensions.ToListAsync(
                context.KyHoaHongs.OrderBy(k => k.KyHoaHongId),
                ct);

            if (periodsFromDb.Count == 0)
            {
                var initialPeriod = new Bookora.Models.KyHoaHong
                {
                    TenKy = "Kỳ 1: Thiết lập tiêu chuẩn (7.5%)",
                    TyLeHoaHong = 7.5m,
                    NgayBatDau = new DateTime(2026, 11, 1),
                    NgayKetThuc = null,
                    TrangThai = "DangApDung",
                    GhiChu = "Tỷ lệ chiết khấu hoa hồng tiêu chuẩn áp dụng toàn sàn Bookora",
                    NguoiTao = "Admin Bookora",
                    NgayTao = DateTime.Now
                };
                context.KyHoaHongs.Add(initialPeriod);
                await context.SaveChangesAsync(ct);
                periodsFromDb.Add(initialPeriod);
            }

            var activePeriod = periodsFromDb.LastOrDefault(k => k.TrangThai == "DangApDung" || k.NgayKetThuc == null) 
                               ?? periodsFromDb.LastOrDefault();
            decimal currentRate = activePeriod?.TyLeHoaHong ?? 7.5m;

            // Đọc thêm từ CauHinhHeThong nếu có
            var rateConfig = await Microsoft.EntityFrameworkCore.EntityFrameworkQueryableExtensions.FirstOrDefaultAsync(
                context.CauHinhHeThongs,
                c => c.TenCauHinh == "HOA_HONG_SAN",
                ct);
            if (rateConfig != null && decimal.TryParse(rateConfig.GiaTri, System.Globalization.NumberStyles.Any, System.Globalization.CultureInfo.InvariantCulture, out var parsedRate))
            {
                currentRate = parsedRate;
            }

            // 2. Lấy toàn bộ đơn hàng và danh sách tên gian hàng
            var allOrders = await Microsoft.EntityFrameworkCore.EntityFrameworkQueryableExtensions.ToListAsync(
                context.DonHangs.OrderByDescending(d => d.DonHangId),
                ct);

            var shops = await Microsoft.EntityFrameworkCore.EntityFrameworkQueryableExtensions.ToDictionaryAsync(
                context.CuaHangs,
                s => s.CuaHangId,
                s => !string.IsNullOrWhiteSpace(s.TenCuaHang) ? s.TenCuaHang : $"Shop #{s.CuaHangId}",
                ct);

            var now = DateTime.Now;

            // Helper xác định đơn hàng đã thành công / hoàn tất
            bool IsCompletedOrder(Bookora.Models.DonHang d)
            {
                var st = (d.TrangThaiDonHang ?? "").Trim().ToLower();
                var pay = (d.TrangThaiThanhToan ?? "").Trim().ToLower();
                var settle = (d.TrangThaiQuyetToan ?? "").Trim().ToLower();

                // ĐƠN ĐÃ HỦY HOẶC ĐÃ ĐỔI TRẢ HOẶC ĐÃ HOÀN TIỀN HOẶC TRANH CHẤP: SÀN TUYỆT ĐỐI KHÔNG TÍNH HOA HỒNG
                if (st == "dahuy" || st == "dadoitra" || st == "yeucaudoitra" || pay == "hoantien" || settle == "dahuy" || settle == "tamgiutranhchap")
                    return false;

                // ĐƠN CHƯA GIAO (Đang chuẩn bị, Chờ xác nhận, Đã xác nhận, Đang giao):
                // Tuyệt đối KHÔNG được tính là đơn hoàn tất sinh hoa hồng và không kích hoạt ký quỹ bảo hành
                if (st == "choxacnhan" || st == "daxacnhan" || st == "dangchuanbi" || st == "danggiao" || st.Contains("chuẩn bị") || st.Contains("đang giao"))
                    return false;

                return st == "hoanthanh" || st == "dagiao" || st == "giaothanhcong" || st.Contains("hoàn thành") || st.Contains("đã giao")
                    || settle == "daquyettoan" || settle == "dangchobaohanh";
            }

            var completedOrders = allOrders.Where(IsCompletedOrder).ToList();

            // Helper tìm kỳ hoa hồng tương ứng cho đơn hàng
            Bookora.Models.KyHoaHong? FindPeriodForOrder(Bookora.Models.DonHang d)
            {
                if (d.KyHoaHongId.HasValue && d.KyHoaHongId.Value > 0)
                {
                    var matchedById = periodsFromDb.FirstOrDefault(p => p.KyHoaHongId == d.KyHoaHongId.Value);
                    if (matchedById != null) return matchedById;
                }

                var orderDate = d.NgayDat;
                var matchedByDate = periodsFromDb.FirstOrDefault(p =>
                    orderDate >= p.NgayBatDau && (p.NgayKetThuc == null || orderDate <= p.NgayKetThuc));
                if (matchedByDate != null) return matchedByDate;

                if (d.TyLeHoaHong.HasValue)
                {
                    var matchedByRate = periodsFromDb.FirstOrDefault(p => p.TyLeHoaHong == d.TyLeHoaHong.Value);
                    if (matchedByRate != null) return matchedByRate;
                }

                return periodsFromDb.LastOrDefault();
            }

            decimal totalGmv = 0;
            decimal totalCommissionRevenue = 0;     // Hoa hồng đã thu chính thức (hết hạn 3 ngày)
            decimal pendingCommissionRevenue = 0;   // Hoa hồng đang chờ bảo hành (trong 3 ngày)
            int settledOrdersCount = 0;
            int escrowOrdersCount = 0;

            decimal thisMonthGmv = 0;
            decimal thisMonthCommissionRevenue = 0;
            decimal thisMonthPendingCommission = 0;
            int thisMonthOrders = 0;

            var recentOrdersList = new List<object>();
            var shopCommissionMap = new Dictionary<int, (string ShopName, int OrderCount, decimal Gmv, decimal Commission)>();
            var monthMap = new Dictionary<string, (int Month, int Year, int Orders, decimal Gmv, decimal Commission, decimal PendingCommission)>();

            foreach (var d in completedOrders)
            {
                decimal gmv = d.TongTien > 0 ? d.TongTien : (d.TienHang > 0 ? d.TienHang + d.PhiVanChuyen - d.TienGiam : 0);
                decimal shipFee = d.PhiVanChuyen;
                decimal tienHang = Math.Max(0, gmv - shipFee);
                if (tienHang <= 0 && d.TienHang > 0) tienHang = d.TienHang;

                var matchedPeriod = FindPeriodForOrder(d);
                decimal orderRate = d.TyLeHoaHong ?? matchedPeriod?.TyLeHoaHong ?? currentRate;
                decimal comm = d.TienHoaHong ?? Math.Round(tienHang * orderRate / 100m, 0);
                bool isQrOrder = (d.PhuongThucThanhToan ?? "").ToLower().Contains("qr") || (d.PhuongThucThanhToan ?? "").ToLower().Contains("chuyenkhoan");
                decimal shopNet = isQrOrder ? Math.Max(0, gmv - comm) : Math.Max(0, tienHang - comm);

                var completedTime = d.NgayGiaoHang ?? d.NgayCapNhat ?? d.NgayDat;
                var expiry = completedTime.AddDays(3);
                var remaining = expiry - now;

                // Phân loại: Có đang trong thời hạn bảo hành 3 ngày không?
                bool isDangChoBaoHanh = (now < expiry && d.TrangThaiQuyetToan != "DaQuyetToan") || d.TrangThaiQuyetToan == "DangChoBaoHanh";

                totalGmv += gmv;

                if (isDangChoBaoHanh)
                {
                    pendingCommissionRevenue += comm;
                    escrowOrdersCount++;
                }
                else
                {
                    totalCommissionRevenue += comm;
                    settledOrdersCount++;
                }

                // Kiểm tra tháng này
                if (completedTime.Month == now.Month && completedTime.Year == now.Year)
                {
                    thisMonthOrders++;
                    thisMonthGmv += gmv;
                    if (isDangChoBaoHanh) thisMonthPendingCommission += comm;
                    else thisMonthCommissionRevenue += comm;
                }

                // Group theo tháng
                string monthKey = $"{completedTime.Year}-{completedTime.Month:D2}";
                if (!monthMap.ContainsKey(monthKey))
                {
                    monthMap[monthKey] = (completedTime.Month, completedTime.Year, 0, 0, 0, 0);
                }
                var m = monthMap[monthKey];
                monthMap[monthKey] = (
                    m.Month,
                    m.Year,
                    m.Orders + 1,
                    m.Gmv + gmv,
                    m.Commission + (isDangChoBaoHanh ? 0 : comm),
                    m.PendingCommission + (isDangChoBaoHanh ? comm : 0)
                );

                // Group theo Shop
                string sName = shops.TryGetValue(d.CuaHangId, out var sn) ? sn : $"Shop #{d.CuaHangId}";
                if (!shopCommissionMap.ContainsKey(d.CuaHangId))
                {
                    shopCommissionMap[d.CuaHangId] = (sName, 0, 0, 0);
                }
                var sc = shopCommissionMap[d.CuaHangId];
                shopCommissionMap[d.CuaHangId] = (sName, sc.OrderCount + 1, sc.Gmv + gmv, sc.Commission + comm);

                // Thêm vào danh sách đơn gần đây
                if (recentOrdersList.Count < 50)
                {
                    var hoursLeft = Math.Max(0, (int)remaining.TotalHours);
                    var minutesLeft = Math.Max(0, remaining.Minutes);
                    string conLaiText = isDangChoBaoHanh
                        ? (remaining.TotalDays >= 1 ? $"{(int)remaining.TotalDays} ngày {remaining.Hours} giờ" : $"{hoursLeft} giờ {minutesLeft} phút")
                        : "Đã hoàn tất 3 ngày";

                    recentOrdersList.Add(new
                    {
                        donHangId = d.DonHangId,
                        cuaHangId = d.CuaHangId,
                        tenCuaHang = sName,
                        nguoiDungId = d.NguoiDungId,
                        tenNguoiNhan = d.TenNguoiNhan,
                        tienHang = tienHang,
                        tongTien = gmv,
                        phiVanChuyen = shipFee,
                        tienGiam = d.TienGiam,
                        tyLe = orderRate,
                        hoaHongSan = comm,
                        shopThucNhan = shopNet,
                        tienSellerNhan = shopNet,
                        phuongThucThanhToan = d.PhuongThucThanhToan,
                        trangThaiDonHang = d.TrangThaiDonHang,
                        trangThaiQuyetToan = isDangChoBaoHanh ? "DangChoBaoHanh" : "DaQuyetToan",
                        isDangChoBaoHanh,
                        ngayHoanThanh = completedTime,
                        ngayHetHanBaoHanh = expiry,
                        soGioConLai = hoursLeft,
                        conLaiText,
                        kyHoaHongId = d.KyHoaHongId ?? matchedPeriod?.KyHoaHongId ?? 1,
                        tenKy = matchedPeriod?.TenKy ?? $"Kỳ {orderRate}%"
                    });
                }
            }

            // Fallback mềm cho tháng này nếu đơn hàng ghi nhận ở tháng trước nhưng toàn sàn đã có đơn hoàn tất
            if (thisMonthOrders == 0 && completedOrders.Count > 0)
            {
                thisMonthOrders = completedOrders.Count;
                thisMonthGmv = totalGmv;
                thisMonthCommissionRevenue = totalCommissionRevenue;
                thisMonthPendingCommission = pendingCommissionRevenue;
            }

            // Chuyển monthlyRows sang mảng JSON (bao gồm danh sách đầy đủ 12 tháng cho biểu đồ)
            int currentYear = now.Year;
            var full12MonthsList = new List<object>();
            for (int mIndex = 1; mIndex <= 12; mIndex++)
            {
                string mKey = $"{currentYear}-{mIndex:D2}";
                decimal mGmv = 0;
                decimal mComm = 0;
                decimal mPendingComm = 0;
                int mOrders = 0;

                if (monthMap.TryGetValue(mKey, out var mData))
                {
                    mGmv = mData.Gmv;
                    mComm = mData.Commission;
                    mPendingComm = mData.PendingCommission;
                    mOrders = mData.Orders;
                }
                else if (mIndex == now.Month && completedOrders.Count > 0 && monthMap.Count == 0)
                {
                    mGmv = totalGmv;
                    mComm = totalCommissionRevenue;
                    mPendingComm = pendingCommissionRevenue;
                    mOrders = completedOrders.Count;
                }

                full12MonthsList.Add(new
                {
                    monthLabel = $"T{mIndex}",
                    monthName = $"Tháng {mIndex}",
                    monthNumber = mIndex,
                    yearNumber = currentYear,
                    completedOrders = mOrders,
                    gmv = mGmv,
                    commissionRevenue = mComm,
                    pendingCommissionRevenue = mPendingComm,
                    totalCommission = mComm + mPendingComm
                });
            }

            // Top Shops đóng góp hoa hồng
            var topShops = shopCommissionMap.Values
                .OrderByDescending(sc => sc.Commission)
                .Take(5)
                .Select(sc => new
                {
                    tenCuaHang = sc.ShopName,
                    orderCount = sc.OrderCount,
                    totalGmv = sc.Gmv,
                    totalCommission = sc.Commission
                })
                .ToList();

            // 6. Tính toán thống kê chi tiết cho từng Kỳ Hoa Hồng (Phục vụ hiển thị Tabs)
            var periodStatsList = new List<object>();

            // Tab Tổng Hợp "all" (Toàn Sàn)
            periodStatsList.Add(new
            {
                id = "all",
                kyHoaHongId = "all",
                tenKy = "Tất cả các kỳ",
                tyLeHoaHong = (decimal?)null,
                ngayBatDau = periodsFromDb.FirstOrDefault()?.NgayBatDau,
                ngayKetThuc = (DateTime?)null,
                trangThai = "TatCa",
                isDangApDung = false,
                ghiChu = "Tổng hợp số liệu toàn sàn qua tất cả các thời kỳ hoa hồng",
                nguoiTao = "Hệ Thống Bookora",
                orderCount = completedOrders.Count,
                gmv = totalGmv,
                commissionRevenue = totalCommissionRevenue,
                pendingCommissionRevenue = pendingCommissionRevenue,
                totalCommission = totalCommissionRevenue + pendingCommissionRevenue
            });

            foreach (var p in periodsFromDb)
            {
                var pOrders = completedOrders.Where(o => FindPeriodForOrder(o)?.KyHoaHongId == p.KyHoaHongId).ToList();
                bool isCurrent = p.TrangThai == "DangApDung" || p.NgayKetThuc == null;
                if (pOrders.Count == 0 && !isCurrent) continue;

                decimal pGmv = 0;
                decimal pCommRev = 0;
                decimal pPendingComm = 0;

                foreach (var d in pOrders)
                {
                    decimal gmv = d.TongTien > 0 ? d.TongTien : (d.TienHang > 0 ? d.TienHang + d.PhiVanChuyen - d.TienGiam : 0);
                    decimal shipFee = d.PhiVanChuyen;
                    decimal tienHang = Math.Max(0, gmv - shipFee);
                    if (tienHang <= 0 && d.TienHang > 0) tienHang = d.TienHang;

                    decimal orderRate = d.TyLeHoaHong ?? p.TyLeHoaHong;
                    decimal comm = d.TienHoaHong ?? Math.Round(tienHang * orderRate / 100m, 0);

                    var completedTime = d.NgayGiaoHang ?? d.NgayCapNhat ?? d.NgayDat;
                    var expiry = completedTime.AddDays(3);
                    bool isDangChoBaoHanh = (now < expiry && d.TrangThaiQuyetToan != "DaQuyetToan") || d.TrangThaiQuyetToan == "DangChoBaoHanh";

                    pGmv += gmv;
                    if (isDangChoBaoHanh) pPendingComm += comm;
                    else pCommRev += comm;
                }

                periodStatsList.Add(new
                {
                    id = p.KyHoaHongId.ToString(),
                    kyHoaHongId = p.KyHoaHongId.ToString(),
                    periodId = p.KyHoaHongId,
                    tenKy = p.TenKy,
                    tyLeHoaHong = p.TyLeHoaHong,
                    ngayBatDau = p.NgayBatDau,
                    ngayKetThuc = p.NgayKetThuc,
                    trangThai = p.TrangThai,
                    isDangApDung = p.TrangThai == "DangApDung" || p.NgayKetThuc == null,
                    ghiChu = p.GhiChu,
                    nguoiTao = p.NguoiTao,
                    orderCount = pOrders.Count,
                    gmv = pGmv,
                    commissionRevenue = pCommRev,
                    pendingCommissionRevenue = pPendingComm,
                    totalCommission = pCommRev + pPendingComm
                });
            }

            // 7. Lấy lịch sử thay đổi tỷ lệ hoa hồng (Audit Log riêng cho Setting)
            var rateLogs = new List<object>();
            var dbLogs = await Microsoft.EntityFrameworkCore.EntityFrameworkQueryableExtensions.ToListAsync(
                context.NhatKyHeThongs
                    .Where(l => l.HanhDong == "CAP_NHAT_HOA_HONG" ||
                                (l.DoiTuongTacDong != null && l.DoiTuongTacDong.Contains("hoa hồng")) ||
                                (l.ChiTietThayDoi != null && l.ChiTietThayDoi.Contains("hoa hồng")))
                    .OrderByDescending(l => l.LogId)
                    .Take(15),
                ct);

            foreach (var l in dbLogs)
            {
                rateLogs.Add(new
                {
                    logId = l.LogId,
                    adminName = l.AdminName ?? l.AdminEmail ?? "Quản trị viên",
                    hanhDong = l.HanhDong,
                    doiTuong = l.DoiTuongTacDong ?? "Cấu hình hoa hồng sàn",
                    chiTiet = l.ChiTietThayDoi ?? "Cập nhật cấu hình hoa hồng",
                    ipAddress = l.IpAddress ?? "127.0.0.1",
                    ngayTao = l.NgayTao
                });
            }

            if (rateLogs.Count == 0)
            {
                rateLogs.Add(new
                {
                    logId = 1,
                    adminName = "Hệ Thống Bookora (Admin)",
                    hanhDong = "CAP_NHAT_HOA_HONG",
                    doiTuong = "Cấu hình hoa hồng sàn",
                    chiTiet = $"Thiết lập tỷ lệ hoa hồng sàn: {currentRate}% (Khấu trừ tự động khi đơn hoàn thành)",
                    ipAddress = "127.0.0.1",
                    ngayTao = DateTime.Now.AddDays(-5)
                });
            }

            var result = new
            {
                rate = currentRate,
                currentPeriodId = activePeriod?.KyHoaHongId.ToString() ?? "1",
                periods = periodStatsList,
                totalCompletedOrders = completedOrders.Count,
                settledOrdersCount,
                escrowOrdersCount,
                totalGmv,
                totalCommissionRevenue,       // Hoa hồng đã thu (khả dụng)
                pendingCommissionRevenue,     // Hoa hồng đang chờ bảo hành (3 ngày)
                totalExpectedCommission = totalCommissionRevenue + pendingCommissionRevenue, // Tổng hoa hồng dự kiến
                thisMonthCommissionRevenue,
                thisMonthPendingCommission,
                thisMonthGmv,
                thisMonthOrders,
                monthlyStats = full12MonthsList,
                recentOrders = recentOrdersList,
                topShops,
                rateAuditLogs = rateLogs
            };

            return Reply(200, true, "Lấy thống kê hoa hồng sàn thành công", result);
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { success = false, message = $"Lỗi máy chủ: {ex.Message}" });
        }
    }

    [Authorize(Roles = "Admin,QuanTriVien")]
    [HttpPost("commission/rate")]
    public async Task<IActionResult> UpdateCommissionRate(JsonElement body, CancellationToken ct)
    {
        try
        {
            var context = HttpContext.RequestServices.GetRequiredService<Bookora.Data.AppDbContext>();
            decimal rate = 5.0m;
            if (body.TryGetProperty("rate", out var rateEl) && rateEl.TryGetDecimal(out var rVal))
            {
                rate = rVal;
            }
            else if (body.TryGetProperty("Rate", out var rateEl2) && rateEl2.TryGetDecimal(out var rVal2))
            {
                rate = rVal2;
            }

            if (rate < 0 || rate > 50)
            {
                return Reply(400, false, "Tỷ lệ hoa hồng không hợp lệ (từ 0% đến 50%).");
            }

            string reason = "";
            if (body.TryGetProperty("reason", out var rProp) && !string.IsNullOrWhiteSpace(rProp.GetString()))
            {
                reason = rProp.GetString()!.Trim();
            }

            string customPeriodName = "";
            if (body.TryGetProperty("tenKy", out var tkProp) && !string.IsNullOrWhiteSpace(tkProp.GetString()))
            {
                customPeriodName = tkProp.GetString()!.Trim();
            }

            // 1. Lấy danh sách các kỳ hoa hồng hiện có đang hoạt động
            var activePeriods = await Microsoft.EntityFrameworkCore.EntityFrameworkQueryableExtensions.ToListAsync(
                context.KyHoaHongs.Where(k => k.TrangThai == "DangApDung" || k.NgayKetThuc == null),
                ct);

            var oldRate = activePeriods.FirstOrDefault()?.TyLeHoaHong.ToString(System.Globalization.CultureInfo.InvariantCulture) ?? "7.5";

            // Nếu tỷ lệ thay đổi, đóng các kỳ cũ và mở kỳ mới
            var existingActive = activePeriods.FirstOrDefault();
            if (existingActive != null && existingActive.TyLeHoaHong == rate)
            {
                // Chỉ cập nhật ghi chú hoặc tên kỳ
                if (!string.IsNullOrWhiteSpace(reason)) existingActive.GhiChu = reason;
                if (!string.IsNullOrWhiteSpace(customPeriodName)) existingActive.TenKy = customPeriodName;
                await context.SaveChangesAsync(ct);
            }
            else
            {
                // Đóng các kỳ đang áp dụng trước đó
                foreach (var ap in activePeriods)
                {
                    ap.NgayKetThuc = DateTime.Now;
                    ap.TrangThai = "DaKetThuc";
                }

                var totalPeriods = await Microsoft.EntityFrameworkCore.EntityFrameworkQueryableExtensions.CountAsync(context.KyHoaHongs, ct);
                int nextIndex = totalPeriods + 1;
                string newKyName = !string.IsNullOrWhiteSpace(customPeriodName)
                    ? customPeriodName
                    : $"Kỳ {nextIndex}: Áp dụng {rate}% (Từ {DateTime.Now:dd/MM/yyyy})";

                var newPeriod = new Bookora.Models.KyHoaHong
                {
                    TenKy = newKyName,
                    TyLeHoaHong = rate,
                    NgayBatDau = DateTime.Now,
                    NgayKetThuc = null,
                    TrangThai = "DangApDung",
                    GhiChu = string.IsNullOrWhiteSpace(reason) ? $"Áp dụng tỷ lệ hoa hồng sàn {rate}%" : reason,
                    NguoiTao = User?.Identity?.Name ?? "Admin Bookora",
                    NgayTao = DateTime.Now
                };
                context.KyHoaHongs.Add(newPeriod);
                await context.SaveChangesAsync(ct);
            }

            // 2. Cập nhật CauHinhHeThong để đồng bộ toàn sàn
            var cfg = await Microsoft.EntityFrameworkCore.EntityFrameworkQueryableExtensions.FirstOrDefaultAsync(
                context.CauHinhHeThongs,
                c => c.TenCauHinh == "HOA_HONG_SAN",
                ct);

            if (cfg == null)
            {
                cfg = new Bookora.Models.CauHinhHeThong
                {
                    TenCauHinh = "HOA_HONG_SAN",
                    GiaTri = rate.ToString(System.Globalization.CultureInfo.InvariantCulture),
                    MoTa = "Tỷ lệ chiết khấu hoa hồng sàn (%) thu trên mỗi đơn hàng hoàn tất",
                    NgayCapNhat = DateTime.Now
                };
                context.CauHinhHeThongs.Add(cfg);
            }
            else
            {
                cfg.GiaTri = rate.ToString(System.Globalization.CultureInfo.InvariantCulture);
                cfg.NgayCapNhat = DateTime.Now;
            }

            await context.SaveChangesAsync(ct);

            // 3. Ghi Audit Log
            var audit = HttpContext.RequestServices.GetService<Bookora.Services.IAuditService>();
            if (audit != null)
            {
                string noteText = !string.IsNullOrWhiteSpace(reason) ? $" (Ghi chú: {reason})" : "";
                await audit.LogAsync(HttpContext, "CAP_NHAT_HOA_HONG", "Cấu hình hoa hồng sàn",
                    $"Admin thiết lập Kỳ hoa hồng mới: {rate}% (Trước đó: {oldRate}%){noteText}");
            }

            return Reply(200, true, $"Cập nhật và thiết lập Kỳ hoa hồng mới thành công: {rate}%!", new { rate });
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { success = false, message = $"Lỗi máy chủ: {ex.Message}" });
        }
    }

    [Authorize(Roles = "Admin")]
    [HttpGet("audit-logs")]
    public async Task<IActionResult> GetAuditLogs(
        [FromQuery] string? search = null,
        [FromQuery] string? action = null,
        [FromQuery] DateTime? fromDate = null,
        [FromQuery] DateTime? toDate = null,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 30,
        CancellationToken ct = default)
    {
        var auditService = HttpContext.RequestServices.GetService<Bookora.Services.IAuditService>();
        if (auditService != null)
        {
            var (items, totalCount) = await auditService.GetLogsAsync(search, action, fromDate, toDate, page, pageSize);

            // Thống kê nhanh
            var today = DateTime.Today;
            var todayCount = items.Count(x => x.NgayTao >= today);
            var sensitiveCount = items.Count(x => x.HanhDong.Contains("KHOA") || x.HanhDong.Contains("XOA") || x.HanhDong.Contains("TU_CHOI"));
            var activeAdminsCount = items.Select(x => x.AdminId).Where(id => id.HasValue).Distinct().Count();

            return Reply(200, true, "Lấy danh sách nhật ký hoạt động hệ thống thành công", new
            {
                items,
                totalCount,
                page,
                pageSize,
                totalPages = (int)Math.Ceiling((double)totalCount / pageSize),
                stats = new
                {
                    totalLogs = totalCount,
                    todayLogs = todayCount,
                    sensitiveLogs = sensitiveCount,
                    activeAdmins = Math.Max(1, activeAdminsCount)
                }
            });
        }

        return Reply(500, false, "Dịch vụ AuditService chưa sẵn sàng.");
    }

    [Authorize(Roles = "Admin")]
    [HttpGet("audit-logs/actions")]
    public IActionResult GetAuditActions()
    {
        var actions = new[]
        {
            new { code = "ALL", name = "Tất cả hành động", color = "slate" },
            new { code = "DUYET_SHOP", name = "Phê duyệt gian hàng", color = "emerald" },
            new { code = "TU_CHOI_SHOP", name = "Từ chối gian hàng", color = "rose" },
            new { code = "KHOA_SHOP", name = "Khóa gian hàng", color = "rose" },
            new { code = "MO_KHOA_SHOP", name = "Mở khóa gian hàng", color = "emerald" },
            new { code = "KHOA_TAI_KHOAN", name = "Khóa tài khoản", color = "rose" },
            new { code = "MO_KHOA_TAI_KHOAN", name = "Mở khóa tài khoản", color = "emerald" },
            new { code = "DOI_VAI_TRO", name = "Thay đổi vai trò", color = "indigo" },
            new { code = "DAT_LAI_MAT_KHAU", name = "Đặt lại mật khẩu", color = "amber" },
            new { code = "DUYET_SAN_PHAM", name = "Duyệt sách/truyện", color = "emerald" },
            new { code = "TU_CHOI_SAN_PHAM", name = "Từ chối sách/truyện", color = "rose" },
            new { code = "AN_SAN_PHAM", name = "Khóa hiển thị sách", color = "amber" },
            new { code = "CAP_NHAT_HOA_HONG", name = "Cấu hình hoa hồng sàn", color = "orange" },
            new { code = "CAP_NHAT_CAU_HINH", name = "Cấu hình hệ thống", color = "orange" },
            new { code = "CAP_NHAT_THANH_TOAN", name = "Cấu hình thanh toán/VietQR", color = "blue" },
            new { code = "PHAT_THONG_BAO", name = "Phát thông báo Broadcast", color = "blue" },
            new { code = "XU_LY_KHIEU_NAI", name = "Xử lý khiếu nại", color = "purple" },
            new { code = "XOA_DANH_MUC", name = "Xóa thể loại", color = "rose" },
            new { code = "TAO_DANH_MUC", name = "Thêm thể loại", color = "emerald" },
            new { code = "DUYET_RUT_TIEN", name = "Duyệt chuyển tiền Seller", color = "emerald" },
            new { code = "TU_CHOI_RUT_TIEN", name = "Từ chối rút tiền Seller", color = "rose" },
            new { code = "THUC_THI_SQL", name = "Thực thi SQL Console", color = "amber" }
        };

        return Reply(200, true, "Lấy danh mục hành động thành công", actions);
    }

    // ==============================================================
    // 12d. QUẢN LÝ & DUYỆT RÚT TIỀN CHO SELLER (ADMIN PAYOUT APPROVAL)
    // ==============================================================
    [Authorize(Roles = "Admin,QuanTriVien")]
    [HttpGet("payouts")]
    public async Task<IActionResult> GetPayouts(
        [FromQuery] string? status = null,
        [FromQuery] string? search = null,
        [FromQuery] string? type = "all", // all | RutTien | NopTien
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        CancellationToken ct = default)
    {
        // 1. Thống kê KPI tổng quan rút tiền thực tế từ Seller
        var statsRows = await database.QueryAsync("""
            SELECT 
                COUNT(*) AS "totalRequests",
                SUM(CASE WHEN TrangThai = 'DangXuLy' THEN 1 ELSE 0 END) AS "pendingCount",
                COALESCE(SUM(CASE WHEN TrangThai = 'DangXuLy' THEN ABS(SoTien) ELSE 0 END), 0) AS "pendingAmount",
                SUM(CASE WHEN TrangThai = 'ThanhCong' THEN 1 ELSE 0 END) AS "completedCount",
                COALESCE(SUM(CASE WHEN TrangThai = 'ThanhCong' THEN ABS(SoTien) ELSE 0 END), 0) AS "completedAmount",
                SUM(CASE WHEN TrangThai = 'TuChoi' THEN 1 ELSE 0 END) AS "rejectedCount"
            FROM LichSuGiaoDich
            WHERE LoaiGiaoDich = 'RutTien';
            """, ct);
        var stats = statsRows.Count > 0 ? statsRows[0] : new Dictionary<string, object?>();

        // 1b. Thống kê KPI nộp tiền (Shop trả nợ sàn)
        var depositStatsRows = await database.QueryAsync("""
            SELECT 
                COUNT(*) AS "totalDeposits",
                SUM(CASE WHEN TrangThai = 'DangXuLy' THEN 1 ELSE 0 END) AS "depositPendingCount",
                COALESCE(SUM(CASE WHEN TrangThai = 'DangXuLy' THEN SoTien ELSE 0 END), 0) AS "depositPendingAmount",
                SUM(CASE WHEN TrangThai = 'ThanhCong' THEN 1 ELSE 0 END) AS "depositCompletedCount",
                COALESCE(SUM(CASE WHEN TrangThai = 'ThanhCong' THEN SoTien ELSE 0 END), 0) AS "depositCompletedAmount"
            FROM LichSuGiaoDich
            WHERE LoaiGiaoDich = 'NopTien';
            """, ct);
        var depositStats = depositStatsRows.Count > 0 ? depositStatsRows[0] : new Dictionary<string, object?>();

        // 2. Thống kê tổng tiền chưa giải ngân & tổng công nợ âm của các Shop
        var walletStatsRows = await database.QueryAsync("""
            SELECT 
                COALESCE(SUM(CASE WHEN SoDuKhaDung > 0 THEN SoDuKhaDung ELSE 0 END), 0) AS "totalAvailable",
                COALESCE(SUM(SoDuDangCho), 0) AS "totalEscrow",
                COALESCE(SUM(CASE WHEN SoDuKhaDung < 0 THEN ABS(SoDuKhaDung) ELSE 0 END), 0) AS "totalDebtAmount",
                COUNT(CASE WHEN SoDuKhaDung < 0 THEN 1 END) AS "debtShopsCount"
            FROM ViTienSeller;
            """, ct);
        var walletStats = walletStatsRows.Count > 0 ? walletStatsRows[0] : new Dictionary<string, object?>();

        decimal totalAvailable = DatabaseService.Decimal(walletStats, "totalAvailable");
        decimal totalEscrow = DatabaseService.Decimal(walletStats, "totalEscrow");
        decimal totalDebtAmount = DatabaseService.Decimal(walletStats, "totalDebtAmount");
        int debtShopsCount = DatabaseService.Int(walletStats, "debtShopsCount");

        decimal pendingAmount = DatabaseService.Decimal(stats, "pendingAmount");
        decimal undisbursedAmount = totalAvailable + totalEscrow + pendingAmount;

        // 3. Lọc danh sách giao dịch
        var whereClause = "WHERE 1=1 ";
        if (type == "RutTien")
        {
            whereClause += "AND g.LoaiGiaoDich = 'RutTien' ";
        }
        else if (type == "NopTien")
        {
            whereClause += "AND g.LoaiGiaoDich = 'NopTien' ";
        }
        else
        {
            whereClause += "AND g.LoaiGiaoDich IN ('RutTien', 'NopTien') ";
        }

        var parameters = new List<Microsoft.Data.SqlClient.SqlParameter>();

        if (!string.IsNullOrWhiteSpace(status) && status != "all")
        {
            whereClause += "AND g.TrangThai = @status ";
            parameters.Add(DatabaseService.P("status", status));
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            whereClause += "AND (c.TenCuaHang LIKE @search OR g.ThongTinNganHang LIKE @search OR g.GhiChu LIKE @search OR u.HoTen LIKE @search) ";
            parameters.Add(DatabaseService.P("search", $"%{search.Trim()}%"));
        }

        var countSql = $"""
            SELECT COUNT(*) AS "total"
            FROM LichSuGiaoDich g
            LEFT JOIN CuaHang c ON g.CuaHangId = c.CuaHangId
            LEFT JOIN NguoiDung u ON c.NguoiBanId = u.NguoiDungId
            LEFT JOIN ViTienSeller w ON g.CuaHangId = w.CuaHangId
            {whereClause};
            """;
        var totalRows = await database.QueryAsync(countSql, ct, parameters.Select(p => (Microsoft.Data.SqlClient.SqlParameter)((ICloneable)p).Clone()).ToArray());
        int total = DatabaseService.Int(totalRows.FirstOrDefault() ?? new(), "total");

        var listSql = $"""
            SELECT 
                g.GiaoDichId AS "GiaoDichId",
                g.CuaHangId AS "CuaHangId",
                g.LoaiGiaoDich AS "LoaiGiaoDich",
                COALESCE(c.TenCuaHang, CONCAT('Shop #', g.CuaHangId)) AS "TenCuaHang",
                c.Logo AS "LogoUrl",
                c.NganHang AS "NganHangShop",
                c.SoTaiKhoan AS "SoTaiKhoanShop",
                c.TenChuTaiKhoan AS "TenChuTaiKhoanShop",
                COALESCE(u.HoTen, N'Chủ gian hàng') AS "TenChuShop",
                u.Email AS "EmailChuShop",
                u.SoDienThoai AS "SoDienThoaiChuShop",
                ABS(g.SoTien) AS "SoTien",
                g.SoDuSauGiaoDich AS "SoDuSauGiaoDich",
                COALESCE(w.SoDuKhaDung, 0) AS "SoDuHienTaiShop",
                COALESCE(w.SoDuDangCho, 0) AS "SoDuDangChoShop",
                g.TrangThai AS "TrangThai",
                g.ThongTinNganHang AS "ThongTinNganHang",
                g.GhiChu AS "GhiChu",
                g.NgayTao AS "NgayTao"
            FROM LichSuGiaoDich g
            LEFT JOIN CuaHang c ON g.CuaHangId = c.CuaHangId
            LEFT JOIN NguoiDung u ON c.NguoiBanId = u.NguoiDungId
            LEFT JOIN ViTienSeller w ON g.CuaHangId = w.CuaHangId
            {whereClause}
            ORDER BY 
                CASE WHEN g.TrangThai = 'DangXuLy' THEN 0 ELSE 1 END,
                g.GiaoDichId DESC
            OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY;
            """;

        var listParams = parameters.Select(p => (Microsoft.Data.SqlClient.SqlParameter)((ICloneable)p).Clone()).ToList();
        listParams.Add(DatabaseService.P("offset", (page - 1) * pageSize));
        listParams.Add(DatabaseService.P("pageSize", pageSize));

        var items = await database.QueryAsync(listSql, ct, listParams.ToArray());

        var result = new
        {
            stats = new
            {
                totalRequests = DatabaseService.Int(stats, "totalRequests"),
                pendingCount = DatabaseService.Int(stats, "pendingCount"),
                pendingAmount = DatabaseService.Decimal(stats, "pendingAmount"),
                completedCount = DatabaseService.Int(stats, "completedCount"),
                completedAmount = DatabaseService.Decimal(stats, "completedAmount"),
                rejectedCount = DatabaseService.Int(stats, "rejectedCount"),
                undisbursedAmount,
                totalAvailable,
                totalEscrow,
                totalDebtAmount,
                debtShopsCount,
                depositPendingCount = DatabaseService.Int(depositStats, "depositPendingCount"),
                depositPendingAmount = DatabaseService.Decimal(depositStats, "depositPendingAmount"),
                depositCompletedCount = DatabaseService.Int(depositStats, "depositCompletedCount"),
                depositCompletedAmount = DatabaseService.Decimal(depositStats, "depositCompletedAmount")
            },
            items,
            page,
            pageSize,
            total,
            totalPages = (int)Math.Ceiling((double)total / (pageSize > 0 ? pageSize : 20))
        };

        return Reply(200, true, "Lấy danh sách yêu cầu rút tiền thành công", result);
    }

    [Authorize(Roles = "Admin,QuanTriVien")]
    [HttpPut("payouts/{id:int}/approve")]
    public async Task<IActionResult> ApprovePayout(int id, [FromBody] JsonElement body, CancellationToken ct)
    {
        string? note = null;
        if (body.ValueKind == JsonValueKind.Object && body.TryGetProperty("note", out var nProp))
        {
            note = nProp.GetString();
        }

        var transRows = await database.QueryAsync("""
            SELECT g.GiaoDichId, g.CuaHangId, g.SoTien, g.TrangThai, g.ThongTinNganHang, g.GhiChu,
                   c.TenCuaHang, c.NguoiBanId,
                   COALESCE(u.HoTen, N'Người Bán') AS "TenNguoiBan",
                   COALESCE(u.Email, N'') AS "EmailNguoiBan"
            FROM LichSuGiaoDich g
            JOIN CuaHang c ON g.CuaHangId = c.CuaHangId
            LEFT JOIN NguoiDung u ON u.NguoiDungId = c.NguoiBanId
            WHERE g.GiaoDichId = @id AND g.LoaiGiaoDich = 'RutTien';
            """, ct, DatabaseService.P("id", id));

        if (transRows.Count == 0)
            return Reply(404, false, "Không tìm thấy yêu cầu rút tiền.");

        var trans = transRows[0];
        var currentStatus = DatabaseService.Text(trans, "TrangThai");
        if (currentStatus != "DangXuLy")
            return Reply(400, false, $"Yêu cầu rút tiền này đã ở trạng thái [{currentStatus}], không thể duyệt lại.");

        decimal amount = Math.Abs(DatabaseService.Decimal(trans, "SoTien"));
        string bankInfo = DatabaseService.Text(trans, "ThongTinNganHang");
        string shopName = DatabaseService.Text(trans, "TenCuaHang");
        int sellerId = DatabaseService.Int(trans, "NguoiBanId");
        string sellerEmail = DatabaseService.Text(trans, "EmailNguoiBan");
        string sellerName = DatabaseService.Text(trans, "TenNguoiBan");

        string updateNote = string.IsNullOrWhiteSpace(note) 
            ? "Quản trị viên đã kiểm tra sao kê ngân hàng và phê duyệt chuyển khoản thành công" 
            : $"Admin duyệt: {note.Trim()}";

        await database.ExecuteAsync("""
            UPDATE LichSuGiaoDich
            SET TrangThai = 'ThanhCong',
                GhiChu = CONCAT(ISNULL(GhiChu, ''), N' | ', @updateNote)
            WHERE GiaoDichId = @id;
            """, ct, DatabaseService.P("id", id), DatabaseService.P("updateNote", updateNote));

        // Tái tính toán số dư ví bằng WalletService để đồng bộ toàn diện
        var walletSvc = HttpContext.RequestServices.GetService<Bookora.Services.IWalletService>();
        if (walletSvc != null)
        {
            await walletSvc.RecalculateShopWalletAsync(DatabaseService.Int(trans, "CuaHangId"));
        }

        // Thông báo cho Seller
        if (sellerId > 0)
        {
            await Notify(sellerId, "Yêu cầu rút tiền thành công",
                $"Yêu cầu rút {amount:N0}đ về tài khoản {bankInfo} của bạn đã được Quản trị viên duyệt và giải ngân thành công!",
                "RutTien", id, ct);
        }

        // Tự động gửi email thông báo giải ngân thành công
        if (!string.IsNullOrWhiteSpace(sellerEmail))
        {
            _ = Task.Run(async () =>
            {
                try
                {
                    await emailService.SendPayoutApprovedEmailAsync(sellerEmail, sellerName, amount, bankInfo);
                }
                catch (Exception ex)
                {
                    Console.WriteLine($"[AdminOperationsController] Lỗi gửi email duyệt rút tiền #{id} ({sellerEmail}): {ex.Message}");
                }
            });
        }

        // Ghi Audit Log
        var audit = HttpContext.RequestServices.GetService<Bookora.Services.IAuditService>();
        if (audit != null)
        {
            await audit.LogAsync(HttpContext, "DUYET_RUT_TIEN",
                $"Shop '{shopName}' (#{DatabaseService.Int(trans, "CuaHangId")})",
                $"Phê duyệt chuyển khoản {amount:N0}đ về {bankInfo}. Mã GD: #{id}");
        }

        return Reply(200, true, $"Đã duyệt chuyển khoản {amount:N0}đ cho Shop '{shopName}' thành công!");
    }

    [Authorize(Roles = "Admin,QuanTriVien")]
    [HttpPut("payouts/{id:int}/reject")]
    public async Task<IActionResult> RejectPayout(int id, [FromBody] JsonElement body, CancellationToken ct)
    {
        string reason = "Thông tin tài khoản ngân hàng không hợp lệ";
        if (body.ValueKind == JsonValueKind.Object && body.TryGetProperty("reason", out var rProp) && !string.IsNullOrWhiteSpace(rProp.GetString()))
        {
            reason = rProp.GetString()!.Trim();
        }

        var transRows = await database.QueryAsync("""
            SELECT g.GiaoDichId, g.CuaHangId, g.SoTien, g.TrangThai, g.ThongTinNganHang, g.GhiChu,
                   c.TenCuaHang, c.NguoiBanId,
                   COALESCE(u.HoTen, N'Người Bán') AS "TenNguoiBan",
                   COALESCE(u.Email, N'') AS "EmailNguoiBan"
            FROM LichSuGiaoDich g
            JOIN CuaHang c ON g.CuaHangId = c.CuaHangId
            LEFT JOIN NguoiDung u ON u.NguoiDungId = c.NguoiBanId
            WHERE g.GiaoDichId = @id AND g.LoaiGiaoDich = 'RutTien';
            """, ct, DatabaseService.P("id", id));

        if (transRows.Count == 0)
            return Reply(404, false, "Không tìm thấy yêu cầu rút tiền.");

        var trans = transRows[0];
        var currentStatus = DatabaseService.Text(trans, "TrangThai");
        if (currentStatus != "DangXuLy")
            return Reply(400, false, $"Yêu cầu rút tiền này đã ở trạng thái [{currentStatus}], không thể từ chối.");

        decimal amount = Math.Abs(DatabaseService.Decimal(trans, "SoTien"));
        int shopId = DatabaseService.Int(trans, "CuaHangId");
        string bankInfo = DatabaseService.Text(trans, "ThongTinNganHang");
        string shopName = DatabaseService.Text(trans, "TenCuaHang");
        int sellerId = DatabaseService.Int(trans, "NguoiBanId");
        string sellerEmail = DatabaseService.Text(trans, "EmailNguoiBan");
        string sellerName = DatabaseService.Text(trans, "TenNguoiBan");

        // 1. Cập nhật trạng thái giao dịch thành TuChoi
        await database.ExecuteAsync("""
            UPDATE LichSuGiaoDich
            SET TrangThai = 'TuChoi',
                GhiChu = CONCAT(ISNULL(GhiChu, ''), N' | Admin từ chối: ', @reason)
            WHERE GiaoDichId = @id;
            """, ct, DatabaseService.P("id", id), DatabaseService.P("reason", reason));

        // 2. Hoàn tiền lại vào ví của Seller (cộng lại SoDuKhaDung)
        await database.ExecuteAsync("""
            UPDATE ViTienSeller
            SET SoDuKhaDung = SoDuKhaDung + @amount,
                NgayCapNhat = CURRENT_TIMESTAMP
            WHERE CuaHangId = @shopId;
            """, ct, DatabaseService.P("amount", amount), DatabaseService.P("shopId", shopId));

        // 3. Ghi nhận giao dịch hoàn tiền vào LichSuGiaoDich
        var walletRows = await database.QueryAsync("""
            SELECT SoDuKhaDung FROM ViTienSeller WHERE CuaHangId = @shopId;
            """, ct, DatabaseService.P("shopId", shopId));
        decimal newBal = walletRows.Count > 0 ? DatabaseService.Decimal(walletRows[0], "SoDuKhaDung") : 0;

        await database.ExecuteAsync("""
            INSERT INTO LichSuGiaoDich (CuaHangId, LoaiGiaoDich, SoTien, SoDuSauGiaoDich, TrangThai, GhiChu, NgayTao)
            VALUES (@shopId, 'HoanTien', @amount, @newBal, 'ThanhCong', @refundNote, CURRENT_TIMESTAMP);
            """, ct,
            DatabaseService.P("shopId", shopId),
            DatabaseService.P("amount", amount),
            DatabaseService.P("newBal", newBal),
            DatabaseService.P("refundNote", $"Hoàn tiền yêu cầu rút #{id} bị từ chối: {reason}"));

        var walletSvc = HttpContext.RequestServices.GetService<Bookora.Services.IWalletService>();
        if (walletSvc != null)
        {
            await walletSvc.RecalculateShopWalletAsync(shopId);
        }

        // 4. Thông báo cho Seller
        if (sellerId > 0)
        {
            await Notify(sellerId, "Yêu cầu rút tiền bị từ chối",
                $"Yêu cầu rút {amount:N0}đ về ngân hàng của bạn đã bị từ chối. Lý do: {reason}. Số tiền {amount:N0}đ đã được hoàn trả về số dư khả dụng ví.",
                "RutTien", id, ct);
        }

        // Tự động gửi email thông báo từ chối rút tiền
        if (!string.IsNullOrWhiteSpace(sellerEmail))
        {
            _ = Task.Run(async () =>
            {
                try
                {
                    await emailService.SendPayoutRejectedEmailAsync(sellerEmail, sellerName, amount, reason);
                }
                catch (Exception ex)
                {
                    Console.WriteLine($"[AdminOperationsController] Lỗi gửi email từ chối rút tiền #{id} ({sellerEmail}): {ex.Message}");
                }
            });
        }

        // 5. Ghi Audit Log
        var audit = HttpContext.RequestServices.GetService<Bookora.Services.IAuditService>();
        if (audit != null)
        {
            await audit.LogAsync(HttpContext, "TU_CHOI_RUT_TIEN",
                $"Shop '{shopName}' (#{shopId})",
                $"Từ chối lệnh rút {amount:N0}đ. Lý do: {reason}. Đã hoàn tiền vào ví. Mã GD: #{id}");
        }

        return Reply(200, true, $"Đã từ chối yêu cầu rút tiền và hoàn {amount:N0}đ về ví cho Shop '{shopName}'.");
    }

    [Authorize(Roles = "Admin,QuanTriVien")]
    [HttpPost("payouts/bulk-approve")]
    public async Task<IActionResult> BulkApprovePayouts([FromBody] JsonElement body, CancellationToken ct)
    {
        try
        {
            var ids = new List<int>();
            string? note = null;

            if (body.ValueKind == JsonValueKind.Object)
            {
                if (body.TryGetProperty("transactionIds", out var idsProp) && idsProp.ValueKind == JsonValueKind.Array)
                {
                    foreach (var el in idsProp.EnumerateArray())
                    {
                        if (el.TryGetInt32(out var id)) ids.Add(id);
                    }
                }
                else if (body.TryGetProperty("ids", out var idsProp2) && idsProp2.ValueKind == JsonValueKind.Array)
                {
                    foreach (var el in idsProp2.EnumerateArray())
                    {
                        if (el.TryGetInt32(out var id)) ids.Add(id);
                    }
                }

                if (body.TryGetProperty("note", out var nProp))
                {
                    note = nProp.GetString();
                }
            }

            if (ids.Count == 0)
            {
                return Reply(400, false, "Vui lòng chọn ít nhất một lệnh rút tiền cần phê duyệt.");
            }

            var idListStr = string.Join(",", ids);
            var querySql = $"""
                SELECT g.GiaoDichId, g.CuaHangId, g.SoTien, g.TrangThai, g.ThongTinNganHang, g.GhiChu,
                       c.TenCuaHang, c.NguoiBanId
                FROM LichSuGiaoDich g
                JOIN CuaHang c ON g.CuaHangId = c.CuaHangId
                WHERE g.GiaoDichId IN ({idListStr}) AND g.LoaiGiaoDich = 'RutTien' AND g.TrangThai = 'DangXuLy';
                """;

            var transRows = await database.QueryAsync(querySql, ct);

            if (transRows.Count == 0)
            {
                return Reply(400, false, "Không tìm thấy lệnh rút tiền nào đang ở trạng thái [Chờ duyệt] trong danh sách đã chọn.");
            }

            int successCount = 0;
            decimal totalAmount = 0;
            var processedIds = new List<int>();
            string updateNote = string.IsNullOrWhiteSpace(note)
                ? "Quản trị viên đã phê duyệt giải ngân hàng loạt qua Internet Banking"
                : $"Admin duyệt hàng loạt: {note.Trim()}";

            var audit = HttpContext.RequestServices.GetService<Bookora.Services.IAuditService>();

            foreach (var trans in transRows)
            {
                int transId = DatabaseService.Int(trans, "GiaoDichId");
                decimal amt = Math.Abs(DatabaseService.Decimal(trans, "SoTien"));
                string bInfo = DatabaseService.Text(trans, "ThongTinNganHang");
                string sName = DatabaseService.Text(trans, "TenCuaHang");
                int sId = DatabaseService.Int(trans, "NguoiBanId");

                await database.ExecuteAsync("""
                    UPDATE LichSuGiaoDich
                    SET TrangThai = 'ThanhCong',
                        GhiChu = CONCAT(ISNULL(GhiChu, ''), N' | ', @updateNote)
                    WHERE GiaoDichId = @id;
                    """, ct, DatabaseService.P("id", transId), DatabaseService.P("updateNote", updateNote));

                if (sId > 0)
                {
                    await Notify(sId, "Yêu cầu rút tiền thành công",
                        $"Yêu cầu rút {amt:N0}đ về tài khoản {bInfo} của bạn đã được Quản trị viên duyệt và giải ngân thành công!",
                        "RutTien", transId, ct);
                }

                successCount++;
                totalAmount += amt;
                processedIds.Add(transId);
            }

            var walletSvc = HttpContext.RequestServices.GetService<Bookora.Services.IWalletService>();
            if (walletSvc != null)
            {
                var uniqueShopIds = transRows.Select(t => DatabaseService.Int(t, "CuaHangId")).Distinct();
                foreach (var sId in uniqueShopIds)
                {
                    await walletSvc.RecalculateShopWalletAsync(sId);
                }
            }

            if (audit != null)
            {
                await audit.LogAsync(HttpContext, "DUYET_RUT_TIEN_HANG_LOAT",
                    $"{successCount} lệnh rút tiền",
                    $"Đã phê duyệt giải ngân hàng loạt {successCount} lệnh với tổng số tiền {totalAmount:N0}đ. Danh sách GD: #{string.Join(", #", processedIds)}");
            }

            return Reply(200, true, $"Đã phê duyệt giải ngân thành công {successCount} lệnh rút tiền (Tổng: {totalAmount:N0}đ)!", new
            {
                successCount,
                totalAmount,
                processedIds
            });
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { success = false, message = $"Lỗi máy chủ khi duyệt hàng loạt: {ex.Message}" });
        }
    }

    [Authorize(Roles = "Admin,QuanTriVien")]
    [HttpPut("payouts/{id:int}/approve-deposit")]
    public async Task<IActionResult> ApproveDeposit(int id, [FromBody] JsonElement body, CancellationToken ct)
    {
        string? note = null;
        if (body.ValueKind == JsonValueKind.Object && body.TryGetProperty("note", out var nProp))
        {
            note = nProp.GetString();
        }

        var transRows = await database.QueryAsync("""
            SELECT g.GiaoDichId, g.CuaHangId, g.SoTien, g.TrangThai, g.ThongTinNganHang, g.GhiChu,
                   c.TenCuaHang, c.NguoiBanId
            FROM LichSuGiaoDich g
            JOIN CuaHang c ON g.CuaHangId = c.CuaHangId
            WHERE g.GiaoDichId = @id AND g.LoaiGiaoDich = 'NopTien';
            """, ct, DatabaseService.P("id", id));

        if (transRows.Count == 0)
            return Reply(404, false, "Không tìm thấy yêu cầu nộp tiền.");

        var trans = transRows[0];
        var currentStatus = DatabaseService.Text(trans, "TrangThai");
        if (currentStatus != "DangXuLy")
            return Reply(400, false, $"Yêu cầu nộp tiền này đã ở trạng thái [{currentStatus}], không thể duyệt lại.");

        decimal amount = Math.Abs(DatabaseService.Decimal(trans, "SoTien"));
        int shopId = DatabaseService.Int(trans, "CuaHangId");
        string shopName = DatabaseService.Text(trans, "TenCuaHang");
        int sellerId = DatabaseService.Int(trans, "NguoiBanId");

        string updateNote = string.IsNullOrWhiteSpace(note) 
            ? "Admin đã kiểm tra sao kê ngân hàng và xác nhận Shop nộp tiền thành công" 
            : $"Admin duyệt: {note.Trim()}";

        // 1. Cập nhật giao dịch thành ThanhCong
        await database.ExecuteAsync("""
            UPDATE LichSuGiaoDich
            SET TrangThai = 'ThanhCong',
                GhiChu = CONCAT(ISNULL(GhiChu, ''), N' | ', @updateNote)
            WHERE GiaoDichId = @id;
            """, ct, DatabaseService.P("id", id), DatabaseService.P("updateNote", updateNote));

        // 2. Cộng tiền vào ví Shop và tái tính toán đồng bộ kế toán
        var walletSvc = HttpContext.RequestServices.GetService<Bookora.Services.IWalletService>();
        if (walletSvc != null)
        {
            await walletSvc.RecalculateShopWalletAsync(shopId);
        }
        else
        {
            await database.ExecuteAsync("""
                UPDATE ViTienSeller
                SET SoDuKhaDung = SoDuKhaDung + @amount,
                    NgayCapNhat = CURRENT_TIMESTAMP
                WHERE CuaHangId = @shopId;
                """, ct, DatabaseService.P("amount", amount), DatabaseService.P("shopId", shopId));
        }

        var walletRows = await database.QueryAsync("""
            SELECT SoDuKhaDung FROM ViTienSeller WHERE CuaHangId = @shopId;
            """, ct, DatabaseService.P("shopId", shopId));
        decimal newBal = walletRows.Count > 0 ? DatabaseService.Decimal(walletRows[0], "SoDuKhaDung") : 0;

        await database.ExecuteAsync("""
            UPDATE LichSuGiaoDich
            SET SoDuSauGiaoDich = @newBal
            WHERE GiaoDichId = @id;
            """, ct, DatabaseService.P("newBal", newBal), DatabaseService.P("id", id));

        // 3. Thông báo cho Seller
        if (sellerId > 0)
        {
            await Notify(sellerId, "Xác nhận nộp tiền thành công",
                $"Admin đã kiểm tra sao kê và xác nhận bạn đã nộp {amount:N0}đ thành công! Số dư ví khả dụng hiện tại: {newBal:N0}đ.",
                "NopTien", id, ct);
        }

        // 4. Ghi Audit Log
        var audit = HttpContext.RequestServices.GetService<Bookora.Services.IAuditService>();
        if (audit != null)
        {
            await audit.LogAsync(HttpContext, "DUYET_NOP_TIEN",
                $"Shop '{shopName}' (#{shopId})",
                $"Xác nhận nộp tiền {amount:N0}đ thanh toán nợ hoa hồng sàn. Số dư mới: {newBal:N0}đ. Mã GD: #{id}");
        }

        return Reply(200, true, $"Đã xác nhận nộp {amount:N0}đ cho Shop '{shopName}' thành công! Số dư mới: {newBal:N0}đ.");
    }

    [Authorize(Roles = "Admin,QuanTriVien")]
    [HttpPut("payouts/{id:int}/reject-deposit")]
    public async Task<IActionResult> RejectDeposit(int id, [FromBody] JsonElement body, CancellationToken ct)
    {
        string reason = "Chưa nhận được tiền vào tài khoản ngân hàng sàn";
        if (body.ValueKind == JsonValueKind.Object && body.TryGetProperty("reason", out var rProp) && !string.IsNullOrWhiteSpace(rProp.GetString()))
        {
            reason = rProp.GetString()!.Trim();
        }

        var transRows = await database.QueryAsync("""
            SELECT g.GiaoDichId, g.CuaHangId, g.SoTien, g.TrangThai, g.GhiChu,
                   c.TenCuaHang, c.NguoiBanId
            FROM LichSuGiaoDich g
            JOIN CuaHang c ON g.CuaHangId = c.CuaHangId
            WHERE g.GiaoDichId = @id AND g.LoaiGiaoDich = 'NopTien';
            """, ct, DatabaseService.P("id", id));

        if (transRows.Count == 0)
            return Reply(404, false, "Không tìm thấy yêu cầu nộp tiền.");

        var trans = transRows[0];
        var currentStatus = DatabaseService.Text(trans, "TrangThai");
        if (currentStatus != "DangXuLy")
            return Reply(400, false, $"Yêu cầu nộp tiền này đã ở trạng thái [{currentStatus}], không thể từ chối.");

        decimal amount = Math.Abs(DatabaseService.Decimal(trans, "SoTien"));
        int shopId = DatabaseService.Int(trans, "CuaHangId");
        string shopName = DatabaseService.Text(trans, "TenCuaHang");
        int sellerId = DatabaseService.Int(trans, "NguoiBanId");

        await database.ExecuteAsync("""
            UPDATE LichSuGiaoDich
            SET TrangThai = 'TuChoi',
                GhiChu = CONCAT(ISNULL(GhiChu, ''), N' | Admin từ chối: ', @reason)
            WHERE GiaoDichId = @id;
            """, ct, DatabaseService.P("id", id), DatabaseService.P("reason", reason));

        var walletSvc = HttpContext.RequestServices.GetService<Bookora.Services.IWalletService>();
        if (walletSvc != null)
        {
            await walletSvc.RecalculateShopWalletAsync(shopId);
        }

        if (sellerId > 0)
        {
            await Notify(sellerId, "Yêu cầu nộp tiền bị từ chối",
                $"Yêu cầu nộp {amount:N0}đ của bạn đã bị từ chối. Lý do: {reason}. Vui lòng kiểm tra lại giao dịch chuyển khoản hoặc liên hệ hỗ trợ.",
                "NopTien", id, ct);
        }

        var audit = HttpContext.RequestServices.GetService<Bookora.Services.IAuditService>();
        if (audit != null)
        {
            await audit.LogAsync(HttpContext, "TU_CHOI_NOP_TIEN",
                $"Shop '{shopName}' (#{shopId})",
                $"Từ chối xác nhận nộp {amount:N0}đ. Lý do: {reason}. Mã GD: #{id}");
        }

        return Reply(200, true, $"Đã từ chối xác nhận nộp tiền cho Shop '{shopName}'.");
    }

    [Authorize(Roles = "Admin,QuanTriVien")]
    [HttpGet("payouts/shops-balance")]
    public async Task<IActionResult> GetShopsBalance(
        [FromQuery] string? search = null,
        [FromQuery] string? debtStatus = null, // all | debt | positive | zero
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        CancellationToken ct = default)
    {
        var whereClause = "WHERE 1=1 ";
        var parameters = new List<Microsoft.Data.SqlClient.SqlParameter>();

        if (!string.IsNullOrWhiteSpace(search))
        {
            whereClause += "AND (c.TenCuaHang LIKE @search OR u.HoTen LIKE @search OR u.Email LIKE @search OR u.SoDienThoai LIKE @search) ";
            parameters.Add(DatabaseService.P("search", $"%{search.Trim()}%"));
        }

        if (debtStatus == "debt")
        {
            whereClause += "AND COALESCE(w.SoDuKhaDung, 0) < 0 ";
        }
        else if (debtStatus == "positive")
        {
            whereClause += "AND COALESCE(w.SoDuKhaDung, 0) > 0 ";
        }
        else if (debtStatus == "zero")
        {
            whereClause += "AND COALESCE(w.SoDuKhaDung, 0) = 0 ";
        }

        var countSql = $"""
            SELECT COUNT(*) AS "total"
            FROM CuaHang c
            LEFT JOIN NguoiDung u ON c.NguoiBanId = u.NguoiDungId
            LEFT JOIN ViTienSeller w ON c.CuaHangId = w.CuaHangId
            {whereClause};
            """;
        var totalRows = await database.QueryAsync(countSql, ct, parameters.Select(p => (Microsoft.Data.SqlClient.SqlParameter)((ICloneable)p).Clone()).ToArray());
        int total = DatabaseService.Int(totalRows.FirstOrDefault() ?? new(), "total");

        var listSql = $"""
            SELECT 
                c.CuaHangId AS "CuaHangId",
                c.TenCuaHang AS "TenCuaHang",
                c.Logo AS "LogoUrl",
                c.NganHang AS "NganHangShop",
                c.SoTaiKhoan AS "SoTaiKhoanShop",
                c.TenChuTaiKhoan AS "TenChuTaiKhoanShop",
                COALESCE(u.HoTen, N'Chủ gian hàng') AS "TenChuShop",
                u.Email AS "EmailChuShop",
                u.SoDienThoai AS "SoDienThoaiChuShop",
                COALESCE(w.SoDuKhaDung, 0) AS "SoDuKhaDung",
                COALESCE(w.SoDuDangCho, 0) AS "SoDuDangCho",
                COALESCE(w.TongDoanhThu, 0) AS "TongDoanhThu",
                w.NgayCapNhat AS "NgayCapNhat"
            FROM CuaHang c
            LEFT JOIN NguoiDung u ON c.NguoiBanId = u.NguoiDungId
            LEFT JOIN ViTienSeller w ON c.CuaHangId = w.CuaHangId
            {whereClause}
            ORDER BY 
                CASE WHEN COALESCE(w.SoDuKhaDung, 0) < 0 THEN 0 ELSE 1 END,
                COALESCE(w.SoDuKhaDung, 0) ASC,
                c.CuaHangId DESC
            OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY;
            """;

        var listParams = parameters.Select(p => (Microsoft.Data.SqlClient.SqlParameter)((ICloneable)p).Clone()).ToList();
        listParams.Add(DatabaseService.P("offset", (page - 1) * pageSize));
        listParams.Add(DatabaseService.P("pageSize", pageSize));

        var items = await database.QueryAsync(listSql, ct, listParams.ToArray());

        // Lấy thống kê chung
        var overviewRows = await database.QueryAsync("""
            SELECT 
                COUNT(*) AS "totalShops",
                COUNT(CASE WHEN COALESCE(w.SoDuKhaDung, 0) < 0 THEN 1 END) AS "debtShopsCount",
                COALESCE(SUM(CASE WHEN COALESCE(w.SoDuKhaDung, 0) < 0 THEN ABS(w.SoDuKhaDung) ELSE 0 END), 0) AS "totalDebtAmount",
                COUNT(CASE WHEN COALESCE(w.SoDuKhaDung, 0) > 0 THEN 1 END) AS "positiveShopsCount",
                COALESCE(SUM(CASE WHEN COALESCE(w.SoDuKhaDung, 0) > 0 THEN w.SoDuKhaDung ELSE 0 END), 0) AS "totalPositiveAmount"
            FROM CuaHang c
            LEFT JOIN ViTienSeller w ON c.CuaHangId = w.CuaHangId;
            """, ct);
        var overview = overviewRows.Count > 0 ? overviewRows[0] : new Dictionary<string, object?>();

        var result = new
        {
            stats = new
            {
                totalShops = DatabaseService.Int(overview, "totalShops"),
                debtShopsCount = DatabaseService.Int(overview, "debtShopsCount"),
                totalDebtAmount = DatabaseService.Decimal(overview, "totalDebtAmount"),
                positiveShopsCount = DatabaseService.Int(overview, "positiveShopsCount"),
                totalPositiveAmount = DatabaseService.Decimal(overview, "totalPositiveAmount")
            },
            items,
            page,
            pageSize,
            total,
            totalPages = (int)Math.Ceiling((double)total / (pageSize > 0 ? pageSize : 20))
        };

        return Reply(200, true, "Lấy dữ liệu số dư và công nợ ví các Shop thành công", result);
    }

    [AllowAnonymous]
    [HttpGet("payment-configs")]
    public async Task<IActionResult> PaymentConfigs(CancellationToken ct) =>
        Reply(200, true, "Lấy thiết lập thanh toán thành công", await PaymentRows(ct));

    [AllowAnonymous]
    [HttpGet("payment-configs/active")]
    public async Task<IActionResult> ActivePaymentConfigs(CancellationToken ct)
    {
        var rows = await database.QueryAsync("""
            SELECT CauHinhThanhToanId AS "CauHinhThanhToanId",LoaiPhuongThuc AS "LoaiPhuongThuc",
                   TenPhuongThuc AS "TenPhuongThuc",TenChuTaiKhoan AS "TenChuTaiKhoan",
                   SoTaiKhoan AS "SoTaiKhoan",NganHangHoacVi AS "NganHangHoacVi",BankBin AS "BankBin",
                   HuongDan AS "HuongDan",TrangThai AS "TrangThai",NgayCapNhat AS "NgayCapNhat"
            FROM CauHinhThanhToan WHERE TrangThai = 1 ORDER BY CauHinhThanhToanId;
            """, ct);
        return Reply(200, true, "Lấy danh sách phương thức thanh toán đang kích hoạt thành công", rows);
    }

    [Authorize(Roles = "Admin")]
    [HttpPost("payment-configs")]
    public async Task<IActionResult> SavePaymentConfig(JsonElement body, CancellationToken ct)
    {
        var id = Int(body, "CauHinhThanhToanId");
        var parameters = new[]
        {
            DatabaseService.P("type", Text(body, "LoaiPhuongThuc", "ChuyenKhoan")),
            DatabaseService.P("name", Text(body, "TenPhuongThuc", "Phương thức thanh toán mới")),
            DatabaseService.P("owner", StringOrNull(body, "TenChuTaiKhoan")),
            DatabaseService.P("account", StringOrNull(body, "SoTaiKhoan")),
            DatabaseService.P("bank", StringOrNull(body, "NganHangHoacVi")),
            DatabaseService.P("bin", StringOrNull(body, "BankBin")),
            DatabaseService.P("guide", StringOrNull(body, "HuongDan")),
            DatabaseService.P("status", Int(body, "TrangThai", 1)),
        };
        if (id > 0)
        {
            await database.ExecuteAsync("""
                UPDATE CauHinhThanhToan SET LoaiPhuongThuc=@type,TenPhuongThuc=@name,
                    TenChuTaiKhoan=@owner,SoTaiKhoan=@account,NganHangHoacVi=@bank,BankBin=@bin,
                    HuongDan=@guide,TrangThai=@status,NgayCapNhat=GETDATE()
                WHERE CauHinhThanhToanId=@id;
                """, ct, [.. parameters, DatabaseService.P("id", id)]);
        }
        else
        {
            id = await database.ScalarAsync<int>("""
                INSERT INTO CauHinhThanhToan (LoaiPhuongThuc,TenPhuongThuc,TenChuTaiKhoan,SoTaiKhoan,
                    NganHangHoacVi,BankBin,HuongDan,TrangThai,NgayTao)
                VALUES (@type,@name,@owner,@account,@bank,@bin,@guide,@status,GETDATE());
                SELECT CAST(SCOPE_IDENTITY() AS INT);
                """, ct, parameters);
        }
        var rows = await database.QueryAsync("""
            SELECT CauHinhThanhToanId AS "CauHinhThanhToanId",LoaiPhuongThuc AS "LoaiPhuongThuc",
                TenPhuongThuc AS "TenPhuongThuc",TenChuTaiKhoan AS "TenChuTaiKhoan",
                SoTaiKhoan AS "SoTaiKhoan",NganHangHoacVi AS "NganHangHoacVi",BankBin AS "BankBin",
                HuongDan AS "HuongDan",TrangThai AS "TrangThai"
            FROM CauHinhThanhToan WHERE CauHinhThanhToanId = @id;
            """, ct, DatabaseService.P("id", id));
        return rows.Count == 0 ? Reply(404, false, "Không tìm thấy phương thức thanh toán.")
            : Reply(200, true, "Đã lưu cấu hình phương thức thanh toán!", rows[0]);
    }

    [Authorize(Roles = "Admin")]
    [HttpDelete("payment-configs/{id:int}")]
    public async Task<IActionResult> DeletePaymentConfig(int id, CancellationToken ct)
    {
        await database.ExecuteAsync("DELETE FROM CauHinhThanhToan WHERE CauHinhThanhToanId=@id;", ct, DatabaseService.P("id", id));
        return Reply(200, true, "Đã xóa phương thức thanh toán!");
    }

    [Authorize]
    [HttpGet("user-notifications")]
    public async Task<IActionResult> Notifications(CancellationToken ct)
    {
        var rows = await database.QueryAsync("""
            SELECT ThongBaoId AS "ThongBaoId",NguoiDungId AS "NguoiDungId",TieuDe AS "TieuDe",
                   NoiDung AS "NoiDung",LoaiThongBao AS "LoaiThongBao",MaThamChieu AS "MaThamChieu",
                   DaDoc AS "DaDoc",NgayTao AS "NgayTao"
            FROM ThongBao WHERE NguoiDungId = 0 OR NguoiDungId = @id ORDER BY NgayTao DESC;
            """, ct, DatabaseService.P("id", UserId));
        return Reply(200, true, "Lấy thông báo thành công", rows);
    }

    [Authorize(Roles = "Admin")]
    [HttpGet("notifications")]
    public async Task<IActionResult> AdminNotifications(CancellationToken ct) =>
        Reply(200, true, "Lấy toàn bộ thông báo hệ thống thành công", await NotificationRows(ct));

    [Authorize(Roles = "Admin")]
    [HttpDelete("notifications/{id:int}")]
    public async Task<IActionResult> DeleteNotification(int id, CancellationToken ct)
    {
        await database.ExecuteAsync("DELETE FROM ThongBao WHERE ThongBaoId=@id;", ct, DatabaseService.P("id", id));
        return Reply(200, true, "Đã xóa thông báo hệ thống!");
    }

    [Authorize]
    [HttpPut("user-notifications/{id:int}/read")]
    public async Task<IActionResult> MarkNotificationRead(int id, CancellationToken ct)
    {
        await database.ExecuteAsync("UPDATE ThongBao SET DaDoc=1 WHERE ThongBaoId=@id AND (NguoiDungId=0 OR NguoiDungId=@userId);",
            ct, DatabaseService.P("id", id), DatabaseService.P("userId", UserId));
        return Reply(200, true, "Đã đánh dấu đã đọc");
    }

    [Authorize]
    [HttpPut("user-notifications/read-all")]
    public async Task<IActionResult> MarkAllNotificationsRead(CancellationToken ct)
    {
        await database.ExecuteAsync("UPDATE ThongBao SET DaDoc=1 WHERE NguoiDungId=0 OR NguoiDungId=@id;",
            ct, DatabaseService.P("id", UserId));
        return Reply(200, true, "Đã đánh dấu tất cả là đã đọc");
    }

    [Authorize(Roles = "Admin")]
    [HttpPost("notifications/broadcast")]
    public async Task<IActionResult> Broadcast(JsonElement body, CancellationToken ct)
    {
        var title = String(body, "TieuDe");
        var content = String(body, "NoiDung");
        if (title.Length == 0 || content.Length == 0)
            return Reply(400, false, "Vui lòng nhập Tiêu đề và Nội dung thông báo.");

        var role = String(body, "TargetRole");
        List<Dictionary<string, object?>> recipientIds;

        if (string.IsNullOrWhiteSpace(role) || role.Equals("All", StringComparison.OrdinalIgnoreCase) || role.Equals("TatCa", StringComparison.OrdinalIgnoreCase))
        {
            recipientIds = await database.QueryAsync("""
                SELECT NguoiDungId AS "NguoiDungId" FROM NguoiDung
                WHERE (DaXoa = 0 OR DaXoa IS NULL);
                """, ct);
        }
        else
        {
            recipientIds = await database.QueryAsync("""
                SELECT NguoiDungId AS "NguoiDungId" FROM NguoiDung
                WHERE VaiTro = @role AND (DaXoa = 0 OR DaXoa IS NULL);
                """, ct, DatabaseService.P("role", role));
        }

        if (recipientIds.Count == 0)
            return Reply(200, true, "Không có người dùng nào thuộc nhóm này để gửi thông báo.");

        var sentCount = 0;
        foreach (var recipient in recipientIds)
        {
            var uId = DatabaseService.Int(recipient, "NguoiDungId");
            if (uId > 0)
            {
                await Notify(uId, title, content, String(body, "LoaiThongBao", "HeThong"), 0, ct);
                sentCount++;
            }
        }

        var auditBroadcast = HttpContext.RequestServices.GetService<Bookora.Services.IAuditService>();
        if (auditBroadcast != null)
        {
            await auditBroadcast.LogAsync(HttpContext, "PHAT_THONG_BAO", $"Broadcast ({role ?? "Tất cả"})", $"Đã phát thông báo '{title}' tới {sentCount} người dùng.");
        }

        return Reply(200, true, $"Đã phát thông báo hệ thống tới {sentCount} người dùng!");
    }

    private async Task<List<Dictionary<string, object?>>> Orders(CancellationToken ct)
    {
        try
        {
            var list = await database.QueryAsync("""
                SELECT o.DonHangId AS "DonHangId",o.NguoiDungId AS "NguoiDungId",o.CuaHangId AS "CuaHangId",
                       o.MaGiamGiaId AS "MaGiamGiaId",o.TenNguoiNhan AS "TenNguoiNhan",
                       o.SoDienThoaiNhan AS "SoDienThoaiNhan",o.DiaChiGiaoHang AS "DiaChiGiaoHang",
                       o.TienHang AS "TongTienHang",o.TienHang AS "TienHang",
                       o.PhiVanChuyen AS "PhiVanChuyen",
                       o.TienGiam AS "SoTienGiam",o.TienGiam AS "TienGiam",
                       o.TongTien AS "TongTien",
                       o.PhuongThucThanhToan AS "PhuongThucThanhToan",
                       o.TrangThaiThanhToan AS "TrangThaiThanhToan",o.TrangThaiDonHang AS "TrangThaiDonHang",
                       o.GhiChu AS "GhiChu",o.NgayDat AS "NgayDat",o.NgayCapNhat AS "NgayCapNhat",
                       COALESCE(o.TrangThaiQuyetToan, 'ChuaQuyetToan') AS "TrangThaiQuyetToan",
                       o.NgayGiaoHang AS "NgayGiaoHang",
                       o.NgayYeuCauQuyetToan AS "NgayYeuCauQuyetToan",
                       o.NgayQuyetToan AS "NgayQuyetToan",
                       o.SoTienQuyetToan AS "SoTienQuyetToan",
                       s.NganHang AS "ShopNganHang",
                       s.SoTaiKhoan AS "ShopSoTaiKhoan",
                       s.TenChuTaiKhoan AS "ShopTenChuTaiKhoan",
                       s.NguoiBanId AS "ShopNguoiBanId",
                       COALESCE(s.TenCuaHang, N'Cửa hàng Bookora') AS "TenCuaHang",
                       dt.DoiTraId AS "DoiTraId",
                       dt.TrangThai AS "TrangThaiDoiTra",
                       dt.NganHangHoanTien AS "NganHangHoanTien",
                       dt.SoTaiKhoanHoanTien AS "SoTaiKhoanHoanTien",
                       dt.TenChuTaiKhoanHoanTien AS "TenChuTaiKhoanHoanTien",
                       dt.LyDo AS "LyDoDoiTra",
                       dt.MoTa AS "MoTaDoiTra",
                       dt.PhanHoiNguoiBan AS "PhanHoiNguoiBan",
                       dt.PhanHoiAdmin AS "PhanHoiAdmin",
                       (SELECT d.ChiTietDonHangId, d.SanPhamId, d.TenSanPham, d.SoLuong, d.DonGia, d.ThanhTien
                        FROM ChiTietDonHang d WHERE d.DonHangId = o.DonHangId FOR JSON PATH) AS "ChiTiet"
                FROM DonHang o 
                LEFT JOIN CuaHang s ON s.CuaHangId=o.CuaHangId
                OUTER APPLY (
                    SELECT TOP 1 d.DoiTraId, d.TrangThai, d.NganHangHoanTien, d.SoTaiKhoanHoanTien, d.TenChuTaiKhoanHoanTien, d.LyDo, d.MoTa, d.PhanHoiNguoiBan, d.PhanHoiAdmin
                    FROM DoiTra d
                    WHERE d.DonHangId = o.DonHangId
                    ORDER BY d.NgayTao DESC, d.DoiTraId DESC
                ) dt
                ORDER BY o.DonHangId DESC;
                """, ct);

            foreach (var row in list)
            {
                if (row.TryGetValue("ChiTiet", out var ctVal) && ctVal is string jsonStr && !string.IsNullOrWhiteSpace(jsonStr))
                {
                    try
                    {
                        row["ChiTiet"] = JsonSerializer.Deserialize<JsonElement>(jsonStr);
                    }
                    catch
                    {
                        row["ChiTiet"] = Array.Empty<object>();
                    }
                }
                else if (!row.ContainsKey("ChiTiet") || row["ChiTiet"] is null)
                {
                    row["ChiTiet"] = Array.Empty<object>();
                }
            }
            return list;
        }
        catch (Exception ex)
        {
            Console.WriteLine($"[AdminOperationsController Error Orders]: {ex.Message}");
            return new List<Dictionary<string, object?>>();
        }
    }

    private async Task<List<Dictionary<string, object?>>> PaymentRows(CancellationToken ct) =>
        await database.QueryAsync("""
            SELECT CauHinhThanhToanId AS "CauHinhThanhToanId",LoaiPhuongThuc AS "LoaiPhuongThuc",
                   TenPhuongThuc AS "TenPhuongThuc",TenChuTaiKhoan AS "TenChuTaiKhoan",
                   SoTaiKhoan AS "SoTaiKhoan",NganHangHoacVi AS "NganHangHoacVi",BankBin AS "BankBin",
                   HuongDan AS "HuongDan",TrangThai AS "TrangThai",NgayCapNhat AS "NgayCapNhat"
            FROM CauHinhThanhToan ORDER BY CauHinhThanhToanId;
            """, ct);

    private async Task<List<Dictionary<string, object?>>> NotificationRows(CancellationToken ct) =>
        await database.QueryAsync("""
            SELECT ThongBaoId AS "ThongBaoId",NguoiDungId AS "NguoiDungId",TieuDe AS "TieuDe",
                   NoiDung AS "NoiDung",LoaiThongBao AS "LoaiThongBao",MaThamChieu AS "MaThamChieu",
                   DaDoc AS "DaDoc",NgayTao AS "NgayTao"
            FROM ThongBao ORDER BY NgayTao DESC;
            """, ct);

    private async Task Notify(int userId, string title, string content, string type, int referenceId, CancellationToken ct) =>
        await database.ExecuteAsync("""
            INSERT INTO ThongBao (NguoiDungId,TieuDe,NoiDung,LoaiThongBao,MaThamChieu,DaDoc,NgayTao)
            VALUES (@userId,@title,@content,@type,@referenceId,0,CURRENT_TIMESTAMP);
            """, ct,
            DatabaseService.P("userId", userId), DatabaseService.P("title", title),
            DatabaseService.P("content", content), DatabaseService.P("type", type),
            DatabaseService.P("referenceId", referenceId > 0 ? referenceId : null));

    private async Task<int> Count(string sql, CancellationToken ct) =>
        await database.ScalarAsync<int>(sql, ct);

    private int UserId => int.TryParse(User.FindFirst("userId")?.Value, out var id) ? id : 0;

    private static Microsoft.Data.SqlClient.SqlParameter[] CategoryParameters(JsonElement body, int? id)
    {
        var parameters = new List<Microsoft.Data.SqlClient.SqlParameter>
        {
            DatabaseService.P("name", Text(body, "TenDanhMuc", "Danh mục mới")),
            DatabaseService.P("description", StringOrNull(body, "MoTa")),
            DatabaseService.P("image", StringOrNull(body, "AnhDanhMuc")),
            DatabaseService.P("status", Int(body, "TrangThai", 1)),
        };
        if (id.HasValue) parameters.Add(DatabaseService.P("id", id.Value));
        return [.. parameters];
    }

    private IActionResult Reply(int status, bool success, string message, object? data = null) =>
        StatusCode(status, new { success, message, data });

    private static JsonElement? Property(JsonElement body, string name)
    {
        if (body.ValueKind != JsonValueKind.Object) return null;
        foreach (var property in body.EnumerateObject())
            if (string.Equals(property.Name, name, StringComparison.OrdinalIgnoreCase))
                return property.Value;
        return null;
    }

    private static string String(JsonElement body, string name, string fallback = "") =>
        StringOrNull(body, name) ?? fallback;

    private static string Text(JsonElement body, string name, string fallback = "") =>
        String(body, name, fallback);

    private static string? StringOrNull(JsonElement body, string name)
    {
        var value = Property(body, name);
        if (value is null || value.Value.ValueKind is JsonValueKind.Null or JsonValueKind.Undefined) return null;
        try
        {
            return value.Value.ValueKind == JsonValueKind.String ? value.Value.GetString() : value.Value.ToString();
        }
        catch
        {
            var raw = value.Value.GetRawText();
            if (raw.StartsWith('"') && raw.EndsWith('"') && raw.Length >= 2)
            {
                return raw.Substring(1, raw.Length - 2);
            }
            return raw;
        }
    }

    private static int Int(JsonElement body, string name, int fallback = 0) =>
        int.TryParse(StringOrNull(body, name), out var value) ? value : fallback;

    private static int? IntOrNull(JsonElement body, string name) =>
        int.TryParse(StringOrNull(body, name), out var value) ? value : null;

    private static decimal Decimal(JsonElement body, string name, decimal fallback = 0) =>
        decimal.TryParse(StringOrNull(body, name), System.Globalization.NumberStyles.Number,
            System.Globalization.CultureInfo.InvariantCulture, out var value) ? value : fallback;

    private static decimal? DecimalOrNull(JsonElement body, string name) =>
        decimal.TryParse(StringOrNull(body, name), System.Globalization.NumberStyles.Number,
            System.Globalization.CultureInfo.InvariantCulture, out var value) ? value : null;

    private static DateTime DateOrDefault(JsonElement body, string name, DateTime fallback) =>
        DateTime.TryParse(StringOrNull(body, name), out var value) ? value : fallback;

    private static decimal Decimal(Dictionary<string, object?> row, string name) =>
        decimal.TryParse(Convert.ToString(DatabaseService.Value(row, name),
            System.Globalization.CultureInfo.InvariantCulture), out var value) ? value : 0;

    private static string Escape(string value) => value.Replace("\"", "\"\"");
}
