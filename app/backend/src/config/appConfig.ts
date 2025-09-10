import dotenv from 'dotenv';

dotenv.config();

export interface AppConfig {
  server: {
    port: number;
    nodeEnv: string;
  };
  openai: {
    apiKey: string;
    embeddingModel: string;
    gptModel: string;
    embeddingDimensions: number;
  };
  pinecone: {
    apiKey: string;
    environment: string;
    indexName: string;
  };
  redis: {
    host: string;
    port: number;
  };
  mongodb: {
    uri: string;
  };
  upload: {
    maxFileSize: number;
    uploadDir: string;
  };
}

class ConfigService {
  private static instance: ConfigService;
  private config: AppConfig;

  private constructor() {
    this.config = this.loadConfig();
    this.validateConfig();
  }

  public static getInstance(): ConfigService {
    if (!ConfigService.instance) {
      ConfigService.instance = new ConfigService();
    }
    return ConfigService.instance;
  }

  private loadConfig(): AppConfig {
    return {
      server: {
        port: parseInt(process.env.PORT || '3002'),
        nodeEnv: process.env.NODE_ENV || 'development',
      },
      openai: {
        apiKey: process.env.OPENAI_API_KEY || '',
        embeddingModel: process.env.OPENAI_EMBEDDING_MODEL || 'text-embedding-3-small',
        gptModel: process.env.OPENAI_GPT_MODEL || 'gpt-4o',
        embeddingDimensions: parseInt(process.env.OPENAI_EMBEDDING_DIMENSIONS || '1024'),
      },
      pinecone: {
        apiKey: process.env.PINECONE_API_KEY || '',
        environment: process.env.PINECONE_ENVIRONMENT || '',
        indexName: process.env.PINECONE_INDEX_NAME || 'document-processor-index',
      },
      redis: {
        host: process.env.REDIS_HOST || 'localhost',
        port: parseInt(process.env.REDIS_PORT || '6379'),
      },
      mongodb: {
        uri: process.env.MONGODB_URI || 'mongodb://localhost:27017/document-processor',
      },
      upload: {
        maxFileSize: parseInt(process.env.MAX_FILE_SIZE || '10485760'), // 10MB
        uploadDir: process.env.UPLOAD_DIR || './uploads',
      },
    };
  }

  private validateConfig(): void {
    const requiredFields = [
      'openai.apiKey',
      'pinecone.apiKey',
    ];

    const missingFields = requiredFields.filter(field => {
      const keys = field.split('.');
      let value: any = this.config;
      
      for (const key of keys) {
        value = value[key];
        if (!value) return true;
      }
      return false;
    });

    if (missingFields.length > 0) {
      console.warn(`Missing required configuration fields: ${missingFields.join(', ')}`);
      console.warn('Some features may not work properly without proper API keys');
    }
  }

  public getConfig(): AppConfig {
    return this.config;
  }

  public get server() {
    return this.config.server;
  }

  public get openai() {
    return this.config.openai;
  }

  public get pinecone() {
    return this.config.pinecone;
  }

  public get redis() {
    return this.config.redis;
  }

  public get mongodb() {
    return this.config.mongodb;
  }

  public get upload() {
    return this.config.upload;
  }
}

export default ConfigService;
