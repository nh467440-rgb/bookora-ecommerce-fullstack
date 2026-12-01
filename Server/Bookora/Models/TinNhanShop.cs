using System;
using System.ComponentModel.DataAnnotations;

namespace Bookora.Models
{
    public class TinNhanShop
    {
        [Key]
        public int TinNhanId { get; set; }

        [Required]
        public int NguoiDungId { get; set; }

        [Required]
        public int CuaHangId { get; set; }

        [Required]
        [StringLength(20)]
        public string NguoiGui { get; set; } = "Customer"; // "Customer" hoặc "Shop"

        [Required]
        public string NoiDung { get; set; } = string.Empty;

        public int? SanPhamId { get; set; }

        public bool DaDoc { get; set; } = false;

        public DateTime NgayTao { get; set; } = DateTime.Now;
    }
}
