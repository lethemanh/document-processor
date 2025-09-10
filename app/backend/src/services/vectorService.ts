import OpenAI from 'openai';
import { Pinecone } from '@pinecone-database/pinecone';
import { ProcessedDocument } from './documentProcessor';
import ConfigService from '../config/appConfig';

export interface VectorMetadata {
  documentId: string;
  vectorId: string;
  filename: string;
  fileType: string;
  uploadedAt: string;
  chunkIndex: number;
  totalChunks: number;
  [key: string]: any;
}

export interface SearchResult {
  id: string;
  score: number;
  metadata: VectorMetadata;
  text: string;
}

export interface EmbeddingResult {
  vectorId: string;
  success: boolean;
  error?: string;
}

export class VectorService {
  private openai: OpenAI | null = null;
  private pinecone: Pinecone | null = null;
  private config: ConfigService;
  private readonly CHUNK_SIZE = 500;
  private readonly CHUNK_OVERLAP = 100;

  constructor() {
    this.config = ConfigService.getInstance();
    this.initializeServices();
  }

  private initializeServices(): void {
    const openaiKey = this.config.openai.apiKey;
    const pineconeKey = this.config.pinecone.apiKey;
    
    if (!openaiKey || !pineconeKey) {
      throw new Error('Missing required API keys: OPENAI_API_KEY and PINECONE_API_KEY must be provided');
    }

    try {
      this.openai = new OpenAI({
        apiKey: openaiKey
      });

      this.pinecone = new Pinecone({
        apiKey: pineconeKey!
      });

      console.log('VectorService initialized with OpenAI and Pinecone');
    } catch (error) {
      console.error('Error initializing VectorService:', error);
      throw error;
    }
  }

  private chunkText(text: string): string[] {
    // Simple word-based chunking with overlap
    const words = text.split(/\s+/);
    const chunks: string[] = [];
    
    // Approximate tokens as words * 0.75 (rough estimate)
    const wordsPerChunk = Math.floor(this.CHUNK_SIZE * 0.75);
    const overlapWords = Math.floor(this.CHUNK_OVERLAP * 0.75);
    
    for (let i = 0; i < words.length; i += wordsPerChunk - overlapWords) {
      const chunkWords = words.slice(i, i + wordsPerChunk);
      if (chunkWords.length > 0) {
        chunks.push(chunkWords.join(' '));
      }
    }
    
    return chunks.length > 0 ? chunks : [text];
  }

  public async createEmbedding(document: ProcessedDocument): Promise<EmbeddingResult> {
    try {
      const text = document.extractedData.text;
      
      if (!text) {
        console.log(`Skipping embedding for document ${document.originalName} - insufficient text content`);
        return {
          vectorId: document.id,
          success: false,
          error: 'No text content to embed'
        };
      }

      if (!this.openai || !this.pinecone) {
        throw new Error('OpenAI or Pinecone not initialized');
      }

      console.log(`Creating embeddings for document: ${document.originalName}`);
      
      // Split text into chunks
      const chunks = this.chunkText(text);
      const totalChunks = chunks.length;
      
      console.log(`Document split into ${totalChunks} chunks`);
      
      const index = this.pinecone.index(this.config.pinecone.indexName);
      const vectors = [];
      
      // Create embeddings for each chunk
      for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i];
        
        const embeddingResponse = await this.openai.embeddings.create({
          model: this.config.openai.embeddingModel,
          input: chunk,
          dimensions: this.config.openai.embeddingDimensions
        });

        const embedding = embeddingResponse.data[0].embedding;
        
        const metadata: VectorMetadata = {
          documentId: document._id?.toString() || document.id,
          vectorId: document.id,
          filename: document.originalName,
          fileType: document.fileType,
          uploadedAt: new Date(document.uploadedAt).toISOString(),
          chunkIndex: i,
          totalChunks: chunks.length
        };

        vectors.push({
          id: `${document.id}-chunk-${i}`,
          values: embedding,
          metadata: metadata as any
        });
      }
      
      // Batch upsert all chunks
      await index.upsert(vectors);

      console.log(`${totalChunks} embeddings created and stored for document: ${document.originalName}`);
      
      return {
        vectorId: document.id,
        success: true
      };

    } catch (error) {
      console.error(`Error creating embedding for document ${document.originalName}:`, error);
      return {
        vectorId: document.id,
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }


  public async searchSimilar(query: string, topK: number = 5): Promise<SearchResult[]> {
    try {

      if (!this.openai || !this.pinecone) {
        throw new Error('OpenAI or Pinecone not initialized');
      }

      console.log(`Searching for similar documents with query: "${query}"`);

      // Enhance query with context for better semantic matching
      const enhancedQuery = `Document content about: ${query}. Key information, details, and relevant context.`;
      
      const embeddingResponse = await this.openai.embeddings.create({
        model: this.config.openai.embeddingModel,
        input: enhancedQuery,
        dimensions: this.config.openai.embeddingDimensions
      });

      const queryEmbedding = embeddingResponse.data[0].embedding;

      const index = this.pinecone.index(this.config.pinecone.indexName);
      
      // Search with higher topK to get more candidates, then filter
      const searchResponse = await index.query({
        vector: queryEmbedding,
        topK: Math.min(topK * 3, 50),
        includeMetadata: true
      });

      const results: SearchResult[] = searchResponse.matches
        ?.map(match => {
          console.log(`Match ID: ${match.id}, Score: ${match.score}, Metadata:`, match.metadata);
          return {
            id: match.id || '',
            score: match.score || 0,
            metadata: match.metadata as unknown as VectorMetadata,
            text: ''
          };
        })
        // Apply score boosting and filtering
        .filter(result => result.score > 0.1)
        .map(result => ({
          ...result,
          // Boost scores for better matching - apply sigmoid transformation
          score: this.boostSimilarityScore(result.score)
        }))
        .sort((a, b) => b.score - a.score) // Re-sort by boosted scores
        .slice(0, topK) || []; // Take only requested number

      console.log(`Found ${results.length} similar documents with enhanced scoring`);
      return results;

    } catch (error) {
      console.error('Error searching similar documents:', error);
      return [];
    }
  }

  private boostSimilarityScore(originalScore: number): number {
    // Apply sigmoid-like transformation to boost meaningful scores
    // This makes scores more discriminative and pushes relevant results higher
    const boosted = 1 / (1 + Math.exp(-10 * (originalScore - 0.5)));
    
    // Additional boost for already high scores
    if (originalScore > 0.7) {
      return Math.min(boosted * 1.2, 1.0);
    }
    
    return boosted;
  }


  public async deleteVector(documentId: string): Promise<boolean> {
    try {

      if (!this.pinecone) {
        throw new Error('Pinecone not initialized');
      }

      console.log(`Deleting vectors for document: ${documentId}`);
      
      const index = this.pinecone.index(this.config.pinecone.indexName);
      
      // First, find all chunks for this document using filter-only query
      const queryResponse = await index.query({
        vector: new Array(this.config.openai.embeddingDimensions).fill(0),
        topK: 1000, // high limit to get all chunks
        filter: { documentId: documentId },
        includeMetadata: true
      });
      
      if (queryResponse.matches && queryResponse.matches.length > 0) {
        const chunkIds = queryResponse.matches.map(match => match.id).filter(id => id);
        
        // Delete all chunks for this document
        await index.deleteMany(chunkIds);
        
        console.log(`Deleted ${chunkIds.length} vector chunks for document: ${documentId}`);
      } else {
        console.log(`No vector chunks found for document: ${documentId}`);
      }
      
      return true;

    } catch (error) {
      console.error(`Error deleting vectors for document ${documentId}:`, error);
      return false;
    }
  }
}

export default VectorService;
