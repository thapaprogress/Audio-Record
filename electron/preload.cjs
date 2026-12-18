const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('clonedeckDesktop', {
  isDesktopApp: true,
  platform: process.platform,
});
