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
  rowCount?: number;
  columnCount?: number;
  headers?: string[];
  width?: number;
  height?: number;
  channels?: number;
  density?: number;
  characterCount?: number;
  lineCount?: number;
  [key: string]: any;
}

export interface ExtractedData {
  text: string;
  metadata: DocumentMetadata;
  tables?: any[];
  images?: string[];
}

export interface Document {
  id: string;
  originalName: string;
  fileName: string;
  filePath: string;
  fileSize: number;
  fileType: string;
  uploadedAt: string | Date;
  status: 'processing' | 'completed' | 'failed';
  extractedData: ExtractedData;
  vectorId?: string;
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface SearchResult {
  id: string;
  score: number;
  metadata: {
    documentId: string;
    vectorId: string;
    filename: string;
    originalName: string;
    fileType: string;
    uploadedAt: string;
    chunkIndex: number;
    totalChunks: number;
  };
  text: string;
}

export interface SearchResponse {
  results: SearchResult[];
  query: string;
  totalResults: number;
}

export interface QueryResponse {
  answer: string;
  confidence: number;
  sources: string[];
  relatedDocuments?: string[];
}

export interface UploadResponse {
  success: boolean;
  document: Document;
  error?: string;
  details?: string;
}

export interface ApiError {
  error: string;
  details?: string;
}

export type SnackbarSeverity = 'success' | 'error' | 'warning' | 'info';
