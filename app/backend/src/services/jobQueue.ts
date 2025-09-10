import Queue from 'bull';
import Redis from 'ioredis';
import VectorService from './vectorService';
import { ProcessedDocument } from './documentProcessor';
import DocumentService from '../models/Document';
import ConfigService from '../config/appConfig';

export interface EmbeddingJob {
  documentId: string;
  document: ProcessedDocument;
}

export class JobQueue {
  private embeddingQueue: Queue.Queue<EmbeddingJob>;
  private vectorService: VectorService;
  private redis: Redis;
  private config: ConfigService;

  constructor() {
    this.config = ConfigService.getInstance();
    
    // Initialize Redis connection
    this.redis = new Redis({
      host: this.config.redis.host,
      port: this.config.redis.port,
      maxRetriesPerRequest: null,
    });

    // Initialize Bull queue
    this.embeddingQueue = new Queue('document embedding', {
      redis: {
        host: this.config.redis.host,
        port: this.config.redis.port,
      },
      defaultJobOptions: {
        removeOnComplete: 5,
        removeOnFail: 3,
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 2000,
        },
      },
    });

    this.vectorService = new VectorService();
    this.setupJobProcessors();
  }

  private setupJobProcessors(): void {
    this.embeddingQueue.process('create-embedding', async (job) => {
      const { documentId, document } = job.data;
      
      try {
        console.log(`Processing embedding job for document: ${documentId}`);
        
        await DocumentService.update(documentId, { status: 'processing' });
        
        const embeddingResult = await this.vectorService.createEmbedding(document);
        
        if (embeddingResult) {
          console.log(`Embedding created successfully for document: ${documentId}`);
          await DocumentService.update(documentId, { 
            status: 'completed',
            vectorId: document.id
          });
        } else {
          console.error(`Failed to create embedding for document: ${documentId}`);
          await DocumentService.update(documentId, { status: 'failed' });
        }
        
        return { success: true, documentId };
        
      } catch (error) {
        console.error(`Error processing embedding job for document ${documentId}:`, error);
        await DocumentService.update(documentId, { status: 'failed' });
        throw error;
      }
    });

    this.embeddingQueue.on('completed', (job, result) => {
      console.log(`Embedding job completed for document: ${result.documentId}`);
    });

    this.embeddingQueue.on('failed', (job, err) => {
      console.error(`Embedding job failed for document ${job.data.documentId} (attempt ${job.attemptsMade}/${job.opts.attempts}):`, err.message);
    });
  }

  public async addEmbeddingJob(documentId: string, document: ProcessedDocument): Promise<void> {
    try {
      const job = await this.embeddingQueue.add('create-embedding', {
        documentId,
        document,
      }, {
        priority: 1,
        delay: 0,
      });

      console.log(`Added embedding job ${job.id} for document: ${documentId}`);
    } catch (error) {
      console.error(`Error adding embedding job for document ${documentId}:`, error);
      throw error;
    }
  }

}

export default JobQueue;
