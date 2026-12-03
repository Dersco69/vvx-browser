const { contextBridge, ipcRenderer } = require('electron');
const OUT = new Set(['go','tab:new','tab:select','tab:close','win','nav','api','overlay','recent:get','recent:clear','settings:get','settings:set','uninstall']);
const IN = new Set(['tabs','loading','recent']);
contextBridge.exposeInMainWorld('vvx', {
  call: (c, ...a) => OUT.has(c) ? ipcRenderer.invoke(c, ...a) : Promise.reject(new Error('denied')),
  on: (c, f) => { if (IN.has(c)) ipcRenderer.on(c, (_, d) => f(d)); }
});
