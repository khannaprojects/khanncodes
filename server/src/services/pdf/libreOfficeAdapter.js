const { spawn } = require('child_process');
const path = require('path');
const fse = require('fs-extra');

const { MissingDependencyError, ConversionError } = require('./errors');

class LibreOfficeAdapter {
  constructor({
    binaryPath,
    tempDir,
    timeoutMs = 3 * 60 * 1000,
    logger
  } = {}) {
    this.binaryPath = binaryPath && binaryPath.trim() ? binaryPath.trim() : 'soffice';
    this.tempDir = tempDir ? path.resolve(tempDir) : null;
    this.timeoutMs = timeoutMs;
    this.logger = logger;
    this._available = null;
  }

  async isAvailable() {
    if (this._available !== null) {
      return this._available;
    }

    try {
      await this._run(['--version'], { wrapErrors: false, timeout: 10_000 });
      this._available = true;
    } catch (error) {
      this._available = false;
      if (this.logger) {
        this.logger.warn({ err: error, binaryPath: this.binaryPath }, 'LibreOffice binary not available');
      }
    }

    return this._available;
  }

  async ensureAvailable() {
    const available = await this.isAvailable();

    if (!available) {
      throw new MissingDependencyError('LibreOffice CLI is not available on the host system', {
        details: { binaryPath: this.binaryPath }
      });
    }
  }

  async convert({ inputPath, outputDir, format, extraArgs = [], signal } = {}) {
    if (!inputPath) {
      throw new ConversionError('Input path is required for LibreOffice conversion');
    }

    if (!format) {
      throw new ConversionError('Target format is required for LibreOffice conversion');
    }

    await this.ensureAvailable();

    const resolvedInput = path.resolve(inputPath);
    const resolvedOutputDir = outputDir ? path.resolve(outputDir) : this.tempDir;

    if (!resolvedOutputDir) {
      throw new ConversionError('An output directory is required for LibreOffice conversion');
    }

    await fse.ensureDir(resolvedOutputDir);

    const args = [
      '--headless',
      '--convert-to',
      format,
      resolvedInput,
      '--outdir',
      resolvedOutputDir,
      ...extraArgs
    ];

    await this._run(args, { signal });

    const outputPath = await this._resolveOutputPath({ inputPath: resolvedInput, outputDir: resolvedOutputDir, format });

    const exists = await fse.pathExists(outputPath);

    if (!exists) {
      throw new ConversionError('LibreOffice conversion completed without producing an output file', {
        details: { inputPath: resolvedInput, outputDir: resolvedOutputDir, format }
      });
    }

    return outputPath;
  }

  async _resolveOutputPath({ inputPath, outputDir, format }) {
    const parsed = path.parse(inputPath);
    const targetExtension = this._normalizeFormatToExtension(format);

    const expectedPath = path.join(outputDir, `${parsed.name}.${targetExtension}`);

    if (await fse.pathExists(expectedPath)) {
      return expectedPath;
    }

    const entries = await fse.readdir(outputDir);

    if (entries.length === 1) {
      return path.join(outputDir, entries[0]);
    }

    const mostRecent = await entries.reduce(async (accPromise, entry) => {
      const acc = await accPromise;
      const candidatePath = path.join(outputDir, entry);
      const stats = await fse.stat(candidatePath);

      if (!acc || stats.mtimeMs > acc.stats.mtimeMs) {
        return { path: candidatePath, stats };
      }

      return acc;
    }, Promise.resolve(null));

    if (mostRecent) {
      return mostRecent.path;
    }

    return expectedPath;
  }

  _normalizeFormatToExtension(format) {
    if (!format) {
      return '';
    }

    const cleanFormat = format.includes(':') ? format.split(':')[0] : format;

    return cleanFormat.replace('.', '').toLowerCase();
  }

  _run(args, { wrapErrors = true, signal, timeout } = {}) {
    return new Promise((resolve, reject) => {
      const child = spawn(this.binaryPath, args, {
        stdio: ['ignore', 'pipe', 'pipe']
      });

      let stdout = '';
      let stderr = '';
      let completed = false;

      let timeoutId;

      const killChild = (reason) => {
        if (completed) {
          return;
        }

        if (timeoutId) {
          clearTimeout(timeoutId);
        }

        completed = true;
        child.kill('SIGKILL');
        reject(reason);
      };

      if (timeout || this.timeoutMs) {
        timeoutId = setTimeout(() => {
          killChild(new ConversionError('LibreOffice command timed out', {
            details: { args }
          }));
        }, timeout || this.timeoutMs);
      }

      if (signal) {
        if (signal.aborted) {
          killChild(new ConversionError('LibreOffice command aborted by signal', { details: { args } }));
          return;
        }

        signal.addEventListener('abort', () => {
          killChild(new ConversionError('LibreOffice command aborted by signal', { details: { args } }));
        });
      }

      child.stdout.on('data', (data) => {
        stdout += data.toString();
      });

      child.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      child.on('error', (error) => {
        if (timeoutId) {
          clearTimeout(timeoutId);
        }

        if (completed) {
          return;
        }

        if (wrapErrors) {
          reject(
            new ConversionError('Failed to execute LibreOffice command', {
              cause: error,
              details: { args }
            })
          );
        } else {
          reject(error);
        }
      });

      child.on('close', (code) => {
        if (timeoutId) {
          clearTimeout(timeoutId);
        }

        if (completed) {
          return;
        }

        completed = true;

        if (code === 0) {
          resolve({ code, stdout, stderr });
          return;
        }

        const error = new ConversionError('LibreOffice command failed', {
          details: {
            args,
            code,
            stdout: stdout.trim(),
            stderr: stderr.trim()
          }
        });

        if (wrapErrors) {
          reject(error);
        } else {
          reject(Object.assign(error, { stdout, stderr }));
        }
      });
    });
  }
}

module.exports = LibreOfficeAdapter;
