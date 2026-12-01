using Microsoft.AspNetCore.Mvc;
using Bookora.Models;

namespace Bookora.Controllers
{
    [ApiController]
    [Route("api/upload")]
    [DisableRequestSizeLimit]
    public class UploadController : ControllerBase
    {
        private readonly IWebHostEnvironment _env;
        private readonly ILogger<UploadController> _logger;

        public UploadController(IWebHostEnvironment env, ILogger<UploadController> logger)
        {
            _env = env;
            _logger = logger;
        }

        // Helper: Xác định và tự động tạo thư mục wwwroot/uploads/products
        private string GetUploadsDirectory()
        {
            string? webRoot = _env.WebRootPath;

            if (string.IsNullOrEmpty(webRoot))
            {
                webRoot = Path.Combine(_env.ContentRootPath, "wwwroot");
            }

            if (!Directory.Exists(webRoot))
            {
                var curWwwroot = Path.Combine(Directory.GetCurrentDirectory(), "wwwroot");
                if (Directory.Exists(curWwwroot))
                {
                    webRoot = curWwwroot;
                }
                else
                {
                    var baseDir = AppContext.BaseDirectory;
                    var projectDir = Path.GetFullPath(Path.Combine(baseDir, "..", "..", ".."));
                    var candidate = Path.Combine(projectDir, "wwwroot");
                    webRoot = Directory.Exists(candidate) ? candidate : curWwwroot;
                }
            }

            var uploadsDir = Path.Combine(webRoot, "uploads", "products");
            if (!Directory.Exists(uploadsDir))
            {
                Directory.CreateDirectory(uploadsDir);
            }

            return uploadsDir;
        }

        // ==============================================================
        // 1. POST: api/upload/image (Tải lên 1 ảnh đơn)
        // ==============================================================
        [HttpPost("image")]
        [DisableRequestSizeLimit]
        [RequestSizeLimit(104857600)] // 100MB
        public async Task<IActionResult> UploadImage(IFormFile? file)
        {
            try
            {
                IFormFile? targetFile = file;

                // Nếu tham số file null, đọc bất đồng bộ từ Form Content
                if (targetFile == null && Request.HasFormContentType)
                {
                    var form = await Request.ReadFormAsync();
                    if (form.Files.Count > 0)
                    {
                        targetFile = form.Files["file"] 
                                  ?? form.Files["image"] 
                                  ?? form.Files[0];
                    }
                }

                // Nếu vẫn null hoặc 0 byte, kiểm tra xem có gửi Base64 JSON đến endpoint này không
                if (targetFile == null || targetFile.Length == 0)
                {
                    if (Request.ContentType != null && Request.ContentType.Contains("json"))
                    {
                        using var reader = new StreamReader(Request.Body);
                        var bodyStr = await reader.ReadToEndAsync();
                        if (!string.IsNullOrWhiteSpace(bodyStr) && bodyStr.Contains("data:image"))
                        {
                            var b64Match = System.Text.RegularExpressions.Regex.Match(bodyStr, @"data:image/(?<type>[a-zA-Z0-9\+\-]+);base64,(?<data>[^""\s]+)");
                            if (b64Match.Success)
                            {
                                var b64Ext = "." + b64Match.Groups["type"].Value;
                                if (b64Ext.Contains("+")) b64Ext = b64Ext.Split('+')[0];
                                var bytes = Convert.FromBase64String(b64Match.Groups["data"].Value);

                                var upDir = GetUploadsDirectory();
                                var b64FileName = $"{Guid.NewGuid():N}_{DateTime.UtcNow.Ticks}{b64Ext}";
                                var b64FilePath = Path.Combine(upDir, b64FileName);
                                await System.IO.File.WriteAllBytesAsync(b64FilePath, bytes);

                                return Ok(ApiResponse<object>.Ok(new
                                {
                                    Url = $"/uploads/products/{b64FileName}",
                                    FileName = b64FileName
                                }, "Tải ảnh thành công"));
                            }
                        }
                    }

                    return BadRequest(ApiResponse<object>.Fail("Vui lòng chọn file hình ảnh hợp lệ (Dung lượng phải lớn hơn 0 bytes)"));
                }

                // Lấy phần mở rộng file (hoặc mặc định suy ra từ ContentType nếu không có đuôi)
                var ext = Path.GetExtension(targetFile.FileName).ToLowerInvariant();
                if (string.IsNullOrWhiteSpace(ext))
                {
                    ext = targetFile.ContentType switch
                    {
                        "image/png" => ".png",
                        "image/webp" => ".webp",
                        "image/gif" => ".gif",
                        _ => ".jpg"
                    };
                }

                var allowedExtensions = new[] { ".jpg", ".jpeg", ".png", ".webp", ".gif" };
                if (!allowedExtensions.Contains(ext))
                {
                    ext = ".jpg";
                }

                var uploadsDir = GetUploadsDirectory();
                var fileName = $"{Guid.NewGuid():N}_{DateTime.UtcNow.Ticks}{ext}";
                var filePath = Path.Combine(uploadsDir, fileName);

                using (var stream = new FileStream(filePath, FileMode.Create))
                {
                    await targetFile.CopyToAsync(stream);
                }

                var relativeUrl = $"/uploads/products/{fileName}";

                return Ok(ApiResponse<object>.Ok(new
                {
                    Url = relativeUrl,
                    FileName = fileName,
                    OriginalName = targetFile.FileName,
                    Size = targetFile.Length
                }, "Tải ảnh lên thành công"));
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Lỗi khi tải ảnh lên server");
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ khi tải ảnh: {ex.Message}"));
            }
        }

        // ==============================================================
        // 2. POST: api/upload/images (Tải lên nhiều ảnh cùng lúc)
        // ==============================================================
        [HttpPost("images")]
        [DisableRequestSizeLimit]
        [RequestSizeLimit(104857600)] // 100MB
        public async Task<IActionResult> UploadMultipleImages(List<IFormFile>? files)
        {
            try
            {
                var targetFiles = files ?? new List<IFormFile>();

                if (targetFiles.Count == 0 && Request.HasFormContentType)
                {
                    var form = await Request.ReadFormAsync();
                    targetFiles = form.Files.ToList();
                }

                if (targetFiles.Count == 0)
                {
                    return BadRequest(ApiResponse<object>.Fail("Vui lòng chọn ít nhất một file ảnh"));
                }

                var uploadsDir = GetUploadsDirectory();
                var results = new List<object>();

                foreach (var targetFile in targetFiles)
                {
                    if (targetFile.Length == 0) continue;

                    var ext = Path.GetExtension(targetFile.FileName).ToLowerInvariant();
                    if (string.IsNullOrWhiteSpace(ext))
                    {
                        ext = targetFile.ContentType switch
                        {
                            "image/png" => ".png",
                            "image/webp" => ".webp",
                            "image/gif" => ".gif",
                            _ => ".jpg"
                        };
                    }

                    var fileName = $"{Guid.NewGuid():N}_{DateTime.UtcNow.Ticks}{ext}";
                    var filePath = Path.Combine(uploadsDir, fileName);

                    using (var stream = new FileStream(filePath, FileMode.Create))
                    {
                        await targetFile.CopyToAsync(stream);
                    }

                    results.Add(new
                    {
                        Url = $"/uploads/products/{fileName}",
                        FileName = fileName,
                        OriginalName = targetFile.FileName
                    });
                }

                var urlList = new List<string>();
                foreach (var item in results)
                {
                    var prop = item.GetType().GetProperty("Url");
                    if (prop != null)
                    {
                        var u = prop.GetValue(item)?.ToString();
                        if (!string.IsNullOrEmpty(u)) urlList.Add(u);
                    }
                }

                return Ok(ApiResponse<object>.Ok(new
                {
                    Urls = urlList,
                    Url = urlList.FirstOrDefault(),
                    Files = results
                }, $"Đã tải lên {results.Count} ảnh thành công"));
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Lỗi khi tải nhiều ảnh lên server");
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ khi tải ảnh: {ex.Message}"));
            }
        }

        // ==============================================================
        // 3. POST: api/upload/base64 (Hỗ trợ upload ảnh dạng chuỗi Base64)
        // ==============================================================
        public class Base64UploadDto
        {
            public string? Base64 { get; set; }
            public string? FileName { get; set; }
        }

        [HttpPost("base64")]
        [DisableRequestSizeLimit]
        [RequestSizeLimit(104857600)] // 100MB
        public async Task<IActionResult> UploadBase64([FromBody] Base64UploadDto dto)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(dto?.Base64))
                {
                    return BadRequest(ApiResponse<object>.Fail("Dữ liệu Base64 không hợp lệ"));
                }

                var raw = dto.Base64.Trim();
                var ext = ".jpg";
                var base64Content = raw;

                if (raw.StartsWith("data:image", StringComparison.OrdinalIgnoreCase))
                {
                    var match = System.Text.RegularExpressions.Regex.Match(raw, @"data:image/(?<type>[a-zA-Z0-9\+\-]+);base64,(?<data>.+)");
                    if (match.Success)
                    {
                        ext = "." + match.Groups["type"].Value;
                        if (ext.Contains("+")) ext = ext.Split('+')[0];
                        base64Content = match.Groups["data"].Value;
                    }
                }

                var bytes = Convert.FromBase64String(base64Content);
                var uploadsDir = GetUploadsDirectory();
                var fileName = $"{Guid.NewGuid():N}_{DateTime.UtcNow.Ticks}{ext}";
                var filePath = Path.Combine(uploadsDir, fileName);

                await System.IO.File.WriteAllBytesAsync(filePath, bytes);
                var relativeUrl = $"/uploads/products/{fileName}";

                return Ok(ApiResponse<object>.Ok(new
                {
                    Url = relativeUrl,
                    FileName = fileName
                }, "Tải ảnh Base64 thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi khi giải mã Base64: {ex.Message}"));
            }
        }
    }
}
