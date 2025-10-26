import fs from 'fs-extra';
import { AntivirusScanner, ScanResult } from './antivirusScanner';

const EICAR_SIGNATURE = 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';

/**
 * Placeholder scanner that simulates ClamAV behaviour. It rejects files containing the EICAR string.
 */
export class ClamAVScanner implements AntivirusScanner {
  async scan(filePath: string): Promise<ScanResult> {
    const buffer = await fs.readFile(filePath);
    const content = buffer.toString('utf8');
    if (content.includes(EICAR_SIGNATURE)) {
      return {
        clean: false,
        reason: 'EICAR test signature detected.'
      };
    }

    return { clean: true };
  }
}
