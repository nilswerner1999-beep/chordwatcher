import { app, BrowserWindow, dialog, ipcMain, Menu, type Rectangle, screen, session, shell } from 'electron'
import { readFileSync, writeFileSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'

// Fenstergrößen merken
interface Bounds {
  main?: Rectangle & { maximized?: boolean }
  mini?: Rectangle
}
const boundsFile = () => join(app.getPath('userData'), 'window-bounds.json')
function readBounds(): Bounds {
  try {
    return JSON.parse(readFileSync(boundsFile(), 'utf8')) as Bounds
  } catch {
    return {}
  }
}
function writeBounds(patch: Bounds): void {
  try {
    writeFileSync(boundsFile(), JSON.stringify({ ...readBounds(), ...patch }))
  } catch {
    /* egal */
  }
}
/** nur übernehmen, wenn die Position noch auf einem Bildschirm liegt */
function visible(b: Rectangle | undefined): Rectangle | undefined {
  if (!b) return undefined
  const ok = screen.getAllDisplays().some((d) => {
    const a = d.workArea
    return b.x + 60 > a.x && b.y + 30 > a.y && b.x < a.x + a.width - 60 && b.y < a.y + a.height - 30
  })
  return ok ? b : undefined
}

let mainWin: BrowserWindow | null = null
let miniWin: BrowserWindow | null = null

const RENDERER_URL = process.env['ELECTRON_RENDERER_URL']

function isOwnUrl(url: string | undefined): boolean {
  if (!url) return false
  if (RENDERER_URL && url.startsWith(RENDERER_URL)) return true
  return url.startsWith('file://')
}

function load(win: BrowserWindow, search = ''): void {
  if (RENDERER_URL) void win.loadURL(RENDERER_URL + (search ? `?${search}` : ''))
  else void win.loadFile(join(__dirname, '../renderer/index.html'), { search })
}

const webPreferences = {
  preload: join(__dirname, '../preload/index.js'),
  sandbox: true,
  contextIsolation: true,
  nodeIntegration: false,
  spellcheck: false
}

function createMain(): void {
  const saved = readBounds().main
  const pos = visible(saved)
  mainWin = new BrowserWindow({
    width: saved?.width ?? 1440,
    height: saved?.height ?? 960,
    ...(pos ? { x: pos.x, y: pos.y } : {}),
    minWidth: 1000,
    minHeight: 700,
    backgroundColor: '#f2d27c',
    title: 'ChordWatcher',
    autoHideMenuBar: true,
    show: false,
    webPreferences
  })
  mainWin.once('ready-to-show', () => {
    if (saved?.maximized) mainWin?.maximize()
    mainWin?.show()
  })
  mainWin.on('close', () => {
    if (!mainWin) return
    writeBounds({ main: { ...mainWin.getNormalBounds(), maximized: mainWin.isMaximized() } })
  })
  mainWin.on('closed', () => {
    mainWin = null
    miniWin?.close()
  })
  mainWin.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  mainWin.webContents.on('will-navigate', (e, url) => {
    if (!isOwnUrl(url)) e.preventDefault()
  })
  load(mainWin)
}

function createMini(): void {
  if (miniWin) {
    miniWin.showInactive()
    return
  }
  const { workArea } = screen.getPrimaryDisplay()
  const saved = visible(readBounds().mini)
  miniWin = new BrowserWindow({
    width: saved?.width ?? 470,
    height: saved?.height ?? 220,
    minWidth: 380,
    minHeight: 180,
    x: saved?.x ?? workArea.x + workArea.width - 500,
    y: saved?.y ?? workArea.y + 32,
    frame: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    focusable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    backgroundColor: '#f2d27c',
    title: 'ChordWatcher Mini',
    show: false,
    webPreferences
  })
  miniWin.setAlwaysOnTop(true, 'floating')
  miniWin.once('ready-to-show', () => miniWin?.showInactive())
  miniWin.on('close', () => {
    if (miniWin) writeBounds({ mini: miniWin.getBounds() })
  })
  miniWin.on('closed', () => {
    miniWin = null
    mainWin?.webContents.send('cw:mini-changed', false)
  })
  load(miniWin, 'mini=1')
  mainWin?.webContents.send('cw:mini-changed', true)
}

function registerIpc(): void {
  ipcMain.on('cw:state', (_e, snapshot: unknown) => {
    miniWin?.webContents.send('cw:state', snapshot)
  })
  ipcMain.on('cw:mini-request-state', () => {
    mainWin?.webContents.send('cw:mini-request-state')
  })
  ipcMain.handle('cw:mini-toggle', () => {
    if (miniWin) {
      miniWin.close()
      return false
    }
    createMini()
    return true
  })
  ipcMain.handle('cw:mini-pin', (_e, pinned: boolean) => {
    miniWin?.setAlwaysOnTop(!!pinned, 'floating')
    return !!pinned
  })
  ipcMain.on('cw:mini-close', () => miniWin?.close())
  ipcMain.on('cw:focus-main', () => {
    if (!mainWin) return
    if (mainWin.isMinimized()) mainWin.restore()
    mainWin.show()
    mainWin.focus()
  })
  ipcMain.on('cw:open-external', (_e, url: string) => {
    if (typeof url === 'string' && /^https:\/\//.test(url)) void shell.openExternal(url)
  })
  ipcMain.handle('cw:version', () => app.getVersion())
  ipcMain.handle(
    'cw:save-file',
    async (_e, req: { name: string; data: Uint8Array | string; filters?: { name: string; extensions: string[] }[] }) => {
      const parent = mainWin ?? undefined
      const opts = { defaultPath: join(app.getPath('documents'), req.name), filters: req.filters }
      const res = parent ? await dialog.showSaveDialog(parent, opts) : await dialog.showSaveDialog(opts)
      if (res.canceled || !res.filePath) return null
      await writeFile(res.filePath, typeof req.data === 'string' ? req.data : Buffer.from(req.data))
      return res.filePath
    }
  )
}

function grantMidi(): void {
  const ses = session.defaultSession
  ses.setPermissionRequestHandler((wc, permission, callback, details) => {
    const own = isOwnUrl(details.requestingUrl ?? wc.getURL())
    callback(own && (permission === 'midi' || permission === 'midiSysex'))
  })
  ses.setPermissionCheckHandler((wc, permission, requestingOrigin) => {
    if (permission !== 'midi' && permission !== 'midiSysex') return false
    return isOwnUrl(wc?.getURL() ?? requestingOrigin) || requestingOrigin === 'file://'
  })
}

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (!mainWin) return
    if (mainWin.isMinimized()) mainWin.restore()
    mainWin.focus()
  })
  app.whenReady().then(() => {
    app.setAppUserModelId('de.nils.chordwatcher')
    // Endnutzer-App: kein Entwickler-Menü (Neu laden, DevTools) unter Windows und Linux
    if (process.platform !== 'darwin') Menu.setApplicationMenu(null)
    grantMidi()
    registerIpc()
    createMain()
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createMain()
    })
  })
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
}
