using System;
using System.ComponentModel.DataAnnotations;

namespace Bookora.Models
{
    public class ThongBao
    {
        [Key]
        public int ThongBaoId { get; set; }
        [Required]
        public int NguoiDungId { get; set; }
        [Required, StringLength(200)]
        public string TieuDe { get; set; } = null!;
        [Required, StringLength(1000)]
        public string NoiDung { get; set; } = null!;
        [Required, StringLength(50)]
        public string LoaiThongBao { get; set; } = null!;
        public int? MaThamChieu { get; set; }
        [Required]
        public bool DaDoc { get; set; } = false;
        [Required]
        public DateTime NgayTao { get; set; } = DateTime.Now;
    }
}