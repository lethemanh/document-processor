import OpenAI from 'openai';
import VectorService, { SearchResult } from './vectorService';
import { ProcessedDocument } from './documentProcessor';
import DocumentService, { IDocument } from '../models/Document';
import JobQueue from './jobQueue';
import ConfigService from '../config/appConfig';
import * as fs from 'fs-extra';
import * as path from 'path';

export interface QueryResponse {
  answer: string;
  confidence: number;
  sources: string[];
  relatedDocuments?: string[];
}

export interface SearchResponse {
  results: SearchResult[];
  query: string;
  totalResults: number;
}

export class QueryService {
  private openai: OpenAI | null = null;
  private vectorService: VectorService;
  private jobQueue: JobQueue;
  private config: ConfigService;

  constructor(vectorService: VectorService, jobQueue: JobQueue) {
    this.vectorService = vectorService;
    this.jobQueue = jobQueue;
    this.config = ConfigService.getInstance();
    this.initializeOpenAI();
  }

  private initializeOpenAI(): void {
    const openaiKey = this.config.openai.apiKey;
    
    if (!openaiKey) {
      throw new Error('Missing required API key: OPENAI_API_KEY must be provided');
    }

    try {
      this.openai = new OpenAI({
        apiKey: openaiKey
      });
      console.log('QueryService initialized with OpenAI');
    } catch (error) {
      console.error('Error initializing QueryService:', error);
      throw error;
    }
  }

  public async createDocument(document: ProcessedDocument): Promise<IDocument> {
    try {
      const savedDocument = await DocumentService.create({
        originalName: document.originalName,
        fileName: path.basename(document.filePath),
        filePath: document.filePath,
        fileSize: document.fileSize,
        fileType: document.fileType,
        uploadedAt: document.uploadedAt,
        status: 'processing',
        extractedData: document.extractedData
      });
      
      console.log(`Document created in database: ${document.originalName}`);
      return savedDocument;
    } catch (error) {
      console.error('Error creating document:', error);
      throw error;
    }
  }

  public async updateDocumentStatus(documentId: string, status: 'processing' | 'completed' | 'failed', vectorId?: string): Promise<IDocument | null> {
    try {
      const updateData: any = { status };
      if (vectorId) {
        updateData.vectorId = vectorId;
      }
      
      const updatedDocument = await DocumentService.update(documentId, updateData);
      console.log(`Document status updated: ${documentId} -> ${status}`);
      return updatedDocument;
    } catch (error) {
      console.error('Error updating document status:', error);
      throw error;
    }
  }

  public async getAllDocuments(): Promise<any[]> {
    try {
      const documents = await DocumentService.findAll();
      
      return documents.map(doc => ({
        id: doc.id,
        originalName: doc.originalName,
        fileType: doc.fileType,
        fileSize: doc.fileSize,
        uploadedAt: doc.uploadedAt,
        status: doc.status,
        textPreview: doc.extractedData.text.substring(0, 200) + '...'
      }));
    } catch (error) {
      console.error('Error fetching documents:', error);
      throw error;
    }
  }

  public async getDocumentById(documentId: string): Promise<IDocument | null> {
    try {
      const document = await DocumentService.findById(documentId);
      return document;
    } catch (error) {
      console.error('Error fetching document by ID:', error);
      throw error;
    }
  }

  public async deleteDocument(documentId: string): Promise<boolean> {
    try {
      const document = await DocumentService.findById(documentId);
      if (!document) {
        console.log(`Document with ID ${documentId} not found`);
        return false;
      }

      // Delete vector from Pinecone if it exists
      if (document.vectorId) {
        const vectorDeleted = await this.vectorService.deleteVector(document.vectorId);
        if (!vectorDeleted) {
          console.warn(`Failed to delete vector for document ${documentId}`);
        }
      }

      // Delete file from filesystem
      try {
        await fs.remove(document.filePath);
        console.log(`File deleted: ${document.filePath}`);
      } catch (fileError) {
        console.warn(`Failed to delete file: ${document.filePath}`, fileError);
      }

      // Remove from database
      const deleted = await DocumentService.delete(documentId);
      
      if (deleted) {
        console.log(`Document ${documentId} deleted successfully`);
      }
      
      return deleted;
    } catch (error) {
      console.error('Error deleting document:', error);
      throw error;
    }
  }

  public async processDocumentUpload(document: ProcessedDocument): Promise<{ success: boolean; documentId?: string; error?: string }> {
    try {
      const savedDocument = await this.createDocument(document);
      
      await this.jobQueue.addEmbeddingJob(savedDocument.id, document);
      
      console.log(`Document uploaded and queued for embedding processing: ${document.originalName}`);
      
      return {
        success: true,
        documentId: savedDocument.id
      };
    } catch (error) {
      console.error('Error processing document upload:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  public async searchDocuments(query: string, limit: number = 10): Promise<SearchResponse> {
    try {
      console.log(`Searching documents with query: "${query}"`);
      
      const searchResults = await this.vectorService.searchSimilar(query, limit);
      
      const enhancedResults = await Promise.all(searchResults.map(async result => {
        if (!result.text) {
          try {
            const document = await DocumentService.findByVectorId(result.metadata.vectorId);
            if (document) {
              result.text = document.extractedData.text;
            }
          } catch (error) {
            console.warn(`Failed to fetch document ${result.id} for search enhancement`);
          }
        }
        return result;
      }));

      const response: SearchResponse = {
        results: enhancedResults,
        query,
        totalResults: enhancedResults.length
      };

      console.log(`Search completed: ${response.totalResults} results found`);
      return response;

    } catch (error) {
      console.error('Error searching documents:', error);
      return {
        results: [],
        query,
        totalResults: 0
      };
    }
  }

  public async askQuestion(question: string, documentIds?: string[]): Promise<QueryResponse> {
    try {
      console.log(`Processing question: "${question}"`);


      if (!this.openai) {
        throw new Error('OpenAI not initialized');
      }

      const analysisPrompt = `Analyze this question and extract the key concepts, topics, and keywords that would be most relevant for searching in a document database. Focus on the core subject matter and important terms.

        Question: "${question}"

        Provide a refined search query that captures the essential concepts (max 50 words):`;

      const analysisResponse = await this.openai.chat.completions.create({
        model: this.config.openai.gptModel,
        messages: [{ role: 'user', content: analysisPrompt }],
        max_tokens: 100,
        temperature: 0.3
      });

      const refinedQuery = analysisResponse.choices[0]?.message?.content?.trim() || question;
      console.log(`Original question: "${question}"`);
      console.log(`Refined search query: "${refinedQuery}"`);

      const searchResults = await this.vectorService.searchSimilar(refinedQuery, 10);
      
      // Filter by minimum similarity threshold
      const relevantResults = searchResults.filter(result => result.score > 0.5);

      console.log(`Found ${relevantResults.length} relevant results after filtering`);

      if (relevantResults.length === 0) {
        return {
          answer: "I couldn't find any relevant information in the uploaded documents to answer your question.",
          confidence: 0,
          sources: []
        };
      }

      const contextPromises = relevantResults.slice(0, 3).map(async (result) => {
        try {
          const document = await DocumentService.findByVectorId(result.id);
          const fullText = document ? document.extractedData.text : result.text || '';
          return fullText.substring(0, 2000) + (fullText.length > 2000 ? '...' : '');
        } catch (error) {
          console.warn(`Failed to fetch document ${result.id} for context`);
          return (result.text || '').substring(0, 2000);
        }
      });
      
      const contextArray = await Promise.all(contextPromises);
      const context = contextArray.join('\n\n---\n\n');

      const prompt = `Answer this question using the provided context.

        Context:
        ${context}

        Question: ${question}

        Answer:`;

      const completion = await this.openai.chat.completions.create({
        model: this.config.openai.gptModel,
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 500,
        temperature: 0.3
      });

      const answer = completion.choices[0]?.message?.content || 'Unable to generate answer';
      const sources = relevantResults.map(result => result.metadata.filename);
      const confidence = Math.min(relevantResults[0]?.score || 0, 1);

      const queryResponse: QueryResponse = {
        answer,
        confidence,
        sources,
        relatedDocuments: relevantResults.map(result => result.id)
      };

      console.log(`Question answered with confidence: ${confidence}`);
      return queryResponse;

    } catch (error) {
      console.error('Error processing question:', error);
      return {
        answer: `Sorry, I encountered an error while processing your question: ${error instanceof Error ? error.message : 'Unknown error'}`,
        confidence: 0,
        sources: []
      };
    }
  }
}

export default QueryService;
