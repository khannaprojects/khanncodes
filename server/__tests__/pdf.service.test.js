const fs = require('fs');
const os = require('os');
const path = require('path');
const fse = require('fs-extra');
const { PDFDocument, StandardFonts } = require('pdf-lib');

const { PdfService } = require('../src/services/pdf/pdfService');
const { createStorageService } = require('../src/services/storageService');
const { MissingDependencyError } = require('../src/services/pdf/errors');

class FakeJob {
  constructor() {
    this.updates = [];
  }

  progress(payload) {
    this.updates.push(payload);
  }
}

class StubLibreOfficeAdapter {
  constructor() {
    this.convertCalls = [];
  }

  async convert({ inputPath, outputDir, format }) {
    this.convertCalls.push({ inputPath, outputDir, format });
    await fse.ensureDir(outputDir);

    const normalizedFormat = format.includes(':') ? format.split(':')[0] : format;
    const parsed = path.parse(inputPath);
    const outputPath = path.join(outputDir, `${parsed.name}.${normalizedFormat}`);

    if (normalizedFormat === 'pdf') {
      const pdfDoc = await PDFDocument.create();
      pdfDoc.addPage();
      const pdfBytes = await pdfDoc.save();
      await fse.writeFile(outputPath, Buffer.from(pdfBytes));
    } else {
      await fse.writeFile(outputPath, Buffer.from(`Converted to ${normalizedFormat}`));
    }

    return outputPath;
  }
}

class StubQpdfAdapter {
  constructor() {
    this.encryptCalls = [];
    this.decryptCalls = [];
  }

  async encrypt({ inputPath, outputPath, userPassword, ownerPassword }) {
    this.encryptCalls.push({ inputPath, outputPath, userPassword, ownerPassword });
    await fse.ensureDir(path.dirname(outputPath));
    await fse.copy(inputPath, outputPath);
    return outputPath;
  }

  async decrypt({ inputPath, outputPath, password }) {
    this.decryptCalls.push({ inputPath, outputPath, password });
    await fse.ensureDir(path.dirname(outputPath));
    await fse.copy(inputPath, outputPath);
    return outputPath;
  }
}

const samplePng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PFYw1gAAAABJRU5ErkJggg==',
  'base64'
);

const createLogger = () => ({
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
  debug: jest.fn()
});

const createTempStorage = async () => {
  const baseDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'pdf-storage-base-'));
  const tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'pdf-storage-temp-'));
  const logger = createLogger();
  const storage = createStorageService({ baseDir, tempDir, logger });
  return { storage, baseDir, tempDir };
};

const createPdfWithTexts = async (texts = []) => {
  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);

  texts.forEach((text, index) => {
    const page = pdfDoc.addPage();
    page.drawText(text, { font, size: 24, x: 50, y: 700 - index * 20 });
  });

  const bytes = await pdfDoc.save();
  return Buffer.from(bytes);
};

const createPdfWithImage = async (imageBuffer) => {
  const pdfDoc = await PDFDocument.create();
  const png = await pdfDoc.embedPng(imageBuffer);
  const page = pdfDoc.addPage();
  const { width, height } = png.scale(1);
  page.drawImage(png, {
    x: 0,
    y: page.getHeight() - height,
    width,
    height
  });
  const bytes = await pdfDoc.save();
  return Buffer.from(bytes);
};

const createPdfWithPageSizes = async (sizes) => {
  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);

  sizes.forEach((size, index) => {
    const page = pdfDoc.addPage(size);
    page.drawText(`Page ${index + 1}`, { font, size: 18, x: 50, y: size[1] - 50 });
  });

  const bytes = await pdfDoc.save();
  return Buffer.from(bytes);
};

describe('PdfService', () => {
  let storage;
  let baseDir;
  let tempDir;
  let pdfService;
  let libreOffice;
  let qpdf;
  let logger;

  beforeEach(async () => {
    const setup = await createTempStorage();
    storage = setup.storage;
    baseDir = setup.baseDir;
    tempDir = setup.tempDir;
    libreOffice = new StubLibreOfficeAdapter();
    qpdf = new StubQpdfAdapter();
    logger = createLogger();
    pdfService = new PdfService({ storage, libreOfficeAdapter: libreOffice, qpdfAdapter: qpdf, logger });
  });

  afterEach(async () => {
    await fse.remove(baseDir);
    await fse.remove(tempDir);
  });

  it('merges multiple PDFs into a single document', async () => {
    const pdfA = await storage.saveBuffer(await createPdfWithTexts(['A'])), pdfB = await storage.saveBuffer(await createPdfWithTexts(['B']));
    const job = new FakeJob();

    const merged = await pdfService.merge({ inputRefs: [pdfA, pdfB], job });
    const mergedDoc = await PDFDocument.load(await storage.read(merged));

    expect(mergedDoc.getPageCount()).toBe(2);
    expect(job.updates.length).toBeGreaterThan(0);
  });

  it('splits a PDF into individual parts', async () => {
    const original = await storage.saveBuffer(await createPdfWithTexts(['1', '2', '3']));
    const job = new FakeJob();

    const parts = await pdfService.split({ inputRef: original, pageGroups: [[1], [2, 3]], job });

    expect(parts).toHaveLength(2);

    const first = await PDFDocument.load(await storage.read(parts[0]));
    const second = await PDFDocument.load(await storage.read(parts[1]));

    expect(first.getPageCount()).toBe(1);
    expect(second.getPageCount()).toBe(2);
  });

  it('compresses a PDF and retains or reduces size', async () => {
    const originalPdf = await storage.saveBuffer(await createPdfWithTexts(['compress me']));
    const job = new FakeJob();

    const originalStats = await fse.stat(storage.resolvePath(originalPdf));
    const compressed = await pdfService.compress({ inputRef: originalPdf, job });
    const compressedStats = await fse.stat(storage.resolvePath(compressed));

    expect(compressedStats.size).toBeLessThanOrEqual(originalStats.size);
  });

  it('converts PDF to DOCX via LibreOffice adapter', async () => {
    const pdf = await storage.saveBuffer(await createPdfWithTexts(['convert']));
    const job = new FakeJob();

    const result = await pdfService.convertPdfToDocx({ inputRef: pdf, job });

    expect(result.mimeType).toBe('application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    expect(libreOffice.convertCalls).toHaveLength(1);
  });

  it('converts DOCX to PDF via LibreOffice adapter', async () => {
    const docx = await storage.saveBuffer(Buffer.from('fake docx'), {
      filename: 'sample.docx',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    });
    const job = new FakeJob();

    const result = await pdfService.convertDocxToPdf({ inputRef: docx, job });
    const converted = await PDFDocument.load(await storage.read(result));

    expect(converted.getPageCount()).toBeGreaterThan(0);
    expect(libreOffice.convertCalls).toHaveLength(1);
  });

  it('generates a PDF from provided images', async () => {
    const imageRef = await storage.saveBuffer(samplePng, {
      filename: 'image.png',
      mimeType: 'image/png'
    });
    const job = new FakeJob();

    const pdfResult = await pdfService.imagesToPdf({ imageRefs: [imageRef], job });
    const doc = await PDFDocument.load(await storage.read(pdfResult));

    expect(doc.getPageCount()).toBe(1);
  });

  it('rotates specified pages within a PDF', async () => {
    const pdf = await storage.saveBuffer(await createPdfWithTexts(['rotate']));
    const job = new FakeJob();

    const rotated = await pdfService.rotatePages({ inputRef: pdf, rotations: [{ page: 1, angle: 90 }], job });
    const rotatedDoc = await PDFDocument.load(await storage.read(rotated));

    expect(rotatedDoc.getPage(0).getRotation().angle).toBe(90);
  });

  it('protects a PDF with a password using QPDF', async () => {
    const pdf = await storage.saveBuffer(await createPdfWithTexts(['secure']));
    const job = new FakeJob();

    const protectedRef = await pdfService.protectWithPassword({ inputRef: pdf, userPassword: 'secret', job });

    expect(protectedRef.metadata.encrypted).toBe(true);
    expect(qpdf.encryptCalls).toHaveLength(1);
  });

  it('unlocks a password protected PDF using QPDF', async () => {
    const pdf = await storage.saveBuffer(await createPdfWithTexts(['unlock']));
    const job = new FakeJob();

    const unlocked = await pdfService.unlockWithPassword({ inputRef: pdf, password: 'secret', job });

    expect(unlocked.metadata.encrypted).toBe(false);
    expect(qpdf.decryptCalls).toHaveLength(1);
  });

  it('extracts embedded images from a PDF', async () => {
    const pdfBuffer = await createPdfWithImage(samplePng);
    const pdf = await storage.saveBuffer(pdfBuffer, { filename: 'images.pdf', mimeType: 'application/pdf' });
    const job = new FakeJob();

    const extracted = await pdfService.extractImages({ inputRef: pdf, job });

    expect(extracted).toHaveLength(1);
    const [image] = extracted;
    const extractedBuffer = await storage.read(image);

    expect(extractedBuffer.length).toBe(samplePng.length);
    expect(image.metadata.width).toBeDefined();
    expect(image.mimeType).toBe('image/png');
  });

  it('reorders pages according to supplied order', async () => {
    const pdfBuffer = await createPdfWithPageSizes([
      [400, 400],
      [450, 450],
      [500, 500]
    ]);
    const pdf = await storage.saveBuffer(pdfBuffer, { filename: 'order.pdf', mimeType: 'application/pdf' });
    const job = new FakeJob();

    const reordered = await pdfService.reorderPages({ inputRef: pdf, order: [3, 1, 2], job });
    const reorderedDoc = await PDFDocument.load(await storage.read(reordered));

    expect(reorderedDoc.getPage(0).getWidth()).toBeCloseTo(500);
    expect(reorderedDoc.getPage(1).getWidth()).toBeCloseTo(400);
    expect(reorderedDoc.getPage(2).getWidth()).toBeCloseTo(450);
  });

  it('throws a MissingDependencyError when QPDF adapter is unavailable', async () => {
    const pdf = await storage.saveBuffer(await createPdfWithTexts(['secure']));
    const service = new PdfService({ storage, libreOfficeAdapter: libreOffice, qpdfAdapter: null, logger });

    await expect(service.protectWithPassword({ inputRef: pdf, userPassword: 'secret' })).rejects.toThrow(
      MissingDependencyError
    );
  });

  it('throws a MissingDependencyError when LibreOffice adapter is unavailable', async () => {
    const pdf = await storage.saveBuffer(await createPdfWithTexts(['convert']));
    const service = new PdfService({ storage, libreOfficeAdapter: null, qpdfAdapter: qpdf, logger });

    await expect(service.convertPdfToDocx({ inputRef: pdf })).rejects.toThrow(MissingDependencyError);
  });
});
