import express from 'express';
import { createServer as createViteServer } from 'vite';
import dotenv from 'dotenv';

dotenv.config();

// Bỏ qua cảnh báo chứng chỉ SSL tự ký của localhost ASP.NET Core trong môi trường dev
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

const app = express();
const PORT = process.env.PORT || 3000;
const isProd = process.env.NODE_ENV === 'production';
const ASPNET_API_URL = process.env.ASPNET_API_URL || 'https://localhost:7131';
const ASPNET_HTTP_URL = 'http://localhost:5154';

// Middleware đọc toàn bộ body dạng raw Buffer để hỗ trợ cả JSON, Multipart (upload ảnh), Form-data
app.use('/api', express.raw({ type: '*/*', limit: '50mb' }));

// PROXY MIDDLEWARE: Tự động chuyển tiếp toàn bộ request /api và /uploads sang ASP.NET Core (SQL Server)
app.use(['/api', '/uploads'], async (req, res) => {
  const targetPath = `${req.baseUrl}${req.url}`;
  const targetUrls = [`${ASPNET_API_URL}${targetPath}`, `${ASPNET_HTTP_URL}${targetPath}`];

  // Chuẩn bị headers chuyển tiếp
  const headers = {};
  for (const [key, value] of Object.entries(req.headers)) {
    const lower = key.toLowerCase();
    if (['host', 'connection', 'content-length'].includes(lower)) continue;
    headers[key] = value;
  }

  const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
  const body = hasBody && req.body && Buffer.isBuffer(req.body) && req.body.length > 0 ? req.body : undefined;
  if (body) {
    headers['content-length'] = body.length.toString();
  }

  for (const targetUrl of targetUrls) {
    try {
      const response = await fetch(targetUrl, {
        method: req.method,
        headers,
        body
      });

      // Chuyển tiếp status code
      res.status(response.status);

      // Chuyển tiếp response headers
      response.headers.forEach((val, key) => {
        const lower = key.toLowerCase();
        if (lower !== 'transfer-encoding') {
          res.setHeader(key, val);
        }
      });

      // Trả dữ liệu thực từ ASP.NET Core về client
      const arrayBuffer = await response.arrayBuffer();
      return res.send(Buffer.from(arrayBuffer));
    } catch {
      // Tiếp tục thử target URL tiếp theo nếu port chính chưa phản hồi
    }
  }

  // Nếu cả 2 cổng ASP.NET Core đều không phản hồi
  return res.status(503).json({
    success: false,
    message: 'Không thể kết nối đến máy chủ ASP.NET Core (https://localhost:7131 / http://localhost:5154). Vui lòng đảm bảo backend đã được khởi chạy.'
  });
});

async function startServer() {
  const clientDir = import.meta.dirname || process.cwd();

  if (!isProd) {
    const vite = await createViteServer({
      root: clientDir,
      server: {
        middlewareMode: true,
        allowedHosts: true
      },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static('dist'));
    app.get('*', (req, res) => {
      res.sendFile('dist/index.html', { root: clientDir });
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`\n=============================================================`);
    console.log(`  🚀 Bookora Web running at:`);
    console.log(`     👉 Localhost: http://localhost:${PORT}`);
    console.log(`  🔄 Proxying API -> ASP.NET Core (https://localhost:7131 / http://localhost:5154)`);
    console.log(`=============================================================\n`);
  }).on('error', (err) => {
    console.error('Lỗi khởi động server:', err);
  });
}

startServer();
