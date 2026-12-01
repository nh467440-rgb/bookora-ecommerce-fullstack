using System;
using System.ComponentModel.DataAnnotations;

namespace Bookora.Models
{
    public class Banner
    {
        [Key]
        public int BannerId { get; set; }
        [Required, StringLength(200)]
        public string TieuDe { get; set; } = null!;
        [Required, StringLength(500)]
        public string HinhAnh { get; set; } = null!;
        [StringLength(500)]
        public string? DuongDanLienKet { get; set; }
        [Required]
        public int ThuTuHienThi { get; set; }
        public DateTime? NgayBatDau { get; set; }
        public DateTime? NgayKetThuc { get; set; }
        [Required]
        public bool TrangThai { get; set; } = true;
        [Required]
        public DateTime NgayTao { get; set; } = DateTime.Now;
    }
}