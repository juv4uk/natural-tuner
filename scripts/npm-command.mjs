/**
 * Як кликати npm із коду: на Windows npm — це npm.cmd, а прямий виклик
 * npm без оболонки там кидає ENOENT.
 */
export const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm';
