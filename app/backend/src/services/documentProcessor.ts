import * as fs from 'fs-extra';
import * as path from 'path';
import pdfParse from 'pdf-parse';
import { createWorker } from 'tesseract.js';
import sharp from 'sharp';
import csv from 'csv-parser';

export interface DocumentMetadata {
  pageCount?: number;
  author?: string;
  title?: string;
  subject?: string;
  creator?: string;
  producer?: string;
  creationDate?: Date;
  modificationDate?: Date;
  format?: string;
  [key: string]: any;
}

export interface ExtractedData {
  text: string;
  metadata: DocumentMetadata;
  tables?: any[];
  images?: string[];
}

export interface ProcessedDocument {
  id: string;
  _id?: string;
  originalName: string;
  filePath: string;
  fileType: string;
  fileSize: number;
  uploadedAt: Date;
  extractedData: ExtractedData;
}

export class DocumentProcessor {
  private supportedTypes: Set<string>;

  constructor() {
    this.supportedTypes = new Set([
      'application/pdf',
      'image/png',
      'image/jpeg',
      'image/jpg',
      'image/svg+xml',
      'text/csv',
      'text/plain'
    ]);
  }

  public isSupported(mimeType: string): boolean {
    return this.supportedTypes.has(mimeType);
  }

  public async processDocument(filePath: string, originalName: string, mimeType: string): Promise<ProcessedDocument> {
    try {
      console.log(`Processing document: ${originalName} (${mimeType})`);
      
      const stats = await fs.stat(filePath);
      const extractedData = await this.extractData(filePath, mimeType);
      
      const document: ProcessedDocument = {
        id: path.basename(filePath, path.extname(filePath)),
        originalName,
        filePath,
        fileType: mimeType,
        fileSize: stats.size,
        uploadedAt: new Date(),
        extractedData
      };

      console.log(`Document processed successfully: ${originalName}`);
      console.log(`Extracted text length: ${extractedData.text.length} characters`);
      
      return document;
    } catch (error) {
      console.error(`Error processing document ${originalName}:`, error);
      throw new Error(`Failed to process document: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  private async extractData(filePath: string, mimeType: string): Promise<ExtractedData> {
    switch (mimeType) {
      case 'application/pdf':
        return this.extractFromPDF(filePath);
      case 'image/png':
      case 'image/jpeg':
      case 'image/jpg':
        return this.extractFromImage(filePath);
      case 'image/svg+xml':
        return this.extractFromSVG(filePath);
      case 'text/csv':
        return this.extractFromCSV(filePath);
      case 'text/plain':
        return this.extractFromText(filePath);
      default:
        throw new Error(`Unsupported file type: ${mimeType}`);
    }
  }

  private async extractFromPDF(filePath: string): Promise<ExtractedData> {
    try {
      const dataBuffer = await fs.readFile(filePath);
      const data = await pdfParse(dataBuffer);
      
      let extractedText = data.text.trim();
      
      const metadata: DocumentMetadata = {
        pageCount: data.numpages,
        format: 'PDF',
        ...data.info
      };

      return {
        text: extractedText,
        metadata
      };
    } catch (error) {
      console.error('Error extracting from PDF:', error);
      throw new Error(`PDF extraction failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  private async extractFromImage(filePath: string): Promise<ExtractedData> {
    try {
      // Get image metadata
      const imageBuffer = await fs.readFile(filePath);
      const imageMetadata = await sharp(imageBuffer).metadata();
      
      // Perform OCR
      const worker = await createWorker('eng');
      const { data: { text } } = await worker.recognize(filePath);
      await worker.terminate();

      const metadata: DocumentMetadata = {
        format: 'Image',
        width: imageMetadata.width,
        height: imageMetadata.height,
        channels: imageMetadata.channels,
        density: imageMetadata.density
      };

      return {
        text: text.trim(),
        metadata
      };
    } catch (error) {
      console.error('Error extracting from image:', error);
      throw new Error(`Image extraction failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  private async extractFromSVG(filePath: string): Promise<ExtractedData> {
    try {
      const svgContent = await fs.readFile(filePath, 'utf-8');
      
      // Extract text elements from SVG
      const textMatches = svgContent.match(/<text[^>]*>(.*?)<\/text>/gi) || [];
      const extractedText = textMatches
        .map((match: string) => match.replace(/<[^>]*>/g, ''))
        .join(' ')
        .trim();

      const metadata: DocumentMetadata = {
        format: 'SVG'
      };

      return {
        text: extractedText || 'SVG document with no extractable text content',
        metadata
      };
    } catch (error) {
      console.error('Error extracting from SVG:', error);
      throw new Error(`SVG extraction failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  private async extractFromCSV(filePath: string): Promise<ExtractedData> {
    return new Promise((resolve, reject) => {
      const results: any[] = [];
      const headers: string[] = [];
      let isFirstRow = true;

      fs.createReadStream(filePath)
        .pipe(csv())
        .on('headers', (headerList: string[]) => {
          headers.push(...headerList);
        })
        .on('data', (data: any) => {
          if (isFirstRow) {
            isFirstRow = false;
          }
          results.push(data);
        })
        .on('end', () => {
          try {
            const textRows = results.map(row => 
              headers.map(header => `${header}: ${row[header] || ''}`).join(', ')
            );
            
            // Extract the first 10 rows as sample
            const extractedText = [
              `CSV Data with ${results.length} rows and ${headers.length} columns`,
              `Headers: ${headers.join(', ')}`,
              ...textRows.slice(0, 10),
              results.length > 10 ? `... and ${results.length - 10} more rows` : ''
            ].filter(Boolean).join('\n');

            const metadata: DocumentMetadata = {
              format: 'CSV',
              rowCount: results.length,
              columnCount: headers.length,
              headers
            };

            resolve({
              text: extractedText,
              metadata,
              tables: [{ headers, data: results }]
            });
          } catch (error) {
            reject(new Error(`CSV processing failed: ${error instanceof Error ? error.message : 'Unknown error'}`));
          }
        })
        .on('error', (error: Error) => {
          reject(new Error(`CSV extraction failed: ${error.message}`));
        });
    });
  }

  private async extractFromText(filePath: string): Promise<ExtractedData> {
    try {
      const content = await fs.readFile(filePath, 'utf-8');
      
      const metadata: DocumentMetadata = {
        format: 'Text',
        characterCount: content.length,
        lineCount: content.split('\n').length
      };

      return {
        text: content.trim(),
        metadata
      };
    } catch (error) {
      console.error('Error extracting from text file:', error);
      throw new Error(`Text extraction failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

}

export default DocumentProcessor;
