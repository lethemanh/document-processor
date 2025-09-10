import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import multer from 'multer';
import path from 'path';
import fs from 'fs-extra';
import { v4 as uuidv4 } from 'uuid';
import dotenv from 'dotenv';

import DocumentProcessor from './services/documentProcessor';
import VectorService from './services/vectorService';
import QueryService from './services/queryService';
import JobQueue from './services/jobQueue';
import DatabaseConnection from './config/database';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// Ensure upload directory exists
const uploadDir = process.env.UPLOAD_DIR || path.join(__dirname, '../../uploads');
fs.ensureDirSync(uploadDir);

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req: Request, file: Express.Multer.File, cb: (error: Error | null, destination: string) => void) => {
    cb(null, uploadDir);
  },
  filename: (req: Request, file: Express.Multer.File, cb: (error: Error | null, filename: string) => void) => {
    const uniqueName = `${uuidv4()}-${file.originalname}`;
    cb(null, uniqueName);
  }
});

const upload = multer({ 
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024 // 10MB limit
  },
  fileFilter: (req: Request, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
    const processor = new DocumentProcessor();
    if (processor.isSupported(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error(`Unsupported file type: ${file.mimetype}`));
    }
  }
});

// Initialize database connection
const dbConnection = DatabaseConnection.getInstance();

const documentProcessor = new DocumentProcessor();
const vectorService = new VectorService();
const jobQueue = new JobQueue();
const queryService = new QueryService(vectorService, jobQueue);

// API Routes

// Upload and process document
app.post('/api/upload', upload.single('document'), async (req: Request, res: Response) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    console.log(`Processing uploaded file: ${req.file.originalname}`);

    const document = await documentProcessor.processDocument(
      req.file.path,
      req.file.originalname,
      req.file.mimetype
    );

    const result = await queryService.processDocumentUpload(document);

    if (!result.success) {
      return res.status(500).json({
        error: 'Failed to process document',
        details: result.error
      });
    }

    console.log(`Document processed successfully: ${document.originalName}`);

    res.json({
      success: true,
      document: {
        ...document,
        extractedData: {
          ...document.extractedData,
          text: document.extractedData.text.substring(0, 500) + '...', // Preview only
        }
      }
    });

  } catch (error) {
    console.error('Upload error:', error);
    res.status(500).json({ 
      error: 'Failed to process document',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Get all documents
app.get('/api/documents', async (req: Request, res: Response) => {
  try {
    const documents = await queryService.getAllDocuments();

    res.json(documents);
  } catch (error) {
    console.error('Error fetching documents:', error);
    res.status(500).json({ error: 'Failed to fetch documents' });
  }
});

// Get specific document
app.get('/api/documents/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const document = await queryService.getDocumentById(id);

    if (!document) {
      return res.status(404).json({ error: 'Document not found' });
    }

    res.json(document);
  } catch (error) {
    console.error('Error fetching document:', error);
    res.status(500).json({ error: 'Failed to fetch document' });
  }
});

// Search documents
app.post('/api/search', async (req: Request, res: Response) => {
  try {
    const { query, limit = 10 } = req.body;

    if (!query) {
      return res.status(400).json({ error: 'Query is required' });
    }

    console.log(`Search request: "${query}"`);

    const searchResponse = await queryService.searchDocuments(query, limit);
    res.json(searchResponse);

  } catch (error) {
    console.error('Search error:', error);
    res.status(500).json({ 
      error: 'Search failed',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Ask question about documents
app.post('/api/ask', async (req: Request, res: Response) => {
  try {
    const { question, documentIds } = req.body;

    if (!question) {
      return res.status(400).json({ error: 'Question is required' });
    }

    console.log(`Q&A request: "${question}"`);

    const response = await queryService.askQuestion(question, documentIds);
    
    console.log(`Q&A response generated with confidence: ${response.confidence}`);
    
    res.json(response);

  } catch (error) {
    console.error('Q&A error:', error);
    res.status(500).json({ 
      error: 'Question processing failed',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Delete document
app.delete('/api/documents/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    console.log(`Attempting to delete document ID: ${id}`);
    
    const success = await queryService.deleteDocument(id);
    
    if (!success) {
      const document = await queryService.getDocumentById(id);
      if (!document) {
        return res.status(404).json({ error: 'Document not found' });
      }
      return res.status(500).json({ 
        error: 'Failed to delete document'
      });
    }

    console.log(`Document ${id} deleted successfully`);
    res.json({ message: 'Document deleted successfully' });
  } catch (error) {
    console.error('Error deleting document:', error);
    res.status(500).json({ 
      error: 'Failed to delete document',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Error handling middleware
app.use((error: Error, req: Request, res: Response, next: NextFunction) => {
  console.error('Unhandled error:', error);
  
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'File too large. Maximum size is 10MB.' });
    }
    return res.status(400).json({ error: `Upload error: ${error.message}` });
  }
  
  if (error.message && error.message.includes('Unsupported file type')) {
    return res.status(400).json({ error: error.message });
  }
  
  console.error('Unhandled error:', error);
  res.status(500).json({ error: 'Internal server error' });
});


// Start server
app.listen(PORT, async () => {
  console.log(`Server running on port ${PORT}`);
  console.log(`Upload directory: ${uploadDir}`);
  
  try {
    // Connect to MongoDB
    await dbConnection.connect();
    console.log('Database connection established');
    
    // Bull queue handles job processing automatically - no cron service needed
    
  } catch (error) {
    console.error('Failed to connect to database:', error);
    process.exit(1);
  }
});
