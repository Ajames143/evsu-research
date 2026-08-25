/**
 * Preload script.
 *
 * The SPA is a plain web app served over http://127.0.0.1 and needs no Node
 * access, so nothing is exposed here beyond a marker the UI can read if it ever
 * needs to behave differently inside the desktop shell.
 */
const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('rmeimsDesktop', {
  isDesktop: true,
  version: process.env.npm_package_version || null,
});
