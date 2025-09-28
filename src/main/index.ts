import { app, shell, BrowserWindow, ipcMain } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import * as http from 'http'
import * as fs from 'fs'
import * as path from 'path'
import { URL } from 'url'

// 静态服务器变量
let webServer: http.Server | null = null
let webServerPort = 0

// MIME类型映射
const mimeTypes: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.eot': 'font/eot'
}

// 创建静态文件服务器
function createWebServer(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      // CORS 头
      res.setHeader('Access-Control-Allow-Origin', '*')
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
      
      if (req.method === 'OPTIONS') {
        res.writeHead(200)
        res.end()
        return
      }

      try {
        const parsedUrl = new URL(req.url || '/', `http://localhost:${webServerPort}`)
        let pathname = parsedUrl.pathname

        // 默认页面
        if (pathname === '/') {
          pathname = '/index.html'
        }

        // 构建文件路径
        const rendererPath = is.dev 
          ? join(process.cwd(), 'out/renderer') 
          : join(__dirname, '../renderer')
        
        const filePath = join(rendererPath, pathname)
        
        // 检查文件是否存在
        if (!fs.existsSync(filePath)) {
          res.writeHead(404, { 'Content-Type': 'text/plain' })
          res.end('File not found')
          return
        }

        // 获取文件扩展名和MIME类型
        const ext = path.extname(filePath).toLowerCase()
        const contentType = mimeTypes[ext] || 'application/octet-stream'

        // 读取并返回文件
        fs.readFile(filePath, (err, content) => {
          if (err) {
            res.writeHead(500, { 'Content-Type': 'text/plain' })
            res.end('Server error: ' + err.code)
            return
          }

          res.writeHead(200, { 'Content-Type': contentType })
          res.end(content)
        })

      } catch (error) {
        res.writeHead(400, { 'Content-Type': 'text/plain' })
        res.end('Bad request')
      }
    })

    // 监听随机可用端口
    server.listen(0, 'localhost', () => {
      const address = server.address()
      if (address && typeof address === 'object') {
        webServer = server
        webServerPort = address.port
        resolve(address.port)
      } else {
        reject(new Error('Failed to get server address'))
      }
    })

    server.on('error', (err) => {
      reject(err)
    })
  })
}

// 停止Web服务器
function stopWebServer(): void {
  if (webServer) {
    webServer.close()
    webServer = null
    webServerPort = 0
  }
}

function createWindow(): void {
  // Create the browser window.
  const mainWindow = new BrowserWindow({
    width: 1920,
    height: 1080,
    show: true,
    autoHideMenuBar: true,
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: false,
      allowRunningInsecureContent: true,
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
    mainWindow.focus()
    // mainWindow.webContents.openDevTools()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}
app.whenReady().then(async () => {
  electronApp.setAppUserModelId('com.electron')

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  // 启动Web服务器
  try {
    await createWebServer()
    console.log(`Web server started on port ${webServerPort}`)
  } catch (error) {
    console.error('Failed to start web server:', error)
  }

  // 设置IPC处理
  ipcMain.handle('get-web-server-url', () => {
    if (webServerPort > 0) {
      return `http://localhost:${webServerPort}/#/`
    }
    return null
  })

  createWindow()

  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  stopWebServer() // 停止Web服务器
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('before-quit', () => {
  stopWebServer() // 应用退出前停止Web服务器
})
