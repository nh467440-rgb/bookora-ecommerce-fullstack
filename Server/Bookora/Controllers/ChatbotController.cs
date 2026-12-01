using System.Globalization;
using System.Security.Claims;
using System.Text;
using System.Text.Json;
using Bookora.Api.Data;
using Bookora.Api.Services;
using Bookora.Data;
using Bookora.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Bookora.Api.Controllers;

[ApiController]
[Route("api/chatbot")]
[Authorize(Roles = "Admin")]
public sealed class ChatbotController(
    AppDbContext context,
    ICloudflareAiService cloudflareAi,
    ILogger<ChatbotController> logger) : ControllerBase
{
    [HttpPost("message")]
    public async Task<IActionResult> SendMessage(ChatbotRequest request, CancellationToken ct)
    {
        var message = request.Message?.Trim();
        if (string.IsNullOrWhiteSpace(message))
            return Reply(400, false, "Vui lòng nhập nội dung cần phân tích.");
        if (message.Length > 4000)
            return Reply(400, false, "Nội dung tin nhắn không được vượt quá 4.000 ký tự.");

        var rawId = User.FindFirst("userId")?.Value ?? User.FindFirst("sub")?.Value ?? User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        int userId = int.TryParse(rawId, out var id) && id > 0 ? id : 1;

        // 1. Tải dữ liệu thống kê từ SQL Server
        var snapshot = await LoadSnapshotAsync(ct);
        var lowStockComics = await context.SanPhams
            .AsNoTracking()
            .Where(s => s.TrangThaiHoatDong && (s.TrangThai == "Approved" || s.TrangThai == "DaDuyet" || s.TrangThai == "DangBan") && s.SoLuongTon <= 5)
            .OrderBy(s => s.SoLuongTon)
            .Take(8)
            .Select(s => new { s.SanPhamId, s.TenSanPham, s.SoLuongTon, Gia = s.GiaKhuyenMai ?? s.Gia })
            .ToListAsync(ct);

        var topSellingComics = await context.SanPhams
            .AsNoTracking()
            .Where(s => s.TrangThaiHoatDong && (s.TrangThai == "Approved" || s.TrangThai == "DaDuyet" || s.TrangThai == "DangBan"))
            .OrderByDescending(s => s.SoLuongDaBan)
            .Take(6)
            .Select(s => new { s.SanPhamId, s.TenSanPham, s.SoLuongDaBan, s.SoLuongTon, Gia = s.GiaKhuyenMai ?? s.Gia })
            .ToListAsync(ct);

        var recentComplaints = await context.LienHes
            .AsNoTracking()
            .Where(k => k.TrangThai == 0)
            .OrderByDescending(k => k.NgayTao)
            .Take(3)
            .Select(k => new { KhieuNaiId = k.LienHeId, TieuDe = k.ChuDe, k.NoiDung, k.NgayTao })
            .ToListAsync(ct);

        // 2. Xây dựng System Prompt cho Admin
        var systemPrompt = BuildAdminSystemPrompt(snapshot, lowStockComics, topSellingComics, recentComplaints, request.FocusMode);

        // 3. Chuẩn hóa lịch sử hội thoại sang Cloudflare format
        var historyMessages = (request.History ?? [])
            .Where(h => !string.IsNullOrWhiteSpace(h.Text))
            .Select(h => new CloudflareChatMessage(
                h.Sender is "user" or "NguoiDung" ? "user" : "assistant",
                h.Text!.Trim()
            ))
            .TakeLast(10)
            .ToList();

        // 4. Gọi Cloudflare Workers AI
        string reply;
        string source;
        try
        {
            reply = await cloudflareAi.GenerateChatResponseAsync(systemPrompt, message, historyMessages, ct);
            source = "Cloudflare Workers AI (@cf/meta/llama-3.1-8b-instruct) + SQL Server Live DB";
        }
        catch (Exception ex)
        {
            logger.LogWarning(ex, "Gọi Cloudflare Workers AI từ ChatbotController thất bại, dùng phản hồi dự phòng.");
            reply = BuildFallback(message, snapshot, lowStockComics);
            source = "Bookora SQL Server Analytics Fallback";
        }

        // 5. Lưu lịch sử trò chuyện vào Database (Tối ưu phân phiên theo ngày/12h để tránh dồn vô hạn)
        try
        {
            var cutoff = DateTime.Now.AddHours(-12);
            var conversation = await context.CuocTroChuyenAIs
                .Where(c => c.NguoiDungId == userId && (c.NgayCapNhat ?? c.NgayTao) >= cutoff)
                .OrderByDescending(c => c.NgayCapNhat ?? c.NgayTao)
                .FirstOrDefaultAsync(ct);

            if (conversation == null)
            {
                conversation = new CuocTroChuyenAI
                {
                    NguoiDungId = userId,
                    TieuDe = message.Length > 100 ? message.Substring(0, 100) + "..." : message,
                    NgayTao = DateTime.Now,
                    NgayCapNhat = DateTime.Now
                };
                context.CuocTroChuyenAIs.Add(conversation);
                await context.SaveChangesAsync(ct);
            }
            else
            {
                conversation.NgayCapNhat = DateTime.Now;
            }

            var userMsg = new TinNhanAI
            {
                CuocTroChuyenAIId = conversation.CuocTroChuyenAIId,
                LoaiNguoiGui = "NguoiDung",
                NoiDung = message,
                ThoiGianGui = DateTime.Now
            };

            var botMsg = new TinNhanAI
            {
                CuocTroChuyenAIId = conversation.CuocTroChuyenAIId,
                LoaiNguoiGui = "AI",
                NoiDung = reply,
                ThoiGianGui = DateTime.Now.AddSeconds(1)
            };

            context.TinNhanAIs.AddRange(userMsg, botMsg);
            await context.SaveChangesAsync(ct);
        }
        catch (Exception ex)
        {
            logger.LogWarning(ex, "Lỗi lưu nhật ký chat của Admin.");
        }

        return Reply(200, true, "Phân tích dữ liệu Bookora thành công", new
        {
            reply,
            source,
            suggestions = new[]
            {
                "Báo cáo truyện bán chạy nhất và cảnh báo các đầu truyện tồn kho dưới 5 cuốn",
                "Phân tích tỷ lệ hủy đơn hàng và khiếu nại đang chờ xử lý",
                "Gợi ý chương trình khuyến mãi tăng doanh số tháng này",
                "Viết mô tả hấp dẫn cho một bộ truyện tranh mới nhập kho",
                "Soạn tin nhắn phản hồi khiếu nại cho khách hàng"
            },
            snapshot = new
            {
                totalRevenue = snapshot.TotalRevenue,
                totalOrders = snapshot.TotalOrders,
                cancelledOrders = snapshot.CancelledOrders,
                cancellationRate = snapshot.CancellationRate,
                pendingShops = snapshot.PendingShops,
                pendingProducts = snapshot.PendingProducts,
                pendingComplaints = snapshot.PendingComplaints,
                pendingReturns = snapshot.PendingReturns,
                lowStockCount = lowStockComics.Count
            },
        });
    }

    private async Task<BusinessSnapshot> LoadSnapshotAsync(CancellationToken ct)
    {
        var totalRevenue = await context.DonHangs
            .Where(d => d.TrangThaiDonHang == "HoanThanh" || d.TrangThaiDonHang == "DangGiao" || d.TrangThaiThanhToan == "DaThanhToan")
            .SumAsync(d => (decimal?)d.TongTien, ct) ?? 0;

        var totalOrders = await context.DonHangs.CountAsync(ct);
        var completedOrders = await context.DonHangs.CountAsync(d => d.TrangThaiDonHang == "HoanThanh", ct);
        var cancelledOrders = await context.DonHangs.CountAsync(d => d.TrangThaiDonHang == "DaHuy", ct);

        var pendingShops = await context.CuaHangs.CountAsync(s => !s.TrangThai, ct);
        var pendingProducts = await context.SanPhams.CountAsync(p => p.TrangThai == "ChoDuyet" || p.TrangThai == "Pending" || p.TrangThai == "Draft", ct);
        var pendingComplaints = await context.LienHes.CountAsync(k => k.TrangThai == 0, ct);
        var pendingReturns = await context.DoiTras.CountAsync(d => d.TrangThai == "ChoDuyet" || d.TrangThai == "ChoXuLy", ct);

        var pendingBankTransfers = await context.DonHangs.CountAsync(d =>
            (d.PhuongThucThanhToan != null && (d.PhuongThucThanhToan.Contains("ChuyenKhoan") || d.PhuongThucThanhToan.Contains("bank") || d.PhuongThucThanhToan.Contains("qr"))) &&
            (d.TrangThaiThanhToan == "ChuaThanhToan" || d.TrangThaiDonHang == "ChoXacNhan"), ct);

        var pendingWithdrawals = await context.LichSuGiaoDichs.CountAsync(g =>
            g.LoaiGiaoDich == "RutTien" && (g.TrangThai == "DangXuLy" || g.TrangThai == "ChoDuyet"), ct);

        var pendingEscrowOrders = await context.DonHangs.CountAsync(d =>
            d.TrangThaiDonHang == "HoanThanh" && (d.TrangThaiQuyetToan == "ChuaQuyetToan" || d.TrangThaiQuyetToan == "ChoQuyetToan"), ct);

        var cancellationRate = totalOrders > 0 ? (cancelledOrders * 100.0 / totalOrders).ToString("F1") + "%" : "0%";

        return new BusinessSnapshot(
            totalRevenue,
            completedOrders,
            totalOrders,
            cancelledOrders,
            cancellationRate,
            pendingShops,
            pendingProducts,
            pendingComplaints,
            pendingReturns,
            pendingBankTransfers,
            pendingWithdrawals,
            pendingEscrowOrders);
    }

    private static string BuildAdminSystemPrompt(
        BusinessSnapshot snapshot,
        dynamic lowStockComics,
        dynamic topSellingComics,
        dynamic recentComplaints,
        string? focusMode)
    {
        var statsBuilder = new StringBuilder();
        statsBuilder.AppendLine("=== SỐ LIỆU VẬN HÀNH THỜI GIAN THỰC TỪ BOOKORADB ===");
        statsBuilder.AppendLine("[1. TÀI CHÍNH, DOANH THU & ĐỐI SOÁT VÍ]:");
        statsBuilder.AppendLine($"- Tổng doanh thu toàn sàn: {snapshot.TotalRevenue:N0} VNĐ");
        statsBuilder.AppendLine($"- Tổng số đơn hàng: {snapshot.TotalOrders} đơn (Hoàn thành: {snapshot.CompletedOrders}, Đã hủy: {snapshot.CancelledOrders} - Tỷ lệ hủy: {snapshot.CancellationRate})");
        statsBuilder.AppendLine($"- Đơn chuyển khoản MB Bank cần đối soát sao kê xác nhận tiền về: {snapshot.PendingBankTransfers} đơn");
        statsBuilder.AppendLine($"- Lệnh rút tiền của Seller chờ duyệt giải ngân: {snapshot.PendingWithdrawals} lệnh");
        statsBuilder.AppendLine($"- Đơn hàng hoàn thành ký quỹ 3 ngày chờ quyết toán cho Shop: {snapshot.PendingEscrowOrders} đơn");

        statsBuilder.AppendLine("\n[2. KIỂM DUYỆT SÀN & GIAN HÀNG]:");
        statsBuilder.AppendLine($"- Gian hàng (Shop) mới đăng ký chờ duyệt mở: {snapshot.PendingShops} shop");
        statsBuilder.AppendLine($"- Sản phẩm truyện tranh mới đăng chờ kiểm duyệt lên sàn: {snapshot.PendingProducts} sản phẩm");

        statsBuilder.AppendLine("\n[3. KHIẾU NẠI & ĐỔI TRẢ]:");
        statsBuilder.AppendLine($"- Khiếu nại từ khách hàng chờ xử lý: {snapshot.PendingComplaints} vụ");
        statsBuilder.AppendLine($"- Yêu cầu đổi trả chờ duyệt: {snapshot.PendingReturns} yêu cầu");

        statsBuilder.AppendLine("\n[4. CẢNH BÁO TỒN KHO - TRUYỆN DƯỚI 5 CUỐN]:");
        foreach (var item in lowStockComics)
        {
            statsBuilder.AppendLine($"  * ID {item.SanPhamId}: \"{item.TenSanPham}\" - Còn tồn: {item.SoLuongTon} cuốn (Giá: {item.Gia:N0}đ)");
        }

        statsBuilder.AppendLine("\n[5. TOP ĐẦU TRUYỆN BÁN CHẠY NHẤT]:");
        foreach (var item in topSellingComics)
        {
            statsBuilder.AppendLine($"  * ID {item.SanPhamId}: \"{item.TenSanPham}\" - Đã bán: {item.SoLuongDaBan} cuốn (Tồn: {item.SoLuongTon}, Giá: {item.Gia:N0}đ)");
        }

        return $"""
            Bạn là Trợ lý AI Vận Hành Sàn và Quản Trị Hệ Thống dành riêng cho Quản trị viên (Admin) của sàn thương mại điện tử truyện tranh Bookora.

            NGỮ CẢNH DỮ LIỆU ĐƯỢC TRUY VẤN TRỰC TIẾP TỪ BOOKORADB:
            {statsBuilder}

            CÁC NGUYÊN TẮC BẮT BUỘC TUÂN THỦ (KHÔNG NGOẠI LỆ):
            1. QUY TẮC CHỐNG LỆCH CÂU HỎI & TRẢ LỜI ĐÚNG TRỌNG TÂM:
               - Trả lời THẲNG vào ý chính của câu hỏi hiện tại trước. Không chào hỏi rườm rà, không lan man mở đầu. Đi thẳng vào số liệu, trạng thái hoặc giải pháp mà Admin đang hỏi.
               - Phong cách: Ngắn gọn, súc tích, chuyên nghiệp. Các con số và trạng thái quan trọng BẮT BUỘC in đậm (**số liệu**).
               - Sau khi trả lời xong ý chính, mới đưa ra gợi ý hành động hoặc bước xử lý tiếp theo nếu cần thiết.

            2. PHẠM VI HỖ TRỢ VẬN HÀNH SÀN:
               - Kiểm duyệt sản phẩm & gian hàng: Báo cáo số lượng truyện/shop chờ duyệt, tư vấn tiêu chuẩn duyệt, lý do từ chối.
               - Đối soát đơn hàng & ví tiền: Báo cáo số đơn MB Bank cần đối soát sao kê ngân hàng, lệnh rút tiền seller chờ giải ngân, đơn ký quỹ chờ quyết toán.
               - Xử lý khiếu nại & đổi trả: Tình trạng khiếu nại tồn đọng, gợi ý phản hồi khách hàng công bằng, dứt điểm.
               - Cảnh báo tồn kho & vận hành: Cảnh báo đầu truyện tồn kho dưới 5 cuốn, tỷ lệ hủy đơn cao.

            3. NGUYÊN TẮC DỮ LIỆU THỰC TẾ & CHỐNG SUY ĐOÁN (ANTI-HALLUCINATION):
               - Bạn chỉ được phân tích dựa trên dữ liệu thực tế được cung cấp ở trên từ BookoraDB.
               - NẾU KHÔNG CÓ DỮ LIỆU TRONG NGỮ CẢNH ĐƯỢC CUNG CẤP THÌ NÓI RÕ LÀ CHƯA CÓ THÔNG TIN TRONG HỆ THỐNG, TUYỆT ĐỐI KHÔNG TỰ SUY ĐOÁN HOẶC BỊA ĐẶT CON SỐ.
            """;
    }

    private static string BuildFallback(string message, BusinessSnapshot snapshot, dynamic lowStockComics)
    {
        return $"""
            📊 **Báo cáo vận hành Bookora Live (SQL Server):**

            • **Tổng doanh thu:** {snapshot.TotalRevenue:N0} VNĐ ({snapshot.CompletedOrders} đơn hoàn thành).
            • **Tổng đơn hàng:** {snapshot.TotalOrders} đơn (Đã hủy: {snapshot.CancelledOrders} - Tỷ lệ hủy: {snapshot.CancellationRate}).
            • **Tồn kho báo động:** Có {((IEnumerable<dynamic>)lowStockComics).Count()} đầu truyện tồn kho dưới 5 cuốn cần lưu ý nhập thêm.
            • **Vận hành đang chờ:** {snapshot.PendingComplaints} khiếu nại chờ xử lý, {snapshot.PendingReturns} yêu cầu đổi trả, {snapshot.PendingProducts} sản phẩm chờ duyệt.

            💡 *Gợi ý vận hành:* Ưu tiên giải quyết khiếu nại khách hàng và bổ sung tồn kho cho các tựa truyện bán chạy đang dưới 5 cuốn.
            """;
    }

    private IActionResult Reply(int status, bool success, string message, object? data = null) =>
        StatusCode(status, new { success, message, data });

    public sealed record ChatbotRequest(string? Message, IReadOnlyList<ChatHistoryItem>? History, string? FocusMode);
    public sealed record ChatHistoryItem(string? Sender, string? Text);
    private sealed record BusinessSnapshot(
        decimal TotalRevenue,
        int CompletedOrders,
        int TotalOrders,
        int CancelledOrders,
        string CancellationRate,
        int PendingShops,
        int PendingProducts,
        int PendingComplaints,
        int PendingReturns,
        int PendingBankTransfers,
        int PendingWithdrawals,
        int PendingEscrowOrders);
}
