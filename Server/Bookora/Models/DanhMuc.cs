using System;
using System.ComponentModel.DataAnnotations;

namespace Bookora.Models
{
    public class DanhMuc
    {
        [Key]
        public int DanhMucId { get; set; }

        [Required]
        [StringLength(100)]
        public string TenDanhMuc { get; set; } = null!;

        [StringLength(500)]
        public string? MoTa { get; set; }

        [StringLength(500)]
        public string? AnhDanhMuc { get; set; }

        [Required]
        public bool TrangThai { get; set; } = true;

        [Required]
        public DateTime NgayTao { get; set; } = DateTime.Now;
    }
}
