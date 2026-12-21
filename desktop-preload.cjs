const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('DesktopZaag',{copyText:value=>ipcRenderer.invoke('zaagplan-copy',value)});
