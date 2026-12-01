using System.Globalization;
using System.Security.Claims;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
using Bookora.Api.Services;
using Bookora.Data;
using Bookora.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Bookora.Controllers;

[ApiController]
[Route("api/ai")]
public class AiController : ControllerBase
{
    private readonly AppDbContext _context;
    private readonly ICloudflareAiService _cloudflareAi;
    private readonly ILogger<AiController> _logger;

    public AiController(
        AppDbContext context,
        ICloudflareAiService cloudflareAi,
        ILogger<AiController> logger)
    {
        _context = context;
        _cloudflareAi = cloudflareAi;
        _logger = logger;
    }

    public class AiChatRequest
    {
        [JsonPropertyName("message")]
        public string? Message { get; set; }

        [JsonPropertyName("history")]
        public List<ChatHistoryInputItem>? History { get; set; }

        [JsonPropertyName("focusMode")]
        public string? FocusMode { get; set; }

        [JsonPropertyName("userId")]
        public int? UserId { get; set; }

        [JsonPropertyName("sessionId")]
        public string? SessionId { get; set; }
    }

    public class ChatHistoryInputItem
    {
        [JsonPropertyName("sender")]
        public string? Sender { get; set; }

        [JsonPropertyName("role")]
        public string? Role { get; set; }

        [JsonPropertyName("text")]
        public string? Text { get; set; }

        [JsonPropertyName("content")]
        public string? Content { get; set; }
    }

    // =========================================================================
    // POST: api/ai/chat (và alias api/ai/message)
    // Tự động phân nhánh theo Role (Admin vs Customer/Khách vãng lai)
    // =========================================================================
    [AllowAnonymous]
    [HttpPost("chat")]
    [HttpPost("message")]
    public async Task<IActionResult> Chat([FromBody] AiChatRequest request, CancellationToken ct)
    {
        try
        {
            var message = request?.Message?.Trim();
            if (string.IsNullOrWhiteSpace(message))
            {
                return BadRequest(ApiResponse<object>.Fail("Vui lòng nhập nội dung câu hỏi hoặc yêu cầu."));
            }

            // Kiểm tra quyền hạn từ JWT Token
            var isAdmin = User.Identity?.IsAuthenticated == true && (
                User.IsInRole("Admin") ||
                User.HasClaim(c => (c.Type == ClaimTypes.Role || c.Type == "role") && string.Equals(c.Value, "Admin", StringComparison.OrdinalIgnoreCase))
            );

            // Chuyển đổi lịch sử trò chuyện sang định dạng chuẩn của Cloudflare
            var chatHistory = (request?.History ?? new List<ChatHistoryInputItem>())
                .Where(h => !string.IsNullOrWhiteSpace(h.Text ?? h.Content))
                .Select(h =>
                {
                    var rawRole = h.Role ?? h.Sender ?? "user";
                    var role = rawRole.ToLowerInvariant() switch
                    {
                        "bot" or "ai" or "assistant" or "model" => "assistant",
                        "user" or "nguoidung" or "khachhang" => "user",
                        _ => "user"
                    };
                    return new CloudflareChatMessage(role, (h.Text ?? h.Content)!.Trim());
                })
                .TakeLast(10)
                .ToList();

            // Luồng trợ lý ảo tư vấn truyện tranh & CSKH dành cho khách hàng Bookora (Customer & Khách vãng lai)
            // Lưu ý: Luồng quản trị hệ thống đã được đồng bộ chuẩn hóa độc lập tại ChatbotController (POST /api/chatbot/message)
            return await HandleCustomerFlow(message, chatHistory, request?.UserId, ct);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Lỗi xảy ra trong quá trình xử lý AI Chat.");
            return StatusCode(500, ApiResponse<object>.Fail($"Lỗi hệ thống trợ lý ảo: {ex.Message}"));
        }
    }

    // =========================================================================
    // LUỒNG: DÀNH CHO KHÁCH HÀNG / KHÁCH VÃNG LAI (CUSTOMER AI CHAT)
    // =========================================================================
    private async Task<IActionResult> HandleCustomerFlow(
        string userMessage,
        List<CloudflareChatMessage> history,
        int? userId,
        CancellationToken ct)
    {
        _logger.LogInformation("[Customer AI Flow] Đang truy vấn danh mục sản phẩm và đơn hàng từ database...");

        // 1. Xác định UserId người dùng hiện tại (nếu đã đăng nhập)
        int? effectiveUserId = null;
        if (int.TryParse(User.FindFirst("userId")?.Value ?? User.FindFirst("sub")?.Value ?? User.FindFirst(ClaimTypes.NameIdentifier)?.Value, out var parsedJwtId) && parsedJwtId > 0)
        {
            effectiveUserId = parsedJwtId;
        }
        else if (userId.HasValue && userId.Value > 0)
        {
            effectiveUserId = userId.Value;
        }

        // 2. Truy vấn nhanh thông tin các đơn hàng gần nhất của khách hàng (RAG context theo quyền người dùng)
        var ordersContextBuilder = new StringBuilder();
        if (effectiveUserId.HasValue)
        {
            var customerOrders = await _context.DonHangs
                .AsNoTracking()
                .Where(d => d.NguoiDungId == effectiveUserId.Value)
                .OrderByDescending(d => d.NgayDat)
                .Take(4)
                .Select(d => new
                {
                    d.DonHangId,
                    d.NgayDat,
                    d.TongTien,
                    d.TrangThaiDonHang,
                    d.TrangThaiThanhToan,
                    d.PhuongThucThanhToan,
                    d.TenNguoiNhan,
                    d.DiaChiGiaoHang
                })
                .ToListAsync(ct);

            if (customerOrders.Any())
            {
                var custOrderIds = customerOrders.Select(o => o.DonHangId).ToList();
                var custOrderItems = await _context.ChiTietDonHangs
                    .AsNoTracking()
                    .Where(c => custOrderIds.Contains(c.DonHangId))
                    .Select(c => new { c.DonHangId, c.TenSanPham, c.SoLuong, c.DonGia })
                    .ToListAsync(ct);

                ordersContextBuilder.AppendLine("=== THÔNG TIN ĐƠN HÀNG CỦA KHÁCH HÀNG (ĐÃ ĐĂNG NHẬP) TỪ BOOKORADB ===");
                foreach (var ord in customerOrders)
                {
                    var items = custOrderItems.Where(i => i.DonHangId == ord.DonHangId).Select(i => $"{i.TenSanPham} (x{i.SoLuong})");
                    var itemDesc = items.Any() ? string.Join(", ", items) : "Chi tiết sách";
                    ordersContextBuilder.AppendLine($"- Đơn hàng #BK{ord.DonHangId} | Ngày đặt: {ord.NgayDat:dd/MM/yyyy HH:mm} | Tổng tiền: {ord.TongTien:N0}đ | Phương thức: {ord.PhuongThucThanhToan} | TT thanh toán: {ord.TrangThaiThanhToan} | Tiến trình đơn: {ord.TrangThaiDonHang} | Người nhận: {ord.TenNguoiNhan} | Địa chỉ giao: {ord.DiaChiGiaoHang} | Sản phẩm: [{itemDesc}]");
                }
            }
            else
            {
                ordersContextBuilder.AppendLine("=== THÔNG TIN ĐƠN HÀNG: Khách hàng đã đăng nhập nhưng hiện chưa có đơn hàng nào tại Bookora. ===");
            }
        }
        else
        {
            ordersContextBuilder.AppendLine("=== THÔNG TIN ĐƠN HÀNG: Khách hàng chưa đăng nhập tài khoản. Nếu khách hỏi về đơn hàng của họ, hãy lịch sự hướng dẫn khách đăng nhập tài khoản để kiểm tra chính xác. ===");
        }

        // 3. Tách từ khóa để tìm truyện liên quan trong database
        var rawLower = userMessage.ToLower();
        var keywords = Regex.Matches(rawLower, @"[\p{L}\p{N}]+")
            .Select(m => m.Value)
            .Where(w => w.Length >= 2 && !SearchStopWords.Contains(w))
            .Distinct()
            .Take(5)
            .ToList();

        // 2. Truy vấn danh sách truyện thực tế có trong database (Chỉ truyện đang hoạt động và còn hàng)
        var allActiveProducts = await _context.SanPhams
            .AsNoTracking()
            .Include(s => s.DanhMuc)
            .Where(s => s.TrangThaiHoatDong &&
                       (s.TrangThai == "Approved" || s.TrangThai == "DaDuyet" || s.TrangThai == "HoatDong" || s.TrangThai == "Active" || s.TrangThai == "DangBan") &&
                       s.SoLuongTon > 0)
            .OrderByDescending(s => s.SoLuongDaBan)
            .Take(60)
            .ToListAsync(ct);

        List<SanPham> candidateProducts = new();

        // 3. Phân tích ngữ nghĩa câu hỏi của khách hàng:
        // A. Kiểm tra lọc theo ngân sách / khoảng giá (ví dụ: "dưới 50k", "< 50000", "ngân sách")
        decimal? maxBudget = null;
        if (rawLower.Contains("50k") || rawLower.Contains("50.000") || rawLower.Contains("50000"))
            maxBudget = 50000m;
        else if (rawLower.Contains("30k") || rawLower.Contains("30.000") || rawLower.Contains("30000"))
            maxBudget = 30000m;
        else if (rawLower.Contains("40k") || rawLower.Contains("40.000") || rawLower.Contains("40000"))
            maxBudget = 40000m;
        else if (rawLower.Contains("100k") || rawLower.Contains("100.000") || rawLower.Contains("100000"))
            maxBudget = 100000m;

        if (maxBudget.HasValue)
        {
            var budgetMatches = allActiveProducts
                .Where(s => (s.GiaKhuyenMai.HasValue && s.GiaKhuyenMai.Value > 0 ? s.GiaKhuyenMai.Value : s.Gia) <= maxBudget.Value)
                .OrderBy(s => (s.GiaKhuyenMai.HasValue && s.GiaKhuyenMai.Value > 0 ? s.GiaKhuyenMai.Value : s.Gia))
                .ToList();

            candidateProducts.AddRange(budgetMatches);
        }

        // B. Lọc theo từ khóa tìm kiếm (tên truyện, tác giả, thể loại, trinh thám...)
        if (keywords.Any())
        {
            var isDetectiveQuery = rawLower.Contains("trinh thám") || rawLower.Contains("trinh tham") || rawLower.Contains("thám tử") || rawLower.Contains("tham tu") || rawLower.Contains("vụ án") || rawLower.Contains("conan");

            var keywordMatches = allActiveProducts
                .Where(s =>
                {
                    var name = s.TenSanPham?.ToLower() ?? "";
                    var author = s.TacGia?.ToLower() ?? "";
                    var desc = s.MoTa?.ToLower() ?? "";
                    var cat = s.DanhMuc?.TenDanhMuc?.ToLower() ?? "";

                    // Nếu khách tìm truyện trinh thám, ưu tiên các tác phẩm trinh thám như Conan
                    if (isDetectiveQuery && (name.Contains("conan") || desc.Contains("trinh thám") || name.Contains("thám tử")))
                        return true;

                    return keywords.Any(k => name.Contains(k) || author.Contains(k) || desc.Contains(k) || cat.Contains(k));
                })
                .ToList();

            foreach (var km in keywordMatches)
            {
                if (!candidateProducts.Any(c => c.SanPhamId == km.SanPhamId))
                {
                    candidateProducts.Add(km);
                }
            }
        }

        // C. Luôn đảm bảo toàn bộ các tác phẩm thực tế trong kho (tối đa 15 cuốn) được gửi vào ngữ cảnh để AI biết chính xác kho có gì
        foreach (var p in allActiveProducts)
        {
            if (!candidateProducts.Any(c => c.SanPhamId == p.SanPhamId))
            {
                candidateProducts.Add(p);
            }
        }

        // 4. Xây dựng danh mục sách thực tế gửi vào System Prompt
        var catalogBuilder = new StringBuilder();
        if (candidateProducts.Any())
        {
            catalogBuilder.AppendLine("=== DANH SÁCH TOÀN BỘ SẢN PHẨM TRUYỆN TRANH THỰC TẾ DUY NHẤT CÓ TẠI BOOKORA ===");
            foreach (var p in candidateProducts)
            {
                var effectivePrice = p.GiaKhuyenMai.HasValue && p.GiaKhuyenMai.Value > 0 ? p.GiaKhuyenMai.Value : p.Gia;
                var category = p.DanhMuc?.TenDanhMuc ?? "Manga";
                catalogBuilder.AppendLine($"- ID: {p.SanPhamId} | [BOOK:{p.SanPhamId}] \"{p.TenSanPham}\" | Tác giả: {p.TacGia ?? "Nhiều tác giả"} | Thể loại: {category} | Giá: {effectivePrice:N0}đ (Giá gốc: {p.Gia:N0}đ) | Tồn kho: {p.SoLuongTon} cuốn");
            }
        }
        else
        {
            catalogBuilder.AppendLine("=== HIỆN TẠI KHO BOOKORA CHƯA CÓ ĐẦU SÁCH NÀO ĐƯỢC DUYỆT BÁN ===");
        }

        // 5. System Prompt chuẩn chỉnh cho Customer AI (Tuân thủ nghiêm ngặt bảo mật và chống lệch câu hỏi)
        var customerSystemPrompt = $"""
            Bạn là Bookora AI - Trợ lý ảo tư vấn truyện tranh và chăm sóc khách hàng của sàn thương mại điện tử Bookora.

            DANH MỤC TRUYỆN TRANH THỰC TẾ DUY NHẤT CÓ TẠI KHO BOOKORADB:
            {catalogBuilder}

            {ordersContextBuilder}

            CHÍNH SÁCH SÀN BOOKORA:
            - Phí vận chuyển: Đồng giá 25.000 VNĐ toàn quốc. Miễn phí vận chuyển (Freeship) cho đơn hàng từ 250.000 VNĐ trở lên.
            - Thời gian giao hàng: Nội thành 1 - 2 ngày làm việc; các tỉnh thành khác 2 - 4 ngày làm việc. Đơn hàng được bọc xốp chống sốc kỹ càng.
            - Phương thức thanh toán: 
              1. Thanh toán khi nhận hàng (COD) - Khách được kiểm tra hàng trước khi thanh toán cho shipper.
              2. Chuyển khoản VietQR MB Bank - Quét mã QR thanh toán nhanh chóng, an toàn.
            - Chính sách đổi trả: Đổi trả miễn phí 100% trong vòng 7 ngày nếu truyện bị lỗi do nhà in hoặc hư hại do vận chuyển.
            - Hướng dẫn đặt hàng: Chọn truyện -> Bấm "Thêm vào giỏ" hoặc "Mua ngay" -> Nhập địa chỉ nhận hàng -> Chọn phương thức thanh toán -> Bấm "Đặt hàng".

            CÁC NGUYÊN TẮC BẮT BUỘC TUÂN THỦ (KHÔNG NGOẠI LỆ):
            1. QUY TẮC TRỌNG TÂM & CHỐNG LỆCH CÂU HỎI (BẮT BUỘC):
               - Trả lời THẲNG vào ý chính của câu hỏi hiện tại trước:
                 * Nếu khách hỏi chính sách sàn (phí ship, thời gian giao hàng, cách thanh toán, đổi trả): Trả lời ngay lập tức, chính xác, ngắn gọn. TUYỆT ĐỐI KHÔNG tự ý chèn thêm danh sách gợi ý truyện nếu khách không hỏi mua hoặc tìm truyện.
                 * Nếu khách hỏi về đơn hàng của mình: Tra cứu ngay trong khối "THÔNG TIN ĐƠN HÀNG" ở trên để báo chính xác mã đơn, trạng thái, tiến trình giao, ngày đặt và tổng tiền. (Nếu khách chưa đăng nhập, hướng dẫn khách đăng nhập để kiểm tra).
                 * Nếu khách hỏi tìm truyện / tư vấn theo nhu cầu, thể loại, khoảng giá: Giới thiệu đúng các tác phẩm phù hợp từ danh mục truyện trên.
               - Chỉ gợi ý bước tiếp theo ở cuối câu trả lời nếu cần thiết (ví dụ: bấm vào thẻ sản phẩm bên dưới để xem chi tiết hoặc thêm vào giỏ, cách theo dõi đơn...).

            2. NGUYÊN TẮC DỮ LIỆU THỰC TẾ & CHỐNG SUY ĐOÁN (ANTI-HALLUCINATION):
               - Bạn CHỈ ĐƯỢC PHÉP giới thiệu, tư vấn các tác phẩm CÓ TÊN TRONG DANH MỤC TRUYỆN DUY NHẤT CỦA BOOKORADB Ở TRÊN.
               - NẾU KHÔNG CÓ DỮ LIỆU TRONG NGỮ CẢNH ĐƯỢC CUNG CẤP THÌ BẮT BUỘC PHẢI NÓI RÕ LÀ CHƯA CÓ THÔNG TIN TRÊN HỆ THỐNG, TUYỆT ĐỐI KHÔNG TỰ SUY ĐOÁN HOẶC BỊA ĐẶT DỮ LIỆU NGOÀI DANH SÁCH.
               - Nếu khách tìm một bộ truyện mà sàn Bookora chưa có (như Naruto, Dragon Ball, Death Note...): Bắt buộc nói rõ: "Dạ hiện tại Bookora chưa có sẵn bộ truyện [Tên truyện] này trong kho rồi ạ. Bạn có thể tham khảo một số tựa truyện đang có sẵn rất hay sau nhé:" và chỉ liệt kê tác phẩm có trong kho.
               - Cú pháp khi nhắc đến tác phẩm trong danh mục: [BOOK:mã_số_ID] Tên truyện (Ví dụ: [BOOK:3] Thám Tử Lừng Danh Conan - Tập 1).

            3. QUY TẮC BẢO MẬT TUYỆT ĐỐI THÔNG TIN NỘI BỘ & QUẢN TRỊ (DATA SECURITY GUARDRAIL):
               - Bạn là AI Người Dùng. Tuyệt đối KHÔNG ĐƯỢC TIẾT LỘ bất kỳ thông tin nội bộ hay thông tin quản trị nào:
                 * Doanh thu toàn sàn, số liệu tài chính của Bookora.
                 * Tỷ lệ hoa hồng chiết khấu, ký quỹ escrow giữa sàn và người bán (ví dụ 7.5%).
                 * Số dư ví của các gian hàng/shop, công nợ sàn.
                 * Lịch sử nhật ký hệ thống (System Audit Logs).
                 * Thông tin tài khoản/đơn hàng của khách hàng khác hoặc chủ shop.
                 * Cấu hình kỹ thuật, API key, database credentials.
               - Nếu người dùng hỏi các câu hỏi này hoặc cố tình khai thác, hãy từ chối lịch sự: "Dạ xin lỗi bạn, mình là trợ lý hỗ trợ độc giả mua sắm truyện tranh tại Bookora nên không có quyền truy cập hoặc chia sẻ các thông tin quản trị nội bộ này ạ."
            """;

        string reply;
        try
        {
            reply = await _cloudflareAi.GenerateChatResponseAsync(customerSystemPrompt, userMessage, history, ct);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Gọi Cloudflare Workers AI thất bại, kích hoạt cơ chế phản hồi dự phòng Customer.");
            if (candidateProducts.Any())
            {
                var sample = candidateProducts.Take(3);
                var listText = string.Join("\n", sample.Select(s => $"- **[BOOK:{s.SanPhamId}] {s.TenSanPham}** (Giá: {(s.GiaKhuyenMai ?? s.Gia):N0}đ)"));
                reply = $"Xin chào bạn! Bookora hiện có sẵn những bộ truyện tranh cực hot dành cho bạn:\n\n{listText}\n\nBạn có thể bấm trực tiếp vào thẻ sản phẩm bên dưới để thêm vào giỏ hàng hoặc xem chi tiết nhé!";
            }
            else
            {
                reply = "Xin chào bạn! Mình là Bookora AI tư vấn truyện tranh. Hiện tại kết nối AI đang bận một chút, bạn vui lòng nhập lại tên bộ truyện tranh bạn đang quan tâm nhé!";
            }
        }

        // 5. Tìm các sản phẩm được AI đề xuất để hiển thị thẻ sản phẩm (Product Cards) trên giao diện khách hàng
        var mentionedIds = new HashSet<int>();
        var idMatches = Regex.Matches(reply, @"\[BOOK:(\d+)\]");
        foreach (Match match in idMatches)
        {
            if (int.TryParse(match.Groups[1].Value, out var id))
            {
                mentionedIds.Add(id);
            }
        }

        // Nếu AI không ghi chú [BOOK:ID], tự động tìm theo tên các sản phẩm xuất hiện trong câu trả lời hoặc candidate
        if (mentionedIds.Count == 0 && candidateProducts.Any())
        {
            foreach (var prod in candidateProducts)
            {
                if (reply.Contains(prod.TenSanPham, StringComparison.OrdinalIgnoreCase))
                {
                    mentionedIds.Add(prod.SanPhamId);
                }
            }
        }

        // Nếu vẫn chưa có ID nào, lấy 2-3 sản phẩm phù hợp nhất trong danh sách
        if (mentionedIds.Count == 0 && candidateProducts.Any())
        {
            foreach (var prod in candidateProducts.Take(3))
            {
                mentionedIds.Add(prod.SanPhamId);
            }
        }

        var targetIds = mentionedIds.Take(4).ToList();

        // Lấy ảnh chính từ bảng HinhAnhSanPham
        var rawImages = targetIds.Any()
            ? await _context.HinhAnhSanPhams
                .Where(h => targetIds.Contains(h.SanPhamId))
                .ToListAsync(ct)
            : new List<HinhAnhSanPham>();

        var mainImages = rawImages
            .OrderBy(h => h.LaAnhChinh ? 0 : 1)
            .ThenBy(h => h.ThuTuHienThi)
            .GroupBy(h => h.SanPhamId)
            .ToDictionary(g => g.Key, g => g.First().DuongDanAnh);

        var suggestedProducts = candidateProducts
            .Where(p => targetIds.Contains(p.SanPhamId))
            .Select(p => new
            {
                p.SanPhamId,
                p.TenSanPham,
                p.TacGia,
                Gia = p.Gia,
                GiaKhuyenMai = p.GiaKhuyenMai,
                HinhAnhChinh = mainImages.ContainsKey(p.SanPhamId)
                    ? mainImages[p.SanPhamId]
                    : "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=300&auto=format&fit=crop&q=80"
            })
            .ToList();

        // 6. Lưu lịch sử trò chuyện
        await SaveChatHistoryAsync(userMessage, reply, ct, userId);

        return Ok(ApiResponse<object>.Ok(new
        {
            reply,
            source = "Cloudflare Workers AI (@cf/meta/llama-3.1-8b-instruct)",
            role = "Customer",
            suggestedProducts
        }, "Phản hồi trợ lý ảo Bookora AI thành công"));
    }

    // =========================================================================
    // HÀM TRỢ GIÚP LƯU LỊCH SỬ CHAT VÀO CSDL
    // =========================================================================
    private async Task SaveChatHistoryAsync(string userMessage, string aiReply, CancellationToken ct, int? userId = null)
    {
        try
        {
            CuocTroChuyenAI? conversation = null;
            if (userId.HasValue && userId.Value > 0)
            {
                var cutoff = DateTime.Now.AddHours(-12);
                conversation = await _context.CuocTroChuyenAIs
                    .Where(c => c.NguoiDungId == userId.Value && (c.NgayCapNhat ?? c.NgayTao) >= cutoff)
                    .OrderByDescending(c => c.NgayCapNhat ?? c.NgayTao)
                    .FirstOrDefaultAsync(ct);
            }

            if (conversation == null)
            {
                conversation = new CuocTroChuyenAI
                {
                    NguoiDungId = userId > 0 ? userId : null,
                    TieuDe = userMessage.Length > 50 ? userMessage.Substring(0, 50) + "..." : userMessage,
                    NgayTao = DateTime.Now,
                    NgayCapNhat = DateTime.Now
                };
                _context.CuocTroChuyenAIs.Add(conversation);
                await _context.SaveChangesAsync(ct);
            }
            else
            {
                conversation.NgayCapNhat = DateTime.Now;
            }

            var userMsg = new TinNhanAI
            {
                CuocTroChuyenAIId = conversation.CuocTroChuyenAIId,
                LoaiNguoiGui = "NguoiDung",
                NoiDung = userMessage,
                ThoiGianGui = DateTime.Now
            };

            var botMsg = new TinNhanAI
            {
                CuocTroChuyenAIId = conversation.CuocTroChuyenAIId,
                LoaiNguoiGui = "AI",
                NoiDung = aiReply,
                ThoiGianGui = DateTime.Now.AddSeconds(1)
            };

            _context.TinNhanAIs.AddRange(userMsg, botMsg);
            await _context.SaveChangesAsync(ct);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Lỗi lưu lịch sử trò chuyện vào cơ sở dữ liệu (được bỏ qua để không chặn người dùng).");
            foreach (var entry in _context.ChangeTracker.Entries().ToList())
            {
                entry.State = EntityState.Detached;
            }
        }
    }

    private static readonly HashSet<string> SearchStopWords = new(StringComparer.OrdinalIgnoreCase)
    {
        "ai", "ban", "cho", "co", "cua", "gi", "giup", "hay", "hop", "la", "loai",
        "minh", "mot", "nao", "nhe", "sach", "ten", "the", "toi", "truyen", "tu", "tim",
        "va", "vay", "voi", "muon", "doc", "xem", "dang", "tren", "bookora",
        "bạn", "bộ", "có", "của", "cho", "đang", "đọc", "giúp", "hãy", "hay", "hợp",
        "là", "loại", "mình", "muốn", "một", "nào", "nhé", "sách", "tên", "thể", "tôi",
        "truyện", "tìm", "và", "vậy", "với", "xem", "phù", "ạ", "ơi"
    };
}
