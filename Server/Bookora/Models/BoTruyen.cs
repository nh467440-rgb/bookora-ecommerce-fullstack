using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Bookora.Models
{
    [Table("BoTruyen")]
    public class BoTruyen
    {
        [Key]
        public int BoTruyenId { get; set; }

        [Required]
        [StringLength(250)]
        public string TenBo { get; set; } = null!;

        [StringLength(150)]
        public string? TacGiaMacDinh { get; set; }

        [StringLength(150)]
        public string? NhaXuatBanMacDinh { get; set; }

        public int? TongSoTap { get; set; }

        [StringLength(50)]
        public string? TrangThaiPhatHanh { get; set; } = "Đang phát hành";

        public DateTime NgayTao { get; set; } = DateTime.Now;

        public virtual ICollection<SanPham> SanPhams { get; set; } = new List<SanPham>();
    }
}
