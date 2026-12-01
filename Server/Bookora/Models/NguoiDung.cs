using System;
using System.ComponentModel.DataAnnotations;

namespace Bookora.Models
{
    public class NguoiDung
    {
        [Key]
        public int NguoiDungId { get; set; }
        [Required, StringLength(100)]
        public string HoTen { get; set; } = null!;
        [Required, StringLength(150)]
        public string Email { get; set; } = null!;
        [Required, StringLength(255)]
        public string MatKhau { get; set; } = null!;
        [StringLength(20)]
        public string? SoDienThoai { get; set; }
        [StringLength(500)]
        public string? AnhDaiDien { get; set; }
        [Required, StringLength(30)]
        public string VaiTro { get; set; } = null!;
        [Required]
        public bool TrangThai { get; set; } = true;
        [StringLength(30)]
        public string? TrangThaiNguoiBan { get; set; }
        [Required]
        public bool EmailDaXacThuc { get; set; } = false;
        [Required]
        public DateTime NgayTao { get; set; } = DateTime.Now;
        public DateTime? NgayCapNhat { get; set; }
        [StringLength(500)]
        public string? RefreshToken { get; set; }
        public DateTime? RefreshTokenExpiryTime { get; set; }
        [Required]
        public bool DaXoa { get; set; } = false;

        // ==========================================
        // NAVIGATION PROPERTIES
        // ==========================================
        public virtual CuaHang? CuaHang { get; set; }
    }
}