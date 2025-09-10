import axios, { AxiosProgressEvent, AxiosResponse } from 'axios';
import { Document, SearchResponse, QueryResponse, UploadResponse, ApiError } from '../types';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:3002/api';

export interface UploadProgressCallback {
  (progress: number): void;
}

class DocumentService {
  private axiosInstance = axios.create({
    baseURL: API_BASE_URL,
    timeout: 30000,
  });

  async uploadDocument(file: File, onProgress?: UploadProgressCallback): Promise<Document> {
    try {
      const formData = new FormData();
      formData.append('document', file);

      const response: AxiosResponse<UploadResponse> = await this.axiosInstance.post('/upload', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
        onUploadProgress: (progressEvent: AxiosProgressEvent) => {
          if (onProgress && progressEvent.total) {
            const progress = Math.round((progressEvent.loaded * 100) / progressEvent.total);
            onProgress(progress);
          }
        },
      });

      if (response.data.success) {
        return response.data.document;
      } else {
        throw new Error(response.data.error || 'Upload failed');
      }
    } catch (error) {
      if (axios.isAxiosError(error)) {
        const apiError = error.response?.data as ApiError;
        throw new Error(apiError?.error || error.message);
      }
      throw error;
    }
  }

  async getDocuments(): Promise<Document[]> {
    try {
      const response: AxiosResponse<Document[]> = await this.axiosInstance.get('/documents');
      return response.data;
    } catch (error) {
      if (axios.isAxiosError(error)) {
        const apiError = error.response?.data as ApiError;
        throw new Error(apiError?.error || 'Failed to fetch documents');
      }
      throw error;
    }
  }

  async getDocument(id: string): Promise<Document> {
    try {
      const response: AxiosResponse<Document> = await this.axiosInstance.get(`/documents/${id}`);
      return response.data;
    } catch (error) {
      if (axios.isAxiosError(error)) {
        const apiError = error.response?.data as ApiError;
        throw new Error(apiError?.error || 'Failed to fetch document');
      }
      throw error;
    }
  }

  async deleteDocument(id: string): Promise<void> {
    try {
      await this.axiosInstance.delete(`/documents/${id}`);
    } catch (error) {
      if (axios.isAxiosError(error)) {
        const apiError = error.response?.data as ApiError;
        throw new Error(apiError?.error || 'Failed to delete document');
      }
      throw error;
    }
  }

  async searchDocuments(query: string, limit: number = 10): Promise<SearchResponse> {
    try {
      const response: AxiosResponse<SearchResponse> = await this.axiosInstance.post('/search', {
        query,
        limit,
      });
      return response.data;
    } catch (error) {
      if (axios.isAxiosError(error)) {
        const apiError = error.response?.data as ApiError;
        throw new Error(apiError?.error || 'Search failed');
      }
      throw error;
    }
  }

  async askQuestion(question: string, documentIds?: string[]): Promise<QueryResponse> {
    try {
      const response: AxiosResponse<QueryResponse> = await this.axiosInstance.post('/ask', {
        question,
        documentIds,
      });
      return response.data;
    } catch (error) {
      if (axios.isAxiosError(error)) {
        const apiError = error.response?.data as ApiError;
        throw new Error(apiError?.error || 'Question failed');
      }
      throw error;
    }
  }
}

export const documentService = new DocumentService();
export default documentService;
