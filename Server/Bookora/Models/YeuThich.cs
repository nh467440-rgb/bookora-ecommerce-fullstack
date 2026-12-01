using System;
using System.ComponentModel.DataAnnotations;

namespace Bookora.Models
{
    public class YeuThich
    {
        [Key]
        public int YeuThichId { get; set; }
        [Required]
        public int NguoiDungId { get; set; }
        [Required]
        public int SanPhamId { get; set; }
        [Required]
        public DateTime NgayThem { get; set; } = DateTime.Now;
    }
}
