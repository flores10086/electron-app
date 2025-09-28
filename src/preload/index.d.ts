import { ElectronAPI } from '@electron-toolkit/preload'

declare global {
  interface Window {
    electron: ElectronAPI & {
      getWebServerUrl: () => Promise<string | null>
    }
    api: {
      getWebServerUrl: () => Promise<string | null>
    }
  }
}
