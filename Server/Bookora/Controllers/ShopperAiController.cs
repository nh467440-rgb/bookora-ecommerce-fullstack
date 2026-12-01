using System.Globalization;
using System.Net.Http.Json;
using System.Security.Claims;
using System.Text.Json;
using System.Text.RegularExpressions;
using Bookora.Api.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Bookora.Api.Controllers;

[ApiController]
[Route("api/shopper-ai")]
public sealed class ShopperAiController(
    DatabaseService database,
    IHttpClientFactory httpClientFactory,
    IConfiguration configuration,
    ILogger<ShopperAiController> logger) : ControllerBase
{
    private static readonly HashSet<string> SearchStopWords = new(StringComparer.OrdinalIgnoreCase)
    {
        "ai", "ban", "bo", "cho", "co", "cua", "gi", "giup", "hay", "hop", "la", "loai",
        "minh", "mot", "nao", "nhe", "sach", "ten", "the", "toi", "truyen", "tu", "tim",
        "va", "vay", "voi", "muon", "doc", "xem", "dang", "tren", "bookora",
        "bạn", "bộ", "có", "của", "cho", "đang", "đọc", "giúp", "hãy", "hay", "hợp",
        "là", "loại", "mình", "muốn", "một", "nào", "nhé", "sách", "tên", "thể", "tôi",
        "truyện", "tìm", "và", "vậy", "với", "xem", "phù",
    };

    private const string ProductSelect = """
        SELECT p.SanPhamId AS "SanPhamId",p.TenSanPham AS "TenSanPham",p.TacGia AS "TacGia",
               p.NhaXuatBan AS "NhaXuatBan",p.MoTa AS "MoTa",p.Gia AS "Gia",
               COALESCE(NULLIF(p.GiaKhuyenMai,0),p.Gia) AS "GiaHienTai",
               p.SoLuongTon AS "SoLuongTon",p.SoLuongDaBan AS "SoLuongDaBan",
               p.DoTuoi AS "DoTuoi",p.NgonNgu AS "NgonNgu",p.HinhThuc AS "HinhThuc",
               d.TenDanhMuc AS "TenDanhMuc",s.TenCuaHang AS "TenCuaHang",
               COALESCE((SELECT ROUND(AVG(g.SoSao), 2) FROM DanhGia g WHERE g.SanPhamId = p.SanPhamId AND g.TrangThai = 1), 0) AS "SoSaoTrungBinh",
               (SELECT a.DuongDanAnh FROM HinhAnhSanPham a
                WHERE a.SanPhamId=p.SanPhamId
                ORDER BY a.LaAnhChinh DESC,a.ThuTuHienThi,a.HinhAnhId LIMIT 1) AS "DuongDanAnh"
        FROM SanPham p
        JOIN DanhMuc d ON d.DanhMucId=p.DanhMucId
        JOIN CuaHang s ON s.CuaHangId=p.CuaHangId
        WHERE p.TrangThai='DaDuyet' AND p.TrangThaiHoatDong=1
          AND p.SoLuongTon>0 AND s.TrangThai=1 AND d.TrangThai=1
        """;

    [AllowAnonymous]
    [HttpPost("chat")]
    public async Task<IActionResult> Chat(ChatRequest request, CancellationToken ct)
    {
        var message = Clean(request.Message, 1000);
        if (message.Length == 0) return Reply(400, false, "Vui lòng nhập câu hỏi về truyện.");
        var guestId = GuestSessionId(request.SessionId);
        var userId = CustomerUserId();
        var catalog = await CatalogForQuestion(message, ct);
        var profile = userId.HasValue ? await CustomerProfile(userId.Value, ct) : null;
        var context = new { role = userId.HasValue ? "KhachHang" : "Guest", profile, products = catalog };
        var systemPrompt = """
            Bạn là Bookora AI, chuyên tư vấn truyện/sách cho độc giả. Trả lời tiếng Việt thân thiện, ngắn gọn,
            dựa trên sản phẩm và thông tin sở thích trong dữ liệu JSON được cung cấp. Không bịa tên truyện, giá,
            tồn kho, tác giả hoặc đánh giá. Nếu không có sản phẩm phù hợp, hãy nói rõ và đề nghị đổi tiêu chí.
            Không tiết lộ dữ liệu người dùng khác; không đưa ra thông tin đơn hàng cá nhân.
            """;
        var (reply, usedGemini, source) = await GenerateGemini(
            message, request.History, systemPrompt, context, ct);
        var finalReply = usedGemini ? reply : FallbackAdvisor(message, catalog);
        await SaveTurn(userId, guestId, message, finalReply, ct);
        return Reply(200, true, "Tư vấn truyện thành công", new
        {
            reply = finalReply,
            usedGemini,
            source,
            products = catalog,
        });
    }

    [AllowAnonymous]
    [HttpPost("search")]
    public async Task<IActionResult> Search(SearchRequest request, CancellationToken ct)
    {
        var query = Clean(request.Query, 160);
        if (query.Length < 2)
            return Reply(400, false, "Nhập ít nhất 2 ký tự tên truyện, tác giả hoặc thể loại.");
        var products = await SearchProducts(query, ct);
        var prompt = "Giải thích ngắn gọn kết quả tìm truyện theo yêu cầu. Chỉ mô tả sản phẩm trong danh sách JSON.";
        var (reply, usedGemini, source) = await GenerateGemini(
            $"Tìm truyện: {query}", null, prompt, new { query, products }, ct);
        return Reply(200, true, products.Count == 0 ? "Chưa tìm thấy truyện phù hợp." : "Đã tìm truyện trên Bookora.", new
        {
            reply = usedGemini ? reply : SearchFallback(query, products),
            usedGemini,
            source,
            products,
        });
    }

    [AllowAnonymous]
    [HttpGet("recommendations")]
    public async Task<IActionResult> Recommendations(CancellationToken ct)
    {
        var products = await database.QueryAsync($"""
            {ProductSelect}
            ORDER BY p.SoLuongDaBan DESC,"SoSaoTrungBinh" DESC,p.SanPhamId DESC
            LIMIT 12;
            """, ct);
        var (reply, usedGemini, source) = await GenerateGemini(
            "Hãy giới thiệu các truyện nổi bật đang có sẵn.", null,
            "Giới thiệu danh sách truyện nổi bật bằng tiếng Việt. Chỉ sử dụng dữ liệu sản phẩm JSON.",
            new { products }, ct);
        return Reply(200, true, "Lấy gợi ý truyện thành công", new
        {
            reply = usedGemini ? reply : RecommendationFallback(products),
            usedGemini,
            source,
            products,
        });
    }

    [Authorize(Roles = "KhachHang")]
    [HttpPost("preferences")]
    public async Task<IActionResult> Preferences(PreferenceRequest request, CancellationToken ct)
    {
        var userId = CurrentUserId();
        if (userId is null) return Reply(401, false, "Phiên đăng nhập khách hàng không hợp lệ.");
        var preference = Clean(request.Preferences, 160);
        var profile = await CustomerProfile(userId.Value, ct);
        var products = await database.QueryAsync($"""
            WITH preferred_categories AS (
                SELECT p.DanhMucId,COUNT(*) AS score
                FROM (
                    SELECT y.SanPhamId FROM YeuThich y WHERE y.NguoiDungId=@userId
                    UNION ALL
                    SELECT v.SanPhamId FROM LichSuXemSanPham v WHERE v.NguoiDungId=@userId
                    UNION ALL
                    SELECT od.SanPhamId
                    FROM ChiTietDonHang od JOIN DonHang o ON o.DonHangId=od.DonHangId
                    WHERE o.NguoiDungId=@userId AND o.TrangThaiDonHang='HoanThanh'
                ) signals
                JOIN SanPham p ON p.SanPhamId=signals.SanPhamId
                GROUP BY p.DanhMucId
            )
            {ProductSelect}
              AND (
                (NOT @hasPreference AND (
                    NOT EXISTS (SELECT 1 FROM preferred_categories)
                    OR p.DanhMucId IN (SELECT DanhMucId FROM preferred_categories)
                ))
                OR (@hasPreference AND (
                    LOWER(d.TenDanhMuc) LIKE @pattern OR LOWER(p.TenSanPham) LIKE @pattern
                    OR LOWER(COALESCE(p.TacGia,'')) LIKE @pattern OR LOWER(COALESCE(p.MoTa,'')) LIKE @pattern
                    OR p.DanhMucId IN (SELECT DanhMucId FROM preferred_categories)
                ))
              )
            ORDER BY p.SoLuongDaBan DESC,SoSaoTrungBinh DESC,p.SanPhamId DESC
            LIMIT 12;
            """, ct, DatabaseService.P("userId", userId.Value),
                DatabaseService.P("hasPreference", preference.Length > 0),
                DatabaseService.P("pattern", $"%{preference.ToLowerInvariant()}%"));
        var (reply, usedGemini, source) = await GenerateGemini(
            preference.Length == 0 ? "Gợi ý truyện theo sở thích đọc của khách hàng." : $"Gợi ý truyện hợp sở thích: {preference}",
            null,
            "Tư vấn truyện theo sở thích của chính khách hàng dựa trên lịch sử yêu thích, xem và mua hàng trong dữ liệu. Không nêu chi tiết lịch sử mua hàng. Chỉ giới thiệu sản phẩm trong JSON.",
            new { profile, preference, products }, ct);
        return Reply(200, true, "Đã tạo gợi ý cá nhân hóa", new
        {
            reply = usedGemini ? reply : RecommendationFallback(products),
            usedGemini,
            source,
            products,
        });
    }

    [AllowAnonymous]
    [HttpPost("similar")]
    public async Task<IActionResult> Similar(SimilarRequest request, CancellationToken ct)
    {
        var productName = Clean(request.ProductName, 160);
        var sourceRows = await database.QueryAsync($"""
            SELECT p.SanPhamId AS "SanPhamId",p.TenSanPham AS "TenSanPham",
                   p.TacGia AS "TacGia",p.NhaXuatBan AS "NhaXuatBan",
                   p.DanhMucId AS "DanhMucId",d.TenDanhMuc AS "TenDanhMuc"
            FROM SanPham p
            JOIN DanhMuc d ON d.DanhMucId=p.DanhMucId
            JOIN CuaHang s ON s.CuaHangId=p.CuaHangId
            WHERE p.TrangThai='DaDuyet' AND p.TrangThaiHoatDong=1
              AND p.SoLuongTon>0 AND s.TrangThai=1 AND d.TrangThai=1
              AND ((@productId IS NOT NULL AND p.SanPhamId=@productId)
                OR (@productId IS NULL AND @name <> '' AND LOWER(p.TenSanPham) LIKE @pattern))
            ORDER BY CASE WHEN @productId IS NULL THEN (CASE WHEN LOWER(p.TenSanPham) LIKE @pattern THEN 1 ELSE 0 END) ELSE 1 END DESC,
                     p.SoLuongDaBan DESC
            LIMIT 1;
            """, ct, DatabaseService.P("productId", request.ProductId),
                DatabaseService.P("name", productName),
                DatabaseService.P("pattern", $"%{productName.ToLowerInvariant()}%"));
        if (sourceRows.Count == 0)
            return Reply(404, false, "Không tìm thấy truyện gốc. Hãy kiểm tra tên truyện hoặc mã truyện.");
        var source = sourceRows[0];
        var products = await database.QueryAsync($"""
            {ProductSelect}
              AND p.SanPhamId<>@sourceId
              AND (p.DanhMucId=@categoryId OR p.TacGia=@author OR p.NhaXuatBan=@publisher)
            ORDER BY
              (CASE WHEN p.DanhMucId=@categoryId THEN 3 ELSE 0 END
               + CASE WHEN @author IS NOT NULL AND p.TacGia=@author THEN 2 ELSE 0 END
               + CASE WHEN @publisher IS NOT NULL AND p.NhaXuatBan=@publisher THEN 1 ELSE 0 END) DESC,
              p.SoLuongDaBan DESC
            LIMIT 10;
            """, ct, DatabaseService.P("sourceId", DatabaseService.Int(source, "SanPhamId")),
                DatabaseService.P("categoryId", DatabaseService.Int(source, "DanhMucId")),
                DatabaseService.P("author", DatabaseService.Value(source, "TacGia")),
                DatabaseService.P("publisher", DatabaseService.Value(source, "NhaXuatBan")));
        var (reply, usedGemini, model) = await GenerateGemini(
            $"Tìm truyện tương tự {DatabaseService.Text(source, "TenSanPham")}", null,
            "Giải thích lý do các truyện trong JSON tương tự truyện gốc. Chỉ dùng dữ liệu được cung cấp.",
            new { source, products }, ct);
        return Reply(200, true, "Đã tìm truyện tương tự", new
        {
            reply = usedGemini ? reply : RecommendationFallback(products),
            usedGemini,
            source = model,
            products,
            reference = source,
        });
    }

    [AllowAnonymous]
    [HttpPost("budget")]
    public async Task<IActionResult> Budget(BudgetRequest request, CancellationToken ct)
    {
        if (request.Budget <= 0 || request.Budget > 100_000_000)
            return Reply(400, false, "Ngân sách phải lớn hơn 0 và không vượt quá 100.000.000đ.");
        var products = await database.QueryAsync($"""
            {ProductSelect}
              AND COALESCE(NULLIF(p.GiaKhuyenMai,0),p.Gia)<=@budget
            ORDER BY p.SoLuongDaBan DESC,"SoSaoTrungBinh" DESC,
                     COALESCE(NULLIF(p.GiaKhuyenMai,0),p.Gia) ASC
            LIMIT 12;
            """, ct, DatabaseService.P("budget", request.Budget));
        var (reply, usedGemini, source) = await GenerateGemini(
            $"Tư vấn truyện tranh với ngân sách tối đa {request.Budget.ToString("N0", CultureInfo.GetCultureInfo("vi-VN"))} đồng.",
            null,
            "Tư vấn chọn một hoặc nhiều truyện nằm trong ngân sách. Tổng giá phải không vượt ngân sách. Chỉ dùng các sản phẩm trong JSON; nếu không đủ để tính combo, gợi ý từng lựa chọn riêng.",
            new { budget = request.Budget, products }, ct);
        return Reply(200, true, "Đã tìm truyện trong ngân sách", new
        {
            reply = usedGemini ? reply : BudgetFallback(request.Budget, products),
            usedGemini,
            source,
            budget = request.Budget,
            products,
        });
    }

    [Authorize(Roles = "NguoiBan")]
    [HttpPost("seller/message")]
    public async Task<IActionResult> SellerMessage(SellerChatRequest request, CancellationToken ct)
    {
        var message = Clean(request.Message, 1000);
        if (message.Length == 0) return Reply(400, false, "Vui lòng nhập câu hỏi cho AI Seller.");
        var userId = CurrentUserId();
        if (userId is null) return Reply(401, false, "Phiên đăng nhập Seller không hợp lệ.");
        var shops = await database.QueryAsync("""
            SELECT CuaHangId AS "CuaHangId",TenCuaHang AS "TenCuaHang"
            FROM CuaHang WHERE NguoiBanId=@userId LIMIT 1;
            """, ct, DatabaseService.P("userId", userId.Value));
        if (shops.Count == 0) return Reply(404, false, "Tài khoản Seller chưa có cửa hàng để phân tích.");
        var shopId = DatabaseService.Int(shops[0], "CuaHangId");
        var analyticsRows = await database.QueryAsync("""
            SELECT
                (SELECT COUNT(*) FROM DonHang WHERE CuaHangId=@shopId) AS "orderCount",
                COALESCE((SELECT SUM(TongTien) FROM DonHang
                          WHERE CuaHangId=@shopId AND TrangThaiDonHang='HoanThanh'),0) AS "revenue",
                (SELECT COUNT(*) FROM DonHang
                 WHERE CuaHangId=@shopId AND TrangThaiDonHang IN ('ChoXacNhan','DaXacNhan','DangChuanBi','DangGiao')) AS "openOrders",
                (SELECT COUNT(*) FROM SanPham WHERE CuaHangId=@shopId AND TrangThai='DaDuyet'
                 AND TrangThaiHoatDong=1) AS "activeProducts",
                (SELECT COUNT(*) FROM SanPham WHERE CuaHangId=@shopId AND TrangThai='DaDuyet'
                 AND TrangThaiHoatDong=1 AND SoLuongTon<=5) AS "lowStockCount";
            """, ct, DatabaseService.P("shopId", shopId));
        var lowStock = await database.QueryAsync("""
            SELECT SanPhamId AS "SanPhamId",TenSanPham AS "TenSanPham",
                   SoLuongTon AS "SoLuongTon",SoLuongDaBan AS "SoLuongDaBan"
            FROM SanPham WHERE CuaHangId=@shopId AND TrangThai='DaDuyet'
              AND TrangThaiHoatDong=1 AND SoLuongTon<=5
            ORDER BY SoLuongTon,SoLuongDaBan DESC LIMIT 10;
            """, ct, DatabaseService.P("shopId", shopId));
        var monthlyRevenue = await database.QueryAsync("""
            SELECT DATE_FORMAT(NgayDat, '%Y-%m') AS "month",
                   COALESCE(SUM(TongTien),0) AS "revenue",
                   COUNT(*) AS "orderCount"
            FROM DonHang
            WHERE CuaHangId=@shopId AND TrangThaiDonHang='HoanThanh'
              AND NgayDat >= DATE_SUB(DATE_FORMAT(CURRENT_DATE, '%Y-%m-01'), INTERVAL 5 MONTH)
            GROUP BY DATE_FORMAT(NgayDat, '%Y-%m')
            ORDER BY month;
            """, ct, DatabaseService.P("shopId", shopId));
        var topProducts = await database.QueryAsync("""
            SELECT d.SanPhamId AS "SanPhamId",d.TenSanPham AS "TenSanPham",
                   COALESCE(SUM(d.SoLuong),0) AS "unitsSold",
                   COALESCE(SUM(d.ThanhTien),0) AS "revenue"
            FROM DonHang o
            JOIN ChiTietDonHang d ON d.DonHangId=o.DonHangId
            WHERE o.CuaHangId=@shopId AND o.TrangThaiDonHang='HoanThanh'
            GROUP BY d.SanPhamId,d.TenSanPham
            ORDER BY revenue DESC
            LIMIT 5;
            """, ct, DatabaseService.P("shopId", shopId));
        var recentOrders = await database.QueryAsync("""
            SELECT DonHangId AS "orderId",TrangThaiDonHang AS "status",
                   TongTien AS "total",NgayDat AS "orderedAt"
            FROM DonHang
            WHERE CuaHangId=@shopId
            ORDER BY NgayDat DESC
            LIMIT 10;
            """, ct, DatabaseService.P("shopId", shopId));
        var stats = analyticsRows[0];
        var analytics = new SellerAnalytics(
            DatabaseService.Text(shops[0], "TenCuaHang"),
            DatabaseService.Int(stats, "orderCount"),
            Decimal(stats, "revenue"),
            DatabaseService.Int(stats, "openOrders"),
            DatabaseService.Int(stats, "activeProducts"),
            DatabaseService.Int(stats, "lowStockCount"),
            lowStock);
        var context = new
        {
            analytics,
            monthlyRevenue,
            topProducts,
            recentOrders,
            dataScope = "Chỉ dữ liệu cửa hàng thuộc Seller đang đăng nhập.",
        };
        var prompt = """
            Bạn là Bookora AI dành cho người bán. Phân tích doanh thu, đơn hàng, tồn kho của riêng cửa hàng
            từ dữ liệu JSON; có thể so sánh doanh thu theo tháng, chỉ ra sản phẩm bán tốt/chậm và đề xuất hành động thực tế.
            Không bịa số liệu, không sử dụng/tiết lộ dữ liệu cửa hàng khác hoặc thông tin cá nhân khách mua hàng.
            Trả lời bằng tiếng Việt, ngắn gọn, nêu rõ số liệu và chỉ ra tồn kho thấp theo dữ liệu.
            """;
        var (reply, usedGemini, source) = await GenerateGemini(message, request.History, prompt, context, ct);
        var fallback = SellerFallback(analytics);
        var finalReply = usedGemini ? reply : fallback;
        await SaveTurn(userId, null, message, finalReply, ct);
        return Reply(200, true, "Phân tích cửa hàng thành công", new
        {
            reply = finalReply,
            usedGemini,
            source,
            analytics,
            monthlyRevenue,
            topProducts,
            recentOrders,
        });
    }

    private async Task<List<Dictionary<string, object?>>> SearchProducts(string query, CancellationToken ct)
    {
        var terms = SearchTerms(query);
        var parameters = new List<Microsoft.Data.SqlClient.SqlParameter>();
        var conditions = new List<string>();
        for (var i = 0; i < terms.Length; i++)
        {
            var pName = $"t{i}";
            parameters.Add(DatabaseService.P(pName, $"%{terms[i].ToLowerInvariant()}%"));
            conditions.Add($"(LOWER(p.TenSanPham) LIKE @{pName} OR LOWER(COALESCE(p.TacGia,'')) LIKE @{pName} OR LOWER(COALESCE(p.NhaXuatBan,'')) LIKE @{pName} OR LOWER(d.TenDanhMuc) LIKE @{pName} OR LOWER(COALESCE(p.MoTa,'')) LIKE @{pName})");
        }
        var whereClause = conditions.Count > 0 ? string.Join(" OR ", conditions) : "1=1";
        return await database.QueryAsync($"""
            {ProductSelect}
              AND ({whereClause})
            ORDER BY p.SoLuongDaBan DESC, SoSaoTrungBinh DESC
            LIMIT 12;
            """, ct, [.. parameters]);
    }

    private static string[] SearchTerms(string query)
    {
        var terms = Regex.Matches(query.ToLowerInvariant(), @"[\p{L}\p{N}]+")
            .Select(match => match.Value)
            .Where(term => term.Length > 1 && !SearchStopWords.Contains(term))
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .Take(8)
            .ToArray();
        return terms.Length > 0 ? terms : [query];
    }

    private async Task<List<Dictionary<string, object?>>> CatalogForQuestion(string message, CancellationToken ct)
    {
        var query = await SearchProducts(message, ct);
        if (query.Count > 0) return query;
        return await database.QueryAsync($"""
            {ProductSelect}
            ORDER BY p.SoLuongDaBan DESC,"SoSaoTrungBinh" DESC LIMIT 8;
            """, ct);
    }

    private async Task<object> CustomerProfile(int userId, CancellationToken ct)
    {
        var rows = await database.QueryAsync("""
            SELECT d.TenDanhMuc AS "TenDanhMuc",COUNT(*) AS "SoTinHieu"
            FROM (
                SELECT p.DanhMucId FROM YeuThich y JOIN SanPham p ON p.SanPhamId=y.SanPhamId
                WHERE y.NguoiDungId=@userId
                UNION ALL
                SELECT p.DanhMucId FROM LichSuXemSanPham v JOIN SanPham p ON p.SanPhamId=v.SanPhamId
                WHERE v.NguoiDungId=@userId
                UNION ALL
                SELECT p.DanhMucId FROM ChiTietDonHang od
                JOIN DonHang o ON o.DonHangId=od.DonHangId
                JOIN SanPham p ON p.SanPhamId=od.SanPhamId
                WHERE o.NguoiDungId=@userId AND o.TrangThaiDonHang='HoanThanh'
            ) signals JOIN DanhMuc d ON d.DanhMucId=signals.DanhMucId
            GROUP BY d.TenDanhMuc ORDER BY COUNT(*) DESC LIMIT 5;
            """, ct, DatabaseService.P("userId", userId));
        return new { preferredCategories = rows };
    }

    private async Task<(string Reply, bool UsedGemini, string Source)> GenerateGemini(
        string message,
        IReadOnlyList<ShopperChatHistoryItem>? history,
        string systemPrompt,
        object context,
        CancellationToken ct)
    {
        var apiKey = configuration["Gemini:ApiKey"];
        if (string.IsNullOrWhiteSpace(apiKey) || apiKey.StartsWith("YOUR_", StringComparison.OrdinalIgnoreCase))
            return (string.Empty, false, "MySQL Bookora");

        var contents = new List<ChatContent>();
        foreach (var item in (history ?? []).TakeLast(10).Where(item => !string.IsNullOrWhiteSpace(item.Text)))
        {
            var role = item.Sender is "user" or "NguoiDung" ? "user" : "model";
            if (contents.Count == 0 && role == "model") continue;
            if (contents.Count > 0 && contents[^1].Role == role)
                contents[^1] = contents[^1] with { Text = $"{contents[^1].Text}\n{item.Text}" };
            else
                contents.Add(new ChatContent(role, item.Text!));
        }
        if (contents.Count > 0 && contents[^1].Role == "user")
            contents[^1] = contents[^1] with { Text = $"{contents[^1].Text}\n{message}" };
        else
            contents.Add(new ChatContent("user", message));

        var prompt = $"{systemPrompt}\nDữ liệu truy vấn MySQL Bookora (JSON):\n{JsonSerializer.Serialize(context)}";
        var model = configuration["Gemini:Model"] ?? "gemini-3.1-flash-lite";
        var endpoint = $"https://generativelanguage.googleapis.com/v1beta/models/{Uri.EscapeDataString(model)}:generateContent";
        try
        {
            using var request = new HttpRequestMessage(HttpMethod.Post, endpoint);
            request.Headers.TryAddWithoutValidation("x-goog-api-key", apiKey);
            request.Content = JsonContent.Create(new
            {
                system_instruction = new { parts = new[] { new { text = prompt } } },
                contents = contents.Select(item => new
                {
                    role = item.Role,
                    parts = new[] { new { text = item.Text } },
                }),
                generationConfig = new { temperature = 0.3, maxOutputTokens = 700 },
            });
            using var timeout = CancellationTokenSource.CreateLinkedTokenSource(ct);
            timeout.CancelAfter(TimeSpan.FromSeconds(15));
            using var response = await httpClientFactory.CreateClient().SendAsync(request, timeout.Token);
            if (!response.IsSuccessStatusCode)
            {
                logger.LogWarning("Gemini request failed with HTTP {StatusCode}; using database-backed response.", (int)response.StatusCode);
                return (string.Empty, false, "MySQL Bookora");
            }
            using var document = await JsonDocument.ParseAsync(
                await response.Content.ReadAsStreamAsync(timeout.Token), cancellationToken: timeout.Token);
            var reply = ReadGeneratedText(document.RootElement);
            return string.IsNullOrWhiteSpace(reply)
                ? (string.Empty, false, "MySQL Bookora")
                : (reply.Trim(), true, $"{model} + MySQL Bookora");
        }
        catch (HttpRequestException exception)
        {
            logger.LogWarning(exception, "Gemini request failed; using database-backed response.");
            return (string.Empty, false, "MySQL Bookora");
        }
        catch (TaskCanceledException exception) when (!ct.IsCancellationRequested)
        {
            logger.LogWarning(exception, "Gemini request timed out; using database-backed response.");
            return (string.Empty, false, "MySQL Bookora");
        }
        catch (JsonException exception)
        {
            logger.LogWarning(exception, "Gemini response was invalid; using database-backed response.");
            return (string.Empty, false, "MySQL Bookora");
        }
    }

    private async Task SaveTurn(int? userId, string? guestId, string question, string reply, CancellationToken ct)
    {
        try
        {
            var conversationId = await database.ScalarAsync<int>("""
                SELECT CuocTroChuyenAIId FROM CuocTroChuyenAI
                WHERE (NguoiDungId = @userId OR (@userId IS NULL AND NguoiDungId IS NULL))
                ORDER BY NgayCapNhat DESC, NgayTao DESC LIMIT 1;
                """, ct, DatabaseService.P("userId", userId));

            if (conversationId == 0)
            {
                await database.ExecuteAsync("""
                    INSERT INTO CuocTroChuyenAI (NguoiDungId, TieuDe, NgayTao)
                    VALUES (@userId, LEFT(@question, 200), CURRENT_TIMESTAMP);
                    """, ct, DatabaseService.P("userId", userId), DatabaseService.P("question", question));
                conversationId = await database.ScalarAsync<int>("SELECT LAST_INSERT_ID();", ct);
            }

            if (conversationId > 0)
            {
                await database.ExecuteAsync("""
                    INSERT INTO TinNhanAI (CuocTroChuyenAIId, LoaiNguoiGui, NoiDung, ThoiGianGui)
                    VALUES (@cId, 'NguoiDung', @question, CURRENT_TIMESTAMP),
                           (@cId, 'AI', @reply, CURRENT_TIMESTAMP);
                    UPDATE CuocTroChuyenAI SET NgayCapNhat = CURRENT_TIMESTAMP WHERE CuocTroChuyenAIId = @cId;
                    """, ct, DatabaseService.P("cId", conversationId),
                    DatabaseService.P("question", question), DatabaseService.P("reply", reply));
            }
        }
        catch
        {
            // Bỏ qua lỗi log chat để không làm gián đoạn
        }
    }

    private int? CustomerUserId() =>
        User.Identity?.IsAuthenticated == true && User.IsInRole("KhachHang") ? CurrentUserId() : null;

    private int? CurrentUserId() =>
        int.TryParse(User.FindFirstValue("userId"), out var userId) ? userId : null;

    private static string? GuestSessionId(string? sessionId)
    {
        var normalized = Clean(sessionId, 100);
        return normalized.Length == 0 ? null : normalized;
    }

    private static string Clean(string? value, int maxLength) =>
        string.IsNullOrWhiteSpace(value) ? "" : value.Trim()[..Math.Min(value.Trim().Length, maxLength)];

    private static string? ReadGeneratedText(JsonElement response)
    {
        if (!response.TryGetProperty("candidates", out var candidates)
            || candidates.ValueKind != JsonValueKind.Array || candidates.GetArrayLength() == 0)
            return null;
        var candidate = candidates[0];
        if (!candidate.TryGetProperty("content", out var content)
            || !content.TryGetProperty("parts", out var parts) || parts.ValueKind != JsonValueKind.Array)
            return null;
        return parts.EnumerateArray()
            .Select(part => part.ValueKind == JsonValueKind.Object
                && part.TryGetProperty("text", out var text) ? text.GetString() : null)
            .FirstOrDefault(text => !string.IsNullOrWhiteSpace(text));
    }

    private static string SearchFallback(string query, IReadOnlyCollection<Dictionary<string, object?>> products) =>
        products.Count == 0
            ? $"Mình chưa tìm thấy truyện khớp với “{query}”. Bạn thử tên tác giả, nhà xuất bản hoặc thể loại khác nhé."
            : $"Mình tìm thấy {products.Count} truyện phù hợp với “{query}”. Bạn có thể xem giá, tác giả và số lượng còn hàng bên dưới.";

    private static string RecommendationFallback(IReadOnlyCollection<Dictionary<string, object?>> products) =>
        products.Count == 0
            ? "Hiện chưa có truyện nào đang mở bán và còn hàng để gợi ý."
            : $"Dưới đây là {products.Count} truyện đang được bán chạy và còn hàng trên Bookora.";

    private static string BudgetFallback(decimal budget, IReadOnlyList<Dictionary<string, object?>> products)
    {
        if (products.Count == 0)
            return $"Chưa có truyện còn hàng trong mức ngân sách {budget.ToString("N0", CultureInfo.GetCultureInfo("vi-VN"))}đ. Bạn có thể tăng ngân sách hoặc thử lại sau.";
        var book = products[0];
        return $"Với ngân sách {budget.ToString("N0", CultureInfo.GetCultureInfo("vi-VN"))}đ, bạn có thể tham khảo “{DatabaseService.Text(book, "TenSanPham")}” giá {Money(book, "GiaHienTai")}đ. Các lựa chọn khác nằm bên dưới.";
    }

    private static string FallbackAdvisor(string message, IReadOnlyCollection<Dictionary<string, object?>> products) =>
        products.Count == 0
            ? "Mình chưa tìm được truyện phù hợp với câu hỏi này. Bạn cho mình biết thể loại, tác giả hoặc ngân sách nhé."
            : $"Mình tìm được {products.Count} lựa chọn đang còn hàng có thể liên quan. Hãy xem danh sách bên dưới và cho mình biết thể loại bạn thích nhất.";

    private static string SellerFallback(SellerAnalytics analytics) =>
        $"Dữ liệu cửa hàng {analytics.ShopName}: doanh thu đơn hoàn thành {analytics.Revenue.ToString("N0", CultureInfo.GetCultureInfo("vi-VN"))}đ; " +
        $"{analytics.OrderCount} đơn hàng, {analytics.OpenOrders} đơn đang xử lý, {analytics.ActiveProducts} sản phẩm đang bán. " +
        $"Có {analytics.LowStockCount} sản phẩm còn không quá 5 cuốn. Hãy ưu tiên kiểm tra danh sách tồn kho bên dưới.";

    private static decimal Decimal(Dictionary<string, object?> row, string key) =>
        Convert.ToDecimal(DatabaseService.Value(row, key), CultureInfo.InvariantCulture);

    private static string Money(Dictionary<string, object?> row, string key) =>
        Decimal(row, key).ToString("N0", CultureInfo.GetCultureInfo("vi-VN"));

    private IActionResult Reply(int status, bool success, string message, object? data = null) =>
        StatusCode(status, new { success, message, data });

    public sealed record ChatRequest(string? Message, string? SessionId, IReadOnlyList<ShopperChatHistoryItem>? History);
    public sealed record ShopperChatHistoryItem(string? Sender, string? Text);
    public sealed record SearchRequest(string? Query);
    public sealed record PreferenceRequest(string? Preferences);
    public sealed record SimilarRequest(int? ProductId, string? ProductName);
    public sealed record BudgetRequest(decimal Budget);
    public sealed record SellerChatRequest(string? Message, IReadOnlyList<ShopperChatHistoryItem>? History);
    private sealed record ChatContent(string Role, string Text);
    private sealed record SellerAnalytics(
        string ShopName,
        int OrderCount,
        decimal Revenue,
        int OpenOrders,
        int ActiveProducts,
        int LowStockCount,
        List<Dictionary<string, object?>> LowStockProducts);
}
