const fs = require('fs');
const { pipeline } = require('stream/promises');
const path = require('path');
const fse = require('fs-extra');
const { v4: uuidv4 } = require('uuid');

const config = require('../config');
const logger = require('../logger');

const FILE_MODE = 0o600;
const DIRECTORY_MODE = 0o700;

class StorageService {
  constructor({ baseDir, tempDir, logger: loggerInstance } = {}) {
    if (!baseDir) {
      throw new Error('StorageService requires a baseDir');
    }

    if (!tempDir) {
      throw new Error('StorageService requires a tempDir');
    }

    this.baseDir = path.resolve(baseDir);
    this.tempDir = path.resolve(tempDir);
    this.logger = loggerInstance;
    this._ensurePromise = null;
  }

  async ensureReady() {
    if (!this._ensurePromise) {
      this._ensurePromise = Promise.all([
        fse.ensureDir(this.baseDir, { mode: DIRECTORY_MODE }),
        fse.ensureDir(this.tempDir, { mode: DIRECTORY_MODE })
      ]).catch((error) => {
        this._ensurePromise = null;
        throw error;
      });
    }

    return this._ensurePromise;
  }

  async saveBuffer(buffer, options = {}) {
    if (!Buffer.isBuffer(buffer)) {
      throw new TypeError('saveBuffer expects a Buffer instance');
    }

    await this.ensureReady();

    const { filename = 'file', mimeType, metadata, extension } = options;
    const { id, targetPath } = this._prepareTarget(filename, extension);

    await fse.writeFile(targetPath, buffer, { mode: FILE_MODE });

    const reference = await this._createReference({
      id,
      filePath: targetPath,
      originalName: filename,
      mimeType,
      metadata
    });

    return reference;
  }

  async saveStream(readable, options = {}) {
    if (!readable || typeof readable.pipe !== 'function') {
      throw new TypeError('saveStream expects a readable stream');
    }

    await this.ensureReady();

    const { filename = 'file', mimeType, metadata, extension } = options;
    const { id, targetPath } = this._prepareTarget(filename, extension);

    const writable = fs.createWriteStream(targetPath, { mode: FILE_MODE });
    await pipeline(readable, writable);

    const reference = await this._createReference({
      id,
      filePath: targetPath,
      originalName: filename,
      mimeType,
      metadata
    });

    return reference;
  }

  async saveFile(filePath, options = {}) {
    await this.ensureReady();

    const absoluteInput = path.resolve(filePath);
    const exists = await fse.pathExists(absoluteInput);

    if (!exists) {
      throw new Error(`File not found: ${absoluteInput}`);
    }

    const { filename = path.basename(absoluteInput), mimeType, metadata, extension } = options;
    const { id, targetPath } = this._prepareTarget(filename, extension);

    await fse.copy(absoluteInput, targetPath, { mode: FILE_MODE });

    const reference = await this._createReference({
      id,
      filePath: targetPath,
      originalName: filename,
      mimeType,
      metadata
    });

    return reference;
  }

  async createTempDir(prefix = 'pdf-tools-') {
    await this.ensureReady();
    const normalizedPrefix = prefix.endsWith('-') ? prefix : `${prefix}-`;

    return fs.promises.mkdtemp(path.join(this.tempDir, normalizedPrefix));
  }

  async createTempFile({ extension } = {}) {
    await this.ensureReady();

    const id = uuidv4();
    const safeExtension = this._normalizeExtension(extension);
    const filePath = path.join(this.tempDir, `${id}${safeExtension}`);

    await fse.ensureFile(filePath);
    await fse.chmod(filePath, FILE_MODE);

    return filePath;
  }

  async read(ref) {
    const filePath = this.resolvePath(ref);
    return fse.readFile(filePath);
  }

  getReadStream(ref) {
    const filePath = this.resolvePath(ref);
    return fs.createReadStream(filePath);
  }

  async delete(ref) {
    const filePath = this.resolvePath(ref);

    try {
      await fse.remove(filePath);
    } catch (error) {
      if (error.code !== 'ENOENT') {
        throw error;
      }

      if (this.logger) {
        this.logger.warn({ filePath }, 'Attempted to delete missing file');
      }
    }
  }

  async cleanup(options = {}) {
    await this.ensureReady();

    const { includeTemp = false } = options;

    await fse.emptyDir(this.baseDir);

    if (includeTemp) {
      await fse.emptyDir(this.tempDir);
    }
  }

  resolvePath(ref) {
    if (!ref) {
      throw new Error('resolvePath expects a reference or file path string');
    }

    if (typeof ref === 'string') {
      return path.resolve(ref);
    }

    if (ref.path) {
      return path.resolve(ref.path);
    }

    if (ref.filename) {
      return path.resolve(this.baseDir, ref.filename);
    }

    if (ref.id) {
      return path.resolve(this.baseDir, ref.id);
    }

    throw new Error('Invalid storage reference');
  }

  _prepareTarget(filename, forcedExtension) {
    const extension = this._normalizeExtension(forcedExtension || path.extname(filename));
    const baseId = uuidv4();
    const id = extension ? `${baseId}${extension}` : baseId;
    const targetPath = path.join(this.baseDir, id);

    return { id, targetPath };
  }

  async _stat(filePath) {
    const stats = await fse.stat(filePath);

    return {
      size: stats.size,
      updatedAt: stats.mtime.toISOString(),
      createdAt: stats.birthtime.toISOString()
    };
  }

  async _createReference({ id, filePath, originalName, mimeType, metadata }) {
    const stat = await this._stat(filePath);

    return {
      id,
      path: filePath,
      filename: path.basename(filePath),
      extension: path.extname(filePath).replace('.', ''),
      originalName,
      mimeType,
      size: stat.size,
      metadata: metadata || {},
      createdAt: stat.createdAt,
      updatedAt: stat.updatedAt
    };
  }

  _normalizeExtension(extension) {
    if (!extension) {
      return '';
    }

    if (extension.startsWith('.')) {
      return extension;
    }

    return `.${extension}`;
  }
}

const defaultStorage = new StorageService({
  baseDir: config.pdfTools.storage.baseDir,
  tempDir: config.pdfTools.storage.tempDir,
  logger
});

const createStorageService = (options = {}) =>
  new StorageService({
    baseDir: options.baseDir || config.pdfTools.storage.baseDir,
    tempDir: options.tempDir || config.pdfTools.storage.tempDir,
    logger: options.logger || logger
  });

module.exports = defaultStorage;
module.exports.StorageService = StorageService;
module.exports.createStorageService = createStorageService;
