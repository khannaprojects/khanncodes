const fs = require('fs');
const path = require('path');
const fse = require('fs-extra');
const PDFKitDocument = require('pdfkit');
const {
  PDFDocument,
  degrees,
  PDFName,
  PDFRawStream,
  PDFArray
} = require('pdf-lib');
const { v4: uuidv4 } = require('uuid');

const config = require('../../config');
const logger = require('../../logger');
const storageService = require('../storageService');
const { createStorageService } = require('../storageService');
const LibreOfficeAdapter = require('./libreOfficeAdapter');
const QpdfAdapter = require('./qpdfAdapter');
const {
  InvalidInputError,
  OperationError,
  MissingDependencyError,
  PasswordRequiredError
} = require('./errors');
const {
  emitJobProgress,
  createStepEmitter,
  deriveFilename,
  resolveMimeType,
  normalizePageGroups,
  normalizeReorder,
  ensureWithinRange,
  getBaseNameFromPath
} = require('./utils');

const MIME_PDF = 'application/pdf';
const DEFAULT_COMPRESS_OPTIONS = {
  useObjectStreams: true,
  addDefaultPage: false
};

const SUPPORTED_IMAGE_MIME_TYPES = new Set(['image/png', 'image/jpeg']);

class PdfService {
  constructor({ storage, libreOfficeAdapter, qpdfAdapter, logger: loggerInstance } = {}) {
    this.logger = loggerInstance || logger;
    this.storage = storage || storageService;

    if (typeof libreOfficeAdapter === 'undefined') {
      this.libreOfficeAdapter = new LibreOfficeAdapter({
        binaryPath: config.pdfTools.libreOffice.binaryPath,
        tempDir: config.pdfTools.storage.tempDir,
        logger: this.logger
      });
    } else {
      this.libreOfficeAdapter = libreOfficeAdapter;
    }

    if (typeof qpdfAdapter === 'undefined') {
      this.qpdfAdapter = new QpdfAdapter({
        binaryPath: config.pdfTools.qpdf.binaryPath,
        logger: this.logger
      });
    } else {
      this.qpdfAdapter = qpdfAdapter;
    }
  }

  async merge({ inputRefs, outputName, job } = {}) {
    if (!Array.isArray(inputRefs) || inputRefs.length < 2) {
      throw new InvalidInputError('At least two PDFs are required to merge');
    }

    const step = createStepEmitter(job, { operation: 'merge', totalSteps: inputRefs.length + 1 });
    const merged = await PDFDocument.create();

    for (let index = 0; index < inputRefs.length; index += 1) {
      const ref = inputRefs[index];
      step(`Loading PDF ${index + 1}`);
      const doc = await this._loadPdfDocument(ref);
      const pages = await merged.copyPages(doc, doc.getPageIndices());
      pages.forEach((page) => merged.addPage(page));
    }

    step('Saving merged PDF');

    const baseName = this._deriveBaseName(inputRefs[0], 'merged');
    const filename = outputName || deriveFilename({ baseName, suffix: 'merged', extension: '.pdf' });

    return this._savePdfDocument(merged, { filename, metadata: { sourceCount: inputRefs.length }, job });
  }

  async split({ inputRef, pageGroups, outputName, job } = {}) {
    if (!inputRef) {
      throw new InvalidInputError('A PDF reference is required to split');
    }

    const document = await this._loadPdfDocument(inputRef);
    const totalPages = document.getPageCount();

    const groups = normalizePageGroups(pageGroups, totalPages);
    groups.forEach((group) => ensureWithinRange(group, totalPages));

    const step = createStepEmitter(job, { operation: 'split', totalSteps: groups.length });
    const outputs = [];

    for (let index = 0; index < groups.length; index += 1) {
      const group = groups[index];
      const splitDoc = await PDFDocument.create();
      const pages = await splitDoc.copyPages(
        document,
        group.map((pageNumber) => pageNumber - 1)
      );

      pages.forEach((page) => splitDoc.addPage(page));
      step(`Saving split document ${index + 1}`);

      const baseName = this._deriveBaseName(inputRef, 'split');
      const filename = outputName
        ? deriveFilename({ baseName: this._stripExtension(outputName), suffix: `part${index + 1}`, extension: '.pdf' })
        : deriveFilename({ baseName, suffix: `part${index + 1}`, extension: '.pdf' });

      const saved = await this._savePdfDocument(splitDoc, {
        filename,
        metadata: { pages: group, originalId: inputRef.id },
        job
      });

      outputs.push(saved);
    }

    emitJobProgress(job, { operation: 'split', status: 'completed', parts: outputs.length });

    return outputs;
  }

  async compress({ inputRef, outputName, job, options = {} } = {}) {
    if (!inputRef) {
      throw new InvalidInputError('A PDF reference is required to compress');
    }

    const step = createStepEmitter(job, { operation: 'compress', totalSteps: 2 });

    step('Loading PDF for compression');
    const document = await this._loadPdfDocument(inputRef, options.load || {});

    step('Saving compressed PDF');
    const buffer = await document.save({ ...DEFAULT_COMPRESS_OPTIONS, ...options.save });

    const baseName = this._deriveBaseName(inputRef, 'compressed');
    const filename = outputName || deriveFilename({ baseName, suffix: 'compressed', extension: '.pdf' });

    const stats = await this._statStorageFile(inputRef);

    const saved = await this.storage.saveBuffer(buffer, {
      filename,
      mimeType: MIME_PDF,
      metadata: {
        originalSize: stats?.size,
        compressedBy: 'pdf-lib',
        pageCount: document.getPageCount()
      }
    });

    emitJobProgress(job, { operation: 'compress', status: 'completed', fileId: saved.id });

    return saved;
  }

  async convertPdfToDocx({ inputRef, outputName, job, libreOfficeOptions = {} } = {}) {
    if (!inputRef) {
      throw new InvalidInputError('A PDF reference is required to convert to DOCX');
    }

    this._assertLibreOfficeAvailable();

    const step = createStepEmitter(job, { operation: 'convert-pdf-docx', totalSteps: 3 });

    const tempDir = await this.storage.createTempDir('libreoffice-pdf-to-docx');

    try {
      step('Invoking LibreOffice conversion');
      const outputPath = await this.libreOfficeAdapter.convert({
        inputPath: this.storage.resolvePath(inputRef),
        outputDir: tempDir,
        format: libreOfficeOptions.format || 'docx',
        extraArgs: libreOfficeOptions.args
      });

      step('Persisting converted DOCX');
      const baseName = this._deriveBaseName(inputRef, 'converted');
      const filename = outputName || deriveFilename({ baseName, suffix: 'docx', extension: '.docx' });

      const saved = await this.storage.saveFile(outputPath, {
        filename,
        mimeType: resolveMimeType('.docx'),
        metadata: { sourcePdf: inputRef.id }
      });

      emitJobProgress(job, { operation: 'convert-pdf-docx', status: 'completed', fileId: saved.id });

      return saved;
    } finally {
      step('Cleaning up temporary files');
      await fse.remove(tempDir);
    }
  }

  async convertDocxToPdf({ inputRef, outputName, job, libreOfficeOptions = {} } = {}) {
    if (!inputRef) {
      throw new InvalidInputError('A DOCX reference is required to convert to PDF');
    }

    this._assertLibreOfficeAvailable();

    const step = createStepEmitter(job, { operation: 'convert-docx-pdf', totalSteps: 3 });
    const tempDir = await this.storage.createTempDir('libreoffice-docx-to-pdf');

    try {
      step('Invoking LibreOffice conversion');
      const outputPath = await this.libreOfficeAdapter.convert({
        inputPath: this.storage.resolvePath(inputRef),
        outputDir: tempDir,
        format: libreOfficeOptions.format || 'pdf',
        extraArgs: libreOfficeOptions.args
      });

      step('Persisting converted PDF');
      const baseName = this._deriveBaseName(inputRef, 'converted');
      const filename = outputName || deriveFilename({ baseName, suffix: 'pdf', extension: '.pdf' });
      const saved = await this.storage.saveFile(outputPath, {
        filename,
        mimeType: MIME_PDF,
        metadata: { sourceDocx: inputRef.id }
      });

      emitJobProgress(job, { operation: 'convert-docx-pdf', status: 'completed', fileId: saved.id });

      return saved;
    } finally {
      step('Cleaning up temporary files');
      await fse.remove(tempDir);
    }
  }

  async imagesToPdf({ imageRefs, outputName, job } = {}) {
    if (!Array.isArray(imageRefs) || imageRefs.length === 0) {
      throw new InvalidInputError('At least one image is required to create a PDF');
    }

    const step = createStepEmitter(job, { operation: 'images-to-pdf', totalSteps: imageRefs.length + 1 });

    const doc = new PDFKitDocument({ autoFirstPage: false });
    const chunks = [];

    doc.on('data', (data) => chunks.push(data));

    const pdfPromise = new Promise((resolve, reject) => {
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);
    });

    for (let index = 0; index < imageRefs.length; index += 1) {
      const ref = imageRefs[index];
      step(`Embedding image ${index + 1}`);
      const buffer = await this.storage.read(ref);
      const mimeType = ref.mimeType || resolveMimeType(path.extname(ref.originalName || ref.filename || ''));

      if (mimeType && !SUPPORTED_IMAGE_MIME_TYPES.has(mimeType)) {
        throw new InvalidInputError(`Unsupported image MIME type: ${mimeType}`);
      }

      doc.addPage();
      doc.image(buffer, {
        fit: [doc.page.width - 40, doc.page.height - 40],
        align: 'center',
        valign: 'center'
      });
    }

    doc.end();

    step('Saving generated PDF');

    const buffer = await pdfPromise;
    const baseName = this._deriveBaseName(imageRefs[0], 'images');
    const filename = outputName || deriveFilename({ baseName, suffix: 'images', extension: '.pdf' });

    const saved = await this.storage.saveBuffer(buffer, {
      filename,
      mimeType: MIME_PDF,
      metadata: { imageCount: imageRefs.length }
    });

    emitJobProgress(job, { operation: 'images-to-pdf', status: 'completed', fileId: saved.id });

    return saved;
  }

  async rotatePages({ inputRef, rotations, outputName, job } = {}) {
    if (!inputRef) {
      throw new InvalidInputError('A PDF reference is required to rotate pages');
    }

    if (!Array.isArray(rotations) || rotations.length === 0) {
      throw new InvalidInputError('At least one rotation directive is required');
    }

    const document = await this._loadPdfDocument(inputRef);
    const pageCount = document.getPageCount();

    const step = createStepEmitter(job, { operation: 'rotate', totalSteps: rotations.length + 1 });

    rotations.forEach((rotation) => {
      const { page, angle } = rotation;

      if (typeof page !== 'number' || typeof angle !== 'number') {
        throw new InvalidInputError('Each rotation must include numeric page and angle values');
      }

      ensureWithinRange([page], pageCount);
    });

    rotations.forEach((rotation, index) => {
      const { page, angle } = rotation;
      step(`Rotating page ${page}`);
      const pdfPage = document.getPage(page - 1);
      const normalizedAngle = ((pdfPage.getRotation().angle + angle) % 360 + 360) % 360;
      pdfPage.setRotation(degrees(normalizedAngle));
    });

    step('Saving rotated PDF');
    const baseName = this._deriveBaseName(inputRef, 'rotated');
    const filename = outputName || deriveFilename({ baseName, suffix: 'rotated', extension: '.pdf' });

    return this._savePdfDocument(document, { filename, metadata: { rotations }, job });
  }

  async protectWithPassword({ inputRef, userPassword, ownerPassword, outputName, options = {}, job } = {}) {
    if (!inputRef) {
      throw new InvalidInputError('A PDF reference is required to apply password protection');
    }

    if (!userPassword && !ownerPassword) {
      throw new PasswordRequiredError('At least a user or owner password must be provided to encrypt a PDF');
    }

    this._assertQpdfAvailable();

    const step = createStepEmitter(job, { operation: 'protect', totalSteps: 3 });
    const tempDir = await this.storage.createTempDir('qpdf-protect');

    try {
      const outputPath = path.join(tempDir, `${uuidv4()}.pdf`);
      step('Applying encryption with QPDF');
      await this.qpdfAdapter.encrypt({
        inputPath: this.storage.resolvePath(inputRef),
        outputPath,
        userPassword,
        ownerPassword,
        options
      });

      step('Persisting encrypted PDF');
      const baseName = this._deriveBaseName(inputRef, 'protected');
      const filename = outputName || deriveFilename({ baseName, suffix: 'protected', extension: '.pdf' });
      const saved = await this.storage.saveFile(outputPath, {
        filename,
        mimeType: MIME_PDF,
        metadata: { encrypted: true, sourceId: inputRef.id }
      });

      emitJobProgress(job, { operation: 'protect', status: 'completed', fileId: saved.id });

      return saved;
    } finally {
      step('Cleaning up temporary files');
      await fse.remove(tempDir);
    }
  }

  async unlockWithPassword({ inputRef, password, outputName, job } = {}) {
    if (!inputRef) {
      throw new InvalidInputError('A PDF reference is required to remove password protection');
    }

    if (!password) {
      throw new PasswordRequiredError('A password is required to unlock the PDF');
    }

    this._assertQpdfAvailable();

    const step = createStepEmitter(job, { operation: 'unlock', totalSteps: 3 });
    const tempDir = await this.storage.createTempDir('qpdf-unlock');

    try {
      const outputPath = path.join(tempDir, `${uuidv4()}.pdf`);
      step('Removing encryption with QPDF');
      await this.qpdfAdapter.decrypt({
        inputPath: this.storage.resolvePath(inputRef),
        outputPath,
        password
      });

      step('Persisting unlocked PDF');
      const baseName = this._deriveBaseName(inputRef, 'unlocked');
      const filename = outputName || deriveFilename({ baseName, suffix: 'unlocked', extension: '.pdf' });
      const saved = await this.storage.saveFile(outputPath, {
        filename,
        mimeType: MIME_PDF,
        metadata: { encrypted: false, sourceId: inputRef.id }
      });

      emitJobProgress(job, { operation: 'unlock', status: 'completed', fileId: saved.id });

      return saved;
    } finally {
      step('Cleaning up temporary files');
      await fse.remove(tempDir);
    }
  }

  async extractImages({ inputRef, outputPrefix, job } = {}) {
    if (!inputRef) {
      throw new InvalidInputError('A PDF reference is required to extract images');
    }

    const document = await this._loadPdfDocument(inputRef);
    const images = this._collectImages(document);

    if (images.length === 0) {
      emitJobProgress(job, { operation: 'extract-images', status: 'completed', extracted: 0 });
      return [];
    }

    const step = createStepEmitter(job, { operation: 'extract-images', totalSteps: images.length });
    const baseName = outputPrefix || this._deriveBaseName(inputRef, 'image');
    const results = [];

    for (let index = 0; index < images.length; index += 1) {
      const { buffer, extension, metadata } = images[index];
      step(`Saving extracted image ${index + 1}`);

      const filename = deriveFilename({ baseName, suffix: `${index + 1}`, extension: `.${extension}` });
      const saved = await this.storage.saveBuffer(buffer, {
        filename,
        mimeType: resolveMimeType(extension),
        metadata: {
          ...metadata,
          sourceId: inputRef.id
        }
      });

      results.push(saved);
    }

    emitJobProgress(job, { operation: 'extract-images', status: 'completed', extracted: results.length });

    return results;
  }

  async reorderPages({ inputRef, order, outputName, job } = {}) {
    if (!inputRef) {
      throw new InvalidInputError('A PDF reference is required to reorder pages');
    }

    const document = await this._loadPdfDocument(inputRef);
    const pageCount = document.getPageCount();

    const normalizedOrder = normalizeReorder(order, pageCount);
    ensureWithinRange(normalizedOrder, pageCount);

    const step = createStepEmitter(job, { operation: 'reorder', totalSteps: normalizedOrder.length + 1 });

    const reordered = await PDFDocument.create();
    for (let index = 0; index < normalizedOrder.length; index += 1) {
      const pageNumber = normalizedOrder[index];
      step(`Reordering page ${pageNumber}`);
      const [page] = await reordered.copyPages(document, [pageNumber - 1]);
      reordered.addPage(page);
    }

    step('Saving reordered PDF');
    const baseName = this._deriveBaseName(inputRef, 'reordered');
    const filename = outputName || deriveFilename({ baseName, suffix: 'reordered', extension: '.pdf' });

    return this._savePdfDocument(reordered, { filename, metadata: { order: normalizedOrder }, job });
  }

  _deriveBaseName(ref, fallback) {
    if (!ref) {
      return fallback;
    }

    if (ref.originalName) {
      return path.parse(ref.originalName).name;
    }

    if (ref.filename) {
      return path.parse(ref.filename).name;
    }

    if (ref.path) {
      return getBaseNameFromPath(ref.path);
    }

    return fallback;
  }

  _stripExtension(filename = '') {
    return filename.replace(/\.[^/.]+$/, '');
  }

  async _loadPdfDocument(ref, options = {}) {
    try {
      const buffer = await this.storage.read(ref);
      return await PDFDocument.load(buffer, { ignoreEncryption: false, ...options });
    } catch (error) {
      throw new OperationError('Failed to load PDF document', { cause: error, details: { ref } });
    }
  }

  async _savePdfDocument(pdfDoc, { filename, metadata, job } = {}) {
    try {
      const buffer = await pdfDoc.save(DEFAULT_COMPRESS_OPTIONS);
      const saved = await this.storage.saveBuffer(buffer, {
        filename,
        mimeType: MIME_PDF,
        metadata: {
          ...metadata,
          pageCount: pdfDoc.getPageCount()
        }
      });

      emitJobProgress(job, { operation: 'save', status: 'completed', fileId: saved.id });

      return saved;
    } catch (error) {
      throw new OperationError('Failed to persist PDF document', { cause: error, details: { filename } });
    }
  }

  _collectImages(pdfDoc) {
    const images = [];
    const imageName = PDFName.of('Image');
    const filterName = PDFName.of('Filter');
    const widthName = PDFName.of('Width');
    const heightName = PDFName.of('Height');

    for (const [, object] of pdfDoc.context.enumerateIndirectObjects()) {
      if (!(object instanceof PDFRawStream)) {
        continue;
      }

      const subtype = object.dict.get(PDFName.of('Subtype'));

      if (!subtype || subtype.toString() !== imageName.toString()) {
        continue;
      }

      const filters = this._resolveFilters(object.dict.get(filterName));
      const extension = this._mapFiltersToExtension(filters);
      const buffer = Buffer.from(object.getContents());

      const metadata = {};
      const width = object.dict.get(widthName);
      const height = object.dict.get(heightName);

      if (width) {
        metadata.width = width.asNumber();
      }

      if (height) {
        metadata.height = height.asNumber();
      }

      images.push({ buffer, extension, metadata });
    }

    return images;
  }

  _resolveFilters(filterObject) {
    if (!filterObject) {
      return [];
    }

    if (filterObject instanceof PDFName) {
      return [filterObject.toString().replace('/', '')];
    }

    if (filterObject instanceof PDFArray) {
      const filters = [];
      for (let idx = 0; idx < filterObject.size(); idx += 1) {
        const entry = filterObject.get(idx);
        if (entry instanceof PDFName) {
          filters.push(entry.toString().replace('/', ''));
        }
      }
      return filters;
    }

    return [];
  }

  _mapFiltersToExtension(filters) {
    if (!filters || filters.length === 0) {
      return 'bin';
    }

    if (filters.includes('DCTDecode')) {
      return 'jpg';
    }

    if (filters.includes('JPXDecode')) {
      return 'jp2';
    }

    if (filters.includes('FlateDecode')) {
      return 'png';
    }

    if (filters.includes('CCITTFaxDecode')) {
      return 'tiff';
    }

    return 'bin';
  }

  async _statStorageFile(ref) {
    try {
      const filePath = this.storage.resolvePath(ref);
      const stats = await fse.stat(filePath);
      return stats;
    } catch (error) {
      return undefined;
    }
  }

  _assertLibreOfficeAvailable() {
    if (!this.libreOfficeAdapter) {
      throw new MissingDependencyError('LibreOffice adapter is not configured for the PDF service');
    }
  }

  _assertQpdfAvailable() {
    if (!this.qpdfAdapter) {
      throw new MissingDependencyError('QPDF adapter is not configured for the PDF service');
    }
  }
}

const createPdfService = (options = {}) =>
  new PdfService({
    storage: options.storage || createStorageService(options.storageOptions),
    libreOfficeAdapter: options.libreOfficeAdapter,
    qpdfAdapter: options.qpdfAdapter,
    logger: options.logger || logger
  });

module.exports = new PdfService();
module.exports.PdfService = PdfService;
module.exports.createPdfService = createPdfService;
