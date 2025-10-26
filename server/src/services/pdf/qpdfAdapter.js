const { spawn } = require('child_process');
const path = require('path');
const fse = require('fs-extra');

const { MissingDependencyError, OperationError, PasswordRequiredError } = require('./errors');

class QpdfAdapter {
  constructor({
    binaryPath,
    timeoutMs = 60_000,
    logger
  } = {}) {
    this.binaryPath = binaryPath && binaryPath.trim() ? binaryPath.trim() : 'qpdf';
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
        this.logger.warn({ err: error, binaryPath: this.binaryPath }, 'QPDF binary not available');
      }
    }

    return this._available;
  }

  async ensureAvailable() {
    const available = await this.isAvailable();

    if (!available) {
      throw new MissingDependencyError('QPDF CLI is not available on the host system', {
        details: { binaryPath: this.binaryPath }
      });
    }
  }

  async encrypt({ inputPath, outputPath, userPassword, ownerPassword, options = {}, signal } = {}) {
    if (!inputPath || !outputPath) {
      throw new OperationError('Input and output paths are required to encrypt a PDF');
    }

    if (!userPassword && !ownerPassword) {
      throw new PasswordRequiredError('A user or owner password is required to encrypt the PDF');
    }

    await this.ensureAvailable();

    const resolvedInput = path.resolve(inputPath);
    const resolvedOutput = path.resolve(outputPath);

    await fse.ensureDir(path.dirname(resolvedOutput));

    const normalizedUserPassword = userPassword || ownerPassword;
    const normalizedOwnerPassword = ownerPassword || userPassword;

    const strength = options.strength || '256';

    const args = [
      '--encrypt',
      normalizedUserPassword || '-',
      normalizedOwnerPassword || '-',
      strength,
      '--'
    ];

    if (options.allowPrinting === false) {
      args.push('--disallow-print');
    }

    if (options.allowCopy === false) {
      args.push('--disallow-copy');
    }

    args.push(resolvedInput, resolvedOutput);

    await this._run(args, { signal });

    return resolvedOutput;
  }

  async decrypt({ inputPath, outputPath, password, signal } = {}) {
    if (!inputPath || !outputPath) {
      throw new OperationError('Input and output paths are required to decrypt a PDF');
    }

    if (!password) {
      throw new PasswordRequiredError('A password is required to unlock the PDF');
    }

    await this.ensureAvailable();

    const resolvedInput = path.resolve(inputPath);
    const resolvedOutput = path.resolve(outputPath);

    await fse.ensureDir(path.dirname(resolvedOutput));

    const args = [`--password=${password}`, '--decrypt', resolvedInput, resolvedOutput];

    await this._run(args, { signal });

    return resolvedOutput;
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
          killChild(
            new OperationError('QPDF command timed out', {
              details: { args }
            })
          );
        }, timeout || this.timeoutMs);
      }

      if (signal) {
        if (signal.aborted) {
          killChild(new OperationError('QPDF command aborted by signal', { details: { args } }));
          return;
        }

        signal.addEventListener('abort', () => {
          killChild(new OperationError('QPDF command aborted by signal', { details: { args } }));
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
            new OperationError('Failed to execute QPDF command', {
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

        const error = new OperationError('QPDF command failed', {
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

module.exports = QpdfAdapter;
