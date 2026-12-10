/**
 * serve.js — 零依赖的本地静态服务器（Node.js）
 * 用途：为纯静态站点提供 HTTP 服务，避免 file:// 下 fetch 本地 JSON 被浏览器拦截。
 * 用法：node serve.js [端口]        默认端口 8936
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');

const ROOT = __dirname;
const PORT = Number(process.argv[2] || process.env.PORT || 8936);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8'
};

function send(res, code, body, type) {
  res.writeHead(code, {
    'Content-Type': type || 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

const server = http.createServer((req, res) => {
  let pathname;
  try {
    pathname = decodeURIComponent(url.parse(req.url).pathname);
  } catch (e) {
    return send(res, 400, '400 请求路径不合法');
  }

  // 目录请求补 index.html
  let rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  if (rel.endsWith('/')) rel += 'index.html';

  const abs = path.resolve(ROOT, rel);
  // 防目录穿越
  if (!abs.startsWith(ROOT)) return send(res, 403, '403 禁止访问');

  fs.stat(abs, (err, stat) => {
    if (err || !stat.isFile()) {
      send(res, 404, '404 未找到：' + rel);
      return;
    }
    const type = MIME[path.extname(abs).toLowerCase()] || 'application/octet-stream';
    const total = stat.size;
    const headers = {
      'Content-Type': type,
      'Cache-Control': 'no-store',
      'Accept-Ranges': 'bytes'
    };

    // 支持 Range / 206，Safari 与移动端浏览器播放 MP4 时需要
    const range = req.headers.range;
    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (!match) {
        res.writeHead(416, { ...headers, 'Content-Range': 'bytes */' + total });
        return res.end();
      }

      let start;
      let end;
      if (match[1] === '') {
        const suffix = parseInt(match[2], 10);
        if (!Number.isFinite(suffix) || suffix <= 0) {
          res.writeHead(416, { ...headers, 'Content-Range': 'bytes */' + total });
          return res.end();
        }
        start = Math.max(total - suffix, 0);
        end = total - 1;
      } else {
        start = parseInt(match[1], 10);
        end = match[2] === '' ? total - 1 : parseInt(match[2], 10);
      }

      if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= total) {
        res.writeHead(416, { ...headers, 'Content-Range': 'bytes */' + total });
        return res.end();
      }
      end = Math.min(end, total - 1);

      res.writeHead(206, {
        ...headers,
        'Content-Range': 'bytes ' + start + '-' + end + '/' + total,
        'Content-Length': end - start + 1
      });
      if (req.method === 'HEAD') return res.end();
      fs.createReadStream(abs, { start, end }).pipe(res);
      return;
    }

    res.writeHead(200, { ...headers, 'Content-Length': total });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(abs).pipe(res);
  });
});

function openBrowser() {
  if (process.platform === 'win32' && process.argv.indexOf('--no-open') === -1) {
    const target = 'http://127.0.0.1:' + PORT + '/index.html';
    setTimeout(() => {
      require('child_process').exec('cmd /c start "" "' + target + '"', () => {});
    }, 500);
  }
}

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    // 端口已被占用：先判断是不是本站的预览服务，是则直接打开浏览器
    const probe = http.get({ host: '127.0.0.1', port: PORT, path: '/index.html', timeout: 1800 }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => {
        if (body.length < 6000) body += chunk;
      });
      res.on('end', () => {
        if (res.statusCode === 200 && body.indexOf('鸿远能源装备集团') > -1) {
          console.log('\n[提示] 预览服务已经在运行，无需重复启动。');
          console.log('地址：http://127.0.0.1:' + PORT + '/index.html\n');
          openBrowser();
          process.exit(2);
        }
        console.error('\n[错误] 端口 ' + PORT + ' 已被其他程序占用。');
        console.error('请关闭占用该端口的程序，或用其他端口启动：node serve.js 8940\n');
        process.exit(1);
      });
    });
    probe.on('timeout', () => probe.destroy());
    probe.on('error', () => {
      console.error('\n[错误] 端口 ' + PORT + ' 已被占用。');
      console.error('请关闭占用该端口的程序，或用其他端口启动：node serve.js 8940\n');
      process.exit(1);
    });
  } else {
    console.error('[错误] ' + err.message);
    process.exit(1);
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log('');
  console.log('  鸿远集团企业官网 · 本地预览');
  console.log('  根目录：' + ROOT);
  console.log('  地址：http://127.0.0.1:' + PORT + '/index.html');
  console.log('  按 Ctrl+C 停止服务');
  console.log('');

  // 自动打开默认浏览器（Windows）；传 --no-open 可关闭
  openBrowser();
});
