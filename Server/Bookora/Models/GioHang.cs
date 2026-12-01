using System;
using System.ComponentModel.DataAnnotations;

namespace Bookora.Models
{
    public class GioHang
    {
        [Key]
        public int GioHangId { get; set; }
        [Required]
        public int NguoiDungId { get; set; }
        [Required]
        public DateTime NgayTao { get; set; } = DateTime.Now;
        public DateTime? NgayCapNhat { get; set; }
    }
}