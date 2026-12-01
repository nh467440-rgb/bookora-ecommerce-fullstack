import React, { useState, useEffect } from 'react';
import axios from 'axios';
import './App.css'; 

function App() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    // Hàm gọi API lấy danh sách sản phẩm
    const fetchProducts = async () => {
      try {
        setLoading(true);
        // Thay thế bằng đường dẫn API thực tế của bạn
        const response = await axios.get('https://localhost:7131/api/product');
        setProducts(response.data);
        setError(null);
      } catch (err) {
        console.error("Lỗi gọi API:", err);
        setError("Không thể lấy dữ liệu từ Server. Vui lòng kiểm tra lại kết nối.");
      } finally {
        setLoading(false);
      }
    };

    fetchProducts();
  }, []); // [] đảm bảo chỉ chạy 1 lần khi component mount

  // Hàm định dạng tiền tệ Việt Nam (VNĐ)
  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(amount);
  };

  // Hàm định dạng ngày tháng (từ '2026-10-05T13:39:30' sang '05/10/2026')
  const formatDate = (dateString) => {
    if (!dateString) return '';
    const date = new Date(dateString);
    return date.toLocaleDateString('vi-VN');
  };

  return (
    <div className="container">
      <h2>Danh Sách Sản Phẩm (API)</h2>

      {/* Hiển thị trạng thái Loading hoặc Lỗi */}
      {loading && <p>Đang tải dữ liệu...</p>}
      {error && <p className="error-text">{error}</p>}

      {/* Hiển thị Bảng khi có dữ liệu */}
      {!loading && !error && products.length === 0 && <p>Không có sản phẩm nào.</p>}
      
      {!loading && !error && products.length > 0 && (
        <div className="table-responsive">
          <table className="product-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Tên Sản Phẩm</th>
                <th>Tác Giả / NXB</th>
                <th>Giá (Khuyến Mãi)</th>
                <th>Kho</th>
                <th>Thông Tin Khác</th>
                <th>Ngày Tạo</th>
                <th>Trạng Thái</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.sanPhamId}>
                  <td>{p.sanPhamId}</td>
                  <td>
                    <strong>{p.tenSanPham}</strong>
                    <br />
                    <small className="text-muted">ISBN: {p.isbn}</small>
                  </td>
                  <td>
                    {p.tacGia} <br/> 
                    <small className="text-muted">{p.nhaXuatBan}</small>
                  </td>
                  <td>
                    {p.giaKhuyenMai > 0 && p.giaKhuyenMai < p.gia ? (
                      <>
                        <span className="price-sale">{formatCurrency(p.giaKhuyenMai)}</span>
                        <br />
                        <span className="price-old">{formatCurrency(p.gia)}</span>
                      </>
                    ) : (
                      <span className="price-normal">{formatCurrency(p.gia)}</span>
                    )}
                  </td>
                  <td>
                    Tồn: {p.soLuongTon} <br/> 
                    Đã bán: {p.soLuongDaBan}
                  </td>
                  <td>
                    Ngôn ngữ: {p.ngonNgu} <br/>
                    Độ tuổi: {p.doTuoi}
                  </td>
                  <td>{formatDate(p.ngayTao)}</td>
                  <td>
                    <span className={`status-badge ${p.trangThaiHoatDong ? 'active' : 'inactive'}`}>
                      {p.trangThai}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default App;