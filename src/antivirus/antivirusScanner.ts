export interface ScanResult {
  clean: boolean;
  reason?: string;
}

export interface AntivirusScanner {
  scan(filePath: string): Promise<ScanResult>;
}
