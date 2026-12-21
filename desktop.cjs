const {app,BrowserWindow,session,shell,ipcMain,clipboard}=require('electron');
const path=require('node:path');
app.whenReady().then(()=>{
 const win=new BrowserWindow({width:1280,height:850,minWidth:380,minHeight:520,title:'Zaagplan Pro',icon:path.join(__dirname,'app-ui','icon-192.png'),autoHideMenuBar:true,webPreferences:{nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true,preload:path.join(__dirname,"desktop-preload.cjs")}});
 ipcMain.handle('zaagplan-copy',(event,value)=>{if(event.sender===win.webContents&&typeof value==='string')clipboard.writeText(value);});
 session.defaultSession.setPermissionRequestHandler((_contents,_permission,callback)=>callback(false));
 win.webContents.on('will-navigate',(e,url)=>{if(!url.startsWith('file://'))e.preventDefault();});
 win.webContents.setWindowOpenHandler(({url})=>{
   if(url.startsWith('blob:'))return {action:'allow',overrideBrowserWindowOptions:{webPreferences:{nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true}}};
   if(['https://github.com/ploeger06/zaagplan-pro/releases/latest','https://github.com/ploeger06/zaagplan-pro/releases/latest/download/Zaagplan-Pro-Windows.exe'].includes(url))shell.openExternal(url);
   return {action:'deny'};
 });
 win.loadFile(path.join(__dirname,'app-ui','index.html'),{query:{app:'windows'}});
});
app.on('window-all-closed',()=>app.quit());
