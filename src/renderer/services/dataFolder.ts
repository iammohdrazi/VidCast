/**
 * Pure path helpers for resolving VidCast's data folder (<installDir>/data/).
 * Falls back to userData only when the install directory is not writable.
 */
export interface DataFolderInfo {
  baseDir: string;
  catalogDir: string;
  assetsDir: string;
  previewsDir: string;
  tempDir: string;
  usedFallback: boolean;
}

export function resolveDataFolderChoice(
  installDir: string,
  userDataDir: string,
  isInstallDirWritable: boolean
): DataFolderInfo {
  const sep = installDir.includes('\\') ? '\\' : '/';
  const root = isInstallDirWritable
    ? `${installDir.replace(/[\\/]+$/, '')}${sep}data`
    : `${userDataDir.replace(/[\\/]+$/, '')}${sep}data`;

  return {
    baseDir: root,
    catalogDir: `${root}${sep}catalog`,
    assetsDir: `${root}${sep}assets`,
    previewsDir: `${root}${sep}previews`,
    tempDir: `${root}${sep}temp`,
    usedFallback: !isInstallDirWritable
  };
}
